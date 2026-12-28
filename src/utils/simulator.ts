import {
  BitgetMarketSnapshot,
  BitgetRawTicker,
  BotQuote,
  CrossPairState,
  HistoryEntry,
  LiquidityLevel,
  MarketCoinState,
  StrategyConfig,
} from '../types/trading';

export const BITGET_TICKERS_URL = 'https://api.bitget.com/api/v2/spot/market/tickers';
export const BITGET_REFRESH_MS = 2000;

export const DEFAULT_AR_RATE = 4600; // 1 USDT = 4 600 Ar (démo configurable)
export const DEFAULT_SLIPPAGE_BUFFER_PCT = 0.05; // Marge slippage configurable (%)
export const FEE_PER_LEG_RATE = 0.001; // 0.10% MARKET fee per leg (Bitget spot standard)
export const TRIANGLE_LEG_COUNT = 3; // USDT -> Coin A -> Coin B -> USDT
export const TOTAL_FEE_RATE = FEE_PER_LEG_RATE * TRIANGLE_LEG_COUNT; // 0.30%
export const TOTAL_FEE_PCT = TOTAL_FEE_RATE * 100; // 0.30

export const INITIAL_SOLDE = 0; // ZERO fake/demo balance — real balance comes strictly from Bitget API
export const DEFAULT_INVESTMENT = 0;
export const DEFAULT_INVESTMENT_PCT = 25;
export const STORAGE_KEY = 'akanga_simulator_state_v3';

export const HIGH_SLIPPAGE_THRESHOLD_PCT = 0.35;

// Exact 20-coin whitelist (NEVER stablecoins: no USDT/USDC/RLUSD/USDE/DAI...)
export const WHITELIST_COINS = [
  'BTC',
  'ETH',
  'SOL',
  'XRP',
  'DOGE',
  'ADA',
  'SUI',
  'LINK',
  'AVAX',
  'DOT',
  'NEAR',
  'ARB',
  'OP',
  'BCH',
  'LTC',
  'RENDER',
  'FIL',
  'ATOM',
  'APT',
  'TON',
] as const;

export const WHITELIST_SET = new Set<string>(WHITELIST_COINS);

export function roundUsdt3(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

/**
 * Summarizes executed trades in Historique (claimCount, totalProfit, totalLoss).
 * Real SOLDE comes strictly from Bitget API (/api/bitget/account), NEVER from a fake starting balance.
 */
export function summarizeHistory(history: HistoryEntry[]): {
  claimCount: number;
  totalProfit: number;
  totalLoss: number;
  solde: number;
} {
  let totalProfit = 0;
  let totalLoss = 0;

  for (const entry of history) {
    const val = Number.isFinite(entry.netProfit) ? entry.netProfit : 0;
    if (val >= 0) {
      totalProfit += val;
    } else {
      totalLoss += Math.abs(val);
    }
  }

  totalProfit = roundUsdt3(totalProfit);
  totalLoss = roundUsdt3(totalLoss);

  return {
    claimCount: history.length,
    totalProfit,
    totalLoss,
    solde: 0,
  };
}

export async function fetchBitgetAccountStatus(
  endpoint: '/api/bitget/account' | '/api/bitget/test' = '/api/bitget/account'
): Promise<{
  configured: boolean;
  connected: boolean;
  soldeUsdt: number;
  availableUsdt: number;
  assetsCount: number;
  error: string | null;
}> {
  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) {
      return {
        configured: true,
        connected: false,
        soldeUsdt: 0,
        availableUsdt: 0,
        assetsCount: 0,
        error: `Erreur serveur HTTP ${res.status}`,
      };
    }
    const data = (await res.json()) as {
      configured?: boolean;
      connected?: boolean;
      soldeUsdt?: number;
      availableUsdt?: number;
      assetsCount?: number;
      error?: string | null;
    };
    const configured = Boolean(data.configured);
    const connected = Boolean(data.connected ?? (configured && !data.error));
    return {
      configured,
      connected,
      soldeUsdt:
        typeof data.soldeUsdt === 'number' && Number.isFinite(data.soldeUsdt)
          ? Math.max(0, data.soldeUsdt)
          : 0,
      availableUsdt:
        typeof data.availableUsdt === 'number' && Number.isFinite(data.availableUsdt)
          ? Math.max(0, data.availableUsdt)
          : 0,
      assetsCount:
        typeof data.assetsCount === 'number' && Number.isFinite(data.assetsCount)
          ? data.assetsCount
          : 0,
      error: data.error ?? null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erreur réseau serveur';
    return {
      configured: true,
      connected: false,
      soldeUsdt: 0,
      availableUsdt: 0,
      assetsCount: 0,
      error: `Erreur réseau: ${msg}`,
    };
  }
}

