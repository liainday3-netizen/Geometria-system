import fs from "fs";
import path from "path";
import { logger } from "../lib/logger";
import { CONFIG } from "./config";
import type { SystemState, Trade, TradeStrategy } from "./types";

const STATE_FILE = path.join(CONFIG.DATA_DIR, "system_state.json");
const TRADES_FILE = path.join(CONFIG.DATA_DIR, "trade_history.jsonl");

function ensureDataDir(): void {
  fs.mkdirSync(CONFIG.DATA_DIR, { recursive: true });
}

const DEFAULT_STATE: SystemState = {
  currentBalance: CONFIG.STARTING_CAPITAL,
  startingCapital: CONFIG.STARTING_CAPITAL,
  dailyLoss: 0,
  consecutiveLosses: 0,
  totalTrades: 0,
  winningTrades: 0,
  losingTrades: 0,
  lastTradeTime: null,
  inCooldown: false,
  cooldownUntil: null,
  active: true,
  paused: false,
  dailyResetDate: new Date().toISOString().split("T")[0] ?? "",
  exchanges: [],
  hardStopTriggered: false,
  paperTrading: CONFIG.PAPER_TRADING,
  navPerShare: CONFIG.FUND.INITIAL_NAV_PER_SHARE,
  totalShares: CONFIG.FUND.TOTAL_SHARES,
  aum: CONFIG.STARTING_CAPITAL,
  tradesByStrategy: { cross_exchange: 0, triangular: 0, stat_arb: 0 },
};

class StateManager {
  private state: SystemState = { ...DEFAULT_STATE };
  private trades: Trade[] = [];

  constructor() {
    ensureDataDir();
    this.load();
  }

  getState(): Readonly<SystemState> {
    return this.state;
  }

  getTrades(limit = 50): Trade[] {
    return this.trades.slice(-limit).reverse();
  }

  setState(partial: Partial<SystemState>): void {
    this.state = { ...this.state, ...partial };
    this.persist();
  }

  setPaused(paused: boolean): void {
    this.state.paused = paused;
    logger.info({ paused }, paused ? "System paused by user" : "System resumed by user");
    this.persist();
  }

  recordTrade(trade: Trade): void {
    this.state.totalTrades += 1;
    this.state.lastTradeTime = new Date().toISOString();

    // Track per-strategy counts
    const strat = trade.strategy as TradeStrategy;
    this.state.tradesByStrategy = {
      ...this.state.tradesByStrategy,
      [strat]: (this.state.tradesByStrategy[strat] ?? 0) + 1,
    };

    if (trade.netPnl > 0) {
      this.state.winningTrades += 1;
      this.state.consecutiveLosses = 0;
      this.state.currentBalance = parseFloat(
        (this.state.currentBalance + trade.netPnl).toFixed(8)
      );
      logger.info({ netPnl: trade.netPnl, balance: this.state.currentBalance, strategy: strat }, "Trade WIN");
    } else {
      this.state.losingTrades += 1;
      this.state.consecutiveLosses += 1;
      const loss = Math.abs(trade.netPnl);
      this.state.dailyLoss = parseFloat((this.state.dailyLoss + loss).toFixed(8));
      this.state.currentBalance = parseFloat(
        (this.state.currentBalance - loss).toFixed(8)
      );
      logger.info({ netPnl: trade.netPnl, balance: this.state.currentBalance, strategy: strat }, "Trade LOSS");

      if (this.state.consecutiveLosses >= CONFIG.MAX_CONSECUTIVE_LOSSES) {
        const cooldownUntil = new Date(
          Date.now() + CONFIG.COOLDOWN_MINUTES * 60 * 1000
        ).toISOString();
        this.state.inCooldown = true;
        this.state.cooldownUntil = cooldownUntil;
        logger.warn({ cooldownUntil }, "Cooldown triggered");
      }
    }

    this.updateNav();
    this.trades.push(trade);
    this.persistTrade(trade);
    this.persist();
  }

  private updateNav(): void {
    this.state.aum = this.state.currentBalance;
    this.state.navPerShare = parseFloat(
      (this.state.aum / this.state.totalShares).toFixed(6)
    );
  }

  checkDailyReset(): void {
    const today = new Date().toISOString().split("T")[0] ?? "";
    if (today !== this.state.dailyResetDate) {
      this.state.dailyLoss = 0;
      this.state.dailyResetDate = today;
      logger.info("Daily counters reset");
      this.persist();
    }
  }

  checkCooldown(): boolean {
    if (this.state.inCooldown && this.state.cooldownUntil) {
      if (new Date() >= new Date(this.state.cooldownUntil)) {
        this.state.inCooldown = false;
        this.state.cooldownUntil = null;
        this.state.consecutiveLosses = 0;
        logger.info("Cooldown ended");
        this.persist();
        return false;
      }
      return true;
    }
    return false;
  }

  triggerHardStop(): void {
    this.state.active = false;
    this.state.hardStopTriggered = true;
    logger.error({ balance: this.state.currentBalance }, "HARD STOP TRIGGERED");
    this.persist();
  }

  private load(): void {
    try {
      const raw = fs.readFileSync(STATE_FILE, "utf8");
      const saved = JSON.parse(raw) as Partial<SystemState>;
      this.state = {
        ...DEFAULT_STATE,
        ...saved,
        paperTrading: CONFIG.PAPER_TRADING,
        totalShares: saved.totalShares ?? CONFIG.FUND.TOTAL_SHARES,
        tradesByStrategy: {
          cross_exchange: 0,
          triangular: 0,
          stat_arb: 0,
          ...saved.tradesByStrategy,
        },
      };
      this.updateNav();
      logger.info({
        balance: this.state.currentBalance,
        nav: this.state.navPerShare,
        paper: this.state.paperTrading,
      }, "Loaded existing state");
    } catch {
      logger.info("Starting fresh — no saved state found");
      this.updateNav();
    }

    try {
      const raw = fs.readFileSync(TRADES_FILE, "utf8");
      this.trades = raw.trim().split("\n").filter(Boolean)
        .map((line) => JSON.parse(line) as Trade);
    } catch {
      this.trades = [];
    }
  }

  private persist(): void {
    try {
      fs.writeFileSync(STATE_FILE, JSON.stringify(this.state, null, 2));
    } catch (err) {
      logger.error({ err }, "Failed to persist state");
    }
  }

  private persistTrade(trade: Trade): void {
    try {
      fs.appendFileSync(TRADES_FILE, JSON.stringify(trade) + "\n");
    } catch (err) {
      logger.error({ err }, "Failed to persist trade");
    }
  }
}

export const stateManager = new StateManager();
