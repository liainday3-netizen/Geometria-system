import { logger } from "../lib/logger";
import { CONFIG } from "./config";
import { getExchanges, fetchBalance } from "./exchanges";
import { stateManager } from "./state-manager";
import type { ArbitrageOpportunity, Trade } from "./types";

function generateTradeId(): string {
  return `TRD_${Date.now()}_${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

function simulateSlippage(price: number, isBuy: boolean): number {
  const slippagePct = 0.0003 + Math.random() * 0.0007;
  return isBuy ? price * (1 + slippagePct) : price * (1 - slippagePct);
}

function positionSize(balance: number, startingCapital: number): number {
  const risk = balance * (CONFIG.MAX_RISK_PER_TRADE_PCT / 100);
  const drawdown = (startingCapital - balance) / startingCapital;
  return parseFloat((drawdown > 0.3 ? risk * 0.5 : risk).toFixed(8));
}

// ─── Paper execution (all three strategies) ───────────────────────────────────
async function executePaper(opp: ArbitrageOpportunity): Promise<Trade | null> {
  const state = stateManager.getState();
  const size = positionSize(state.currentBalance, state.startingCapital);

  // For triangular, fees are 3 legs; for cross/stat, 2 legs
  const legsCount = opp.strategy === "triangular" ? 3 : 2;
  const feeRate = 0.0008 * legsCount; // conservative average per leg

  const actualBuyPrice = simulateSlippage(opp.buyPrice, true);
  const actualSellPrice = simulateSlippage(opp.sellPrice, false);
  const assetAmount = size / actualBuyPrice;
  const grossProfit = (actualSellPrice - actualBuyPrice) * assetAmount;
  const fees = size * feeRate;
  const netPnl = parseFloat((grossProfit - fees).toFixed(8));

  const trade: Trade = {
    id: generateTradeId(),
    timestamp: new Date().toISOString(),
    pair: opp.pair,
    buyExchange: opp.buyExchange,
    sellExchange: opp.sellExchange,
    buyPrice: actualBuyPrice,
    sellPrice: actualSellPrice,
    size,
    expectedProfitPct: opp.netProfitPct,
    status: "executed",
    actualProfit: parseFloat(grossProfit.toFixed(8)),
    fees: parseFloat(fees.toFixed(8)),
    netPnl,
    paper: true,
    strategy: opp.strategy,
  };

  logger.info({
    id: trade.id,
    pair: opp.pair,
    strategy: opp.strategy,
    label: opp.label,
    netPnl,
    nav: parseFloat(
      ((state.currentBalance + netPnl) / state.totalShares).toFixed(6)
    ),
  }, "Paper trade executed");

  stateManager.recordTrade(trade);
  return trade;
}

// ─── Live execution (cross-exchange and stat arb) ─────────────────────────────
async function executeLive(opp: ArbitrageOpportunity): Promise<Trade | null> {
  const state = stateManager.getState();
  const exchanges = getExchanges();

  const buyEx = exchanges[opp.buyExchange];
  const sellEx = exchanges[opp.sellExchange];
  if (!buyEx || !sellEx) {
    logger.warn({ opp }, "Exchange not initialized — skipping");
    return null;
  }

  const size = positionSize(state.currentBalance, state.startingCapital);
  const [base] = opp.pair.split("/");
  if (!base) return null;

  const usdtBal = await fetchBalance(buyEx, "USDT");
  const assetBal = await fetchBalance(sellEx, base);
  if (usdtBal < size) {
    logger.warn({ need: size, have: usdtBal }, "Insufficient USDT");
    return null;
  }
  if (assetBal < size / opp.buyPrice) {
    logger.warn({ need: size / opp.buyPrice, have: assetBal }, "Insufficient asset");
    return null;
  }

  const tradeId = generateTradeId();
  const trade: Trade = {
    id: tradeId,
    timestamp: new Date().toISOString(),
    pair: opp.pair,
    buyExchange: opp.buyExchange,
    sellExchange: opp.sellExchange,
    buyPrice: opp.buyPrice,
    sellPrice: opp.sellPrice,
    size,
    expectedProfitPct: opp.netProfitPct,
    status: "pending",
    actualProfit: 0,
    fees: 0,
    netPnl: 0,
    paper: false,
    strategy: opp.strategy,
  };

  try {
    const assetAmt = size / opp.buyPrice;
    const [buyOrder, sellOrder] = await Promise.all([
      buyEx.createMarketBuyOrder(opp.pair, assetAmt),
      sellEx.createMarketSellOrder(opp.pair, assetAmt),
    ]);

    const actualBuy = buyOrder.average ?? opp.buyPrice;
    const actualSell = sellOrder.average ?? opp.sellPrice;
    const gross = (actualSell - actualBuy) * assetAmt;
    const fees = size * 0.002;
    const netPnl = parseFloat((gross - fees).toFixed(8));

    trade.status = "executed";
    trade.actualProfit = parseFloat(gross.toFixed(8));
    trade.fees = parseFloat(fees.toFixed(8));
    trade.netPnl = netPnl;
    trade.buyPrice = actualBuy;
    trade.sellPrice = actualSell;

    logger.info({ id: tradeId, netPnl, strategy: opp.strategy }, "Live trade executed");
    stateManager.recordTrade(trade);
    return trade;
  } catch (err) {
    trade.status = "failed";
    logger.error({ id: tradeId, err }, "Live trade failed");
    stateManager.recordTrade(trade);
    return null;
  }
}

export async function executeArbitrage(opp: ArbitrageOpportunity): Promise<Trade | null> {
  if (CONFIG.PAPER_TRADING) return executePaper(opp);

  // Triangular arb in live mode requires same-exchange 3-leg — skip if not implemented
  if (opp.strategy === "triangular") {
    logger.warn("Triangular live execution not yet enabled — paper only");
    return executePaper({ ...opp, paper: true } as ArbitrageOpportunity);
  }

  return executeLive(opp);
}