export function testBitgetConnection() {
  return fetchBitgetAccountStatus('/api/bitget/test');
}

export async function placeBitgetMarketOrder(
  symbol: string,
  side: 'buy' | 'sell',
  size: number
): Promise<{ ok: boolean; orderId?: string; error?: string }> {
  try {
    const res = await fetch('/api/bitget/order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'akanga',
      },
      body: JSON.stringify({ symbol, side, size }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      orderId?: string;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Ordre refusé' };
    }
    return { ok: true, orderId: data.orderId };
  } catch {
    return { ok: false, error: 'Erreur réseau Bitget' };
  }
}

/**
 * Deterministic liquidity & slippage estimation strictly from real Bitget top-of-book depth.
 */
export function classifyLiquidity(
  investmentUsdt: number,
  bottleneckDepthUsdt: number
): { level: LiquidityLevel; estimatedSlippagePct: number } {
  const safeInv = Math.max(0.01, investmentUsdt);
  const safeDepth = Math.max(0, bottleneckDepthUsdt);
  if (safeDepth <= 0) {
    return { level: 'Low', estimatedSlippagePct: 0.65 };
  }
  const ratio = safeDepth / safeInv;

  if (ratio >= 10) {
    const impact = Math.min(0.06, (safeInv / safeDepth) * 0.45);
    return { level: 'High', estimatedSlippagePct: Number(impact.toFixed(2)) };
  }
  if (ratio >= 3.5) {
    const impact = Math.min(0.22, 0.04 + (safeInv / safeDepth) * 0.5);
    return { level: 'Medium', estimatedSlippagePct: Number(impact.toFixed(2)) };
  }
  const impact = Math.min(1.5, 0.22 + (safeInv / safeDepth) * 0.18);
  return { level: 'Low', estimatedSlippagePct: Number(impact.toFixed(2)) };
}

/**
 * Fetches live spot tickers from Bitget public API v2 (free, no API key).
 * Builds dynamic Top 50 USDT coins & discovers ALL real non-USDT cross pairs in O(N).
 * ZERO hardcoded coin symbols.
 */
