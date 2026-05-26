import React, { useEffect, useState } from "react";
import {
  useGetSystemStatus,
  useGetTrades,
  usePauseSystem,
  useResumeSystem,
  getGetSystemStatusQueryKey,
  getGetTradesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Clock,
  DollarSign,
  Globe,
  PauseCircle,
  PlayCircle,
  PowerOff,
  Server,
  Terminal,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";

function useCooldownTimer(cooldownUntil: string | null | undefined): string {
  const [remaining, setRemaining] = useState<string>("");

  useEffect(() => {
    if (!cooldownUntil) {
      setRemaining("");
      return;
    }
    const target = new Date(cooldownUntil).getTime();
    const tick = () => {
      const diff = Math.max(0, target - Date.now());
      if (diff === 0) {
        setRemaining("00:00");
        return;
      }
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setRemaining(`${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [cooldownUntil]);

  return remaining;
}

export default function Dashboard() {
  const queryClient = useQueryClient();

  const { data: status, isLoading: statusLoading } = useGetSystemStatus({
    query: { refetchInterval: 5000, queryKey: getGetSystemStatusQueryKey() },
  });

  const { data: tradesData, isLoading: tradesLoading } = useGetTrades(
    { limit: 50 },
    { query: { refetchInterval: 5000, queryKey: getGetTradesQueryKey({ limit: 50 }) } }
  );

  const pauseMutation = usePauseSystem();
  const resumeMutation = useResumeSystem();

  const cooldownRemaining = useCooldownTimer(status?.cooldownUntil);

  const handlePause = () => {
    pauseMutation.mutate(undefined, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetSystemStatusQueryKey() });
      },
    });
  };

  const handleResume = () => {
    resumeMutation.mutate(undefined, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetSystemStatusQueryKey() });
      },
    });
  };

  const trades = tradesData?.trades || [];

  if (statusLoading) {
    return (
      <div className="h-full bg-background text-foreground font-mono flex flex-col items-center justify-center gap-3">
        <Activity className="w-10 h-10 text-primary animate-pulse" data-testid="status-loading-icon" />
        <p className="text-primary tracking-widest text-xs" data-testid="status-loading-text">INITIALIZING SYSTEM...</p>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="h-full bg-background text-foreground font-mono flex flex-col items-center justify-center gap-3">
        <AlertTriangle className="w-10 h-10 text-destructive" data-testid="status-offline-icon" />
        <p className="text-destructive tracking-widest text-xs" data-testid="status-offline-text">SYSTEM OFFLINE — API UNREACHABLE</p>
      </div>
    );
  }

  const {
    currentBalance,
    startingCapital,
    pnl,
    pnlPct,
    dailyLoss,
    dailyLossLimit,
    hardStopBalance,
    consecutiveLosses,
    totalTrades,
    winningTrades,
    losingTrades,
    winRate,
    inCooldown,
    cooldownUntil,
    active,
    paused,
    hardStopTriggered,
    exchanges,
    paperTrading,
  } = status;

  const isProfit = pnl >= 0;
  const safeRange = startingCapital - hardStopBalance;
  const currentDiff = Math.max(0, currentBalance - hardStopBalance);
  const balanceProgress = Math.min(100, Math.max(0, (currentDiff / safeRange) * 100));
  const dailyLossProgress = Math.min(100, (dailyLoss / dailyLossLimit) * 100);
  const controlsDisabled = hardStopTriggered || pauseMutation.isPending || resumeMutation.isPending;

  return (
    <div className="h-full bg-background text-foreground font-mono flex flex-col overflow-hidden relative">
      <div className="scanline pointer-events-none" />

      {/* Header */}
      <header className="flex items-center justify-between px-6 py-3 border-b border-border/50 shrink-0 relative z-10">
        <div className="flex items-center gap-3">
          <Terminal className="w-5 h-5 text-primary" />
          <div>
            <h1
              className="text-lg font-bold tracking-widest text-primary drop-shadow-[0_0_8px_rgba(0,240,255,0.4)]"
              data-testid="text-app-title"
            >
              GEOMETRIA
            </h1>
            <p className="text-[10px] text-muted-foreground tracking-wider leading-none mt-0.5">
              ARBITRAGE TERMINAL v1.0.0
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {paperTrading && (
            <Badge
              variant="outline"
              className="rounded-none uppercase tracking-wider px-3 py-1 border-yellow-500/70 text-yellow-400 bg-yellow-500/10 text-[10px]"
              data-testid="badge-paper-mode"
            >
              ◈ PAPER
            </Badge>
          )}

          <div
            className="flex items-center gap-1.5 text-xs bg-card border border-border px-2.5 py-1.5"
            data-testid="status-node-count"
          >
            <Server className="w-3.5 h-3.5 text-primary" />
            <span className="text-muted-foreground">NODES:</span>
            <span className="text-primary font-bold">{exchanges.length}</span>
          </div>

          {hardStopTriggered ? (
            <Badge
              variant="destructive"
              className="animate-pulse rounded-none uppercase tracking-wider px-3 py-1 bg-destructive/20 text-destructive border-destructive"
              data-testid="status-badge-hardstop"
            >
              <PowerOff className="w-3 h-3 mr-1.5" /> Hard Stop
            </Badge>
          ) : inCooldown ? (
            <Badge
              variant="outline"
              className="rounded-none uppercase tracking-wider px-3 py-1 border-chart-3 text-chart-3"
              data-testid="status-badge-cooldown"
            >
              <Clock className="w-3 h-3 mr-1.5" />
              Cooldown {cooldownRemaining ? `— ${cooldownRemaining}` : ""}
            </Badge>
          ) : paused ? (
            <Badge
              variant="outline"
              className="rounded-none uppercase tracking-wider px-3 py-1 border-muted-foreground text-muted-foreground"
              data-testid="status-badge-paused"
            >
              <PauseCircle className="w-3 h-3 mr-1.5" /> Paused
            </Badge>
          ) : active ? (
            <Badge
              variant="outline"
              className="rounded-none uppercase tracking-wider px-3 py-1 border-primary text-primary shadow-[0_0_8px_rgba(0,240,255,0.2)]"
              data-testid="status-badge-active"
            >
              <Zap className="w-3 h-3 mr-1.5" /> Active
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="rounded-none uppercase tracking-wider px-3 py-1 border-muted-foreground text-muted-foreground"
              data-testid="status-badge-offline"
            >
              Offline
            </Badge>
          )}

          {!hardStopTriggered && (
            <Button
              variant="outline"
              size="sm"
              className="rounded-none font-mono tracking-wider border-primary/40 hover:bg-primary/10 hover:text-primary hover:border-primary transition-colors"
              onClick={paused ? handleResume : handlePause}
              disabled={controlsDisabled}
              data-testid={paused ? "button-resume" : "button-pause"}
            >
              {paused ? (
                <><PlayCircle className="w-3.5 h-3.5 mr-1.5" /> Resume</>
              ) : (
                <><PauseCircle className="w-3.5 h-3.5 mr-1.5" /> Pause</>
              )}
            </Button>
          )}
        </div>
      </header>

      {/* Main grid — fills remaining height */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-0 overflow-hidden relative z-10 min-h-0">

        {/* Left column */}
        <aside className="border-r border-border/50 overflow-y-auto flex flex-col gap-0 divide-y divide-border/30 h-full">

          {/* Hard Stop Alert */}
          {hardStopTriggered && (
            <div className="p-4" data-testid="alert-hardstop">
              <Alert variant="destructive" className="rounded-none bg-destructive/10 border-destructive animate-pulse">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle className="font-bold tracking-wider text-xs">HARD STOP TRIGGERED</AlertTitle>
                <AlertDescription className="text-xs mt-1 opacity-90">
                  Balance fell below ${hardStopBalance.toFixed(2)}. System permanently halted.
                </AlertDescription>
              </Alert>
            </div>
          )}

          {/* Cooldown Alert */}
          {inCooldown && !hardStopTriggered && (
            <div className="p-4" data-testid="alert-cooldown">
              <Alert className="rounded-none bg-chart-3/10 border-chart-3 text-chart-3">
                <Clock className="h-4 w-4 !text-chart-3" />
                <AlertTitle className="font-bold tracking-wider text-xs">COOLDOWN ACTIVE</AlertTitle>
                <AlertDescription className="text-xs mt-1 opacity-90">
                  {cooldownRemaining
                    ? `Resuming in ${cooldownRemaining}`
                    : cooldownUntil
                    ? `Resuming at ${format(new Date(cooldownUntil), "HH:mm:ss")}`
                    : "Cooling down…"}
                </AlertDescription>
              </Alert>
            </div>
          )}

          {/* Balance */}
          <div className="p-5">
            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground tracking-widest mb-3">
              <DollarSign className="w-3 h-3 text-primary" />
              NET BALANCE
            </div>
            <div
              className="text-4xl font-bold tracking-tight flex items-baseline mb-1"
              data-testid="text-current-balance"
            >
              <span className="text-primary text-xl mr-0.5">$</span>
              {currentBalance.toFixed(2)}
            </div>
            <div
              className={`text-xs flex items-center gap-1 ${isProfit ? "text-chart-2" : "text-destructive"}`}
              data-testid="text-pnl"
            >
              {isProfit ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
              {pnl >= 0 ? "+" : ""}{pnl.toFixed(4)} ({pnlPct >= 0 ? "+" : ""}{pnlPct.toFixed(2)}%)
            </div>

            <div className="mt-4 space-y-1.5">
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>STOP ${hardStopBalance.toFixed(2)}</span>
                <span>START ${startingCapital.toFixed(2)}</span>
              </div>
              <div
                className="relative h-1.5 bg-muted overflow-hidden"
                data-testid="progress-balance"
              >
                <div
                  className={`absolute top-0 left-0 h-full transition-all duration-700 ${
                    balanceProgress < 20
                      ? "bg-destructive shadow-[0_0_6px_rgba(255,80,0,0.6)]"
                      : balanceProgress < 50
                      ? "bg-chart-3"
                      : "bg-primary shadow-[0_0_6px_rgba(0,240,255,0.4)]"
                  }`}
                  style={{ width: `${balanceProgress}%` }}
                />
              </div>
            </div>
          </div>

          {/* Stats grid */}
          <div className="p-5" data-testid="section-metrics">
            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground tracking-widest mb-3">
              <Activity className="w-3 h-3 text-primary" />
              METRICS
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div>
                <div className="text-[10px] text-muted-foreground mb-1">WIN RATE</div>
                <div className="text-2xl font-bold" data-testid="text-win-rate">{winRate.toFixed(1)}%</div>
              </div>
              <div>
                <div className="text-[10px] text-muted-foreground mb-1">TOTAL TRADES</div>
                <div className="text-2xl font-bold" data-testid="text-total-trades">{totalTrades}</div>
              </div>
              <div>
                <div className="text-[10px] text-muted-foreground mb-1">WINS / LOSSES</div>
                <div className="text-sm mt-0.5" data-testid="text-wins-losses">
                  <span className="text-chart-2 font-bold">{winningTrades}</span>
                  <span className="text-muted-foreground mx-1">/</span>
                  <span className="text-destructive font-bold">{losingTrades}</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-muted-foreground mb-1">CONSEC. LOSS</div>
                <div
                  className={`text-2xl font-bold ${consecutiveLosses >= 3 ? "text-destructive animate-pulse" : ""}`}
                  data-testid="text-consecutive-losses"
                >
                  {consecutiveLosses}
                </div>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-border/30 space-y-1.5">
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>DAILY LOSS LIMIT</span>
                <span
                  className={dailyLoss >= dailyLossLimit * 0.8 ? "text-destructive" : ""}
                  data-testid="text-daily-loss"
                >
                  ${dailyLoss.toFixed(2)} / ${dailyLossLimit.toFixed(2)}
                </span>
              </div>
              <Progress
                value={dailyLossProgress}
                className="h-1"
                indicatorClassName={dailyLoss >= dailyLossLimit * 0.8 ? "bg-destructive" : "bg-primary"}
                data-testid="progress-daily-loss"
              />
            </div>
          </div>

          {/* Exchanges */}
          <div className="p-5 flex-1" data-testid="section-exchanges">
            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground tracking-widest mb-3">
              <Globe className="w-3 h-3 text-primary" />
              CONNECTED NODES
            </div>
            {exchanges.length === 0 ? (
              <p className="text-[11px] text-muted-foreground/60 tracking-wide">
                No exchanges online — add API keys to env vars to activate live trading.
              </p>
            ) : (
              <div className="space-y-1.5">
                {exchanges.map((ex) => (
                  <div
                    key={ex}
                    className="flex items-center gap-2 text-xs"
                    data-testid={`status-exchange-${ex}`}
                  >
                    <div className="w-1.5 h-1.5 rounded-full bg-primary shadow-[0_0_4px_rgba(0,240,255,0.8)]" />
                    <span className="uppercase tracking-wider text-foreground/80">{ex}</span>
                    <span className="ml-auto text-primary/60 text-[10px]">ONLINE</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Right column: execution log */}
        <section className="flex flex-col overflow-hidden h-full">
          <div className="flex items-center justify-between px-5 py-3 border-b border-border/30 shrink-0">
            <div className="flex items-center gap-2 text-[10px] text-muted-foreground tracking-widest">
              <Terminal className="w-3.5 h-3.5 text-primary" />
              EXECUTION LOG
            </div>
            <div className="flex items-center gap-1.5 text-[10px]">
              <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              <span className="text-primary/70 tracking-wider">LIVE</span>
            </div>
          </div>

          <div className="flex-1 overflow-auto relative" data-testid="section-trades">
            {tradesLoading ? (
              <div className="p-5 space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Skeleton key={i} className="h-10 w-full rounded-none bg-muted/40" />
                ))}
              </div>
            ) : trades.length === 0 ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground gap-3">
                <Activity className="w-8 h-8 opacity-30" />
                <p className="text-xs tracking-widest uppercase" data-testid="text-empty-trades">
                  System warming up...
                </p>
                <p className="text-[11px] opacity-40">
                  Scanning {exchanges.length} {exchanges.length === 1 ? "node" : "nodes"} for arb opportunities
                </p>
              </div>
            ) : (
              <table className="w-full text-xs" data-testid="table-trades">
                <thead className="sticky top-0 bg-background/95 backdrop-blur-sm border-b border-border/30">
                  <tr className="text-[10px] text-muted-foreground tracking-widest">
                    <th className="px-5 py-2.5 font-normal text-left">TIME</th>
                    <th className="px-5 py-2.5 font-normal text-left">PAIR</th>
                    <th className="px-5 py-2.5 font-normal text-left">ROUTE</th>
                    <th className="px-5 py-2.5 font-normal text-right">SIZE</th>
                    <th className="px-5 py-2.5 font-normal text-right">NET P&L</th>
                    <th className="px-5 py-2.5 font-normal text-right">STATUS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/20">
                  {trades.map((trade, index) => (
                    <tr
                      key={trade.id}
                      className="hover:bg-primary/5 transition-colors"
                      data-testid={`row-trade-${index}`}
                    >
                      <td className="px-5 py-3 text-muted-foreground whitespace-nowrap font-mono">
                        {format(new Date(trade.timestamp), "HH:mm:ss.SSS")}
                      </td>
                      <td className="px-5 py-3 font-bold whitespace-nowrap tracking-wider">
                        {trade.pair}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1 text-muted-foreground uppercase tracking-wider">
                          <span>{trade.buyExchange}</span>
                          <ArrowRight className="w-3 h-3 text-primary/40" />
                          <span>{trade.sellExchange}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap text-muted-foreground">
                        ${trade.size.toFixed(2)}
                      </td>
                      <td
                        className={`px-5 py-3 text-right whitespace-nowrap font-bold tabular-nums ${
                          trade.netPnl > 0
                            ? "text-chart-2"
                            : trade.netPnl < 0
                            ? "text-destructive"
                            : "text-muted-foreground"
                        }`}
                        data-testid={`text-pnl-${index}`}
                      >
                        {trade.netPnl > 0 ? "+" : ""}{trade.netPnl.toFixed(4)}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {trade.paper && (
                            <span className="text-[9px] text-yellow-400/70 tracking-wider font-mono">
                              PAPER
                            </span>
                          )}
                          {trade.status === "executed" ? (
                            <Badge
                              variant="outline"
                              className="rounded-none border-chart-2 text-chart-2 text-[9px] px-1.5 py-0"
                              data-testid={`badge-status-${index}`}
                            >
                              EXEC
                            </Badge>
                          ) : trade.status === "failed" ? (
                            <Badge
                              variant="outline"
                              className="rounded-none border-destructive text-destructive text-[9px] px-1.5 py-0"
                              data-testid={`badge-status-${index}`}
                            >
                              FAIL
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="rounded-none border-chart-3 text-chart-3 text-[9px] px-1.5 py-0 animate-pulse"
                              data-testid={`badge-status-${index}`}
                            >
                              PEND
                            </Badge>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
