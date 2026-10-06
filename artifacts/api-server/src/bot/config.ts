export const CONFIG = {
  STARTING_CAPITAL: parseFloat(process.env["GEOMETRIA_STARTING_CAPITAL"] ?? "20.00"),
  HARD_STOP_BALANCE: parseFloat(process.env["GEOMETRIA_HARD_STOP"] ?? "12.50"),
  MAX_RISK_PER_TRADE_PCT: 5.0,
  DAILY_LOSS_LIMIT: 3.00,
  MAX_CONSECUTIVE_LOSSES: 5,
  // Paper mode: short cooldown so we keep accumulating data; live mode: 60 min
  COOLDOWN_MINUTES: process.env["GEOMETRIA_PAPER"] !== "false" ? 2 : 60,
  // Paper mode uses -0.15% to allow near-miss trades; live mode requires +0.25%
  // GEOMETRIA_LIVE_MIN_PROFIT_PCT overrides live threshold only
  MIN_PROFIT_THRESHOLD_PCT: process.env["GEOMETRIA_PAPER"] !== "false"
    ? -0.15
    : parseFloat(process.env["GEOMETRIA_LIVE_MIN_PROFIT_PCT"] ?? "0.25"),
  SCAN_INTERVAL_SECONDS: parseInt(process.env["GEOMETRIA_SCAN_INTERVAL"] ?? "5"),

  // Primary USDT pairs — scanned by all three engines
  PAIRS: [
    "BTC/USDT",
    "ETH/USDT",
    "SOL/USDT",
    "XRP/USDT",
    "ATOM/USDT",
    "LINK/USDT",
    "LTC/USDT",
    "DOGE/USDT",
    "ADA/USDT",
    "DOT/USDT",
    "AVAX/USDT",
    "MATIC/USDT",
  ],

  // Cross pairs required for triangular arb (A/B where neither is USDT)
  CROSS_PAIRS: [
    "ETH/BTC",
    "XRP/BTC",
    "LTC/BTC",
    "ATOM/BTC",
    "LINK/ETH",
  ],

  STAT_ARB: {
    WINDOW: 20,          // scans of price history to keep
    Z_THRESHOLD: 1.8,    // z-score at which we act
  },

  DATA_DIR: process.env["GEOMETRIA_DATA_DIR"] ?? "/tmp/geometria",
  PAPER_TRADING: process.env["GEOMETRIA_PAPER"] !== "false",

  FUND: {
    TOKEN_NAME: "GEOMETRIA",
    TOKEN_SYMBOL: "GEO",
    INITIAL_NAV_PER_SHARE: 1.00,
    TOTAL_SHARES: parseFloat(process.env["GEOMETRIA_TOTAL_SHARES"] ?? "20.00"),
  },
} as const;

export const EXCHANGE_CREDENTIALS: Record<
  string,
  { apiKey?: string; secret?: string; password?: string }
> = {
  binance: {
    apiKey: process.env["BINANCE_API_KEY"],
    secret: process.env["BINANCE_SECRET"],
  },
  mexc: {
    apiKey: process.env["MEXC_API_KEY"],
    secret: process.env["MEXC_SECRET"],
  },
  bitget: {
    apiKey: process.env["BITGET_API_KEY"],
    secret: process.env["BITGET_SECRET"],
    password: process.env["BITGET_PASSPHRASE"],
  },
  htx: {
    apiKey: process.env["HTX_API_KEY"],
    secret: process.env["HTX_SECRET"],
  },
  kucoin: {
    apiKey: process.env["KUCOIN_API_KEY"],
    secret: process.env["KUCOIN_SECRET"],
    password: process.env["KUCOIN_PASSPHRASE"],
  },
  okx: {
    apiKey: process.env["OKX_API_KEY"],
    secret: process.env["OKX_SECRET"],
    password: process.env["OKX_PASSPHRASE"],
  },
  gate: {
    apiKey: process.env["GATE_API_KEY"],
    secret: process.env["GATE_SECRET"],
  },
};

/** Alpaca Markets credentials + endpoint (separate from ccxt exchanges) */
export const ALPACA_CONFIG = {
  apiKey: process.env["ALPACA_API_KEY"],
  secret: process.env["ALPACA_SECRET"],
  /** Override with https://paper-api.alpaca.markets for paper trading on Alpaca */
  baseUrl: process.env["ALPACA_BASE_URL"] ?? "https://api.alpaca.markets",
};
export function getConfiguredExchanges(): string[] {
  return Object.entries(EXCHANGE_CREDENTIALS)
    .filter(([, creds]) => creds.apiKey && creds.secret)
    .map(([name]) => name);
}

export function isAlpacaConfigured(): boolean {
  return !!(ALPACA_CONFIG.apiKey && ALPACA_CONFIG.secret);
}