export async function fetchBitgetSnapshot(
  prevSnapshot: BitgetMarketSnapshot | null,
  signal?: AbortSignal
): Promise<BitgetMarketSnapshot> {
  const res = await fetch(BITGET_TICKERS_URL, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal,
  });

  if (!res.ok) {
    throw new Error(`Bitget API HTTP ${res.status}`);
  }

  const payload = (await res.json()) as {
    code?: string;
    msg?: string;
    data?: BitgetRawTicker[];
  };

  if (payload.code !== '00000' || !Array.isArray(payload.data)) {
    throw new Error(payload.msg || 'Réponse Bitget invalide');
  }

  const prevCoins = prevSnapshot?.usdtCoins ?? {};
  const usdtCoins: Record<string, MarketCoinState> = {};
  const nonUsdtRaw: BitgetRawTicker[] = [];

  // Pass 1: collect all valid *USDT tickers
  for (const t of payload.data) {
    if (!t || typeof t.symbol !== 'string') continue;
    const bid = Number(t.bidPr);
    const ask = Number(t.askPr);
    const last = Number(t.lastPr);
    if (!(bid > 0 && ask > 0 && last > 0 && ask >= bid)) continue;

    if (t.symbol.endsWith('USDT') && t.symbol.length > 4) {
      const base = t.symbol.slice(0, -4);
      const bidSz = Number(t.bidSz) || 0;
      const askSz = Number(t.askSz) || 0;
      const usdtVolume = Number(t.usdtVolume) || 0;
      const openPrice = Number(t.open);
      const rawChange24h = Number(t.change24h);
      const changePct = Number.isFinite(rawChange24h)
        ? rawChange24h * 100
        : openPrice > 0
        ? ((last - openPrice) / openPrice) * 100
        : 0;
      const refPrice = openPrice > 0 ? openPrice : prevCoins[base]?.refPrice || last;

      const bidDepth = bid * bidSz;
      const askDepth = ask * askSz;
      const topBookDepthUsdt =
        bidDepth > 0 && askDepth > 0 ? Math.min(bidDepth, askDepth) : Math.max(bidDepth, askDepth);

      usdtCoins[base] = {
        symbol: base,
        pairSymbol: t.symbol,
        refPrice,
        bid,
        ask,
        bidSz,
        askSz,
        price: last,
        usdtVolume,
        changePct,
        topBookDepthUsdt,
        hasRealCross: false,
      };
    } else {
      nonUsdtRaw.push(t);
    }
  }

  // Pass 2: discover ALL real Bitget cross pairs where BOTH base & quote have live *USDT tickers
  const crossPairs: CrossPairState[] = [];
  const crossMap: Record<string, CrossPairState> = {};

  for (const t of nonUsdtRaw) {
    const sym = t.symbol;
    const maxSplit = Math.min(8, sym.length - 2);
    for (let i = 2; i <= maxSplit; i++) {
      const base = sym.slice(0, i);
      const quote = sym.slice(i);
      const coinBase = usdtCoins[base];
      const coinQuote = usdtCoins[quote];
      if (!coinBase || !coinQuote) continue;

      const bid = Number(t.bidPr);
      const ask = Number(t.askPr);
      const last = Number(t.lastPr);
      const bidSz = Number(t.bidSz) || 0;
      const askSz = Number(t.askSz) || 0;
      const usdtVolume = Number(t.usdtVolume) || 0;

      const cross: CrossPairState = {
        symbol: sym,
        base,
        quote,
        bid,
        ask,
        bidSz,
        askSz,
        last,
        usdtVolume,
      };
      crossPairs.push(cross);
      crossMap[sym] = cross;
      coinBase.hasRealCross = true;
      coinQuote.hasRealCross = true;
      break;
    }
  }

  // Pass 3: dynamic whitelist coins (strictly from the 20 allowed non-stablecoins, ranked by live usdtVolume)
  const top50 = Object.values(usdtCoins)
    .filter((c) => WHITELIST_SET.has(c.symbol))
    .sort((a, b) => b.usdtVolume - a.usdtVolume);

  return {
    usdtCoins,
    top50,
    crossPairs,
    crossMap,
    tickerCount: payload.data.length,
    updatedAt: Date.now(),
  };
}

/**
 * Resets the USDT = 0.00% snapshot baseline to each coin's current live Bitget mid price.
 */
export function resetBitgetSnapshot(snapshot: BitgetMarketSnapshot): BitgetMarketSnapshot {
  const nextCoins: Record<string, MarketCoinState> = {};
  for (const [sym, coin] of Object.entries(snapshot.usdtCoins)) {
    const mid = (coin.bid + coin.ask) / 2;
    nextCoins[sym] = {
      ...coin,
      refPrice: mid,
      changePct: 0,
    };
  }
  const top50 = snapshot.top50.map((c) => nextCoins[c.symbol] ?? c);
  return {
    ...snapshot,
    usdtCoins: nextCoins,
    top50,
    updatedAt: Date.now(),
  };
}

export interface CrossResolution {
  crossSymbol: string;
  direction: 'BUY_CROSS' | 'SELL_CROSS' | 'IMPLIED';
  isRealCross: boolean;
  rate: number; // Effective Coin A -> Coin B multiplier (MARKET)
  depthUsdt: number; // Real top-of-book depth in USDT for leg 2
}

/**
 * Resolves the exact MARKET execution rate for Coin A -> Coin B from live Bitget data.
 * Prefers a real Bitget direct cross pair (`AB` or `BA`); falls back to live AUSDT/BUSDT prices.
 */
