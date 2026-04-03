import React, { useEffect, useState } from "react";
import { 
  useGetSystemStatus, 
  useGetTrades, 
  usePauseSystem, 
  useResumeSystem, 
  getGetSystemStatusQueryKey, 
  getGetTradesQueryKey 
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { 
  Activity, 
  AlertTriangle, 
  ArrowRight, 
  Clock, 
  DollarSign, 
  PauseCircle, 
  PlayCircle, 
  PowerOff, 
  Server, 
  Terminal, 
  TrendingDown, 
  TrendingUp, 
  Zap
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";

export default function Dashboard() {
  const queryClient = useQueryClient();

  const { data: status, isLoading: statusLoading } = useGetSystemStatus({
    query: { refetchInterval: 5000, queryKey: getGetSystemStatusQueryKey() }
  });

  const { data: tradesData, isLoading: tradesLoading } = useGetTrades(
    { limit: 50 },
    { query: { refetchInterval: 5000, queryKey: getGetTradesQueryKey({ limit: 50 }) } }
  );

  const pauseMutation = usePauseSystem();
  const resumeMutation = useResumeSystem();

  const handlePause = () => {
    pauseMutation.mutate(undefined, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetSystemStatusQueryKey() });
      }
    });
  };

  const handleResume = () => {
    resumeMutation.mutate(undefined, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetSystemStatusQueryKey() });
      }
    });
  };

  const trades = tradesData?.trades || [];

  if (statusLoading) {
    return (
      <div className="min-h-screen bg-background text-foreground p-6 font-mono flex flex-col items-center justify-center">
        <Activity className="w-12 h-12 text-primary animate-pulse mb-4" />
        <p className="text-primary tracking-widest text-sm">INITIALIZING SYSTEM...</p>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="min-h-screen bg-background text-foreground p-6 font-mono flex flex-col items-center justify-center">
        <AlertTriangle className="w-12 h-12 text-destructive mb-4" />
        <p className="text-destructive tracking-widest text-sm">SYSTEM OFFLINE</p>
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
    exchanges
  } = status;

  const isProfit = pnl >= 0;
  const safeRange = startingCapital - hardStopBalance;
  const currentDiff = Math.max(0, currentBalance - hardStopBalance);
  const balanceProgress = Math.min(100, Math.max(0, (currentDiff / safeRange) * 100));

  return (
    <div className="min-h-screen bg-background text-foreground p-4 md:p-8 font-mono relative overflow-hidden">
      <div className="scanline"></div>
      
      {/* Header */}
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between mb-8 pb-4 border-b border-border/50 gap-4 relative z-10">
        <div className="flex items-center gap-3">
          <Terminal className="w-6 h-6 text-primary" />
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-widest text-primary drop-shadow-[0_0_8px_rgba(0,240,255,0.5)]">GEOMETRIA</h1>
            <p className="text-xs text-muted-foreground tracking-wider">ARBITRAGE TERMINAL v1.0.0</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-sm bg-card border border-border px-3 py-1.5 rounded-sm">
            <Server className="w-4 h-4 text-primary" />
            <span className="text-muted-foreground">NODES:</span>
            <span className="text-primary font-bold">{exchanges.length}</span>
          </div>

          <div className="flex items-center gap-2">
            {hardStopTriggered ? (
              <Badge variant="destructive" className="animate-pulse rounded-sm uppercase tracking-wider px-3 py-1 bg-destructive/20 text-destructive border-destructive shadow-[0_0_10px_rgba(255,51,51,0.5)]">
                <PowerOff className="w-3 h-3 mr-2" /> Hard Stop
              </Badge>
            ) : inCooldown ? (
              <Badge variant="outline" className="rounded-sm uppercase tracking-wider px-3 py-1 border-chart-3 text-chart-3">
                <Clock className="w-3 h-3 mr-2" /> Cooldown
              </Badge>
            ) : paused ? (
              <Badge variant="outline" className="rounded-sm uppercase tracking-wider px-3 py-1 border-muted-foreground text-muted-foreground">
                <PauseCircle className="w-3 h-3 mr-2" /> Paused
              </Badge>
            ) : active ? (
              <Badge variant="outline" className="rounded-sm uppercase tracking-wider px-3 py-1 border-primary text-primary shadow-[0_0_10px_rgba(0,240,255,0.2)]">
                <Zap className="w-3 h-3 mr-2" /> Active
              </Badge>
            ) : (
              <Badge variant="outline" className="rounded-sm uppercase tracking-wider px-3 py-1 border-muted-foreground text-muted-foreground">
                Offline
              </Badge>
            )}

            {!hardStopTriggered && (
              <Button 
                variant="outline" 
                size="sm" 
                className="rounded-sm font-mono tracking-wider ml-2 border-primary/50 hover:bg-primary/10 hover:text-primary transition-colors"
                onClick={paused ? handleResume : handlePause}
                disabled={pauseMutation.isPending || resumeMutation.isPending}
              >
                {paused ? <><PlayCircle className="w-4 h-4 mr-2" /> Resume</> : <><PauseCircle className="w-4 h-4 mr-2" /> Pause</>}
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="grid grid-cols-1 lg:grid-cols-3 gap-6 relative z-10">
        
        {/* Left Column: Key Metrics */}
        <div className="space-y-6 lg:col-span-1">
          
          {/* Balance Card */}
          <Card className="rounded-sm border-border/50 bg-card/50 backdrop-blur-sm overflow-hidden">
            <div className="h-1 w-full bg-gradient-to-r from-primary to-transparent opacity-50"></div>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm tracking-widest text-muted-foreground uppercase flex items-center">
                <DollarSign className="w-4 h-4 mr-1 text-primary" /> Net Balance
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-4xl font-bold tracking-tight mb-2 flex items-baseline">
                <span className="text-primary text-2xl mr-1">$</span>
                {currentBalance.toFixed(2)}
              </div>
              <div className={`text-sm flex items-center ${isProfit ? 'text-chart-2' : 'text-destructive'}`}>
                {isProfit ? <TrendingUp className="w-4 h-4 mr-1" /> : <TrendingDown className="w-4 h-4 mr-1" />}
                {pnl >= 0 ? '+' : ''}{pnl.toFixed(2)} ({pnlPct >= 0 ? '+' : ''}{pnlPct.toFixed(2)}%)
              </div>

              <div className="mt-6 space-y-2">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>STOP: ${hardStopBalance.toFixed(2)}</span>
                  <span>START: ${startingCapital.toFixed(2)}</span>
                </div>
                <div className="relative h-2 bg-muted overflow-hidden rounded-full">
                  <div 
                    className={`absolute top-0 left-0 h-full transition-all duration-1000 ${
                      balanceProgress < 20 ? 'bg-destructive' : 
                      balanceProgress < 50 ? 'bg-chart-3' : 'bg-primary'
                    }`}
                    style={{ width: `${balanceProgress}%` }}
                  ></div>
                  <div className="absolute top-0 right-[calc(100%-100%)] h-full w-[2px] bg-foreground/50 z-10"></div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Hard Stop Alert */}
          {hardStopTriggered && (
            <Alert variant="destructive" className="rounded-sm bg-destructive/10 border-destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle className="font-bold tracking-wider">HARD STOP TRIGGERED</AlertTitle>
              <AlertDescription className="text-xs mt-2 opacity-90">
                Balance fell below ${hardStopBalance.toFixed(2)}. System has been permanently halted to prevent further losses.
              </AlertDescription>
            </Alert>
          )}

          {/* Cooldown Alert */}
          {inCooldown && !hardStopTriggered && (
            <Alert className="rounded-sm bg-chart-3/10 border-chart-3 text-chart-3">
              <Clock className="h-4 w-4 !text-chart-3" />
              <AlertTitle className="font-bold tracking-wider">COOLDOWN ACTIVE</AlertTitle>
              <AlertDescription className="text-xs mt-2 opacity-90">
                Resuming operations at {cooldownUntil ? format(new Date(cooldownUntil), "HH:mm:ss") : 'TBD'}
              </AlertDescription>
            </Alert>
          )}

          {/* System Stats */}
          <Card className="rounded-sm border-border/50 bg-card/50 backdrop-blur-sm">
            <CardHeader className="pb-4 border-b border-border/30">
              <CardTitle className="text-sm tracking-widest text-muted-foreground uppercase flex items-center">
                <Activity className="w-4 h-4 mr-1 text-primary" /> Metrics
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-muted-foreground mb-1">WIN RATE</div>
                  <div className="text-xl font-bold">{winRate.toFixed(1)}%</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">TOTAL TRADES</div>
                  <div className="text-xl font-bold">{totalTrades}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">WINS / LOSSES</div>
                  <div className="text-sm mt-1">
                    <span className="text-chart-2">{winningTrades}</span>
                    <span className="text-muted-foreground mx-1">/</span>
                    <span className="text-destructive">{losingTrades}</span>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">CONSECUTIVE LOSS</div>
                  <div className={`text-xl font-bold ${consecutiveLosses >= 3 ? 'text-destructive animate-pulse' : ''}`}>
                    {consecutiveLosses}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-border/30">
                <div className="flex justify-between text-xs text-muted-foreground mb-2">
                  <span>DAILY LOSS LIMIT</span>
                  <span className={`${dailyLoss >= dailyLossLimit * 0.8 ? 'text-destructive' : ''}`}>
                    ${dailyLoss.toFixed(2)} / ${dailyLossLimit.toFixed(2)}
                  </span>
                </div>
                <Progress 
                  value={Math.min(100, (dailyLoss / dailyLossLimit) * 100)} 
                  className="h-1.5"
                  indicatorClassName={dailyLoss >= dailyLossLimit * 0.8 ? 'bg-destructive' : 'bg-primary'}
                />
              </div>
            </CardContent>
          </Card>

        </div>

        {/* Right Column: Trades & Activity */}
        <div className="space-y-6 lg:col-span-2 flex flex-col h-full">
          
          <Card className="rounded-sm border-border/50 bg-card/50 backdrop-blur-sm flex-1 flex flex-col overflow-hidden">
            <CardHeader className="pb-4 border-b border-border/30 bg-card">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm tracking-widest text-muted-foreground uppercase flex items-center">
                  <Terminal className="w-4 h-4 mr-2 text-primary" /> Execution Log
                </CardTitle>
                <div className="flex items-center gap-2 text-xs">
                  <div className="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
                  <span className="text-primary/70">LIVE</span>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-auto relative">
              {tradesLoading ? (
                <div className="p-6 space-y-4">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Skeleton key={i} className="h-12 w-full rounded-sm bg-muted/50" />
                  ))}
                </div>
              ) : trades.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 text-muted-foreground">
                  <Activity className="w-8 h-8 mb-4 opacity-50" />
                  <p className="text-sm tracking-wider uppercase">System warming up...</p>
                  <p className="text-xs opacity-50 mt-1">Scanning {exchanges.length} nodes for arb opportunities</p>
                </div>
              ) : (
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-muted-foreground bg-card/80 sticky top-0 backdrop-blur-md">
                      <tr>
                        <th className="px-4 py-3 font-normal">TIME</th>
                        <th className="px-4 py-3 font-normal">PAIR</th>
                        <th className="px-4 py-3 font-normal">ROUTE</th>
                        <th className="px-4 py-3 font-normal text-right">SIZE</th>
                        <th className="px-4 py-3 font-normal text-right">NET PNL</th>
                        <th className="px-4 py-3 font-normal text-right">STATUS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/30">
                      {trades.map((trade) => (
                        <tr key={trade.id} className="hover:bg-muted/20 transition-colors">
                          <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                            {format(new Date(trade.timestamp), "HH:mm:ss.SSS")}
                          </td>
                          <td className="px-4 py-3 font-bold whitespace-nowrap">
                            {trade.pair}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="flex items-center text-xs">
                              <span className="text-muted-foreground uppercase">{trade.buyExchange}</span>
                              <ArrowRight className="w-3 h-3 mx-1 text-primary/50" />
                              <span className="text-muted-foreground uppercase">{trade.sellExchange}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            ${trade.size.toFixed(2)}
                          </td>
                          <td className={`px-4 py-3 text-right whitespace-nowrap font-bold ${
                            trade.netPnl > 0 ? 'text-chart-2' : trade.netPnl < 0 ? 'text-destructive' : 'text-muted-foreground'
                          }`}>
                            {trade.netPnl > 0 ? '+' : ''}{trade.netPnl.toFixed(4)}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {trade.status === 'executed' ? (
                              <Badge variant="outline" className="rounded-sm border-chart-2 text-chart-2 text-[10px] px-1.5 py-0">EXEC</Badge>
                            ) : trade.status === 'failed' ? (
                              <Badge variant="outline" className="rounded-sm border-destructive text-destructive text-[10px] px-1.5 py-0">FAIL</Badge>
                            ) : (
                              <Badge variant="outline" className="rounded-sm border-chart-3 text-chart-3 text-[10px] px-1.5 py-0 animate-pulse">PEND</Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

        </div>
      </main>
    </div>
  );
}
