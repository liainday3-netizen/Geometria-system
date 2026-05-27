import { logger } from "../lib/logger";
import { CONFIG } from "./config";
import { initExchanges, getExchanges } from "./exchanges";
import { fetchPrices, scanAll } from "./scanner";
import { executeArbitrage } from "./executor";
import { stateManager } from "./state-manager";

let _running = false;
let _loopTimer: ReturnType<typeof setTimeout> | null = null;

async function tradingLoop(): Promise<void> {
  if (!_running) return;

  try {
    const state = stateManager.getState();

    if (state.paused) { scheduleNext(); return; }
    if (!state.active) { logger.warn("System halted"); _running = false; return; }

    stateManager.checkDailyReset();

    if (state.currentBalance <= CONFIG.HARD_STOP_BALANCE) {
      stateManager.triggerHardStop();
      _running = false;
      return;
    }

    if (stateManager.checkCooldown()) { scheduleNext(); return; }

    if (state.dailyLoss >= CONFIG.DAILY_LOSS_LIMIT) {
      logger.warn({ dailyLoss: state.dailyLoss }, "Daily loss limit — no trades today");
      scheduleNext();
      return;
    }

    const exchanges = getExchanges();
    if (Object.keys(exchanges).length < 2) { scheduleNext(); return; }

    const prices = await fetchPrices();
    const { opportunities, engineResults } = scanAll(prices);

    if (opportunities.length > 0) {
      const best = opportunities[0]!;
      logger.info({
        pair: best.pair,
        strategy: best.strategy,
        label: best.label,
        netProfitPct: best.netProfitPct.toFixed(3),
        engines: engineResults,
      }, "Best opportunity selected");
      await executeArbitrage(best);
    }
  } catch (err) {
    logger.error({ err }, "Error in trading loop");
  }

  scheduleNext();
}

function scheduleNext(): void {
  if (!_running) return;
  _loopTimer = setTimeout(() => { void tradingLoop(); }, CONFIG.SCAN_INTERVAL_SECONDS * 1000);
}

export function startBot(): void {
  if (_running) { logger.warn("Bot already running"); return; }

  logger.info("Starting GEOMETRIA hybrid trading bot");
  const exchanges = initExchanges();
  const exchangeNames = Object.keys(exchanges);
  stateManager.setState({ exchanges: exchangeNames });
  _running = true;
  void tradingLoop();

  logger.info({
    exchanges: exchangeNames,
    scanInterval: CONFIG.SCAN_INTERVAL_SECONDS,
    engines: ["cross_exchange", "triangular", "stat_arb"],
  }, "GEOMETRIA hybrid bot started");
}

export function stopBot(): void {
  _running = false;
  if (_loopTimer) { clearTimeout(_loopTimer); _loopTimer = null; }
  logger.info("GEOMETRIA bot stopped");
}
