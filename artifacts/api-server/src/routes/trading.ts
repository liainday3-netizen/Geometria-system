import { type Request, type Response, Router, type IRouter } from "express";
import { stateManager } from "../bot/state-manager";
import { CONFIG } from "../bot/config";
import {
  GetSystemStatusResponse,
  GetTradesResponse,
  PauseSystemResponse,
  ResumeSystemResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

function requireControlKey(req: Request, res: Response, next: () => void): void {
  const configuredKey = process.env["GEOMETRIA_CONTROL_KEY"];
  if (!configuredKey) {
    next();
    return;
  }
  const authHeader = req.headers["authorization"] ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (token !== configuredKey) {
    res.status(401).json({ error: "Unauthorized — invalid or missing GEOMETRIA_CONTROL_KEY" });
    return;
  }
  next();
}

router.get("/system-status", (_req, res) => {
  const state = stateManager.getState();
  const winRate =
    state.totalTrades > 0
      ? (state.winningTrades / state.totalTrades) * 100
      : 0;
  const pnl = state.currentBalance - state.startingCapital;

  const data = GetSystemStatusResponse.parse({
    currentBalance: state.currentBalance,
    startingCapital: state.startingCapital,
    pnl: parseFloat(pnl.toFixed(8)),
    pnlPct: parseFloat(((pnl / state.startingCapital) * 100).toFixed(2)),
    dailyLoss: state.dailyLoss,
    consecutiveLosses: state.consecutiveLosses,
    totalTrades: state.totalTrades,
    winningTrades: state.winningTrades,
    losingTrades: state.losingTrades,
    winRate: parseFloat(winRate.toFixed(1)),
    lastTradeTime: state.lastTradeTime,
    inCooldown: state.inCooldown,
    cooldownUntil: state.cooldownUntil,
    active: state.active,
    paused: state.paused,
    hardStopTriggered: state.hardStopTriggered,
    exchanges: state.exchanges,
    dailyLossLimit: CONFIG.DAILY_LOSS_LIMIT,
    hardStopBalance: CONFIG.HARD_STOP_BALANCE,
    paperTrading: state.paperTrading,
    navPerShare: state.navPerShare,
    totalShares: state.totalShares,
    aum: state.aum,
    tokenName: CONFIG.FUND.TOKEN_NAME,
    tokenSymbol: CONFIG.FUND.TOKEN_SYMBOL,
    tradesByStrategy: {
      cross_exchange: state.tradesByStrategy?.cross_exchange ?? 0,
      triangular: state.tradesByStrategy?.triangular ?? 0,
      stat_arb: state.tradesByStrategy?.stat_arb ?? 0,
    },
  });

  res.json(data);
});

router.get("/trades", (req, res) => {
  const limit = parseInt(String(req.query["limit"] ?? "50"), 10);
  const trades = stateManager.getTrades(Math.min(limit, 200));

  const data = GetTradesResponse.parse({
    trades,
    total: trades.length,
  });

  res.json(data);
});

router.post("/system/pause", requireControlKey, (_req, res) => {
  stateManager.setPaused(true);
  const data = PauseSystemResponse.parse({
    success: true,
    message: "System paused",
  });
  res.json(data);
});

router.post("/system/resume", requireControlKey, (_req, res) => {
  const state = stateManager.getState();
  if (state.hardStopTriggered) {
    const data = ResumeSystemResponse.parse({
      success: false,
      message: "Cannot resume — hard stop has been triggered",
    });
    res.status(400).json(data);
    return;
  }

  stateManager.setPaused(false);
  const data = ResumeSystemResponse.parse({
    success: true,
    message: "System resumed",
  });
  res.json(data);
});

export default router;
