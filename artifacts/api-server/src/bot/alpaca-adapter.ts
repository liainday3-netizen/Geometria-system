/**
 * AlpacaAdapter — thin wrapper around Alpaca Markets REST API v2
 * Implements the same minimal interface used by the GEOMETRIA executor
 * so Alpaca can participate as a named exchange in cross-exchange arb.
 *
 * Trading base URL : https://api.alpaca.markets  (live)
 *                    https://paper-api.alpaca.markets  (paper)
 * Data    base URL : https://data.alpaca.markets  (always same regardless of live/paper)
 */

import { logger } from "../lib/logger.js";

// ── Alpaca API response shapes ────────────────────────────────────────────────

interface AlpacaAccount {
  cash: string;
  portfolio_value: string;
  buying_power: string;
}

interface AlpacaOrder {
  id: string;
  filled_avg_price?: string;
  filled_qty?: string;
  status: string;
}

interface AlpacaLatestQuote {
  ap: number; // ask price
  bp: number; // bid price
}

// ── Symbol helpers ────────────────────────────────────────────────────────────

/**
 * Convert ccxt-style pair (e.g. BTC/USDT) → Alpaca crypto symbol (e.g. BTC/USD).
 * Alpaca uses USD not USDT.
 */
function toAlpacaSymbol(pair: string): string {
  const [base, quote] = pair.split("/");
  const q = quote === "USDT" ? "USD" : (quote ?? "USD");
  return `${base}/${q}`;
}

// ── Minimal balance shape compatible with exchanges.ts fetchBalance ───────────

export interface MinimalBalance {
  free: Record<string, number | undefined>;
  used: Record<string, number | undefined>;
  total: Record<string, number | undefined>;
}

export interface MinimalOrder {
  average?: number;
  id?: string;
  status?: string;
}

// ── Adapter ───────────────────────────────────────────────────────────────────

export class AlpacaAdapter {
  readonly id = "alpaca";
  private tradeUrl: string;
  private dataUrl: string;
  private apiKey: string;
  private secret: string;

  constructor(apiKey: string, secret: string, baseUrl: string) {
    this.apiKey = apiKey;
    this.secret = secret;
    // Normalise — strip trailing slash and /v2 suffix so we can add it ourselves
    const base = baseUrl.replace(/\/+$/, "").replace(/\/v2$/, "");
    this.tradeUrl = `${base}/v2`;
    // Data API is always at data.alpaca.markets regardless of live/paper
    this.dataUrl = "https://data.alpaca.markets/v1beta3/crypto";
  }

  // ── HTTP helper ─────────────────────────────────────────────────────────────

  private async request<T>(
    method: string,
    url: string,
    body?: unknown
  ): Promise<T> {
    const res = await fetch(url, {
      method,
      headers: {
        "APCA-API-KEY-ID": this.apiKey,
        "APCA-API-SECRET-KEY": this.secret,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "(no body)");
      throw new Error(`Alpaca ${method} ${url} → ${res.status}: ${text}`);
    }
    return res.json() as Promise<T>;
  }

  // ── Account / balance ───────────────────────────────────────────────────────

  async fetchBalance(): Promise<MinimalBalance> {
    const acct = await this.request<AlpacaAccount>(
      "GET",
      `${this.tradeUrl}/account`
    );
    const cash = parseFloat(acct.cash);
    return {
      free: { USD: cash, USDT: cash },
      used: {},
      total: { USD: parseFloat(acct.portfolio_value) },
    };
  }

  // ── Orders ──────────────────────────────────────────────────────────────────

  async createMarketBuyOrder(
    pair: string,
    qty: number
  ): Promise<MinimalOrder> {
    const symbol = toAlpacaSymbol(pair);
    logger.info({ symbol, qty, side: "buy" }, "Alpaca market buy order");
    const order = await this.request<AlpacaOrder>(
      "POST",
      `${this.tradeUrl}/orders`,
      {
        symbol,
        qty: qty.toFixed(8),
        side: "buy",
        type: "market",
        time_in_force: "ioc",
      }
    );
    return {
      id: order.id,
      status: order.status,
      average: order.filled_avg_price
        ? parseFloat(order.filled_avg_price)
        : undefined,
    };
  }

  async createMarketSellOrder(
    pair: string,
    qty: number
  ): Promise<MinimalOrder> {
    const symbol = toAlpacaSymbol(pair);
    logger.info({ symbol, qty, side: "sell" }, "Alpaca market sell order");
    const order = await this.request<AlpacaOrder>(
      "POST",
      `${this.tradeUrl}/orders`,
      {
        symbol,
        qty: qty.toFixed(8),
        side: "sell",
        type: "market",
        time_in_force: "ioc",
      }
    );
    return {
      id: order.id,
      status: order.status,
      average: order.filled_avg_price
        ? parseFloat(order.filled_avg_price)
        : undefined,
    };
  }

  // ── Price feed ──────────────────────────────────────────────────────────────

  private async fetchQuotes(
    symbols: string[]
  ): Promise<Record<string, AlpacaLatestQuote>> {
    const query = symbols.map(encodeURIComponent).join(",");
    const data = await this.request<{
      quotes: Record<string, AlpacaLatestQuote>;
    }>("GET", `${this.dataUrl}/latest/quotes?symbols=${query}`);
    return data.quotes;
  }

  /** Single ticker — compatible with ccxt fallback path in scanner */
  async fetchTicker(pair: string): Promise<{ bid: number; ask: number; last: number }> {
    const symbol = toAlpacaSymbol(pair);
    const quotes = await this.fetchQuotes([symbol]);
    const q = quotes[symbol];
    if (!q) throw new Error(`No Alpaca quote for ${symbol}`);
    const mid = (q.ap + q.bp) / 2;
    return { bid: q.bp, ask: q.ap, last: mid };
  }

  /** Batch tickers — used by scanner's primary path */
  async fetchTickers(
    pairs: string[]
  ): Promise<Record<string, { bid: number; ask: number; last: number }>> {
    const symbols = pairs.map(toAlpacaSymbol);
    const quotes = await this.fetchQuotes(symbols);

    const result: Record<string, { bid: number; ask: number; last: number }> = {};
    for (const pair of pairs) {
      const symbol = toAlpacaSymbol(pair);
      const q = quotes[symbol];
      if (!q) continue;
      result[pair] = { bid: q.bp, ask: q.ap, last: (q.ap + q.bp) / 2 };
    }
    return result;
  }

  // ── Health-check — used by initExchanges to verify connectivity ─────────────

  async ping(): Promise<boolean> {
    try {
      await this.fetchBalance();
      return true;
    } catch (err) {
      logger.warn({ err }, "Alpaca ping failed");
      return false;
    }
  }
}
