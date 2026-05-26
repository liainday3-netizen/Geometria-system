import ccxt, { type Exchange } from "ccxt";
import { logger } from "../lib/logger";
import { CONFIG, EXCHANGE_CREDENTIALS } from "./config";

export type ExchangeInstance = Exchange;

let _exchanges: Record<string, ExchangeInstance> = {};

const PAPER_EXCHANGES = ["binance", "bybit", "kucoin", "okx"];

export function initExchanges(): Record<string, ExchangeInstance> {
  _exchanges = {};

  if (CONFIG.PAPER_TRADING) {
    for (const name of PAPER_EXCHANGES) {
      try {
        const ExchangeClass = (ccxt as unknown as Record<string, new (config: object) => ExchangeInstance>)[name];
        if (!ExchangeClass) continue;
        _exchanges[name] = new ExchangeClass({ enableRateLimit: true, options: { defaultType: "spot" } });
        logger.info({ exchange: name }, "Paper exchange initialized (public price feed)");
      } catch (err) {
        logger.warn({ exchange: name, err }, "Failed to init paper exchange");
      }
    }
    logger.info({ count: Object.keys(_exchanges).length }, "Paper trading mode — all exchanges connected for price feeds");
    return _exchanges;
  }

  for (const [name, creds] of Object.entries(EXCHANGE_CREDENTIALS)) {
    if (!creds.apiKey || !creds.secret) {
      logger.info({ exchange: name }, "Skipping exchange — no API keys configured");
      continue;
    }

    try {
      const ExchangeClass = (ccxt as unknown as Record<string, new (config: object) => ExchangeInstance>)[name];
      if (!ExchangeClass) {
        logger.warn({ exchange: name }, "Exchange not found in ccxt");
        continue;
      }

      const config: Record<string, unknown> = {
        apiKey: creds.apiKey,
        secret: creds.secret,
        enableRateLimit: true,
        options: { defaultType: "spot" },
      };

      if (creds.password) config["password"] = creds.password;

      _exchanges[name] = new ExchangeClass(config);
      logger.info({ exchange: name }, "Live exchange initialized");
    } catch (err) {
      logger.error({ exchange: name, err }, "Failed to initialize exchange");
    }
  }

  const count = Object.keys(_exchanges).length;
  if (count === 0) {
    logger.warn("No exchanges configured — set GEOMETRIA_PAPER=false and add API keys for live trading.");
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