export function resolveCrossLeg(
  snapshot: BitgetMarketSnapshot,
  coinA: MarketCoinState,
  coinB: MarketCoinState
): CrossResolution {
  // Direct pair A/B (base=A, quote=B): sell A for B at bidPr
  const directAB = snapshot.crossMap[`${coinA.symbol}${coinB.symbol}`];
  if (directAB && directAB.bid > 0) {
    const depthUsdt = directAB.bidSz * coinA.bid;
    return {
      crossSymbol: directAB.symbol,
      direction: 'SELL_CROSS',
      isRealCross: true,
      rate: directAB.bid,
      depthUsdt: depthUsdt > 0 ? depthUsdt : Math.min(coinA.topBookDepthUsdt, coinB.topBookDepthUsdt),
    };
  }

  // Inverse pair B/A (base=B, quote=A): buy B using A at askPr (1 / askPr)
  const inverseBA = snapshot.crossMap[`${coinB.symbol}${coinA.symbol}`];
  if (inverseBA && inverseBA.ask > 0) {
    const depthUsdt = inverseBA.askSz * coinB.ask;
    return {
      crossSymbol: inverseBA.symbol,
      direction: 'BUY_CROSS',
      isRealCross: true,
      rate: 1 / inverseBA.ask,
      depthUsdt: depthUsdt > 0 ? depthUsdt : Math.min(coinA.topBookDepthUsdt, coinB.topBookDepthUsdt),
    };
  }

  // Fallback for manual pairs without a direct cross: real live implied rate from Bitget AUSDT/BUSDT
  const impliedRate = coinA.bid / coinB.ask;
  return {
    crossSymbol: 'Implicite USDT',
    direction: 'IMPLIED',
    isRealCross: false,
    rate: impliedRate,
    depthUsdt: Math.min(coinA.topBookDepthUsdt, coinB.topBookDepthUsdt),
  };
}

/**
 * Evaluates a real-time MARKET quote using real Bitget 24h % variation vs USDT:
 * - Coin A = dropped the most (-X% vs USDT) — best to BUY
 * - Coin B = risen the most (+Y% vs USDT) — best to SELL
 * - Exact Take Profit % = (% B - % A) - Frais (0.30%) - Slippage (%)
 */
export function evaluateTriangleQuote(
  snapshot: BitgetMarketSnapshot,
  investment: number,
  coinA: MarketCoinState,
  coinB: MarketCoinState,
  slippageBufferPct: number,
  activeLeg: 0 | 1 | 2 | 3 = 0
): BotQuote {
  const safeInvestment = Math.max(0, investment);
  const calcBase = safeInvestment > 0 ? safeInvestment : 100;
  const safeBuffer = Math.max(0, Math.min(5, slippageBufferPct));

  // Real-time Bitget order-book prices & quantities
  const qtyA = coinA.ask > 0 ? safeInvestment / coinA.ask : 0;
  const leg1DepthUsdt = coinA.ask * coinA.askSz;

  const cross = resolveCrossLeg(snapshot, coinA, coinB);
  const qtyB = qtyA * cross.rate;
  const leg3DepthUsdt = coinB.bid * coinB.bidSz;

  // Bottleneck real top-of-book depth across all 3 legs
  const depths = [leg1DepthUsdt, cross.depthUsdt, leg3DepthUsdt].filter((d) => d > 0);
  const bottleneckDepthUsdt = depths.length > 0 ? Math.min(...depths) : 0;

  const { level: liquidityLevel, estimatedSlippagePct } = classifyLiquidity(
    calcBase,
    bottleneckDepthUsdt
  );

  // Exact user formula: Take Profit % = (% B - % A) - Frais (0.30%) - Slippage (%)
  const grossSpreadPct = Number((coinB.changePct - coinA.changePct).toFixed(2));
  const totalSlippagePct = Number((estimatedSlippagePct + safeBuffer).toFixed(2));
  const netProfitPct = Number((grossSpreadPct - TOTAL_FEE_PCT - totalSlippagePct).toFixed(2));

  const grossProfitUsdt = roundUsdt3(safeInvestment * (grossSpreadPct / 100));
  const grossFinalUsdt = roundUsdt3(safeInvestment + grossProfitUsdt);
  const totalFeeUsdt = roundUsdt3(safeInvestment * TOTAL_FEE_RATE);
  const slippageCostUsdt = roundUsdt3(safeInvestment * (totalSlippagePct / 100));
  const netProfit = roundUsdt3(grossProfitUsdt - totalFeeUsdt - slippageCostUsdt);
  const finalUsdt = roundUsdt3(safeInvestment + netProfit);

  return {
    coinA: coinA.symbol,
    coinB: coinB.symbol,
    crossSymbol: cross.crossSymbol,
    crossDirection: cross.direction,
    isRealCross: cross.isRealCross,
    bidA: coinA.bid,
    askA: coinA.ask,
    bidB: coinB.bid,
    askB: coinB.ask,
    priceA: coinA.price,
    priceB: coinB.price,
    changePctA: coinA.changePct,
    changePctB: coinB.changePct,
    qtyA,
    qtyB,
    crossRate: cross.rate,
    grossFinalUsdt,
    grossSpreadPct,
    grossProfitUsdt,
    totalFeeUsdt,
    totalFeePct: TOTAL_FEE_PCT,
    estimatedSlippagePct,
    slippageBufferPct: safeBuffer,
    slippageCostUsdt,
    finalUsdt,
    netProfit,
    netProfitPct,
    liquidityLevel,
    topBookDepthUsdt: bottleneckDepthUsdt,
    orderType: 'MARKET',
    activeLeg,
    updatedAt: snapshot.updatedAt,
  };
}

