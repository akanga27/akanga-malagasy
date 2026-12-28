export type AppScreen = 'splash' | 'intro' | 'dashboard';

export type StrategyId = 'TS1' | 'TS2';

export type TakeProfitUnit = 'Ar' | '%';

export type ClaimMode = 'robot' | 'manual';

export type AppMode = 'auto' | 'manual';

export type LiquidityLevel = 'High' | 'Medium' | 'Low';

/** Dynamic Bitget base asset symbol (never hardcoded) */
export type CoinSymbol = string;

export interface BitgetRawTicker {
  symbol: string;
  lastPr: string;
  bidPr: string;
  askPr: string;
  open?: string;
  change24h?: string;
  bidSz?: string;
  askSz?: string;
  usdtVolume?: string;
  baseVolume?: string;
  quoteVolume?: string;
  ts?: string;
}

export interface BitgetAccountStatus {
  configured: boolean;
  connected?: boolean;
  soldeUsdt: number;
  availableUsdt?: number;
  assetsCount?: number;
  error: string | null;
}

export interface MarketCoinState {
  symbol: CoinSymbol; // Base symbol directly from Bitget API (20-coin whitelist)
  pairSymbol: string; // e.g. BTCUSDT
  refPrice: number; // Open 24h reference price from Bitget
  bid: number; // Live Bitget bidPr (USDT)
  ask: number; // Live Bitget askPr (USDT)
  bidSz: number; // Live Bitget bidSz (base qty)
  askSz: number; // Live Bitget askSz (base qty)
  price: number; // Live Bitget lastPr (USDT)
  usdtVolume: number; // Live Bitget 24h quote volume in USDT
  changePct: number; // Real Bitget 24h % variation vs USDT (change24h * 100)
  topBookDepthUsdt: number; // Real top-of-book depth in USDT (min of bid/ask depth)
  hasRealCross: boolean; // True if coin participates in a real Bitget non-USDT cross pair
}

export interface CrossPairState {
  symbol: string; // e.g. ETHBTC, BTCUSDC, FETUSDC
  base: string;
  quote: string;
  bid: number;
  ask: number;
  bidSz: number;
  askSz: number;
  last: number;
  usdtVolume: number;
}

export interface BitgetMarketSnapshot {
  usdtCoins: Record<string, MarketCoinState>;
  top50: MarketCoinState[]; // Dynamic Top 50 real Bitget coins
  crossPairs: CrossPairState[]; // All valid real Bitget non-USDT cross pairs
  crossMap: Record<string, CrossPairState>; // Lookup by `${base}${quote}`
  tickerCount: number;
  updatedAt: number;
}

export interface BotQuote {
  coinA: CoinSymbol;
  coinB: CoinSymbol;
  crossSymbol: string; // Real Bitget cross pair symbol, or "Implicite USDT"
  crossDirection: 'BUY_CROSS' | 'SELL_CROSS' | 'IMPLIED';
  isRealCross: boolean;
  bidA: number;
  askA: number;
  bidB: number;
  askB: number;
  priceA: number;
  priceB: number;
  changePctA: number; // Real-time % vs USDT snapshot
  changePctB: number; // Real-time % vs USDT snapshot
  qtyA: number;
  qtyB: number;
  crossRate: number; // Effective A -> B execution rate (MARKET)
  grossFinalUsdt: number; // Output before fees & slippage
  grossSpreadPct: number; // Real spread % = (% B - % A)
  grossProfitUsdt: number; // investment * ((% B - % A) / 100)
  totalFeeUsdt: number; // 3 x 0.1% MARKET fees across all 3 triangle legs
  totalFeePct: number; // 0.30%
  estimatedSlippagePct: number; // Deterministic order-book fill slippage (%)
  slippageBufferPct: number; // User-configured slippage safety buffer (%)
  slippageCostUsdt: number; // Combined estimated + buffer slippage cost
  finalUsdt: number; // investment + netProfit (strictly after fees & slippage)
  netProfit: number; // Net Profit = Gross - Total Fees (3x0.1%) - Slippage Cost
  netProfitPct: number; // Take Profit % = (% B - % A) - 0.30% - Slippage%
  liquidityLevel: LiquidityLevel;
  topBookDepthUsdt: number; // Bottleneck real top-of-book depth across legs
  orderType: 'MARKET';
  activeLeg: 0 | 1 | 2 | 3;
  updatedAt: number;
}

export interface StrategyConfig {
  takeProfitValue: string;
  takeProfitUnit: TakeProfitUnit;
}

export interface HistoryEntry {
  id: string;
  timestamp: string;
  strategy: StrategyId | 'MANUEL';
  coinA: CoinSymbol;
  coinB: CoinSymbol;
  investment: number;
  netProfit: number;
  netProfitPct: number;
  mode: ClaimMode;
  status: 'Exécuté';
  orderType?: 'MARKET';
  crossSymbol?: string;
}

export interface ManualPosition {
  step: 'IDLE' | 'HOLDING_A' | 'HOLDING_B';
  coinA: CoinSymbol;
  coinB: CoinSymbol;
  startUsdt: number;
  buyPriceA: number;
  qtyA: number;
  buyFeeUsdt: number;
  sell01Rate: number;
  qtyB: number;
  sell01FeeUsdt: number;
  crossSymbol: string;
  openedAt: string;
}

export interface PersistedSimulatorState {
  solde: number;
  investment: number;
  investmentPct: number | null;
  arRate: number;
  slippageBufferPct?: number;
  claimCount: number;
  totalProfit: number;
  totalLoss: number;
  claimMode: ClaimMode;
  history: HistoryEntry[];
  ts1Config: StrategyConfig;
  ts2Config: StrategyConfig;
}
