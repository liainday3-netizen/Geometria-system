import { logger } from "../lib/logger";
import { CONFIG } from "./config";
import { getExchanges } from "./exchanges";
import type { ArbitrageOpportunity, ExchangePrices, ScanResult } from "./types";

// ─── Fee model ────────────────────────────────────────────────────────────────
const FEES_BY_EXCHANGE: Record<string, number> = {
  mexc: 0.0006,
  bitget: 0.0006,
  htx: 0.0008,
  kucoin: 0.0010,
  okx: 0.0008,
  gate: 0.0010,
  alpaca: 0.0015, // Alpaca crypto fee: 0.15% per side
};
const DEFAULT_FEE = 0.0010;

function feeFor(exchange: string): number {
  return FEES_BY_EXCHANGE[exchange] ?? DEFAULT_FEE;
}
function roundTripFee(a: string, b: string): number {
  return (feeFor(a) + feeFor(b)) * 100;
}
function triLegFee(ex: string): number {
  return feeFor(ex) * 3 * 100; // 3 legs, same exchange
}

// ─── Price history for stat arb ───────────────────────────────────────────────
const priceHistory = new Map<string, number[]>();

function pushHistory(pair: string, exchange: string, mid: number): void {
  const key = `${pair}@${exchange}`;
  const hist = priceHistory.get(key) ?? [];
  hist.push(mid);
  if (hist.length > CONFIG.STAT_ARB.WINDOW) hist.shift();
  priceHistory.set(key, hist);
}

function zScore(pair: string, exchange: string): number | null {
  const hist = priceHistory.get(`${pair}@${exchange}`);
  if (!hist || hist.length < 5) return null;
  const mean = hist.reduce((a, b) => a + b, 0) / hist.length;
  const variance = hist.reduce((a, b) => a + (b - mean) ** 2, 0) / hist.length;
  const std = Math.sqrt(variance);
  if (std === 0) return null;
  return (hist[hist.length - 1]! - mean) / std;
}

// ─── Triangular route definitions ────────────────────────────────────────────
//  Each route: USDT → leg1 → leg2 → USDT on a single exchange
//  return factor = (1/ask_A_USDT) × (bid_A_B / 1) × bid_B_USDT   [Path 1]
//               = (1/ask_B_USDT) × (1/ask_A_B) × bid_A_USDT       [Path 2]
const TRI_ROUTES: Array<{ a: string; b: string; cross: string }> = [
  { a: "ETH", b: "BTC", cross: "ETH/BTC" },
  { a: "XRP", b: "BTC", cross: "XRP/BTC" },
  { a: "LTC", b: "BTC", cross: "LTC/BTC" },
  { a: "ATOM", b: "BTC", cross: "ATOM/BTC" },
  { a: "LINK", b: "ETH", cross: "LINK/ETH" },
];

// ─── Price fetch ──────────────────────────────────────────────────────────────
const ALL_PAIRS = [...CONFIG.PAIRS, ...CONFIG.CROSS_PAIRS];

export async function fetchPrices(): Promise<ExchangePrices> {
  const exchanges = getExchanges();
  const prices: ExchangePrices = {};
  for (const pair of ALL_PAIRS) prices[pair] = {};

  const exchangeNames = Object.keys(exchanges);
  if (exchangeNames.length === 0) {
    logger.warn("No exchanges available for price fetch");
    return prices;
  }

  await Promise.all(
    exchangeNames.map(async (name) => {
      const exchange = exchanges[name];
      if (!exchange) return;
      try {
        const tickers = await exchange.fetchTickers(ALL_PAIRS as unknown as string[]);
        for (const pair of ALL_PAIRS) {
          const t = tickers[pair];
          if (!t) continue;
          const bid = t.bid ?? t.last ?? 0;
          const ask = t.ask ?? t.last ?? 0;
          if (bid > 0 && ask > 0) prices[pair]![name] = { bid, ask };
        }
      } catch {
        for (const pair of ALL_PAIRS) {
          try {
            const t = await exchange.fetchTicker(pair);
            const bid = t.bid ?? t.last ?? 0;
            const ask = t.ask ?? t.last ?? 0;
            if (bid > 0 && ask > 0) prices[pair]![name] = { bid, ask };
          } catch { /* pair not listed */ }
        }
      }
    })
  );

  const exchangesWithData = new Set(
    Object.values(prices).flatMap((p) => Object.keys(p ?? {}))
  );
  if (exchangesWithData.size > 0) {
    const pairsWithData = Object.values(prices).filter(p => Object.keys(p ?? {}).length > 0).length;
    logger.info({ exchanges: [...exchangesWithData], pairs: pairsWithData }, "Prices fetched");
  } else {
    logger.error("No price data received from any exchange");
  }

  return prices;
}

