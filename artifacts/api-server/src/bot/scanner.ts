import { logger } from "../lib/logger";
import { CONFIG } from "./config";
import { getExchanges } from "./exchanges";
import type { ArbitrageOpportunity, ExchangePrices } from "./types";

const BASE_PRICES: Record<string, number> = {
  "BTC/USDT": 96800,
  "ETH/USDT": 3520,
  "SOL/USDT": 152,
  "XRP/USDT": 0.512,
};

let _simulatedPrices: Record<string, number> = { ...BASE_PRICES };
let _lastSimUpdate = 0;

function updateSimulatedPrices(): void {
  const now = Date.now();
  if (now - _lastSimUpdate < 3000) return;
  _lastSimUpdate = now;

  for (const pair of CONFIG.PAIRS) {
    const base = _simulatedPrices[pair] ?? BASE_PRICES[pair] ?? 1;
    const drift = (Math.random() - 0.497) * 0.0008;
    _simulatedPrices[pair] = parseFloat((base * (1 + drift)).toFixed(8));
  }
}

function buildSimulatedExchangePrices(): ExchangePrices {
  updateSimulatedPrices();
  const exchangeNames = ["binance", "bybit", "kucoin", "okx"];
  const prices: ExchangePrices = {};

  for (const pair of CONFIG.PAIRS) {
    prices[pair] = {};
    const mid = _simulatedPrices[pair] ?? BASE_PRICES[pair] ?? 1;

    for (const name of exchangeNames) {
      const spreadOffset = (Math.random() - 0.5) * 0.012;
      const price = mid * (1 + spreadOffset);
      const halfSpread = price * 0.0002;
      prices[pair]![name] = {
        bid: parseFloat((price - halfSpread).toFixed(8)),
        ask: parseFloat((price + halfSpread).toFixed(8)),
      };
    }
  }

  return prices;
}

export async function fetchPrices(): Promise<ExchangePrices> {
  if (CONFIG.PAPER_TRADING) {
    return buildSimulatedExchangePrices();
  }

  const exchanges = getExchanges();
  const prices: ExchangePrices = {};
  const exchangeNames = Object.keys(exchanges);

  if (exchangeNames.length === 0) return prices;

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
          logger.warn({ exchange: name, pair, err }, "Failed to fetch ticker");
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

        const threshold = CONFIG.PAPER_TRADING ? 0.05 : CONFIG.MIN_PROFIT_THRESHOLD_PCT;

        if (netProfitPct > threshold) {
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
