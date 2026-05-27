import { logger } from "../lib/logger";
import { CONFIG } from "./config";
import { getExchanges } from "./exchanges";
import type { ArbitrageOpportunity, ExchangePrices } from "./types";

export async function fetchPrices(): Promise<ExchangePrices> {
  const exchanges = getExchanges();
  const prices: ExchangePrices = {};
  const exchangeNames = Object.keys(exchanges);

  if (exchangeNames.length === 0) {
    logger.warn("No exchanges available for price fetch");
    return prices;
  }

  for (const pair of CONFIG.PAIRS) {
    prices[pair] = {};

    await Promise.all(
      exchangeNames.map(async (name) => {
        const exchange = exchanges[name];
        if (!exchange) return;
        try {
          const ticker = await exchange.fetchTicker(pair);
          const bid = ticker.bid ?? ticker.last ?? 0;
          const ask = ticker.ask ?? ticker.last ?? 0;

          if (bid > 0 && ask > 0) {
            prices[pair]![name] = { bid, ask };
          } else {
            logger.warn({ exchange: name, pair }, "Ticker returned zero prices");
          }
        } catch (err) {
          logger.warn({ exchange: name, pair, err }, "Failed to fetch ticker — skipping");
        }
      })
    );
  }

  const exchangesWithData = new Set(
    Object.values(prices).flatMap((p) => Object.keys(p ?? {}))
  );

  if (exchangesWithData.size === 0) {
    logger.error("No price data received from any exchange — check network access");
  } else {
    logger.info(
      { exchanges: [...exchangesWithData], pairs: CONFIG.PAIRS.length },
      "Prices fetched"
    );
  }

  return prices;
}

export function scanOpportunities(prices: ExchangePrices): ArbitrageOpportunity[] {
  const opportunities: ArbitrageOpportunity[] = [];

  for (const pair of CONFIG.PAIRS) {
    const pairPrices = prices[pair];
    if (!pairPrices) continue;

    const exchangeNames = Object.keys(pairPrices);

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
        const netProfitPct = spreadPct - 0.2;

        if (netProfitPct > CONFIG.MIN_PROFIT_THRESHOLD_PCT) {
          opportunities.push({
            pair,
            buyExchange: buyEx,
            sellExchange: sellEx,
            buyPrice,
            sellPrice,
            spreadPct,
            netProfitPct,
          });
        }
      }
    }
  }

  if (opportunities.length > 0) {
    logger.info(
      { count: opportunities.length, best: opportunities[0]?.netProfitPct.toFixed(3) + "%" },
      "Opportunities found"
    );
  } else {
    let bestSpread = 0;
    let bestDesc = "";
    for (const pair of CONFIG.PAIRS) {
      const pairPrices = prices[pair];
      if (!pairPrices) continue;
      const exNames = Object.keys(pairPrices);
      for (const buyEx of exNames) {
        for (const sellEx of exNames) {
          if (buyEx === sellEx) continue;
          const b = pairPrices[buyEx];
          const s = pairPrices[sellEx];
          if (!b || !s) continue;
          const spreadPct = ((s.bid - b.ask) / b.ask) * 100;
          if (spreadPct > bestSpread) {
            bestSpread = spreadPct;
            bestDesc = `${pair} ${buyEx}→${sellEx}`;
          }
        }
      }
    }
    logger.info(
      { bestGrossSpread: bestSpread.toFixed(4) + "%", netAfterFees: (bestSpread - 0.2).toFixed(4) + "%", route: bestDesc },
      "No profitable opportunities — best spread this scan"
    );
  }

  return opportunities.sort((a, b) => b.netProfitPct - a.netProfitPct);
}
