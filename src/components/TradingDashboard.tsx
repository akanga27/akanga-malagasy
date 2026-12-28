import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  CheckCircle2,
  Crosshair,
  Hand,
  Loader2,
  Play,
  RotateCcw,
  Square,
  Wifi,
} from 'lucide-react';
import {
  AppMode,
  BitgetAccountStatus,
  BitgetMarketSnapshot,
  BotQuote,
  ClaimMode,
  HistoryEntry,
  ManualPosition,
  PersistedSimulatorState,
  StrategyConfig,
  StrategyId,
} from '../types/trading';
import {
  BITGET_REFRESH_MS,
  DEFAULT_AR_RATE,
  DEFAULT_INVESTMENT_PCT,
  DEFAULT_SLIPPAGE_BUFFER_PCT,
  evaluateTriangleQuote,
  FEE_PER_LEG_RATE,
  fetchBitgetAccountStatus,
  fetchBitgetSnapshot,
  findBestTriangles,
  formatAr,
  formatArNumber,
  formatCoinPriceAr,
  formatCoinQty,
  formatSignedAr,
  formatSignedPct,
  formatSignedUsdt,
  formatSpaceInt,
  formatTime,
  formatUsdt,
  formatUsdtNumber,
  getTargetUsdt,
  HIGH_SLIPPAGE_THRESHOLD_PCT,
  pickBestCoinBForA,
  placeBitgetMarketOrder,
  resetBitgetSnapshot,
  roundUsdt3,
  STORAGE_KEY,
  summarizeHistory,
  testBitgetConnection,
  TOTAL_FEE_PCT,
} from '../utils/simulator';
import { AkangaHeaderLogo } from './AkangaHeaderLogo';
import { StrategyBotCard } from './StrategyBotCard';
import { HistoryTable } from './HistoryTable';

interface TradingDashboardProps {
  onOpenIntro: () => void;
}

const DEFAULT_TS1_CONFIG: StrategyConfig = {
  takeProfitValue: '1500',
  takeProfitUnit: 'Ar',
};

const DEFAULT_TS2_CONFIG: StrategyConfig = {
  takeProfitValue: '1.15',
  takeProfitUnit: '%',
};

const PCT_ROW_1 = [1, 25, 50, 75, 100];
const PCT_ROW_2 = [10, 20, 50, 100];

const IDLE_MANUAL_POSITION: ManualPosition = {
  step: 'IDLE',
  coinA: '',
  coinB: '',
  startUsdt: 0,
  buyPriceA: 0,
  qtyA: 0,
  buyFeeUsdt: 0,
  sell01Rate: 0,
  qtyB: 0,
  sell01FeeUsdt: 0,
  crossSymbol: '',
  openedAt: '',
};

function loadInitialState(): PersistedSimulatorState {
  const fallback: PersistedSimulatorState = {
    solde: 0,
    investment: 0,
    investmentPct: DEFAULT_INVESTMENT_PCT,
    arRate: DEFAULT_AR_RATE,
    slippageBufferPct: DEFAULT_SLIPPAGE_BUFFER_PCT,
    claimCount: 0,
    totalProfit: 0,
    totalLoss: 0,
    claimMode: 'manual',
    history: [],
    ts1Config: DEFAULT_TS1_CONFIG,
    ts2Config: DEFAULT_TS2_CONFIG,
  };

  if (typeof window === 'undefined') return fallback;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedSimulatorState>;
    const arRate =
      typeof parsed.arRate === 'number' && Number.isFinite(parsed.arRate) && parsed.arRate > 0
        ? parsed.arRate
        : DEFAULT_AR_RATE;
    const slippageBufferPct =
      typeof parsed.slippageBufferPct === 'number' &&
      Number.isFinite(parsed.slippageBufferPct) &&
      parsed.slippageBufferPct >= 0
        ? parsed.slippageBufferPct
        : DEFAULT_SLIPPAGE_BUFFER_PCT;
    const history = Array.isArray(parsed.history) ? parsed.history : [];
    const summary = summarizeHistory(history);
    const investmentPct =
      typeof parsed.investmentPct === 'number' ? parsed.investmentPct : DEFAULT_INVESTMENT_PCT;

    return {
      solde: 0,
      investment: 0,
      investmentPct,
      arRate,
      slippageBufferPct,
      claimCount: summary.claimCount,
      totalProfit: summary.totalProfit,
      totalLoss: summary.totalLoss,
      claimMode: parsed.claimMode === 'robot' ? 'robot' : 'manual',
      history,
      ts1Config: parsed.ts1Config?.takeProfitValue ? parsed.ts1Config : DEFAULT_TS1_CONFIG,
      ts2Config: parsed.ts2Config?.takeProfitValue ? parsed.ts2Config : DEFAULT_TS2_CONFIG,
    };
  } catch {
    return fallback;
  }
}