// ─── Engine 1: Cross-exchange arb ────────────────────────────────────────────
function scanCrossExchange(prices: ExchangePrices): ArbitrageOpportunity[] {
  const opps: ArbitrageOpportunity[] = [];
  let bestNet = -Infinity;
  let bestDetail = "";

  for (const pair of CONFIG.PAIRS) {
    const pairPrices = prices[pair];
    if (!pairPrices) continue;
    const exNames = Object.keys(pairPrices);
    if (exNames.length < 2) continue;

    for (const buyEx of exNames) {
      for (const sellEx of exNames) {
        if (buyEx === sellEx) continue;
        const b = pairPrices[buyEx];
        const s = pairPrices[sellEx];
        if (!b || !s) continue;

        const spreadPct = ((s.bid - b.ask) / b.ask) * 100;
        const fee = roundTripFee(buyEx, sellEx);
        const netProfitPct = spreadPct - fee;

        if (netProfitPct > bestNet) {
          bestNet = netProfitPct;
          bestDetail = `${pair} ${buyEx}→${sellEx} spread=${spreadPct.toFixed(4)}% fee=${fee.toFixed(4)}% net=${netProfitPct.toFixed(4)}%`;
        }

        if (spreadPct <= 0) continue;
        if (netProfitPct >= CONFIG.MIN_PROFIT_THRESHOLD_PCT) {
          opps.push({
            pair,
            buyExchange: buyEx,
            sellExchange: sellEx,
            buyPrice: b.ask,
            sellPrice: s.bid,
            spreadPct,
            netProfitPct,
            strategy: "cross_exchange",
          });
        }
      }
    }
  }

  logger.info({ bestNet: bestNet.toFixed(4) + "%", threshold: CONFIG.MIN_PROFIT_THRESHOLD_PCT + "%", best: bestDetail, found: opps.length }, "Cross-exchange scan");
  return opps;
}

// ─── Engine 2: Triangular arb ────────────────────────────────────────────────
function scanTriangular(prices: ExchangePrices): ArbitrageOpportunity[] {
  const opps: ArbitrageOpportunity[] = [];
  const exchanges = Object.keys(getExchanges());

  for (const ex of exchanges) {
    for (const route of TRI_ROUTES) {
      const aUsdt = prices[`${route.a}/USDT`]?.[ex];
      const bUsdt = prices[`${route.b}/USDT`]?.[ex];
      const cross = prices[route.cross]?.[ex];
      if (!aUsdt || !bUsdt || !cross) continue;

      const fee = triLegFee(ex);

      // Path 1: USDT → A → B → USDT
      // Buy A with USDT (ask A/USDT), sell A for B (bid A/B), sell B for USDT (bid B/USDT)
      const path1Return = (1 / aUsdt.ask) * cross.bid * bUsdt.bid;
      const path1Net = (path1Return - 1) * 100 - fee;
      if (path1Net >= CONFIG.MIN_PROFIT_THRESHOLD_PCT) {
        opps.push({
          pair: `${route.a}/${route.b}/USDT`,
          buyExchange: ex,
          sellExchange: ex,
          buyPrice: aUsdt.ask,
          sellPrice: bUsdt.bid,
          spreadPct: (path1Return - 1) * 100,
          netProfitPct: path1Net,
          strategy: "triangular",
          label: `${ex}: USDT→${route.a}→${route.b}→USDT`,
        });
      }

      // Path 2: USDT → B → A → USDT
      // Buy B with USDT (ask B/USDT), buy A with B (ask A/B), sell A for USDT (bid A/USDT)
      const path2Return = (1 / bUsdt.ask) * (1 / cross.ask) * aUsdt.bid;
      const path2Net = (path2Return - 1) * 100 - fee;
      if (path2Net >= CONFIG.MIN_PROFIT_THRESHOLD_PCT) {
        opps.push({
          pair: `${route.b}/${route.a}/USDT`,
          buyExchange: ex,
          sellExchange: ex,
          buyPrice: bUsdt.ask,
          sellPrice: aUsdt.bid,
          spreadPct: (path2Return - 1) * 100,
          netProfitPct: path2Net,
          strategy: "triangular",
          label: `${ex}: USDT→${route.b}→${route.a}→USDT`,
        });
      }
    }
  }

  return opps;
}

