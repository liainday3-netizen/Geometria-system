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
  Coins,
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
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";

function useCooldownTimer(cooldownUntil: string | null | undefined): string {
  const [remaining, setRemaining] = useState<string>("");
  useEffect(() => {
    if (!cooldownUntil) { setRemaining(""); return; }
    const target = new Date(cooldownUntil).getTime();
    const tick = () => {
      const diff = Math.max(0, target - Date.now());
      if (diff === 0) { setRemaining("00:00"); return; }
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

function Stat({ label, value, sub, highlight }: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <div className={`p-3 border border-border/30 bg-card/40 ${highlight ? "border-primary/40" : ""}`}>
      <div className="text-[9px] text-muted-foreground tracking-widest mb-1">{label}</div>
      <div className="text-lg font-bold tabular-nums leading-tight">{value}</div>
      {sub && <div className="text-[10px] text-muted-foreground mt-0.5">{sub}</div>}
    </div>
  );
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

  const handlePause = () => pauseMutation.mutate(undefined, {
    onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetSystemStatusQueryKey() }),
  });
  const handleResume = () => resumeMutation.mutate(undefined, {
    onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetSystemStatusQueryKey() }),
  });

  const trades = tradesData?.trades || [];

  if (statusLoading) {
    return (
      <div className="h-full bg-background text-foreground font-mono flex flex-col items-center justify-center gap-3">
        <Activity className="w-10 h-10 text-primary animate-pulse" />
        <p className="text-primary tracking-widest text-xs">INITIALIZING SYSTEM...</p>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="h-full bg-background text-foreground font-mono flex flex-col items-center justify-center gap-3">
        <AlertTriangle className="w-10 h-10 text-destructive" />
        <p className="text-destructive tracking-widest text-xs">SYSTEM OFFLINE — API UNREACHABLE</p>
      </div>
    );
  }

  const {
    currentBalance, startingCapital, pnl, pnlPct,
    dailyLoss, dailyLossLimit, hardStopBalance,
    consecutiveLosses, totalTrades, winningTrades, losingTrades, winRate,
    inCooldown, cooldownUntil, active, paused, hardStopTriggered,
    exchanges, paperTrading,
    navPerShare, totalShares, aum,
    tokenName, tokenSymbol,
    tradesByStrategy,
  } = status;

  const isProfit = pnl >= 0;
  const initialNav = 1.00;
  const navReturn = ((navPerShare - initialNav) / initialNav) * 100;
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
            <h1 className="text-lg font-bold tracking-widest text-primary drop-shadow-[0_0_8px_rgba(0,240,255,0.4)]">
              {tokenName}
            </h1>
            <p className="text-[10px] text-muted-foreground tracking-wider leading-none mt-0.5">
              FUND TOKEN TERMINAL v2.0 · ${tokenSymbol}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {paperTrading ? (
            <Badge variant="outline" className="rounded-none uppercase tracking-wider px-3 py-1 border-yellow-500/70 text-yellow-400 bg-yellow-500/10 text-[10px]">
              ◈ PAPER
            </Badge>
          ) : (
            <Badge variant="outline" className="rounded-none uppercase tracking-wider px-3 py-1 border-green-500/70 text-green-400 bg-green-500/10 text-[10px] shadow-[0_0_8px_rgba(34,197,94,0.2)]">
              ◈ LIVE
            </Badge>
          )}
          <div className="flex items-center gap-1.5 text-xs bg-card border border-border px-2.5 py-1.5">
            <Server className="w-3.5 h-3.5 text-primary" />
            <span className="text-muted-foreground">NODES:</span>
            <span className="text-primary font-bold">{exchanges.length}</span>
          </div>
          {hardStopTriggered ? (
            <Badge variant="destructive" className="animate-pulse rounded-none uppercase tracking-wider px-3 py-1 bg-destructive/20 text-destructive border-destructive">
              <PowerOff className="w-3 h-3 mr-1.5" /> Hard Stop
            </Badge>
          ) : inCooldown ? (
            <Badge variant="outline" className="rounded-none uppercase tracking-wider px-3 py-1 border-chart-3 text-chart-3">
              <Clock className="w-3 h-3 mr-1.5" /> Cooldown {cooldownRemaining ? `— ${cooldownRemaining}` : ""}
            </Badge>
          ) : paused ? (
            <Badge variant="outline" className="rounded-none uppercase tracking-wider px-3 py-1 border-muted-foreground text-muted-foreground">
              <PauseCircle className="w-3 h-3 mr-1.5" /> Paused
            </Badge>
          ) : active ? (
            <Badge variant="outline" className="rounded-none uppercase tracking-wider px-3 py-1 border-primary text-primary shadow-[0_0_8px_rgba(0,240,255,0.2)]">
              <Zap className="w-3 h-3 mr-1.5" /> Active
            </Badge>
          ) : (
            <Badge variant="outline" className="rounded-none uppercase tracking-wider px-3 py-1 border-muted-foreground text-muted-foreground">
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
            >
              {paused ? <><PlayCircle className="w-3.5 h-3.5 mr-1.5" /> Resume</> : <><PauseCircle className="w-3.5 h-3.5 mr-1.5" /> Pause</>}
            </Button>
          )}
        </div>
      </header>

      {/* Main grid */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-0 overflow-hidden relative z-10 min-h-0">

        {/* Left column */}
        <aside className="border-r border-border/50 overflow-y-auto flex flex-col gap-0 divide-y divide-border/30 h-full">

          {hardStopTriggered && (
            <div className="p-4">
              <Alert variant="destructive" className="rounded-none bg-destructive/10 border-destructive animate-pulse">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle className="font-bold tracking-wider text-xs">HARD STOP TRIGGERED</AlertTitle>
                <AlertDescription className="text-xs mt-1 opacity-90">
                  Balance fell below ${hardStopBalance.toFixed(2)}. System permanently halted.
                </AlertDescription>
              </Alert>
            </div>
          )}

          {inCooldown && !hardStopTriggered && (
            <div className="p-4">
              <Alert className="rounded-none bg-chart-3/10 border-chart-3 text-chart-3">
                <Clock className="h-4 w-4 !text-chart-3" />
                <AlertTitle className="font-bold tracking-wider text-xs">COOLDOWN ACTIVE</AlertTitle>
                <AlertDescription className="text-xs mt-1 opacity-90">
                  {cooldownRemaining ? `Resuming in ${cooldownRemaining}` : cooldownUntil ? `Resuming at ${format(new Date(cooldownUntil), "HH:mm:ss")}` : "Cooling down…"}
                </AlertDescription>
              </Alert>
            </div>
          )}

          {/* Fund Token Panel */}
          <div className="p-5">
            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground tracking-widest mb-3">
              <Coins className="w-3 h-3 text-primary" />
              ${tokenSymbol} FUND TOKEN
            </div>

            {/* NAV per share — hero */}
            <div className="mb-4">
              <div className="text-[9px] text-muted-foreground tracking-widest mb-1">NAV PER SHARE</div>
              <div className="text-4xl font-bold tracking-tight flex items-baseline">
                <span className="text-primary text-xl mr-0.5">$</span>
                <span data-testid="text-nav-per-share">{navPerShare.toFixed(4)}</span>
              </div>
              <div className={`text-xs flex items-center gap-1 mt-1 ${navReturn >= 0 ? "text-chart-2" : "text-destructive"}`}>
                {navReturn >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                {navReturn >= 0 ? "+" : ""}{navReturn.toFixed(3)}% since inception
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Stat
                label="AUM"
                value={`$${aum.toFixed(2)}`}
                sub="assets under mgmt"
                highlight
              />
              <Stat
                label="SHARES"
                value={totalShares.toFixed(2)}
                sub={`${tokenSymbol} outstanding`}
              />
              <Stat
                label="INCEPTION NAV"
                value="$1.0000"
                sub="genesis price"
              />
              <Stat
                label="NET RETURN"
                value={
                  <span className={pnl >= 0 ? "text-chart-2" : "text-destructive"}>
                    {pnl >= 0 ? "+" : ""}{pnlPct.toFixed(2)}%
                  </span>
                }
                sub={`${pnl >= 0 ? "+" : ""}$${pnl.toFixed(4)}`}
              />
            </div>
          </div>

          {/* Balance / Risk */}
          <div className="p-5">
            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground tracking-widest mb-3">
              <DollarSign className="w-3 h-3 text-primary" />
              FUND BALANCE
            </div>
            <div className="text-3xl font-bold tracking-tight flex items-baseline mb-1" data-testid="text-current-balance">
              <span className="text-primary text-lg mr-0.5">$</span>
              {currentBalance.toFixed(4)}
            </div>
            <div className={`text-xs flex items-center gap-1 ${isProfit ? "text-chart-2" : "text-destructive"}`} data-testid="text-pnl">
              {isProfit ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
              {pnl >= 0 ? "+" : ""}{pnl.toFixed(4)} ({pnlPct >= 0 ? "+" : ""}{pnlPct.toFixed(2)}%)
            </div>

            <div className="mt-4 space-y-1.5">
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>STOP ${hardStopBalance.toFixed(2)}</span>
                <span>START ${startingCapital.toFixed(2)}</span>
              </div>
              <div className="relative h-1.5 bg-muted overflow-hidden">
                <div
                  className={`absolute top-0 left-0 h-full transition-all duration-700 ${
                    balanceProgress < 20 ? "bg-destructive shadow-[0_0_6px_rgba(255,80,0,0.6)]"
                    : balanceProgress < 50 ? "bg-chart-3"
                    : "bg-primary shadow-[0_0_6px_rgba(0,240,255,0.4)]"
                  }`}
                  style={{ width: `${balanceProgress}%` }}
                />
              </div>
            </div>
          </div>

          {/* Metrics */}
          <div className="p-5">
            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground tracking-widest mb-3">
              <Activity className="w-3 h-3 text-primary" />
              TRADE METRICS
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Stat label="WIN RATE" value={`${winRate.toFixed(1)}%`} />
              <Stat label="TOTAL TRADES" value={totalTrades} />
              <Stat
                label="WINS / LOSSES"
                value={
                  <span>
                    <span className="text-chart-2">{winningTrades}</span>
                    <span className="text-muted-foreground text-sm mx-1">/</span>
                    <span className="text-destructive">{losingTrades}</span>
                  </span>
                }
              />
              <Stat
                label="CONSEC. LOSS"
                value={
                  <span className={consecutiveLosses >= 3 ? "text-destructive animate-pulse" : ""}>
                    {consecutiveLosses}
                  </span>
                }
              />
            </div>

            <div className="mt-3 pt-3 border-t border-border/30 space-y-1.5">
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>DAILY LOSS LIMIT</span>
                <span className={dailyLoss >= dailyLossLimit * 0.8 ? "text-destructive" : ""}>
                  ${dailyLoss.toFixed(2)} / ${dailyLossLimit.toFixed(2)}
                </span>
              </div>
              <Progress
                value={dailyLossProgress}
                className="h-1"
                indicatorClassName={dailyLoss >= dailyLossLimit * 0.8 ? "bg-destructive" : "bg-primary"}
              />
            </div>
          </div>

          {/* Connected Nodes */}
          <div className="p-5 flex-1">
            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground tracking-widest mb-3">
              <Globe className="w-3 h-3 text-primary" />
              CONNECTED NODES
            </div>
            {exchanges.length === 0 ? (
              <p className="text-[11px] text-muted-foreground/60 tracking-wide">
                No exchanges online.
              </p>
            ) : (
              <div className="space-y-1.5">
                {exchanges.map((ex) => (
                  <div key={ex} className="flex items-center gap-2 text-xs">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary shadow-[0_0_4px_rgba(0,240,255,0.8)]" />
                    <span className="uppercase tracking-wider text-foreground/80">{ex}</span>
                    <span className="ml-auto text-primary/60 text-[10px]">ONLINE</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Right: Execution Log */}
        <section className="flex flex-col overflow-hidden h-full">
          <div className="flex items-center justify-between px-5 py-3 border-b border-border/30 shrink-0">
            <div className="flex items-center gap-2 text-[10px] text-muted-foreground tracking-widest">
              <Terminal className="w-3.5 h-3.5 text-primary" />
              EXECUTION LOG
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-muted-foreground tracking-widest">ENGINES:</span>
              <Badge variant="outline" className="rounded-none border-cyan-400/60 text-cyan-400 text-[9px] px-2 py-0 tracking-widest">
                CROSS ×{tradesByStrategy?.cross_exchange ?? 0}
              </Badge>
              <Badge variant="outline" className="rounded-none border-violet-400/60 text-violet-400 text-[9px] px-2 py-0 tracking-widest">
                TRI ×{tradesByStrategy?.triangular ?? 0}
              </Badge>
              <Badge variant="outline" className="rounded-none border-amber-400/60 text-amber-400 text-[9px] px-2 py-0 tracking-widest">
                STAT ×{tradesByStrategy?.stat_arb ?? 0}
              </Badge>
              <div className="flex items-center gap-1.5 text-[10px] ml-1">
                <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                <span className="text-primary/70 tracking-wider">HYBRID</span>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-auto relative">
            {tradesLoading ? (
              <div className="p-5 space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Skeleton key={i} className="h-10 w-full rounded-none bg-muted/40" />
                ))}
              </div>
            ) : trades.length === 0 ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground gap-3">
                <Activity className="w-8 h-8 opacity-30" />
                <p className="text-xs tracking-widest uppercase">
                  Scanning for opportunities...
                </p>
                <p className="text-[11px] opacity-40">
                  {exchanges.length} nodes · {paperTrading ? "PAPER" : "LIVE"} · altcoin pairs active
                </p>
              </div>
            ) : (
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-background/95 backdrop-blur-sm border-b border-border/30">
                  <tr className="text-[10px] text-muted-foreground tracking-widest">
                    <th className="px-4 py-2.5 font-normal text-left">TIME</th>
                    <th className="px-4 py-2.5 font-normal text-left">PAIR</th>
                    <th className="px-4 py-2.5 font-normal text-left">ROUTE</th>
                    <th className="px-4 py-2.5 font-normal text-left">ENGINE</th>
                    <th className="px-4 py-2.5 font-normal text-right">SIZE</th>
                    <th className="px-4 py-2.5 font-normal text-right">NET P&L</th>
                    <th className="px-4 py-2.5 font-normal text-right">NAV Δ</th>
                    <th className="px-4 py-2.5 font-normal text-right">STATUS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/20">
                  {trades.map((trade, index) => {
                    const navDelta = trade.netPnl / totalShares;
                    return (
                      <tr
                        key={trade.id}
                        className="hover:bg-primary/5 transition-colors"
                        data-testid={`row-trade-${index}`}
                      >
                        <td className="px-4 py-3 text-muted-foreground whitespace-nowrap font-mono text-[11px]">
                          {format(new Date(trade.timestamp), "HH:mm:ss")}
                        </td>
                        <td className="px-4 py-3 font-bold whitespace-nowrap tracking-wider">
                          {trade.pair}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-1 text-muted-foreground uppercase tracking-wider text-[11px]">
                            <span>{trade.buyExchange}</span>
                            <ArrowRight className="w-3 h-3 text-primary/40" />
                            <span>{trade.sellExchange}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {trade.strategy === "triangular" ? (
                            <span className="text-[9px] tracking-widest font-mono text-violet-400 border border-violet-400/40 px-1.5 py-0.5">TRI</span>
                          ) : trade.strategy === "stat_arb" ? (
                            <span className="text-[9px] tracking-widest font-mono text-amber-400 border border-amber-400/40 px-1.5 py-0.5">STAT</span>
                          ) : (
                            <span className="text-[9px] tracking-widest font-mono text-cyan-400 border border-cyan-400/40 px-1.5 py-0.5">CROSS</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap text-muted-foreground">
                          ${trade.size.toFixed(2)}
                        </td>
                        <td className={`px-4 py-3 text-right whitespace-nowrap font-bold tabular-nums ${
                          trade.netPnl > 0 ? "text-chart-2" : trade.netPnl < 0 ? "text-destructive" : "text-muted-foreground"
                        }`} data-testid={`text-pnl-${index}`}>
                          {trade.netPnl > 0 ? "+" : ""}{trade.netPnl.toFixed(4)}
                        </td>
                        <td className={`px-4 py-3 text-right whitespace-nowrap tabular-nums text-[11px] ${
                          navDelta > 0 ? "text-chart-2/70" : navDelta < 0 ? "text-destructive/70" : "text-muted-foreground"
                        }`}>
                          {navDelta > 0 ? "+" : ""}{navDelta.toFixed(6)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {trade.paper && (
                              <span className="text-[9px] text-yellow-400/70 tracking-wider font-mono">PAPER</span>
                            )}
                            {trade.status === "executed" ? (
                              <Badge variant="outline" className="rounded-none border-chart-2 text-chart-2 text-[9px] px-1.5 py-0">
                                EXEC
                              </Badge>
                            ) : trade.status === "failed" ? (
                              <Badge variant="outline" className="rounded-none border-destructive text-destructive text-[9px] px-1.5 py-0">
                                FAIL
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="rounded-none border-chart-3 text-chart-3 text-[9px] px-1.5 py-0 animate-pulse">
                                PEND
                              </Badge>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
