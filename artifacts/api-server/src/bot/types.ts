export interface Trade {
  id: string;
  timestamp: string;
  pair: string;
  buyExchange: string;
  sellExchange: string;
  buyPrice: number;
  sellPrice: number;
  size: number;
  expectedProfitPct: number;
  status: "pending" | "executed" | "failed";
  actualProfit: number;
  fees: number;
  netPnl: number;
  paper: boolean;
}

export interface SystemState {
  currentBalance: number;
  startingCapital: number;
  dailyLoss: number;
  consecutiveLosses: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  lastTradeTime: string | null;
  inCooldown: boolean;
  cooldownUntil: string | null;
  active: boolean;
  paused: boolean;
  dailyResetDate: string;
  exchanges: string[];
  hardStopTriggered: boolean;
  paperTrading: boolean;
}

export interface ArbitrageOpportunity {
  pair: string;
  buyExchange: string;
  sellExchange: string;
  buyPrice: number;
  sellPrice: number;
  spreadPct: number;
  netProfitPct: number;
}

export interface ExchangePrices {
  [pair: string]: {
    [exchange: string]: { bid: number; ask: number };
  };
}
