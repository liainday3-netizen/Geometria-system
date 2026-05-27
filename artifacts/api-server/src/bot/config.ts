export const CONFIG = {
  STARTING_CAPITAL: parseFloat(process.env["GEOMETRIA_STARTING_CAPITAL"] ?? "20.00"),
  HARD_STOP_BALANCE: parseFloat(process.env["GEOMETRIA_HARD_STOP"] ?? "12.50"),
  MAX_RISK_PER_TRADE_PCT: 8.0,
  DAILY_LOSS_LIMIT: 3.00,
  MAX_CONSECUTIVE_LOSSES: 3,
  COOLDOWN_MINUTES: 30,
  MIN_PROFIT_THRESHOLD_PCT: parseFloat(
    process.env["GEOMETRIA_MIN_PROFIT_PCT"] ??
    (process.env["GEOMETRIA_PAPER"] !== "false" ? "-0.05" : "0.25")
  ),
  SCAN_INTERVAL_SECONDS: parseInt(process.env["GEOMETRIA_SCAN_INTERVAL"] ?? "5"),
  PAIRS: [
    "DOGE/USDT",
    "LINK/USDT",
    "AVAX/USDT",
    "ADA/USDT",
    "DOT/USDT",
    "MATIC/USDT",
    "LTC/USDT",
    "ATOM/USDT",
    "XRP/USDT",
    "SOL/USDT",
    "ETH/USDT",
    "BTC/USDT",
  ],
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

export function getConfiguredExchanges(): string[] {
  return Object.entries(EXCHANGE_CREDENTIALS)
    .filter(([, creds]) => creds.apiKey && creds.secret)
    .map(([name]) => name);
}