/**
 * Dynamically ranks ONLY the 20-coin whitelist by real Bitget 24h % variation vs USDT:
 * - Coin A = ALWAYS the most negative 24h % (-%, dropped the most)
 * - Coin B = ALWAYS the most positive 24h % (+%, risen the most)
 * - TS1 = #1 lowest A vs #1 highest B
 * - TS2 = #2 lowest A vs #2 highest B
 * Updates instantly on every 2-second Bitget scan — NEVER fixed!
 */
export function findBestTriangles(
  snapshot: BitgetMarketSnapshot,
  investment: number,
  slippageBufferPct: number,
  legTs1: 0 | 1 | 2 | 3 = 0,
  legTs2: 0 | 1 | 2 | 3 = 1
): { ts1: BotQuote | null; ts2: BotQuote | null; candidateCount: number } {
  const allowedCoins = WHITELIST_COINS
    .map((sym) => snapshot.usdtCoins[sym])
    .filter((c): c is MarketCoinState => Boolean(c));

  if (allowedCoins.length < 2) {
    return { ts1: null, ts2: null, candidateCount: allowedCoins.length };
  }

  // Strictly ascending by real Bitget 24h % vs USDT
  const sortedAsc = [...allowedCoins].sort((a, b) => a.changePct - b.changePct);

  const coinA1 = sortedAsc[0];
  const coinB1 = sortedAsc[sortedAsc.length - 1];
  const ts1 =
    coinA1 && coinB1 && coinA1.symbol !== coinB1.symbol
      ? evaluateTriangleQuote(snapshot, investment, coinA1, coinB1, slippageBufferPct, legTs1)
      : null;

  let ts2: BotQuote | null = null;
  if (sortedAsc.length >= 4) {
    const coinA2 = sortedAsc[1];
    const coinB2 = sortedAsc[sortedAsc.length - 2];
    if (coinA2 && coinB2 && coinA2.symbol !== coinB2.symbol) {
      ts2 = evaluateTriangleQuote(snapshot, investment, coinA2, coinB2, slippageBufferPct, legTs2);
    }
  } else if (sortedAsc.length >= 3) {
    const coinA2 = sortedAsc[1];
    const coinB2 = sortedAsc[sortedAsc.length - 1];
    if (coinA2 && coinB2 && coinA2.symbol !== coinB2.symbol) {
      ts2 = evaluateTriangleQuote(snapshot, investment, coinA2, coinB2, slippageBufferPct, legTs2);
    }
  }

  return {
    ts1,
    ts2,
    candidateCount: allowedCoins.length,
  };
}

/**
 * Given a held Coin A, picks the BEST Coin B (B !== A) strictly from the 20-coin whitelist
 * with the HIGHEST real Bitget 24h % vs USDT at the exact instant SELL is clicked.
 */
export function pickBestCoinBForA(
  snapshot: BitgetMarketSnapshot,
  coinASymbol: string,
  qtyA: number
): {
  coinB: MarketCoinState;
  cross: CrossResolution;
  qtyB: number;
  endUsdt: number;
} | null {
  const coinA = snapshot.usdtCoins[coinASymbol];
  if (!coinA) return null;

  const candidates = WHITELIST_COINS
    .filter((sym) => sym !== coinASymbol)
    .map((sym) => snapshot.usdtCoins[sym])
    .filter((c): c is MarketCoinState => Boolean(c))
    .sort((a, b) => b.changePct - a.changePct);

  const coinB = candidates[0];
  if (!coinB) return null;

  const cross = resolveCrossLeg(snapshot, coinA, coinB);
  const qtyB = qtyA * cross.rate * (1 - FEE_PER_LEG_RATE);
  const endUsdt = qtyB * coinB.bid * (1 - FEE_PER_LEG_RATE);

  return { coinB, cross, qtyB, endUsdt };
}

/**
 * Computes the Take Profit target in base USDT units, supporting both "Ar" and "%".
 */
