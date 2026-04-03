import { logger } from "../lib/logger";
import { CONFIG } from "./config";
import { getExchanges, fetchBalance } from "./exchanges";
import { stateManager } from "./state-manager";
import type { ArbitrageOpportunity, Trade } from "./types";

function generateTradeId(): string {
  return `TRD_${Date.now()}_${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

export async function executeArbitrage(
  opportunity: ArbitrageOpportunity
): Promise<Trade | null> {
  const state = stateManager.getState();
  const exchanges = getExchanges();

  const buyExchange = exchanges[opportunity.buyExchange];
  const sellExchange = exchanges[opportunity.sellExchange];

  if (!buyExchange || !sellExchange) {
    logger.warn(
      { opportunity },
      "Cannot execute — exchange not initialized"
    );
    return null;
  }

  const riskAmount = state.currentBalance * (CONFIG.MAX_RISK_PER_TRADE_PCT / 100);
  const drawdownPct =
    (state.startingCapital - state.currentBalance) / state.startingCapital;
  const positionSize =
    drawdownPct > 0.3
      ? parseFloat((riskAmount * 0.5).toFixed(8))
      : parseFloat(riskAmount.toFixed(8));

  const [baseCurrency] = opportunity.pair.split("/");

  if (!baseCurrency) {
    logger.warn("Could not parse pair");
    return null;
  }

  const usdtBalance = await fetchBalance(buyExchange, "USDT");
  const assetBalance = await fetchBalance(sellExchange, baseCurrency);

  const requiredUsdt = positionSize;
  const assetAmountNeeded = positionSize / opportunity.buyPrice;

  if (usdtBalance < requiredUsdt) {
    logger.warn(
      {
        exchange: opportunity.buyExchange,
        required: requiredUsdt,
        available: usdtBalance,
      },
      "Insufficient USDT on buy exchange — trade skipped"
    );
    return null;
  }

  if (assetBalance < assetAmountNeeded) {
    logger.warn(
      {
        exchange: opportunity.sellExchange,
        required: assetAmountNeeded,
        available: assetBalance,
        asset: baseCurrency,
      },
      `Insufficient ${baseCurrency} on sell exchange — trade skipped. ` +
      "Pre-position assets on both exchanges for cross-exchange arbitrage."
    );
    return null;
  }

  const tradeId = generateTradeId();

  const trade: Trade = {
    id: tradeId,
    timestamp: new Date().toISOString(),
    pair: opportunity.pair,
    buyExchange: opportunity.buyExchange,
    sellExchange: opportunity.sellExchange,
    buyPrice: opportunity.buyPrice,
    sellPrice: opportunity.sellPrice,
    size: positionSize,
    expectedProfitPct: opportunity.netProfitPct,
    status: "pending",
    actualProfit: 0,
    fees: 0,
    netPnl: 0,
  };

  logger.info(
    {
      tradeId,
      pair: opportunity.pair,
      buy: opportunity.buyExchange,
      sell: opportunity.sellExchange,
      expectedProfitPct: opportunity.netProfitPct,
      size: positionSize,
    },
    "Executing arbitrage trade"
  );

  try {
    const assetAmount = positionSize / opportunity.buyPrice;

    const [buyOrder, sellOrder] = await Promise.all([
      buyExchange.createMarketBuyOrder(opportunity.pair, assetAmount),
      sellExchange.createMarketSellOrder(opportunity.pair, assetAmount),
    ]);

    const actualBuyPrice = buyOrder.average ?? opportunity.buyPrice;
    const actualSellPrice = sellOrder.average ?? opportunity.sellPrice;
    const actualSpread = actualSellPrice - actualBuyPrice;
    const actualProfit = actualSpread * assetAmount;
    const fees = positionSize * 0.002;
    const netPnl = parseFloat((actualProfit - fees).toFixed(8));

    trade.status = "executed";
    trade.actualProfit = parseFloat(actualProfit.toFixed(8));
    trade.fees = parseFloat(fees.toFixed(8));
    trade.netPnl = netPnl;

    logger.info(
      { tradeId, netPnl, actualBuyPrice, actualSellPrice },
      "Trade executed successfully"
    );

    stateManager.recordTrade(trade);
    return trade;
  } catch (err) {
    trade.status = "failed";
    logger.error({ tradeId, err }, "Trade execution failed");
    stateManager.recordTrade(trade);
    return null;
  }
}