// ─── Engine 3: Statistical arb (mean reversion) ───────────────────────────────
function scanStatArb(prices: ExchangePrices): ArbitrageOpportunity[] {
  const opps: ArbitrageOpportunity[] = [];

  // Update price history
  for (const pair of CONFIG.PAIRS) {
    const pairPrices = prices[pair];
    if (!pairPrices) continue;
    for (const [ex, data] of Object.entries(pairPrices)) {
      const mid = (data.bid + data.ask) / 2;
      pushHistory(pair, ex, mid);
    }
  }

  // Detect stat arb: high z-score on one exchange, low on another
  for (const pair of CONFIG.PAIRS) {
    const pairPrices = prices[pair];
    if (!pairPrices) continue;
    const exNames = Object.keys(pairPrices);
    if (exNames.length < 2) continue;

    const zScores: Array<{ ex: string; z: number; data: { bid: number; ask: number } }> = [];
    for (const ex of exNames) {
      const z = zScore(pair, ex);
      const data = pairPrices[ex];
      if (z !== null && data) zScores.push({ ex, z, data });
    }

    if (zScores.length < 2) continue;

    // Sort: most overpriced first, most underpriced last
    zScores.sort((a, b) => b.z - a.z);
    const top = zScores[0]!;
    const bot = zScores[zScores.length - 1]!;

    const zDiff = top.z - bot.z;
    if (zDiff < CONFIG.STAT_ARB.Z_THRESHOLD * 2) continue;

    // Sell overpriced (top.ex), buy underpriced (bot.ex)
    const expectedReversion = (zDiff / 4) * 0.01; // conservative reversion estimate %
    const netProfitPct = expectedReversion - roundTripFee(bot.ex, top.ex);

    if (netProfitPct >= CONFIG.MIN_PROFIT_THRESHOLD_PCT) {
      opps.push({
        pair,
        buyExchange: bot.ex,
        sellExchange: top.ex,
        buyPrice: bot.data.ask,
        sellPrice: top.data.bid,
        spreadPct: expectedReversion + roundTripFee(bot.ex, top.ex),
        netProfitPct,
        strategy: "stat_arb",
        label: `z-diff ${zDiff.toFixed(2)}σ`,
      });
    }
  }

  return opps;
}

// ─── Combined scan ────────────────────────────────────────────────────────────
export function scanAll(prices: ExchangePrices): ScanResult {
  const crossOpps = scanCrossExchange(prices);
  const triOpps = scanTriangular(prices);
  const statOpps = scanStatArb(prices);

  const all = [...crossOpps, ...triOpps, ...statOpps]
    .sort((a, b) => b.netProfitPct - a.netProfitPct);

  // Find best gross spread (cross-exchange only, for monitoring)
  let bestGrossSpread = 0;
  let bestRoute = "";
  for (const pair of CONFIG.PAIRS) {
    const pairPrices = prices[pair];
    if (!pairPrices) continue;
    const exNames = Object.keys(pairPrices);
    for (const a of exNames) for (const b of exNames) {
      if (a === b) continue;
      const pa = pairPrices[a]; const pb = pairPrices[b];
      if (!pa || !pb) continue;
      const s = ((pb.bid - pa.ask) / pa.ask) * 100;
      if (s > bestGrossSpread) { bestGrossSpread = s; bestRoute = `${pair} ${a}→${b}`; }
    }
  }

  if (all.length > 0) {
    logger.info({
      total: all.length,
      cross: crossOpps.length,
      tri: triOpps.length,
      stat: statOpps.length,
      best: `${all[0]!.strategy} ${all[0]!.netProfitPct.toFixed(3)}%`,
    }, "Hybrid scan — opportunities found");
  } else {
    logger.info({
      bestGrossSpread: bestGrossSpread.toFixed(4) + "%",
      route: bestRoute || "none",
      historyBuilding: priceHistory.size < CONFIG.PAIRS.length * 2 ? "stat-arb warming up" : undefined,
    }, "Hybrid scan — no opportunities");
  }

  return {
    bestGrossSpread,
    bestRoute,
    opportunities: all,
    engineResults: {
      cross_exchange: crossOpps.length,
      triangular: triOpps.length,
      stat_arb: statOpps.length,
    },
  };
}

// Keep backward-compat export used by core.ts
export { scanAll as scanOpportunities };
