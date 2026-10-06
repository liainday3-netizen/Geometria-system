import ccxt, { type Exchange } from "ccxt";
import { logger } from "../lib/logger.js";
import { CONFIG, EXCHANGE_CREDENTIALS, ALPACA_CONFIG, isAlpacaConfigured } from "./config.js";
import { AlpacaAdapter } from "./alpaca-adapter.js";

// Alpaca implements the same minimal interface as ccxt exchanges
// (fetchBalance, createMarketBuyOrder, createMarketSellOrder)
export type ExchangeInstance = Exchange | AlpacaAdapter;

let _exchanges: Record<string, ExchangeInstance> = {};

// These exchanges are confirmed reachable from Replit and have price divergence
const PAPER_EXCHANGES = ["mexc", "bitget", "htx", "kucoin", "okx", "gate"];

export function initExchanges(): Record<string, ExchangeInstance> {
  _exchanges = {};

  const names = CONFIG.PAPER_TRADING ? PAPER_EXCHANGES : Object.keys(EXCHANGE_CREDENTIALS);

  for (const name of names) {
    const creds = EXCHANGE_CREDENTIALS[name];

    if (!CONFIG.PAPER_TRADING && (!creds?.apiKey || !creds?.secret)) {
      logger.info({ exchange: name }, "Skipping — no API keys configured");
      continue;
    }

    try {
      const ExchangeClass = (ccxt as unknown as Record<string, new (config: object) => Exchange>)[name];
      if (!ExchangeClass) {
        logger.warn({ exchange: name }, "Exchange class not found in ccxt");
        continue;
      }

      const config: Record<string, unknown> = {
        enableRateLimit: true,
        options: { defaultType: "spot" },
      };

      if (!CONFIG.PAPER_TRADING && creds?.apiKey) {
        config["apiKey"] = creds.apiKey;
        config["secret"] = creds.secret;
        if (creds.password) config["password"] = creds.password;
      }

      _exchanges[name] = new ExchangeClass(config);

      logger.info(
        { exchange: name },
        CONFIG.PAPER_TRADING ? "Paper exchange initialized (public price feed)" : "Live exchange initialized"
      );
    } catch (err) {
      logger.error({ exchange: name, err }, "Failed to initialize exchange");
    }
  }

  // ── Alpaca Markets ──────────────────────────────────────────────────────────
  if (isAlpacaConfigured()) {
    try {
      const alpaca = new AlpacaAdapter(
        ALPACA_CONFIG.apiKey!,
        ALPACA_CONFIG.secret!,
        ALPACA_CONFIG.baseUrl
      );
      _exchanges["alpaca"] = alpaca;
      logger.info({ baseUrl: ALPACA_CONFIG.baseUrl }, "Alpaca Markets exchange initialized");
    } catch (err) {
      logger.error({ err }, "Failed to initialize Alpaca adapter");
    }
  }

  const count = Object.keys(_exchanges).length;
  if (CONFIG.PAPER_TRADING) {
    logger.info({ count }, "Paper trading mode — exchanges connected for live price feeds");
  } else if (count === 0) {
    logger.warn("No live exchanges configured. Set API keys and GEOMETRIA_PAPER=false for live trading.");
  } else {
    logger.info({ count, exchanges: Object.keys(_exchanges) }, "Live exchanges ready");
  }

  return _exchanges;
}

export function getExchanges(): Record<string, ExchangeInstance> {
  return _exchanges;
}

export async function fetchBalance(
  exchange: ExchangeInstance,
  currency: string
): Promise<number> {
  try {
    const balances = await exchange.fetchBalance();
    const free = balances["free"] as unknown as Record<string, number | undefined>;
    return free[currency] ?? 0;
  } catch (err) {
    logger.error({ err }, "Failed to fetch balance");
    return 0;
  }
}
