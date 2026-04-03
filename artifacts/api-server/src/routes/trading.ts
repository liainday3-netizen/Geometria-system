import { Router, type IRouter } from "express";
import { stateManager } from "../bot/state-manager";
import {
  GetSystemStatusResponse,
  GetTradesResponse,
  PauseSystemResponse,
  ResumeSystemResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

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
    dailyLossLimit: 3.0,
    hardStopBalance: 12.5,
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

router.post("/system/pause", (_req, res) => {
  stateManager.setPaused(true);
  const data = PauseSystemResponse.parse({
    success: true,
    message: "System paused",
  });
  res.json(data);
});

router.post("/system/resume", (_req, res) => {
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
