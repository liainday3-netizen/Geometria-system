import { logger } from "../lib/logger";
import { CONFIG } from "./config";
import { getExchanges } from "./exchanges";
import type { ArbitrageOpportunity, ExchangePrices } from "./types";

export async function fetchPrices(): Promise<ExchangePrices> {
  const exchanges = getExchanges();
  const prices: ExchangePrices = {};
  const exchangeNames = Object.keys(exchanges);

  if (exchangeNames.length === 0) {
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
          }
        } catch (err) {
          logger.debug(
            { exchange: name, pair, err },
            "Failed to fetch ticker"
          );
        }
      })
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

  return opportunities.sort((a, b) => b.netProfitPct - a.netProfitPct);
}