export function TradingDashboard({ onOpenIntro }: TradingDashboardProps) {
  const [simState, setSimState] = useState<PersistedSimulatorState>(loadInitialState);
  const [appMode, setAppMode] = useState<AppMode>('auto');
  const [investmentArInput, setInvestmentArInput] = useState<string>(() => {
    const init = loadInitialState();
    return String(Math.round(init.investment * init.arRate));
  });
  const [rateInput, setRateInput] = useState<string>(() =>
    String(Math.round(loadInitialState().arRate))
  );
  const [slippageInput, setSlippageInput] = useState<string>(() =>
    (loadInitialState().slippageBufferPct ?? DEFAULT_SLIPPAGE_BUFFER_PCT).toFixed(2)
  );
  const [isRobotRunning, setIsRobotRunning] = useState<boolean>(true);
  const [confirmReset, setConfirmReset] = useState(false);

  // Real Bitget Spot account balance state (read strictly server-side from process.env)
  const [accountStatus, setAccountStatus] = useState<BitgetAccountStatus>({
    configured: false,
    connected: false,
    soldeUsdt: 0,
    availableUsdt: 0,
    assetsCount: 0,
    error: null,
  });
  const [accountChecked, setAccountChecked] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  // Live Bitget API state (zero simulated prices, zero hardcoded coins)
  const [snapshot, setSnapshot] = useState<BitgetMarketSnapshot | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [ts1Quote, setTs1Quote] = useState<BotQuote | null>(null);
  const [ts2Quote, setTs2Quote] = useState<BotQuote | null>(null);
  const [candidateCount, setCandidateCount] = useState(0);

  // Manual MARKET order state (robot ALWAYS picks A at BUY click and B at SELL click — ZERO human coin choice)
  const [manualPos, setManualPos] = useState<ManualPosition>(IDLE_MANUAL_POSITION);
  const [manualStepLogs, setManualStepLogs] = useState<string[]>([]);
  const [manualLastResult, setManualLastResult] = useState<{
    coinA: string;
    coinB: string;
    netProfit: number;
    netProfitPct: number;
    endUsdt: number;
  } | null>(null);

  const [ts1Flash, setTs1Flash] = useState<string | null>(null);
  const [ts2Flash, setTs2Flash] = useState<string | null>(null);
  const [snapshotFlash, setSnapshotFlash] = useState(false);

  const slippageBufferPct = simState.slippageBufferPct ?? DEFAULT_SLIPPAGE_BUFFER_PCT;
  // Real SOLDE strictly from Bitget API; NEVER from fake/virtual numbers
  const realSolde = accountStatus.configured ? accountStatus.soldeUsdt : 0;
  // History summary tracks real executed trades (claimCount, totalProfit, totalLoss)
  const summary = useMemo(() => summarizeHistory(simState.history), [simState.history]);

  const snapshotRef = useRef<BitgetMarketSnapshot | null>(null);
  const investmentRef = useRef(simState.investment);
  const slippageBufferRef = useRef(slippageBufferPct);
  const isRunningRef = useRef(isRobotRunning);
  const isFetchingRef = useRef(false);
  const orderBusyRef = useRef(false);
  const realSoldeRef = useRef(realSolde);
  const accountConfiguredRef = useRef(accountStatus.configured);
  const legTickRef = useRef<0 | 1 | 2 | 3>(0);
  const autoClaimLockRef = useRef<{ TS1: boolean; TS2: boolean }>({
    TS1: false,
    TS2: false,
  });

  snapshotRef.current = snapshot;
  investmentRef.current = simState.investment;
  slippageBufferRef.current = slippageBufferPct;
  isRunningRef.current = isRobotRunning;
  realSoldeRef.current = realSolde;
  accountConfiguredRef.current = accountStatus.configured;

  const applySnapshotQuotes = useCallback(
    (snap: BitgetMarketSnapshot, inv: number, bufferPct: number) => {
      const nextLeg = ((legTickRef.current + 1) % 4) as 0 | 1 | 2 | 3;
      legTickRef.current = nextLeg;
      const { ts1, ts2, candidateCount: count } = findBestTriangles(
        snap,
        inv,
        bufferPct,
        nextLeg,
        ((nextLeg + 1) % 4) as 0 | 1 | 2 | 3
      );
      setTs1Quote(ts1);
      setTs2Quote(ts2);
      setCandidateCount(count);
    },
    []
  );

  // Persist preferences & executed history to localStorage (real SOLDE is NEVER cached as fake state)
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...simState, solde: 0 })
      );
    } catch {
      // Ignore storage quota issues gracefully
    }
  }, [simState]);

  const applyAccountStatus = useCallback(
    (status: BitgetAccountStatus) => {
      setAccountStatus(status);
      setAccountChecked(true);
      const liveBalance = status.configured && !status.error ? status.soldeUsdt : 0;
      setSimState((prev) => {
        if (liveBalance <= 0) {
          if (prev.investment === 0 && prev.solde === 0) return prev;
          setInvestmentArInput('0');
          return { ...prev, solde: 0, investment: 0 };
        }
        const effectivePct =
          prev.investmentPct !== null && prev.investmentPct > 0
            ? prev.investmentPct
            : DEFAULT_INVESTMENT_PCT;
        const nextInv = Math.min(
          liveBalance,
          Math.max(0.01, (liveBalance * effectivePct) / 100)
        );
        setInvestmentArInput(String(Math.round(nextInv * prev.arRate)));
        if (snapshotRef.current) {
          applySnapshotQuotes(snapshotRef.current, nextInv, slippageBufferRef.current);
        }
        return {
          ...prev,
          solde: liveBalance,
          investment: nextInv,
          investmentPct: effectivePct,
        };
      });
    },
    [applySnapshotQuotes]
  );

  const refreshAccountBalance = useCallback(async () => {
    const status = await fetchBitgetAccountStatus('/api/bitget/account');
    applyAccountStatus(status);
  }, [applyAccountStatus]);

  const handleTestConnection = useCallback(async () => {
    if (testingConnection) return;
    setTestingConnection(true);
    setTestFeedback(null);
    try {
      const status = await testBitgetConnection();
      applyAccountStatus(status);
      if (status.connected && !status.error) {
        setTestFeedback({
          ok: true,
          text: `CONNECTÉ ✅ - Solde: ${formatUsdt(status.soldeUsdt, 2)}`,
        });
      } else {
        setTestFeedback({
          ok: false,
          text: status.error || 'Connexion Bitget échouée',
        });
      }
    } finally {
      setTestingConnection(false);
    }
  }, [applyAccountStatus, testingConnection]);

  // Poll real Bitget Spot USDT balance on mount and every 10s
  useEffect(() => {
    let mounted = true;
    const poll = async () => {
      if (!mounted) return;
      await refreshAccountBalance();
    };
    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, 10_000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [refreshAccountBalance]);

  /**
   * Real-time Bitget Public API v2 polling every 2 seconds (no API key, no lag).
   * Prevents overlapping requests and cleanly aborts on unmount.
   */
  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    const refresh = async () => {
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;
      try {
        const nextSnap = await fetchBitgetSnapshot(snapshotRef.current, controller.signal);
        if (!mounted) return;
        snapshotRef.current = nextSnap;
        setSnapshot(nextSnap);
        setFeedError(null);
        applySnapshotQuotes(nextSnap, investmentRef.current, slippageBufferRef.current);
      } catch (err) {
        if (!mounted || (err instanceof DOMException && err.name === 'AbortError')) return;
        const message = err instanceof Error ? err.message : 'Erreur Bitget API';
        setFeedError(message);
      } finally {
        isFetchingRef.current = false;
      }
    };

    void refresh();
    const timer = window.setInterval(() => {
      if (isRunningRef.current || appMode === 'manual') {
        void refresh();
      }
    }, BITGET_REFRESH_MS);

    return () => {
      mounted = false;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [applySnapshotQuotes, appMode]);

  const recalcImmediateFromSnapshot = (nextInv: number, nextBuffer: number) => {
    const snap = snapshotRef.current;
    if (!snap) return;
    applySnapshotQuotes(snap, nextInv, nextBuffer);
  };

  const handleResetSnapshot = () => {
    const snap = snapshotRef.current;
    if (!snap) return;
    const rebaselined = resetBitgetSnapshot(snap);
    snapshotRef.current = rebaselined;
    setSnapshot(rebaselined);
    applySnapshotQuotes(rebaselined, simState.investment, slippageBufferPct);
    setSnapshotFlash(true);
    window.setTimeout(() => setSnapshotFlash(false), 1200);
  };

  const handleRateChange = (raw: string) => {
    setRateInput(raw);
    const parsed = parseFloat(raw.replace(/\s+/g, ''));
    if (Number.isFinite(parsed) && parsed >= 100 && parsed <= 100_000) {
      setSimState((prev) => ({
        ...prev,
        arRate: parsed,
      }));
      setInvestmentArInput(String(Math.round(simState.investment * parsed)));
    }
  };

  const handleSlippageBufferChange = (raw: string) => {
    setSlippageInput(raw);
    const parsed = parseFloat(raw.replace(/\s+/g, ''));
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 5) {
      setSimState((prev) => ({
        ...prev,
        slippageBufferPct: parsed,
      }));
      recalcImmediateFromSnapshot(simState.investment, parsed);
    }
  };

  const handleInvestmentArChange = (raw: string) => {
    setInvestmentArInput(raw);
    const numericAr = parseFloat(raw.replace(/\s+/g, ''));
    if (Number.isFinite(numericAr) && numericAr > 0) {
      const nextUsdt = numericAr / simState.arRate;
      setSimState((prev) => ({
        ...prev,
        investment: nextUsdt,
        investmentPct: null,
      }));
      recalcImmediateFromSnapshot(nextUsdt, slippageBufferPct);
    }
  };

  const applyInvestmentPercent = (pct: number) => {
    if (realSolde <= 0) {
      setInvestmentArInput('0');
      setSimState((prev) => ({
        ...prev,
        investment: 0,
        investmentPct: pct,
      }));
      recalcImmediateFromSnapshot(0, slippageBufferPct);
      return;
    }
    const computedUsdt = Math.max(0.01, (realSolde * pct) / 100);
    const clampedUsdt = Math.min(realSolde, computedUsdt);
    setInvestmentArInput(String(Math.round(clampedUsdt * simState.arRate)));
    setSimState((prev) => ({
      ...prev,
      investment: clampedUsdt,
      investmentPct: pct,
    }));
    recalcImmediateFromSnapshot(clampedUsdt, slippageBufferPct);
  };

  // Execute a real triangle sequence of Bitget MARKET orders (USDT -> A -> B -> USDT)
  const executeClaim = useCallback(
    async (id: StrategyId, originMode: ClaimMode) => {
      if (orderBusyRef.current) return;
      if (!accountConfiguredRef.current) {
        setOrderError('CLÉ MANQUANTE');
        return;
      }

      const currentQuote = id === 'TS1' ? ts1Quote : ts2Quote;
      if (!currentQuote) return;
      const currentConfig = id === 'TS1' ? simState.ts1Config : simState.ts2Config;
      const targetUsdt = getTargetUsdt(currentConfig, simState.investment, simState.arRate);

      if (
        !Number.isFinite(targetUsdt) ||
        targetUsdt <= 0 ||
        simState.investment <= 0 ||
        simState.investment > realSoldeRef.current ||
        currentQuote.liquidityLevel === 'Low' ||
        currentQuote.netProfit <= 0 ||
        currentQuote.netProfit < targetUsdt
      ) {
        return;
      }

      orderBusyRef.current = true;
      setOrderBusy(true);
      setOrderError(null);

      try {
        const startUsdt = simState.investment;

        // Leg 1 (MARKET): USDT -> Coin A
        const leg1 = await placeBitgetMarketOrder(
          `${currentQuote.coinA}USDT`,
          'buy',
          startUsdt
        );
        if (!leg1.ok) {
          setOrderError(`BUY ${currentQuote.coinA}USDT refusé: ${leg1.error || 'Erreur'}`);
          return;
        }

        const estQtyA =
          currentQuote.askA > 0
            ? (startUsdt * (1 - FEE_PER_LEG_RATE)) / currentQuote.askA
            : 0;
        let estQtyB = currentQuote.qtyB * (1 - FEE_PER_LEG_RATE);

        // Leg 2 (MARKET): Coin A -> Coin B
        if (currentQuote.crossDirection === 'SELL_CROSS') {
          const leg2 = await placeBitgetMarketOrder(currentQuote.crossSymbol, 'sell', estQtyA);
          if (!leg2.ok) {
            setOrderError(`SELL 01 ${currentQuote.crossSymbol} refusé: ${leg2.error || 'Erreur'}`);
            return;
          }
          estQtyB = estQtyA * currentQuote.crossRate * (1 - FEE_PER_LEG_RATE);
        } else if (currentQuote.crossDirection === 'BUY_CROSS') {
          const leg2 = await placeBitgetMarketOrder(currentQuote.crossSymbol, 'buy', estQtyA);
          if (!leg2.ok) {
            setOrderError(`SELL 01 ${currentQuote.crossSymbol} refusé: ${leg2.error || 'Erreur'}`);
            return;
          }
          estQtyB = estQtyA * currentQuote.crossRate * (1 - FEE_PER_LEG_RATE);
        } else {
          const leg2a = await placeBitgetMarketOrder(`${currentQuote.coinA}USDT`, 'sell', estQtyA);
          if (!leg2a.ok) {
            setOrderError(`SELL 01 ${currentQuote.coinA}USDT refusé: ${leg2a.error || 'Erreur'}`);
            return;
          }
          const midUsdt = estQtyA * currentQuote.bidA * (1 - FEE_PER_LEG_RATE);
          const leg2b = await placeBitgetMarketOrder(`${currentQuote.coinB}USDT`, 'buy', midUsdt);
          if (!leg2b.ok) {
            setOrderError(`SELL 01 ${currentQuote.coinB}USDT refusé: ${leg2b.error || 'Erreur'}`);
            return;
          }
          estQtyB =
            currentQuote.askB > 0
              ? (midUsdt * (1 - FEE_PER_LEG_RATE)) / currentQuote.askB
              : 0;
        }

        // Leg 3 (MARKET): Coin B -> USDT
        const leg3 = await placeBitgetMarketOrder(`${currentQuote.coinB}USDT`, 'sell', estQtyB);
        if (!leg3.ok) {
          setOrderError(`SELL 02 ${currentQuote.coinB}USDT refusé: ${leg3.error || 'Erreur'}`);
          return;
        }

        const realizedProfit = currentQuote.netProfit;

        const entry: HistoryEntry = {
          id: `${id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: formatTime(new Date()),
          strategy: id,
          coinA: currentQuote.coinA,
          coinB: currentQuote.coinB,
          investment: startUsdt,
          netProfit: realizedProfit,
          netProfitPct: currentQuote.netProfitPct,
          mode: originMode,
          status: 'Exécuté',
          orderType: 'MARKET',
          crossSymbol: currentQuote.crossSymbol,
        };

        setSimState((prev) => {
          const nextHistory = [entry, ...prev.history];
          const nextSummary = summarizeHistory(nextHistory);
          return {
            ...prev,
            claimCount: nextSummary.claimCount,
            totalProfit: nextSummary.totalProfit,
            totalLoss: nextSummary.totalLoss,
            history: nextHistory,
          };
        });

        const modeTag = originMode === 'robot' ? 'Robot' : 'Manuel';
        const flashText = `${formatSignedAr(realizedProfit, simState.arRate)} (${modeTag} · MARKET)`;

        if (id === 'TS1') {
          setTs1Flash(flashText);
          window.setTimeout(() => setTs1Flash(null), 1600);
        } else {
          setTs2Flash(flashText);
          window.setTimeout(() => setTs2Flash(null), 1600);
        }

        await refreshAccountBalance();
      } finally {
        orderBusyRef.current = false;
        setOrderBusy(false);
      }
    },
    [refreshAccountBalance, simState, ts1Quote, ts2Quote]
  );

  const executeClaimRef = useRef(executeClaim);
  executeClaimRef.current = executeClaim;

  const ts1TargetUsdt = getTargetUsdt(simState.ts1Config, simState.investment, simState.arRate);
  const isTs1Ready =
    appMode === 'auto' &&
    accountStatus.configured &&
    !orderBusy &&
    ts1Quote !== null &&
    Number.isFinite(ts1TargetUsdt) &&
    ts1TargetUsdt > 0 &&
    simState.investment > 0 &&
    simState.investment <= realSolde &&
    ts1Quote.liquidityLevel !== 'Low' &&
    ts1Quote.netProfit > 0 &&
    ts1Quote.netProfit >= ts1TargetUsdt;

  const ts2TargetUsdt = getTargetUsdt(simState.ts2Config, simState.investment, simState.arRate);
  const isTs2Ready =
    appMode === 'auto' &&
    accountStatus.configured &&
    !orderBusy &&
    ts2Quote !== null &&
    Number.isFinite(ts2TargetUsdt) &&
    ts2TargetUsdt > 0 &&
    simState.investment > 0 &&
    simState.investment <= realSolde &&
    ts2Quote.liquidityLevel !== 'Low' &&
    ts2Quote.netProfit > 0 &&
    ts2Quote.netProfit >= ts2TargetUsdt;

  // Auto-claim only when in AUTO mode, robot running, Net Profit > 0, and Liquidity !== Low
  useEffect(() => {
    if (appMode !== 'auto' || simState.claimMode !== 'robot' || !isRobotRunning || !isTs1Ready)
      return;
    if (autoClaimLockRef.current.TS1) return;

    autoClaimLockRef.current.TS1 = true;
    const timer = window.setTimeout(() => {
      if (isRunningRef.current) {
        executeClaimRef.current('TS1', 'robot');
      }
      autoClaimLockRef.current.TS1 = false;
    }, 450);

    return () => {
      window.clearTimeout(timer);
      autoClaimLockRef.current.TS1 = false;
    };
  }, [appMode, isTs1Ready, simState.claimMode, isRobotRunning, simState.claimCount]);

  useEffect(() => {
    if (appMode !== 'auto' || simState.claimMode !== 'robot' || !isRobotRunning || !isTs2Ready)
      return;
    if (autoClaimLockRef.current.TS2) return;

    autoClaimLockRef.current.TS2 = true;
    const timer = window.setTimeout(() => {
      if (isRunningRef.current) {
        executeClaimRef.current('TS2', 'robot');
      }
      autoClaimLockRef.current.TS2 = false;
    }, 450);

    return () => {
      window.clearTimeout(timer);
      autoClaimLockRef.current.TS2 = false;
    };
  }, [appMode, isTs2Ready, simState.claimMode, isRobotRunning, simState.claimCount]);

  // Live dynamic best B for the currently held A (re-evaluated every 2s, NEVER locked)
  const liveBestBForHeld = useMemo(() => {
    if (!snapshot || manualPos.step !== 'HOLDING_A') return null;
    return pickBestCoinBForA(snapshot, manualPos.coinA, manualPos.qtyA);
  }, [snapshot, manualPos]);

  // Read-only robot choice preview shown in MANUEL mode (live every 2s)
  const manualRobotDisplayA =
    manualPos.step === 'HOLDING_A' ? manualPos.coinA : ts1Quote?.coinA ?? '--';
  const manualRobotDisplayB =
    manualPos.step === 'HOLDING_A'
      ? liveBestBForHeld?.coinB.symbol ?? '--'
      : ts1Quote?.coinB ?? '--';

  const manualQuote = useMemo(() => {
    if (!snapshot) return null;
    if (manualPos.step === 'HOLDING_A') {
      const cA = snapshot.usdtCoins[manualPos.coinA];
      const cB = liveBestBForHeld?.coinB;
      if (!cA || !cB) return null;
      return evaluateTriangleQuote(snapshot, manualPos.startUsdt, cA, cB, slippageBufferPct, 2);
    }
    return ts1Quote;
  }, [snapshot, manualPos, liveBestBForHeld, slippageBufferPct, ts1Quote]);

  // MANUEL BUY (left green button): Robot picks the BEST A (-% vs USDT) right now & executes 01 real MARKET order USDT -> A
  const handleManualBuy = async () => {
    if (orderBusyRef.current) return;
    if (!accountStatus.configured) {
      setOrderError('CLÉ MANQUANTE');
      return;
    }
    if (manualPos.step !== 'IDLE' || !snapshot) return;
    if (simState.investment <= 0 || simState.investment > realSolde) return;

    const { ts1: bestNow } = findBestTriangles(snapshot, simState.investment, slippageBufferPct);
    if (!bestNow) return;
    const coinA = snapshot.usdtCoins[bestNow.coinA];
    if (!coinA) return;

    orderBusyRef.current = true;
    setOrderBusy(true);
    setOrderError(null);

    try {
      const startUsdt = simState.investment;
      const buyRes = await placeBitgetMarketOrder(`${coinA.symbol}USDT`, 'buy', startUsdt);
      if (!buyRes.ok) {
        setOrderError(`BUY ${coinA.symbol}USDT refusé: ${buyRes.error || 'Erreur'}`);
        return;
      }

      const buyFeeUsdt = roundUsdt3(startUsdt * FEE_PER_LEG_RATE);
      const netUsdtForA = Math.max(0, startUsdt - buyFeeUsdt);
      const qtyA = coinA.ask > 0 ? netUsdtForA / coinA.ask : 0;

      setManualPos({
        step: 'HOLDING_A',
        coinA: coinA.symbol,
        coinB: '', // B is NEVER locked ahead of time — picked dynamically at SELL click
        startUsdt,
        buyPriceA: coinA.ask,
        qtyA,
        buyFeeUsdt,
        sell01Rate: 0,
        qtyB: 0,
        sell01FeeUsdt: 0,
        crossSymbol: bestNow.crossSymbol,
        openedAt: formatTime(new Date()),
      });
      setManualLastResult(null);
      setManualStepLogs([`BUY FAIT: USDT -> ${coinA.symbol}`]);
      await refreshAccountBalance();
    } finally {
      orderBusyRef.current = false;
      setOrderBusy(false);
    }
  };

  // MANUEL SELL (right red button): Robot picks the BEST B (+% vs USDT) right now & executes 02 real MARKET orders: SELL 01 (A->B) + SELL 02 (B->USDT)
  const handleManualSell = async () => {
    if (orderBusyRef.current) return;
    if (!accountStatus.configured) {
      setOrderError('CLÉ MANQUANTE');
      return;
    }
    if (manualPos.step !== 'HOLDING_A' || !snapshot) return;
    const bestB = pickBestCoinBForA(snapshot, manualPos.coinA, manualPos.qtyA);
    if (!bestB) return;

    const { coinB, cross, qtyB: estQtyB, endUsdt } = bestB;
    const coinAState = snapshot.usdtCoins[manualPos.coinA];
    if (!coinAState) return;

    orderBusyRef.current = true;
    setOrderBusy(true);
    setOrderError(null);

    try {
      let actualQtyB = estQtyB;

      // SELL 01 (MARKET): A -> B
      if (cross.direction === 'SELL_CROSS') {
        const s1 = await placeBitgetMarketOrder(cross.crossSymbol, 'sell', manualPos.qtyA);
        if (!s1.ok) {
          setOrderError(`SELL 01 ${cross.crossSymbol} refusé: ${s1.error || 'Erreur'}`);
          return;
        }
      } else if (cross.direction === 'BUY_CROSS') {
        const s1 = await placeBitgetMarketOrder(cross.crossSymbol, 'buy', manualPos.qtyA);
        if (!s1.ok) {
          setOrderError(`SELL 01 ${cross.crossSymbol} refusé: ${s1.error || 'Erreur'}`);
          return;
        }
      } else {
        const s1a = await placeBitgetMarketOrder(
          `${manualPos.coinA}USDT`,
          'sell',
          manualPos.qtyA
        );
        if (!s1a.ok) {
          setOrderError(`SELL 01 ${manualPos.coinA}USDT refusé: ${s1a.error || 'Erreur'}`);
          return;
        }
        const midUsdt = manualPos.qtyA * coinAState.bid * (1 - FEE_PER_LEG_RATE);
        const s1b = await placeBitgetMarketOrder(`${coinB.symbol}USDT`, 'buy', midUsdt);
        if (!s1b.ok) {
          setOrderError(`SELL 01 ${coinB.symbol}USDT refusé: ${s1b.error || 'Erreur'}`);
          return;
        }
        actualQtyB = coinB.ask > 0 ? (midUsdt * (1 - FEE_PER_LEG_RATE)) / coinB.ask : 0;
      }

      // SELL 02 (MARKET): B -> USDT
      const s2 = await placeBitgetMarketOrder(`${coinB.symbol}USDT`, 'sell', actualQtyB);
      if (!s2.ok) {
        setOrderError(`SELL 02 ${coinB.symbol}USDT refusé: ${s2.error || 'Erreur'}`);
        return;
      }

      const netProfit = roundUsdt3(endUsdt - manualPos.startUsdt);
      const netProfitPct =
        manualPos.startUsdt > 0 ? (netProfit / manualPos.startUsdt) * 100 : 0;

      const entry: HistoryEntry = {
        id: `MANUEL-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: formatTime(new Date()),
        strategy: 'MANUEL',
        coinA: manualPos.coinA,
        coinB: coinB.symbol,
        investment: manualPos.startUsdt,
        netProfit,
        netProfitPct,
        mode: 'manual',
        status: 'Exécuté',
        orderType: 'MARKET',
        crossSymbol: cross.crossSymbol,
      };

      setSimState((prev) => {
        const nextHistory = [entry, ...prev.history];
        const nextSummary = summarizeHistory(nextHistory);
        return {
          ...prev,
          claimCount: nextSummary.claimCount,
          totalProfit: nextSummary.totalProfit,
          totalLoss: nextSummary.totalLoss,
          history: nextHistory,
        };
      });

      setManualStepLogs([
        `BUY FAIT: USDT -> ${manualPos.coinA}`,
        `SELL 01 FAIT (${manualPos.coinA} -> ${coinB.symbol})`,
        `SELL 02 FAIT - RETOUR USDT`,
      ]);
      setManualLastResult({
        coinA: manualPos.coinA,
        coinB: coinB.symbol,
        netProfit,
        netProfitPct,
        endUsdt: roundUsdt3(endUsdt),
      });
      setManualPos(IDLE_MANUAL_POSITION);
      await refreshAccountBalance();
    } finally {
      orderBusyRef.current = false;
      setOrderBusy(false);
    }
  };

  const handleResetHistory = () => {
    const freshInv =
      realSolde > 0
        ? Math.min(realSolde, Math.max(0.01, (realSolde * DEFAULT_INVESTMENT_PCT) / 100))
        : 0;
    const fresh: PersistedSimulatorState = {
      solde: realSolde,
      investment: freshInv,
      investmentPct: DEFAULT_INVESTMENT_PCT,
      arRate: simState.arRate,
      slippageBufferPct: simState.slippageBufferPct ?? DEFAULT_SLIPPAGE_BUFFER_PCT,
      claimCount: 0,
      totalProfit: 0,
      totalLoss: 0,
      claimMode: simState.claimMode,
      history: [],
      ts1Config: DEFAULT_TS1_CONFIG,
      ts2Config: DEFAULT_TS2_CONFIG,
    };
    setSimState(fresh);
    setManualPos(IDLE_MANUAL_POSITION);
    setManualStepLogs([]);
    setManualLastResult(null);
    setOrderError(null);
    setInvestmentArInput(String(Math.round(freshInv * simState.arRate)));
    setConfirmReset(false);
    if (snapshotRef.current) {
      applySnapshotQuotes(snapshotRef.current, freshInv, slippageBufferPct);
    }
  };

  const investmentTooHigh = realSolde > 0 && simState.investment > realSolde;
  const lastSyncTime = snapshot ? formatTime(new Date(snapshot.updatedAt)) : '--:--:--';

  // Estimated live value of an open manual position (holding Coin A after BUY)
  const manualHoldingEstUsdt = useMemo(() => {
    if (!snapshot || manualPos.step !== 'HOLDING_A') return 0;
    const cA = snapshot.usdtCoins[manualPos.coinA];
    return cA ? manualPos.qtyA * cA.bid : 0;
  }, [snapshot, manualPos]);

  return (
    <div className="akanga-plumage-bg animate-screen-enter min-h-dvh text-slate-100">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#00E676]/20 bg-[#050A08]/92 backdrop-blur-md">
        <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-2 px-3 sm:h-14 sm:px-6">
          <AkangaHeaderLogo />

          {accountChecked && accountStatus.connected && !accountStatus.error ? (
            <span className="hidden font-mono text-xs font-bold text-[#00E676] sm:inline">
              CONNECTÉ BITGET ✅
            </span>
          ) : (
            <span className="hidden text-xs text-emerald-300/75 sm:inline">
              Bitget Live · MARKET · Ar / USDT
            </span>
          )}

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onOpenIntro}
              className="flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#00E676]/30 px-2.5 text-[11px] font-medium whitespace-nowrap text-emerald-200 transition-colors hover:border-[#00E676] hover:bg-[#00E676]/10 focus-visible:outline-2 focus-visible:outline-[#00E676] sm:min-h-[38px] sm:px-3 sm:text-xs"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#00E676]" />
              <span>Guide</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmReset((v) => !v)}
              className="flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 px-2.5 text-[11px] font-medium whitespace-nowrap text-slate-300 transition-colors hover:border-red-400/50 hover:text-red-300 focus-visible:outline-2 focus-visible:outline-[#00E676] sm:min-h-[38px] sm:px-3 sm:text-xs"
              aria-label="Réinitialiser l'historique et les paramètres"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Réinitialiser</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-6xl space-y-3.5 px-2 py-3.5 sm:space-y-5 sm:px-6 sm:py-7">
        {/* Inline Reset Confirmation */}
        {confirmReset && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[#00E676]/45 bg-[#00E676]/[0.07] px-3.5 py-2.5 text-xs sm:rounded-xl sm:px-4 sm:py-3 sm:text-sm">
            <p className="text-slate-200">
              Effacer l&apos;historique et réinitialiser les réglages Take Profit ? (Le solde Bitget réel reste inchangé.)
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[34px] cursor-pointer rounded-lg border border-white/15 px-3 text-xs font-medium text-slate-300 hover:bg-white/5"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleResetHistory}
                className="min-h-[34px] cursor-pointer rounded-lg bg-[#00E676] px-3 text-xs font-bold text-[#04120B] hover:bg-emerald-300"
              >
                Confirmer
              </button>
            </div>
          </div>
        )}

        {/* SINGLE MENU VIEW HEADER + TOP AUTO / MANUEL SWITCH */}
        <nav aria-label="Menu principal" className="relative px-1 pb-1">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex min-w-0 flex-wrap items-baseline font-display text-sm font-bold tracking-tight text-slate-50 sm:text-lg">
              <span>01. Triangle Spécial</span>
              <span className="ml-1.5 text-[11px] font-medium text-[#00E676] sm:text-sm">
                (Bitget 20 coins)
              </span>
            </span>

            {/* AUTO / MANUEL Toggle */}
            <div
              role="group"
              aria-label="Choisir le mode AUTO ou MANUEL"
              className="grid shrink-0 grid-cols-2 gap-1 rounded-lg border border-[#00E676]/35 bg-[#050A08] p-0.5 sm:p-1"
            >
              <button
                type="button"
                onClick={() => setAppMode('auto')}
                className={`min-h-[30px] cursor-pointer rounded-md px-2.5 text-[10.5px] font-extrabold tracking-wide whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#00E676] sm:min-h-[34px] sm:px-4 sm:text-xs ${
                  appMode === 'auto'
                    ? 'bg-[#00E676] text-[#04120B]'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                AUTO
              </button>
              <button
                type="button"
                onClick={() => setAppMode('manual')}
                className={`min-h-[30px] cursor-pointer rounded-md px-2.5 text-[10.5px] font-extrabold tracking-wide whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#00E676] sm:min-h-[34px] sm:px-4 sm:text-xs ${
                  appMode === 'manual'
                    ? 'bg-[#00E676] text-[#04120B]'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                MANUEL
              </button>
            </div>
          </div>
          <div aria-hidden="true" className="akanga-feather-rule mt-2 h-[3px] w-full opacity-80" />
        </nav>

        {/* Live Bitget Feed Notice (only shown if API errors) */}
        {feedError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-red-400/40 bg-red-500/[0.08] px-3 py-2 text-xs text-red-300"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-400" />
            <span>API Bitget indisponible ({feedError}) — nouvelle tentative dans 2s...</span>
          </div>
        )}

        {/* Real Order Error Banner (if Bitget rejects an order or keys missing) */}
        {orderError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg border border-red-400/45 bg-red-500/[0.1] px-3 py-2 text-xs text-red-200"
          >
            <span className="flex items-center gap-2 font-mono font-bold">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-400" />
              <span>{orderError}</span>
            </span>
            <button
              type="button"
              onClick={() => setOrderError(null)}
              className="cursor-pointer rounded border border-red-400/30 px-2 py-0.5 text-[10px] text-red-200 hover:bg-red-500/20"
            >
              OK
            </button>
          </div>
        )}

        {/* 1. TOP SUMMARY BOX ("01" Rectangle Frame — Solde Bitget Réel + Investissement Side-by-Side + Taux + Buffer Slippage) */}
        <section
          aria-label="Solde et Investissement"
          className="rounded-lg border border-[#00E676]/40 bg-[#09120E]/95 p-2.5 sm:rounded-xl sm:p-5"
        >
          <div className="grid grid-cols-[minmax(0,0.84fr)_minmax(0,1.16fr)] items-stretch gap-2.5 sm:grid-cols-[1fr_1.25fr] sm:gap-6">
            {/* LEFT SIDE: SOLDE BITGET RÉEL (Ar + USDT) + TESTER CONNEXION */}
            <div className="flex min-w-0 flex-col justify-between border-r border-[#00E676]/20 pr-2.5 sm:pr-6">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-[9px] font-bold tracking-[0.14em] text-[#00E676] uppercase sm:text-xs">
                    Solde
                  </p>
                  {accountChecked && !accountStatus.configured && (
                    <span className="rounded border border-red-400/50 bg-red-500/15 px-1.5 py-0.5 font-mono text-[8px] font-extrabold tracking-wide text-red-300 uppercase sm:text-[10px]">
                      CLÉ MANQUANTE
                    </span>
                  )}
                  {accountChecked && accountStatus.configured && accountStatus.error && (
                    <span className="rounded border border-amber-400/55 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[8px] font-extrabold tracking-wide text-amber-200 uppercase sm:text-[10px]">
                      ERREUR BITGET
                    </span>
                  )}
                  {accountChecked && accountStatus.connected && !accountStatus.error && (
                    <span className="rounded border border-[#00E676]/50 bg-[#00E676]/15 px-1.5 py-0.5 font-mono text-[8px] font-extrabold tracking-wide text-[#00E676] uppercase sm:text-[10px]">
                      CONNECTÉ BITGET ✅
                    </span>
                  )}
                </div>
                <p className="mt-1 font-mono text-[clamp(1.05rem,4.4vw,2.35rem)] leading-tight font-bold tracking-tight text-slate-50 tabular-nums">
                  {formatArNumber(realSolde, simState.arRate)}{' '}
                  <span className="text-[11px] font-bold text-[#00E676] sm:text-base">
                    Ar
                  </span>
                </p>
                <p className="mt-0.5 font-mono text-[10px] font-semibold text-emerald-300/90 tabular-nums sm:text-sm">
                  {formatUsdt(realSolde, 2)}
                </p>
              </div>

              <div className="mt-2 space-y-1.5">
                <p
                  className={`text-[8.5px] leading-snug break-words sm:text-xs ${
                    !accountChecked
                      ? 'text-slate-400'
                      : !accountStatus.configured || accountStatus.error
                      ? 'font-semibold text-red-300'
                      : 'text-slate-400'
                  }`}
                >
                  {!accountChecked
                    ? 'Vérification connexion Bitget...'
                    : accountStatus.error
                    ? accountStatus.error
                    : `Bitget réel · ${accountStatus.assetsCount ?? 0} actif(s) · ${lastSyncTime}`}
                </p>

                <button
                  type="button"
                  onClick={() => void handleTestConnection()}
                  disabled={testingConnection}
                  className="inline-flex min-h-[28px] cursor-pointer items-center gap-1.5 rounded-md border border-[#00E676]/40 bg-[#050A08] px-2 py-1 font-mono text-[9px] font-bold text-[#00E676] transition-colors hover:border-[#00E676] hover:bg-[#00E676]/12 disabled:cursor-wait disabled:opacity-60 sm:min-h-[32px] sm:px-3 sm:text-[11px]"
                >
                  {testingConnection ? (
                    <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                  ) : (
                    <Wifi className="h-3 w-3 shrink-0" />
                  )}
                  <span>Tester Connexion Bitget</span>
                </button>

                {testFeedback && (
                  <p
                    role="status"
                    className={`rounded border px-2 py-1 font-mono text-[9px] font-bold break-words sm:text-[11px] ${
                      testFeedback.ok
                        ? 'border-[#00E676]/50 bg-[#00E676]/12 text-[#00E676]'
                        : 'border-red-400/50 bg-red-500/12 text-red-300'
                    }`}
                  >
                    {testFeedback.text}
                  </p>
                )}
              </div>
            </div>

            {/* RIGHT SIDE: INVESTISSEMENT (Ar + USDT) + 2 ROWS OF QUICK % BUTTONS */}
            <div className="flex min-w-0 flex-col justify-between gap-1.5 sm:gap-2.5">
              <div className="flex items-center justify-between gap-1">
                <label
                  htmlFor="investment-input"
                  className="text-[9px] font-bold tracking-[0.12em] text-[#00E676] uppercase sm:text-xs"
                >
                  Investissement
                </label>
                {simState.investmentPct !== null && (
                  <span className="font-mono text-[8.5px] font-semibold text-emerald-300 tabular-nums sm:text-[11px]">
                    {simState.investmentPct}% du solde
                  </span>
                )}
              </div>

              <div className="space-y-0.5">
                <div className="relative">
                  <input
                    id="investment-input"
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="1000"
                    value={investmentArInput}
                    onChange={(e) => handleInvestmentArChange(e.target.value)}
                    className={`font-mono min-h-[32px] w-full rounded border bg-[#050A08] py-1 pr-9 pl-2 text-xs font-bold text-slate-50 tabular-nums transition-colors focus:outline-none sm:min-h-[40px] sm:rounded-lg sm:pr-11 sm:pl-3 sm:text-sm ${
                      investmentTooHigh
                        ? 'border-red-500/75 focus:border-red-400'
                        : 'border-[#00E676]/35 focus:border-[#00E676]'
                    }`}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 font-mono text-[9.5px] font-bold text-[#00E676] sm:right-3 sm:text-xs">
                    Ar
                  </span>
                </div>
                <p className="text-right font-mono text-[9.5px] font-semibold text-emerald-300/90 tabular-nums sm:text-xs">
                  ≈ {formatUsdt(simState.investment, 2)}
                </p>
              </div>

              {/* Row 1: 1% to 100% quick selector */}
              <div
                role="group"
                aria-label="Pourcentage rapide 1% à 100%"
                className="grid grid-cols-5 gap-1"
              >
                {PCT_ROW_1.map((pct) => {
                  const active = simState.investmentPct === pct;
                  return (
                    <button
                      key={`r1-${pct}`}
                      type="button"
                      onClick={() => applyInvestmentPercent(pct)}
                      className={`min-h-[22px] cursor-pointer rounded border font-mono text-[8.5px] font-bold tabular-nums transition-colors focus-visible:outline-1 focus-visible:outline-[#00E676] sm:min-h-[28px] sm:text-[11px] ${
                        active
                          ? 'border-[#00E676] bg-[#00E676] text-[#04120B]'
                          : 'border-[#00E676]/20 bg-[#050A08] text-slate-300 hover:border-[#00E676]/60 hover:text-[#00E676]'
                      }`}
                    >
                      {pct}%
                    </button>
                  );
                })}
              </div>

              {/* Row 2: 10% to 100% quick selector */}
              <div
                role="group"
                aria-label="Pourcentage rapide 10% à 100%"
                className="grid grid-cols-4 gap-1"
              >
                {PCT_ROW_2.map((pct) => {
                  const active = simState.investmentPct === pct;
                  return (
                    <button
                      key={`r2-${pct}`}
                      type="button"
                      onClick={() => applyInvestmentPercent(pct)}
                      className={`min-h-[22px] cursor-pointer rounded border font-mono text-[8.5px] font-bold tabular-nums transition-colors focus-visible:outline-1 focus-visible:outline-[#00E676] sm:min-h-[28px] sm:text-[11px] ${
                        active
                          ? 'border-[#00E676] bg-[#00E676] text-[#04120B]'
                          : 'border-[#00E676]/20 bg-[#050A08] text-emerald-200/80 hover:border-[#00E676]/60 hover:text-[#00E676]'
                      }`}
                    >
                      {pct}%
                    </button>
                  );
                })}
              </div>

              {investmentTooHigh && (
                <p className="text-[9px] font-medium text-red-400 sm:text-[11px]">
                  Dépasse le solde ({formatAr(realSolde, simState.arRate)})
                </p>
              )}
            </div>
          </div>

          {/* Bottom config bar: Taux (1 USDT = ... Ar) · Slippage Buffer (%) · Snapshot USDT=0.00% */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#00E676]/15 pt-2 sm:mt-4 sm:pt-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <label className="flex items-center gap-1 text-[9.5px] font-medium text-slate-300 sm:text-xs">
                <span className="whitespace-nowrap">Taux (1 USDT =</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="100"
                  max="100000"
                  step="50"
                  value={rateInput}
                  onChange={(e) => handleRateChange(e.target.value)}
                  className="w-[60px] rounded border border-[#00E676]/30 bg-[#050A08] px-1 py-0.5 text-center font-mono text-[9.5px] font-bold text-[#00E676] tabular-nums focus:border-[#00E676] focus:outline-none sm:w-[74px] sm:py-1 sm:text-xs"
                  aria-label="Taux de conversion 1 USDT en Ariary"
                />
                <span className="font-mono font-bold text-[#00E676]">Ar)</span>
              </label>

              <label className="flex items-center gap-1 text-[9.5px] font-medium text-slate-300 sm:text-xs">
                <span className="whitespace-nowrap">Buffer slippage</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="5"
                  step="0.02"
                  value={slippageInput}
                  onChange={(e) => handleSlippageBufferChange(e.target.value)}
                  className="w-[48px] rounded border border-[#00E676]/30 bg-[#050A08] px-1 py-0.5 text-center font-mono text-[9.5px] font-bold text-slate-100 tabular-nums focus:border-[#00E676] focus:outline-none sm:w-[58px] sm:py-1 sm:text-xs"
                  aria-label="Marge de slippage configurable en pourcentage"
                />
                <span className="font-mono text-slate-400">%</span>
              </label>
            </div>

            <button
              type="button"
              onClick={handleResetSnapshot}
              disabled={!snapshot}
              className={`flex min-h-[28px] cursor-pointer items-center gap-1 rounded border px-2 font-mono text-[9.5px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-1 focus-visible:outline-[#00E676] disabled:opacity-50 sm:text-[11px] ${
                snapshotFlash
                  ? 'border-[#00E676] bg-[#00E676]/20 text-[#00E676]'
                  : 'border-[#00E676]/25 bg-[#050A08] text-emerald-300 hover:border-[#00E676]'
              }`}
              title="Réinitialiser la référence des prix Bitget à USDT = 0.00%"
            >
              <Crosshair className="h-3 w-3 shrink-0" />
              <span>{snapshotFlash ? 'Réf. 0.00% capturée' : 'Snapshot 0.00%'}</span>
            </button>
          </div>
        </section>

        {/* 2. STATS ROW (+ ROBOT CONTROLS WHEN IN AUTO MODE) */}
        <section
          aria-label="Statistiques et contrôles du robot"
          className="rounded-lg border border-[#00E676]/30 bg-[#09120E]/95 p-2.5 sm:rounded-xl sm:p-4"
        >
          <div className={appMode === 'auto' ? 'border-b border-[#00E676]/15 pb-2.5 sm:pb-3.5' : ''}>
            <table className="w-full table-fixed border-collapse text-center">
              <thead>
                <tr className="text-[9.5px] font-medium text-slate-400 sm:text-xs">
                  <th className="border-r border-[#00E676]/15 px-1 pb-1 font-medium">
                    Nombre du Claim
                  </th>
                  <th className="border-r border-[#00E676]/15 px-1 pb-1 font-medium">
                    Profit
                  </th>
                  <th className="px-1 pb-1 font-medium">Perte</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border-r border-[#00E676]/15 px-1 pt-0.5 font-mono text-base font-bold text-slate-50 tabular-nums sm:text-2xl">
                    {summary.claimCount}
                  </td>
                  <td className="border-r border-[#00E676]/15 px-1 pt-0.5 font-mono text-xs font-bold text-[#00E676] tabular-nums sm:text-xl">
                    <div>
                      <span>+{formatSpaceInt(summary.totalProfit * simState.arRate)}</span>
                      <span className="ml-0.5 text-[8.5px] font-medium opacity-85 sm:ml-1 sm:text-xs">
                        Ar
                      </span>
                    </div>
                    <div className="mt-0.5 text-[9px] font-semibold text-emerald-300/85 sm:text-xs">
                      +{formatUsdtNumber(summary.totalProfit, 2)} USDT
                    </div>
                  </td>
                  <td className="px-1 pt-0.5 font-mono text-xs font-bold text-red-400 tabular-nums sm:text-xl">
                    <div>
                      <span>-{formatSpaceInt(summary.totalLoss * simState.arRate)}</span>
                      <span className="ml-0.5 text-[8.5px] font-medium opacity-85 sm:ml-1 sm:text-xs">
                        Ar
                      </span>
                    </div>
                    <div className="mt-0.5 text-[9px] font-semibold text-red-300/80 sm:text-xs">
                      -{formatUsdtNumber(summary.totalLoss, 2)} USDT
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {appMode === 'auto' && (
            <div className="flex flex-col gap-2 pt-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:pt-3.5">
              <button
                type="button"
                onClick={() => setIsRobotRunning((prev) => !prev)}
                className={`flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 text-xs font-extrabold tracking-wide transition-all focus-visible:outline-2 focus-visible:outline-[#00E676] sm:min-h-[42px] sm:flex-none sm:px-5 sm:text-sm ${
                  isRobotRunning
                    ? 'border-red-400/60 bg-red-500/12 text-red-300 hover:bg-red-500/20'
                    : 'border-[#00E676] bg-[#00E676] text-[#04120B] shadow-[0_0_18px_rgba(0,230,118,0.28)] hover:bg-emerald-300'
                }`}
              >
                {isRobotRunning ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>Arrêter Robot</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Démarrer Robot</span>
                  </>
                )}
              </button>

              <div
                role="group"
                aria-label="Mode de validation du Claim"
                className="grid grid-cols-2 gap-1 rounded-lg border border-[#00E676]/25 bg-[#050A08] p-1 sm:w-[300px]"
              >
                <button
                  type="button"
                  onClick={() =>
                    setSimState((prev) => ({ ...prev, claimMode: 'robot' }))
                  }
                  className={`flex min-h-[32px] cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-[11px] font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#00E676] sm:min-h-[34px] sm:text-xs ${
                    simState.claimMode === 'robot'
                      ? 'bg-[#00E676] text-[#04120B]'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Bot className="h-3.5 w-3.5 shrink-0" />
                  <span>Robot Claim</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setSimState((prev) => ({ ...prev, claimMode: 'manual' }))
                  }
                  className={`flex min-h-[32px] cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-[11px] font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#00E676] sm:min-h-[34px] sm:text-xs ${
                    simState.claimMode === 'manual'
                      ? 'bg-[#00E676] text-[#04120B]'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Hand className="h-3.5 w-3.5 shrink-0" />
                  <span>Je Claim</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* 3. AUTO VIEW: Dynamic Bitget Top 50 TS1 & TS2 Cards */}
        {appMode === 'auto' && (
          <section
            aria-label="Stratégies automatisées TS1 et TS2"
            className="space-y-3.5 sm:space-y-5"
          >
            {!ts1Quote || !ts2Quote ? (
              <div className="flex items-center justify-center gap-2 rounded-lg border border-[#00E676]/30 bg-[#09120E]/95 px-4 py-10 text-xs text-emerald-300 sm:rounded-xl sm:text-sm">
                <Loader2 className="h-4 w-4 animate-spin text-[#00E676]" />
                <span>Chargement des prix réels Bitget (whitelist 20 coins · Ordre MARKET)...</span>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between px-1 text-[10px] text-slate-400 sm:text-xs">
                  <span className="font-mono">
                    {candidateCount} paires scannées · A = plus forte baisse (-%) / B = plus forte hausse (+%)
                  </span>
                  <span className="font-mono text-[#00E676]">ORDRE MARKET uniquement</span>
                </div>

                <StrategyBotCard
                  id="TS1"
                  quote={ts1Quote}
                  config={simState.ts1Config}
                  investment={simState.investment}
                  solde={realSolde}
                  arRate={simState.arRate}
                  claimMode={simState.claimMode}
                  isRobotRunning={isRobotRunning}
                  lastClaimFlash={ts1Flash}
                  onConfigChange={(next) =>
                    setSimState((prev) => ({ ...prev, ts1Config: next }))
                  }
                  onClaim={(id) => void executeClaim(id, simState.claimMode)}
                />

                <StrategyBotCard
                  id="TS2"
                  quote={ts2Quote}
                  config={simState.ts2Config}
                  investment={simState.investment}
                  solde={realSolde}
                  arRate={simState.arRate}
                  claimMode={simState.claimMode}
                  isRobotRunning={isRobotRunning}
                  lastClaimFlash={ts2Flash}
                  onConfigChange={(next) =>
                    setSimState((prev) => ({ ...prev, ts2Config: next }))
                  }
                  onClaim={(id) => void executeClaim(id, simState.claimMode)}
                />
              </>
            )}
          </section>
        )}

        {/* 4. MANUEL VIEW: READ-ONLY Robot choice (ZERO coin selectors) + 2 BIG BUY / SELL buttons */}
        {appMode === 'manual' && (
          <section
            aria-label="Mode Manuel Bitget Ordre MARKET"
            className="rounded-lg border border-[#00E676]/45 bg-[#09120E]/95 p-3 sm:rounded-xl sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-extrabold tracking-wide text-[#00E676] sm:text-base">
                  MANUEL · MARKET
                </h2>
                <span className="font-mono text-[10px] text-slate-400 sm:text-xs">
                  {manualPos.step === 'IDLE'
                    ? 'Robot choisit · Vous cliquez BUY / SELL'
                    : `Position ouverte · ${manualPos.coinA}`}
                </span>
              </div>

              {manualPos.step !== 'IDLE' && (
                <button
                  type="button"
                  onClick={() => {
                    setManualPos(IDLE_MANUAL_POSITION);
                    setManualStepLogs([]);
                  }}
                  className="cursor-pointer rounded border border-white/15 px-2 py-1 text-[10px] font-medium text-slate-300 hover:border-red-400/50 hover:text-red-300 sm:text-xs"
                >
                  Annuler cycle
                </button>
              )}
            </div>

            <div aria-hidden="true" className="akanga-feather-rule mb-3 h-[3px] w-full opacity-75" />

            {!snapshot || !manualQuote ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-emerald-300">
                <Loader2 className="h-4 w-4 animate-spin text-[#00E676]" />
                <span>Chargement des prix réels Bitget (20 coins)...</span>
              </div>
            ) : (
              <div className="space-y-3">
                {/* TOP: Read-only robot choice (NO dropdown, NO selector, NO human choice) */}
                <div className="space-y-1.5 rounded-lg border border-[#00E676]/35 bg-[#050A08] px-3 py-2.5 sm:px-4 sm:py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs font-extrabold text-slate-50 sm:text-sm">
                      <span className="text-slate-400">Coin choisi par Robot:</span>
                      <span className="text-red-400">
                        A: {manualRobotDisplayA} {formatSignedPct(manualQuote.changePctA)} vs USDT
                      </span>
                      <span className="text-slate-600">/</span>
                      <span className="text-[#00E676]">
                        B: {manualRobotDisplayB} {formatSignedPct(manualQuote.changePctB)} vs USDT
                      </span>
                    </div>
                    <span className="font-mono text-[9.5px] text-slate-400 sm:text-xs">
                      Lecture seule · refresh 2s
                    </span>
                  </div>
                  <p className="font-mono text-[10px] text-slate-400 tabular-nums sm:text-xs">
                    Take Profit réel : ({formatSignedPct(manualQuote.changePctB)} − ({formatSignedPct(manualQuote.changePctA)})) − {TOTAL_FEE_PCT.toFixed(2)}% − {(manualQuote.estimatedSlippagePct + slippageBufferPct).toFixed(2)}% ={' '}
                    <span className={manualQuote.netProfitPct > 0 ? 'font-bold text-[#00E676]' : 'font-bold text-red-400'}>
                      {formatSignedPct(manualQuote.netProfitPct)}
                    </span>
                  </p>
                </div>

                {/* Live Quote Preview Strip */}
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-[#00E676]/25 bg-[#050A08] p-2.5 text-center sm:grid-cols-4 sm:p-3">
                  <div>
                    <p className="text-[9px] text-slate-400 sm:text-[11px]">
                      {manualQuote.coinA} Ask (BUY)
                    </p>
                    <p className="font-mono text-[11px] font-bold text-slate-50 tabular-nums sm:text-xs">
                      {formatCoinPriceAr(manualQuote.askA, simState.arRate)}
                    </p>
                    <p
                      className={`font-mono text-[9.5px] font-semibold tabular-nums sm:text-[11px] ${
                        manualQuote.changePctA >= 0 ? 'text-[#00E676]' : 'text-red-400'
                      }`}
                    >
                      {formatSignedPct(manualQuote.changePctA)} vs USDT
                    </p>
                  </div>

                  <div>
                    <p className="text-[9px] text-slate-400 sm:text-[11px]">
                      {manualQuote.coinB} Bid (SELL)
                    </p>
                    <p className="font-mono text-[11px] font-bold text-slate-50 tabular-nums sm:text-xs">
                      {formatCoinPriceAr(manualQuote.bidB, simState.arRate)}
                    </p>
                    <p
                      className={`font-mono text-[9.5px] font-semibold tabular-nums sm:text-[11px] ${
                        manualQuote.changePctB >= 0 ? 'text-[#00E676]' : 'text-red-400'
                      }`}
                    >
                      {formatSignedPct(manualQuote.changePctB)} vs USDT
                    </p>
                  </div>

                  <div>
                    <p className="text-[9px] text-slate-400 sm:text-[11px]">
                      Cross ({manualQuote.crossSymbol})
                    </p>
                    <p
                      className={`font-mono text-[11px] font-bold sm:text-xs ${
                        manualQuote.liquidityLevel === 'High'
                          ? 'text-[#00E676]'
                          : manualQuote.liquidityLevel === 'Medium'
                          ? 'text-amber-300'
                          : 'text-red-400'
                      }`}
                    >
                      Liq: {manualQuote.liquidityLevel}
                    </p>
                    <p
                      className={`font-mono text-[9.5px] tabular-nums sm:text-[11px] ${
                        manualQuote.estimatedSlippagePct >= HIGH_SLIPPAGE_THRESHOLD_PCT
                          ? 'text-red-400'
                          : 'text-slate-400'
                      }`}
                    >
                      Slip: {manualQuote.estimatedSlippagePct.toFixed(2)}%
                    </p>
                  </div>

                  <div>
                    <p className="text-[9px] text-slate-400 sm:text-[11px]">
                      Net estimé (3×0.1% MARKET)
                    </p>
                    <p
                      className={`font-mono text-[11px] font-bold tabular-nums sm:text-xs ${
                        manualQuote.netProfit > 0 ? 'text-[#00E676]' : 'text-red-400'
                      }`}
                    >
                      {formatSignedUsdt(manualQuote.netProfit, 3)}
                    </p>
                    <p
                      className={`font-mono text-[9.5px] font-semibold tabular-nums sm:text-[11px] ${
                        manualQuote.netProfit > 0 ? 'text-emerald-300' : 'text-red-300'
                      }`}
                    >
                      {formatSignedAr(manualQuote.netProfit, simState.arRate)}
                    </p>
                  </div>
                </div>

                {/* Open Position Readout after BUY */}
                {manualPos.step === 'HOLDING_A' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#00E676]/40 bg-[#00E676]/[0.07] px-3 py-2 font-mono text-[10.5px] tabular-nums sm:text-xs">
                    <span className="text-slate-200">
                      Détention: {formatCoinQty(manualPos.qtyA)} {manualPos.coinA}
                    </span>
                    <span className="font-bold text-[#00E676]">
                      Valeur live ≈ {formatUsdt(manualHoldingEstUsdt, 3)} /{' '}
                      {formatAr(manualHoldingEstUsdt, simState.arRate)}
                    </span>
                  </div>
                )}

                {/* BOTTOM: 2 BIG SIDE-BY-SIDE BUTTONS ONLY [ BUY à GAUCHE ] [ SELL à DROITE ] */}
                {accountChecked && (!accountStatus.configured || accountStatus.error) && (
                  <p className="rounded-lg border border-red-400/40 bg-red-500/[0.08] px-3 py-2 text-center font-mono text-xs font-bold break-words text-red-300">
                    {accountStatus.error
                      ? accountStatus.error
                      : 'CLÉ MANQUANTE — Ajoutez BITGET_API_KEY, BITGET_SECRET_KEY et BITGET_PASSPHRASE pour exécuter des ordres réels MARKET.'}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
                  <button
                    type="button"
                    disabled={
                      !accountStatus.configured ||
                      orderBusy ||
                      manualPos.step !== 'IDLE' ||
                      simState.investment <= 0 ||
                      investmentTooHigh
                    }
                    onClick={() => void handleManualBuy()}
                    className={`min-h-[62px] rounded-xl border-2 px-3 py-3 text-center transition-all focus-visible:outline-2 focus-visible:outline-[#00E676] sm:min-h-[72px] sm:px-5 ${
                      accountStatus.configured &&
                      !orderBusy &&
                      manualPos.step === 'IDLE' &&
                      !investmentTooHigh &&
                      simState.investment > 0
                        ? 'cursor-pointer border-[#69F0AE] bg-[#00E676] text-[#04120B] shadow-[0_0_20px_rgba(0,230,118,0.28)] hover:bg-emerald-300 active:scale-[0.98]'
                        : 'cursor-not-allowed border-slate-600/30 bg-white/[0.03] text-slate-500'
                    }`}
                  >
                    <div className="font-display text-base font-extrabold tracking-wider sm:text-xl">
                      {orderBusy ? '...' : 'BUY'}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] font-bold opacity-90 sm:text-xs">
                      MARKET · USDT → {manualRobotDisplayA}
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={!accountStatus.configured || orderBusy || manualPos.step !== 'HOLDING_A'}
                    onClick={() => void handleManualSell()}
                    className={`min-h-[62px] rounded-xl border-2 px-3 py-3 text-center transition-all focus-visible:outline-2 focus-visible:outline-red-400 sm:min-h-[72px] sm:px-5 ${
                      accountStatus.configured && !orderBusy && manualPos.step === 'HOLDING_A'
                        ? 'cursor-pointer border-red-300 bg-red-500 text-white shadow-[0_0_20px_rgba(239,68,68,0.3)] hover:bg-red-400 active:scale-[0.98]'
                        : 'cursor-not-allowed border-slate-600/30 bg-white/[0.03] text-slate-500'
                    }`}
                  >
                    <div className="font-display text-base font-extrabold tracking-wider sm:text-xl">
                      {orderBusy ? '...' : 'SELL'}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] font-bold opacity-90 sm:text-xs">
                      SELL 01 + SELL 02 ({manualRobotDisplayA} → {manualRobotDisplayB} → USDT)
                    </div>
                  </button>
                </div>

                {/* Execution Status Messages: BUY FAIT / SELL 01 FAIT / SELL 02 FAIT - RETOUR USDT */}
                {manualStepLogs.length > 0 && (
                  <div className="space-y-1 rounded-lg border border-[#00E676]/25 bg-[#050A08] px-3 py-2 font-mono text-[11px] sm:text-xs">
                    {manualStepLogs.map((msg, idx) => (
                      <div
                        key={`${idx}-${msg}`}
                        className="flex items-center gap-1.5 font-bold text-[#00E676]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{msg}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Final Result after SELL 02: Profit / Perte in Ar, USDT, and % vs USDT */}
                {manualLastResult && (
                  <div
                    className={`rounded-lg border px-3 py-2.5 text-center font-mono tabular-nums ${
                      manualLastResult.netProfit >= 0
                        ? 'border-[#00E676]/60 bg-[#00E676]/[0.09]'
                        : 'border-red-400/60 bg-red-500/[0.09]'
                    }`}
                  >
                    <p className="text-[10px] font-medium tracking-wider text-slate-300 uppercase sm:text-xs">
                      {manualLastResult.netProfit >= 0 ? 'Profit réalisé' : 'Perte réalisée'} ({manualLastResult.coinA} → {manualLastResult.coinB} → USDT)
                    </p>
                    <p
                      className={`mt-1 text-base font-extrabold sm:text-lg ${
                        manualLastResult.netProfit >= 0 ? 'text-[#00E676]' : 'text-red-400'
                      }`}
                    >
                      {formatSignedAr(manualLastResult.netProfit, simState.arRate)} ·{' '}
                      {formatSignedUsdt(manualLastResult.netProfit, 3)} ·{' '}
                      {formatSignedPct(manualLastResult.netProfitPct)} vs USDT
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Bottom Section: Historique */}
        <HistoryTable
          entries={simState.history}
          arRate={simState.arRate}
          onClear={() => {
            setSimState((prev) => ({
              ...prev,
              claimCount: 0,
              totalProfit: 0,
              totalLoss: 0,
              history: [],
            }));
          }}
        />

        {/* Quiet Live Footer */}
        <footer className="pb-6 pt-2 text-center text-xs text-slate-500">
          AKANGA MALAGASY · Prix et solde réels Bitget Spot v2 (refresh 2s, whitelist 20 coins, ordres MARKET, frais 3×0.1%, variation 24h vs USDT).
        </footer>
      </main>
    </div>
  );
}
