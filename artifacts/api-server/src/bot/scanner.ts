import { logger } from "../lib/logger";
import { CONFIG } from "./config";
import { getExchanges } from "./exchanges";
import type { ArbitrageOpportunity, ExchangePrices, ScanResult } from "./types";

// Per-leg taker fees (conservative, no discount)
const FEES_BY_EXCHANGE: Record<string, number> = {
  mexc: 0.0006,
  bitget: 0.0006,
  htx: 0.0008,
  kucoin: 0.0010,
  okx: 0.0008,
  gate: 0.0010,
};
const DEFAULT_FEE = 0.0010;

function feePct(buyEx: string, sellEx: string): number {
  return ((FEES_BY_EXCHANGE[buyEx] ?? DEFAULT_FEE) + (FEES_BY_EXCHANGE[sellEx] ?? DEFAULT_FEE)) * 100;
}

export async function fetchPrices(): Promise<ExchangePrices> {
  const exchanges = getExchanges();
  const prices: ExchangePrices = {};

  for (const pair of CONFIG.PAIRS) {
    prices[pair] = {};
  }

  const exchangeNames = Object.keys(exchanges);
  if (exchangeNames.length === 0) {
    logger.warn("No exchanges available for price fetch");
    return prices;
  }

  // Fetch all pairs per exchange in one batch call for simultaneity
  await Promise.all(
    exchangeNames.map(async (name) => {
      const exchange = exchanges[name];
      if (!exchange) return;
      try {
        // fetchTickers with symbols is much faster than individual calls
        const tickers = await exchange.fetchTickers(CONFIG.PAIRS as unknown as string[]);

        for (const pair of CONFIG.PAIRS) {
          const ticker = tickers[pair];
          if (!ticker) continue;
          const bid = ticker.bid ?? ticker.last ?? 0;
          const ask = ticker.ask ?? ticker.last ?? 0;
          if (bid > 0 && ask > 0) {
            prices[pair]![name] = { bid, ask };
          }
        }
      } catch {
        // Fall back to individual ticker fetches if batch not supported
        for (const pair of CONFIG.PAIRS) {
          try {
            const ticker = await exchange.fetchTicker(pair);
            const bid = ticker.bid ?? ticker.last ?? 0;
            const ask = ticker.ask ?? ticker.last ?? 0;
            if (bid > 0 && ask > 0) {
              prices[pair]![name] = { bid, ask };
            }
          } catch {
            // Exchange doesn't list this pair — skip silently
          }
        }
      }
    })
  );

  const exchangesWithData = new Set(
    Object.values(prices).flatMap((p) => Object.keys(p ?? {}))
  );

  if (exchangesWithData.size === 0) {
    logger.error("No price data received from any exchange — check network access");
  } else {
    const pairsWithData = Object.values(prices).filter(p => Object.keys(p ?? {}).length > 0).length;
    logger.info(
      { exchanges: [...exchangesWithData], pairs: pairsWithData },
      "Prices fetched"
    );
  }

  return prices;
}

export function scanOpportunities(prices: ExchangePrices): ScanResult {
  const opportunities: ArbitrageOpportunity[] = [];
  let bestGrossSpread = 0;
  let bestRoute = "";

  for (const pair of CONFIG.PAIRS) {
    const pairPrices = prices[pair];
    if (!pairPrices) continue;

    const exchangeNames = Object.keys(pairPrices);
    if (exchangeNames.length < 2) continue;

    for (const buyEx of exchangeNames) {
      for (const sellEx of exchangeNames) {
        if (buyEx === sellEx) continue;

        const buyData = pairPrices[buyEx];
        const sellData = pairPrices[sellEx];
        if (!buyData || !sellData) continue;

        const buyPrice = buyData.ask;
        const sellPrice = sellData.bid;

        if (sellPrice <= buyPrice) continue;

        const spreadPct = ((sellPrice - buyPrice) / buyPrice) * 100;
        const totalFee = feePct(buyEx, sellEx);
        const netProfitPct = spreadPct - totalFee;

        if (spreadPct > bestGrossSpread) {
          bestGrossSpread = spreadPct;
          bestRoute = `${pair} ${buyEx}→${sellEx}`;
        }

        if (netProfitPct >= CONFIG.MIN_PROFIT_THRESHOLD_PCT) {
          opportunities.push({
            pair,
            buyExchange: buyEx,
            sellExchange: sellEx,
            buyPrice,
            sellPrice,
            spreadPct,
            netProfitPct,
            strategy: "cross_exchange",
          });
        }
      }
    }
  }

  opportunities.sort((a, b) => b.netProfitPct - a.netProfitPct);

  if (opportunities.length > 0) {
    logger.info(
      {
        count: opportunities.length,
        best: opportunities[0]?.netProfitPct.toFixed(3) + "%",
        route: opportunities[0]
          ? `${opportunities[0].pair} ${opportunities[0].buyExchange}→${opportunities[0].sellExchange}`
          : "",
      },
      "Opportunities found"
    );
  } else {
    logger.info(
      {
        bestGrossSpread: bestGrossSpread.toFixed(4) + "%",
        netAfterFees: (bestGrossSpread - feePct("kucoin", "okx")).toFixed(4) + "%",
        threshold: CONFIG.MIN_PROFIT_THRESHOLD_PCT.toFixed(4) + "%",
        route: bestRoute || "none",
      },
      "No profitable opportunities — best spread this scan"
    );
  }

  return { bestGrossSpread, bestRoute, opportunities };
}