export function getTargetUsdt(
  config: StrategyConfig,
  investmentUsdt: number,
  arRate: number
): number {
  const safeRate = Number.isFinite(arRate) && arRate > 0 ? arRate : DEFAULT_AR_RATE;
  const numericVal = parseFloat(config.takeProfitValue.replace(/\s+/g, ''));
  if (!Number.isFinite(numericVal) || numericVal <= 0) {
    return Infinity;
  }
  if (config.takeProfitUnit === 'Ar') {
    return numericVal / safeRate;
  }
  return (Math.max(0, investmentUsdt) * numericVal) / 100;
}

export function formatSpaceInt(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value);
  const abs = Math.abs(rounded);
  const grouped = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return rounded < 0 ? `-${grouped}` : grouped;
}

export function formatArNumber(usdtValue: number, arRate: number): string {
  const safeRate = Number.isFinite(arRate) && arRate > 0 ? arRate : DEFAULT_AR_RATE;
  return formatSpaceInt(usdtValue * safeRate);
}

export function formatAr(usdtValue: number, arRate: number): string {
  return `${formatArNumber(usdtValue, arRate)} Ar`;
}

export function formatSignedArNumber(usdtValue: number, arRate: number): string {
  const safeRate = Number.isFinite(arRate) && arRate > 0 ? arRate : DEFAULT_AR_RATE;
  const rounded = Math.round(usdtValue * safeRate);
  if (rounded === 0) {
    return usdtValue >= 0 ? '+0' : '-0';
  }
  const absFormatted = formatSpaceInt(Math.abs(rounded));
  return rounded > 0 ? `+${absFormatted}` : `-${absFormatted}`;
}

export function formatSignedAr(usdtValue: number, arRate: number): string {
  return `${formatSignedArNumber(usdtValue, arRate)} Ar`;
}

export function formatUsdtNumber(usdtValue: number, decimals = 2): string {
  if (!Number.isFinite(usdtValue)) return (0).toFixed(decimals);
  return usdtValue.toFixed(decimals);
}

export function formatUsdt(usdtValue: number, decimals = 2): string {
  return `${formatUsdtNumber(usdtValue, decimals)} USDT`;
}

export function formatSignedUsdt(usdtValue: number, decimals = 2): string {
  if (!Number.isFinite(usdtValue)) return `+${(0).toFixed(decimals)} USDT`;
  const sign = usdtValue >= 0 ? '+' : '-';
  return `${sign}${Math.abs(usdtValue).toFixed(decimals)} USDT`;
}

export function formatSignedPct(value: number): string {
  if (!Number.isFinite(value)) return '0.00%';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

export function formatCoinQty(qty: number): string {
  if (!Number.isFinite(qty) || qty <= 0) return '0';
  if (qty >= 1000) return qty.toFixed(2);
  if (qty >= 1) return qty.toFixed(4);
  if (qty >= 0.01) return qty.toFixed(5);
  return qty.toFixed(6);
}

export function formatCoinPriceAr(usdPrice: number, arRate: number): string {
  if (!Number.isFinite(usdPrice)) return '0 Ar';
  const safeRate = Number.isFinite(arRate) && arRate > 0 ? arRate : DEFAULT_AR_RATE;
  const arPrice = usdPrice * safeRate;
  if (arPrice >= 100) return `${formatSpaceInt(arPrice)} Ar`;
  if (arPrice >= 1) return `${arPrice.toFixed(1)} Ar`;
  return `${arPrice.toFixed(3)} Ar`;
}

export function formatCompactCoinPriceAr(usdPrice: number, arRate: number): string {
  if (!Number.isFinite(usdPrice)) return '0 Ar';
  const safeRate = Number.isFinite(arRate) && arRate > 0 ? arRate : DEFAULT_AR_RATE;
  const arPrice = usdPrice * safeRate;
  if (arPrice >= 1_000_000) return `${(arPrice / 1_000_000).toFixed(1)}M`;
  if (arPrice >= 100_000) return `${Math.round(arPrice / 1_000)}k`;
  if (arPrice >= 1_000) return `${(arPrice / 1_000).toFixed(1)}k`;
  if (arPrice >= 10) return `${Math.round(arPrice)} Ar`;
  if (arPrice >= 1) return `${arPrice.toFixed(1)} Ar`;
  return `${arPrice.toFixed(2)} Ar`;
}

export function formatTime(date: Date): string {
  return date.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}
