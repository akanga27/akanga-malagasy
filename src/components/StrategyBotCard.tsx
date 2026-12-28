import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import {
  BotQuote,
  ClaimMode,
  StrategyConfig,
  StrategyId,
  TakeProfitUnit,
} from '../types/trading';
import {
  formatAr,
  formatArNumber,
  formatCoinPriceAr,
  formatCompactCoinPriceAr,
  formatSignedAr,
  formatSignedArNumber,
  formatSignedPct,
  formatSignedUsdt,
  formatSpaceInt,
  formatUsdt,
  getTargetUsdt,
  HIGH_SLIPPAGE_THRESHOLD_PCT,
} from '../utils/simulator';

interface StrategyBotCardProps {
  id: StrategyId;
  quote: BotQuote;
  config: StrategyConfig;
  investment: number;
  solde: number;
  arRate: number;
  claimMode: ClaimMode;
  isRobotRunning: boolean;
  lastClaimFlash: string | null;
  onConfigChange: (next: StrategyConfig) => void;
  onClaim: (id: StrategyId) => void;
}

export function StrategyBotCard({
  id,
  quote,
  config,
  investment,
  solde,
  arRate,
  claimMode,
  isRobotRunning,
  lastClaimFlash,
  onConfigChange,
  onClaim,
}: StrategyBotCardProps) {
  const targetUsdt = getTargetUsdt(config, investment, arRate);
  const hasValidTarget = Number.isFinite(targetUsdt) && targetUsdt > 0;
  const hasValidInvestment = investment > 0 && investment <= solde;
  const isNetPositive = quote.netProfit > 0;
  const isLowLiquidity = quote.liquidityLevel === 'Low';
  const isHighSlippage = quote.estimatedSlippagePct >= HIGH_SLIPPAGE_THRESHOLD_PCT;
  const isReady =
    isNetPositive &&
    !isLowLiquidity &&
    hasValidTarget &&
    hasValidInvestment &&
    quote.netProfit >= targetUsdt;

  const warnings: string[] = [];
  if (isLowLiquidity) warnings.push('Liquidité faible (Claim bloqué)');
  if (isHighSlippage)
    warnings.push(`Slippage élevé (${quote.estimatedSlippagePct.toFixed(2)}%)`);
  if (!isNetPositive) warnings.push('Net Profit ≤ 0');

  const baseActionLabel = claimMode === 'robot' ? 'ROBOT CLAIM' : 'JE CLAIM';
  const buttonLabel = isReady ? `${baseActionLabel} / OK` : baseActionLabel;

  const statusText = (() => {
    if (!isRobotRunning) return 'Robot arrêté';
    if (isLowLiquidity) return 'Liquidité faible';
    if (isReady && claimMode === 'robot') return 'Auto-claim / OK';
    if (isReady) return 'OK · Cible atteinte';
    return `Scan Bitget 2s · ${quote.orderType}`;
  })();

  const liquidityColorClass =
    quote.liquidityLevel === 'High'
      ? 'text-[#00E676]'
      : quote.liquidityLevel === 'Medium'
      ? 'text-amber-300'
      : 'text-red-400';

  const equivalentHint = (() => {
    const val = parseFloat(config.takeProfitValue.replace(/\s+/g, ''));
    if (!Number.isFinite(val) || val <= 0 || investment <= 0) {
      return 'TP > 0';
    }
    if (config.takeProfitUnit === '%') {
      const arAmt = (investment * arRate * val) / 100;
      return `≈+${formatSpaceInt(arAmt)} Ar`;
    }
    const pct = (val / (investment * arRate)) * 100;
    return `≈+${pct.toFixed(1)}%`;
  })();

  const handleUnitToggle = (unit: TakeProfitUnit) => {
    if (unit === config.takeProfitUnit) return;
    const current = parseFloat(config.takeProfitValue.replace(/\s+/g, ''));
    let converted = config.takeProfitValue;
    if (Number.isFinite(current) && current > 0 && investment > 0) {
      const investmentAr = investment * arRate;
      if (unit === '%') {
        converted = ((current / investmentAr) * 100).toFixed(2);
      } else {
        converted = String(Math.max(100, Math.round((investmentAr * current) / 100)));
      }
    }
    onConfigChange({ takeProfitValue: converted, takeProfitUnit: unit });
  };

  return (
    /* ONE SINGLE MAIN OUTER RECTANGULAR BORDER BOX (encadré) */
    <article
      className={`relative w-full rounded-lg border p-2 transition-colors duration-150 sm:rounded-xl sm:p-4 ${
        isReady
          ? 'border-[#00E676] bg-[#081A12]/95 shadow-[0_0_24px_rgba(0,230,118,0.28)]'
          : !isNetPositive
          ? 'border-red-500/35 bg-[#0C1011]/95'
          : isRobotRunning
          ? 'border-[#00E676]/35 bg-[#09120E]/95 shadow-[0_6px_20px_rgba(0,0,0,0.35)]'
          : 'border-slate-600/40 bg-[#09100E]/90 opacity-95'
      }`}
    >
      {/* Compact Header Strip */}
      <div className="mb-1.5 flex items-center justify-between gap-2 sm:mb-2.5">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <h3 className="font-display text-xs font-extrabold tracking-wide text-[#00E676] sm:text-base">
            {id}
          </h3>
          <span aria-hidden="true" className="text-[10px] text-slate-600">
            ·
          </span>
          <span
            className={`truncate text-[9px] font-medium sm:text-xs ${
              !isRobotRunning
                ? 'text-slate-400'
                : isReady
                ? 'font-bold text-[#00E676]'
                : 'text-slate-300'
            }`}
          >
            {statusText}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 text-[8.5px] text-emerald-300/80 sm:text-[11px]">
          <RefreshCw
            className={`h-2.5 w-2.5 text-[#00E676] sm:h-3 sm:w-3 ${
              !isRobotRunning || isReady ? '' : 'animate-spin'
            }`}
            style={{ animationDuration: '3.5s' }}
          />
          <span className="hidden font-mono text-slate-400 sm:inline">
            A: {quote.coinA} {formatSignedPct(quote.changePctA)} · B: {quote.coinB}{' '}
            {formatSignedPct(quote.changePctB)}
          </span>
          <span className="hidden text-slate-600 sm:inline">·</span>
          <span className="font-mono tabular-nums">vs USDT 24h</span>
        </div>
      </div>

      {/* Subtle akanga feather pearled hairline divider */}
      <div aria-hidden="true" className="akanga-feather-rule mb-2 h-[3px] w-full opacity-75 sm:mb-3" />

      {/* STRICT HORIZONTAL 2-COLUMN SIDE-BY-SIDE LAYOUT: Formula (Left) | Take Profit (Right) */}
      <div className="grid grid-cols-[minmax(0,1fr)_64px] items-stretch gap-1 sm:grid-cols-[minmax(0,1fr)_148px] sm:gap-2.5 md:grid-cols-[minmax(0,1fr)_184px]">
        {/* LEFT SIDE: ALL 4 BOXED STEPS COMPACTLY SIDE-BY-SIDE — ZERO HORIZONTAL SCROLL */}
        <div className="flex min-w-0 items-stretch gap-[2px] sm:gap-1.5">
          {/* Box 1: Départ (Ar / USDT) */}
          <div className="flex min-w-0 flex-[1.08] flex-col justify-center rounded border border-[#00E676]/30 bg-[#050A08] px-0.5 py-1.5 text-center sm:rounded-md sm:px-2 sm:py-2">
            <span className="text-[6.5px] leading-tight font-medium text-slate-400 sm:text-[10px] md:text-[11px]">
              Départ
            </span>
            <div className="mt-0.5 flex flex-col items-center font-mono leading-[1.16] tabular-nums sm:hidden">
              <span className="truncate text-[7.2px] font-bold text-slate-50">
                {formatArNumber(investment, arRate)} Ar
              </span>
              <span className="truncate text-[6.2px] font-semibold text-emerald-300/90">
                {formatUsdt(investment, 2)}
              </span>
            </div>
            <span className="mt-1 hidden truncate font-mono text-[10px] font-bold text-slate-50 tabular-nums sm:inline md:text-xs">
              {formatAr(investment, arRate)}
              <span className="mx-1 font-normal text-slate-500">/</span>
              <span className="text-emerald-300">{formatUsdt(investment, 2)}</span>
            </span>
          </div>

          {/* Connector arrow → */}
          <div
            aria-hidden="true"
            className="flex shrink-0 items-center justify-center font-mono text-[7.5px] font-bold text-[#00E676] sm:text-sm"
          >
            →
          </div>

          {/* Box 2: Coin A (-) { Ask price | real-time % vs USDT } */}
          <div
            className={`flex min-w-0 flex-[1.06] flex-col justify-center rounded border bg-[#050A08] px-0.5 py-1.5 text-center transition-colors sm:rounded-md sm:px-2 sm:py-2 ${
              quote.activeLeg === 1 && isRobotRunning
                ? 'border-red-400/80'
                : 'border-red-400/35'
            }`}
          >
            <span className="truncate font-display text-[8px] leading-tight font-extrabold text-slate-50 sm:text-xs md:text-sm">
              {quote.coinA}{' '}
              <span
                className={`font-mono text-[6.8px] font-bold sm:text-[11px] ${
                  quote.changePctA < 0 ? 'text-red-400' : 'text-[#00E676]'
                }`}
              >
                {quote.changePctA < 0 ? '(-)' : '(+)'}
              </span>
            </span>
            <div className="mt-0.5 flex flex-col items-center font-mono text-[6.3px] leading-[1.18] tabular-nums sm:hidden">
              <span className="truncate text-slate-200">
                {'{'}
                {formatCompactCoinPriceAr(quote.askA, arRate)}
              </span>
              <span
                className={
                  quote.changePctA <= 0 ? 'font-semibold text-red-400' : 'font-semibold text-[#00E676]'
                }
              >
                {formatSignedPct(quote.changePctA)}
                {'}'}
              </span>
            </div>
            <span className="mt-1 hidden truncate font-mono text-[9.5px] text-slate-300 tabular-nums sm:inline md:text-[10.5px]">
              <span className="text-slate-500">{'{ '}</span>
              <span className="text-slate-100">{formatCoinPriceAr(quote.askA, arRate)}</span>
              <span className="mx-1 text-slate-500">|</span>
              <span
                className={
                  quote.changePctA <= 0 ? 'font-semibold text-red-400' : 'font-semibold text-[#00E676]'
                }
              >
                {formatSignedPct(quote.changePctA)}
              </span>
              <span className="text-slate-500">{' }'}</span>
            </span>
          </div>

          {/* Connector symbol <> */}
          <div
            aria-hidden="true"
            className="flex shrink-0 items-center justify-center font-mono text-[6px] font-bold tracking-tighter text-[#00E676] sm:text-xs sm:tracking-normal"
          >
            &lt;&gt;
          </div>

          {/* Box 3: Coin B (+) { Bid price | real-time % vs USDT } */}
          <div
            className={`flex min-w-0 flex-[1.06] flex-col justify-center rounded border bg-[#050A08] px-0.5 py-1.5 text-center transition-colors sm:rounded-md sm:px-2 sm:py-2 ${
              quote.activeLeg === 2 && isRobotRunning
                ? 'border-[#00E676]'
                : 'border-[#00E676]/40'
            }`}
          >
            <span className="truncate font-display text-[8px] leading-tight font-extrabold text-slate-50 sm:text-xs md:text-sm">
              {quote.coinB}{' '}
              <span
                className={`font-mono text-[6.8px] font-bold sm:text-[11px] ${
                  quote.changePctB < 0 ? 'text-red-400' : 'text-[#00E676]'
                }`}
              >
                {quote.changePctB < 0 ? '(-)' : '(+)'}
              </span>
            </span>
            <div className="mt-0.5 flex flex-col items-center font-mono text-[6.3px] leading-[1.18] tabular-nums sm:hidden">
              <span className="truncate text-slate-200">
                {'{'}
                {formatCompactCoinPriceAr(quote.bidB, arRate)}
              </span>
              <span
                className={
                  quote.changePctB >= 0 ? 'font-semibold text-[#00E676]' : 'font-semibold text-red-400'
                }
              >
                {formatSignedPct(quote.changePctB)}
                {'}'}
              </span>
            </div>
            <span className="mt-1 hidden truncate font-mono text-[9.5px] text-slate-300 tabular-nums sm:inline md:text-[10.5px]">
              <span className="text-slate-500">{'{ '}</span>
              <span className="text-slate-100">{formatCoinPriceAr(quote.bidB, arRate)}</span>
              <span className="mx-1 text-slate-500">|</span>
              <span
                className={
                  quote.changePctB >= 0 ? 'font-semibold text-[#00E676]' : 'font-semibold text-red-400'
                }
              >
                {formatSignedPct(quote.changePctB)}
              </span>
              <span className="text-slate-500">{' }'}</span>
            </span>
          </div>

          {/* Connector symbol = */}
          <div
            aria-hidden="true"
            className="flex shrink-0 items-center justify-center font-mono text-[7.5px] font-bold text-[#00E676] sm:text-sm"
          >
            =
          </div>

          {/* Box 4: Final Net Ar / USDT (strictly after fees & slippage) */}
          <div
            className={`flex min-w-0 flex-[1.14] flex-col justify-center rounded border bg-[#050A08] px-0.5 py-1.5 text-center transition-colors sm:rounded-md sm:px-2 sm:py-2 ${
              isNetPositive ? 'border-[#00E676]/75' : 'border-red-500/65'
            }`}
          >
            <span className="text-[6.5px] leading-tight font-medium text-slate-400 sm:text-[10px] md:text-[11px]">
              Net Ar/USDT
            </span>
            <div className="mt-0.5 flex flex-col items-center font-mono leading-[1.15] tabular-nums sm:hidden">
              <span
                className={`truncate text-[7.2px] font-bold ${
                  isNetPositive ? 'text-[#00E676]' : 'text-red-400'
                }`}
              >
                {formatArNumber(quote.finalUsdt, arRate)} Ar
              </span>
              <span
                className={`truncate text-[6.2px] font-semibold ${
                  isNetPositive ? 'text-emerald-300/90' : 'text-red-300/90'
                }`}
              >
                {formatUsdt(quote.finalUsdt, 2)}
              </span>
              <span
                className={`truncate text-[5.8px] font-medium opacity-85 ${
                  isNetPositive ? 'text-emerald-300' : 'text-red-300'
                }`}
              >
                {formatSignedArNumber(quote.netProfit, arRate)} Ar
              </span>
            </div>
            <span
              className={`mt-1 hidden truncate font-mono text-[10px] font-bold tabular-nums sm:inline md:text-xs ${
                isNetPositive ? 'text-[#00E676]' : 'text-red-400'
              }`}
            >
              {formatAr(quote.finalUsdt, arRate)}
              <span className="mx-1 font-normal text-slate-500">/</span>
              <span>{formatUsdt(quote.finalUsdt, 2)}</span>
            </span>
          </div>
        </div>

        {/* RIGHT SIDE: Take Profit Box (Ar / %) — STRICTLY SIDE-BY-SIDE */}
        <div className="flex min-w-0 flex-col justify-between gap-1 rounded border border-[#00E676]/45 bg-[#050A08] p-1 sm:gap-1.5 sm:rounded-md sm:p-2">
          <div className="flex items-center justify-between gap-0.5 sm:gap-1.5">
            <label
              htmlFor={`tp-input-${id}`}
              className="truncate text-[6.8px] font-bold text-[#00E676] sm:text-[10px] md:text-[11px]"
            >
              <span className="sm:hidden">TP</span>
              <span className="hidden sm:inline">Take Profit</span>
            </label>

            <div
              role="group"
              aria-label={`Unité Take Profit pour ${id}`}
              className="flex shrink-0 items-center rounded border border-[#00E676]/25 bg-[#09120E] p-[1px] sm:p-0.5"
            >
              {(['Ar', '%'] as TakeProfitUnit[]).map((unit) => {
                const active = config.takeProfitUnit === unit;
                return (
                  <button
                    key={unit}
                    type="button"
                    onClick={() => handleUnitToggle(unit)}
                    className={`cursor-pointer rounded-[2px] px-1 py-[1px] text-[7px] leading-none font-extrabold transition-colors focus-visible:outline-1 focus-visible:outline-[#00E676] sm:min-h-[22px] sm:min-w-[28px] sm:rounded-sm sm:px-1.5 sm:text-[10px] ${
                      active
                        ? 'bg-[#00E676] text-[#04120B]'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {unit}
                  </button>
                );
              })}
            </div>
          </div>

          <input
            id={`tp-input-${id}`}
            type="number"
            inputMode="decimal"
            step={config.takeProfitUnit === 'Ar' ? '100' : '0.1'}
            min="0.01"
            value={config.takeProfitValue}
            onChange={(e) =>
              onConfigChange({
                ...config,
                takeProfitValue: e.target.value,
              })
            }
            className="w-full min-w-0 rounded border border-[#00E676]/30 bg-[#09120E] px-1 py-0.5 font-mono text-[9px] font-bold text-slate-50 tabular-nums transition-colors focus:border-[#00E676] focus:outline-none sm:min-h-[30px] sm:px-2 sm:py-1 sm:text-xs"
            placeholder={config.takeProfitUnit === 'Ar' ? '1500' : '1.15'}
          />

          <span className="truncate text-center font-mono text-[6px] leading-none text-slate-400 tabular-nums sm:text-[10px]">
            {equivalentHint}
          </span>
        </div>
      </div>

      {/* CLEAN REAL-TIME METRICS STRIP: Gross Profit · Frais (3×0.1%) · Net Profit (après frais & slip.) · Liquidité · Slippage */}
      <div className="mt-2 grid grid-cols-3 gap-x-1.5 gap-y-1.5 border-t border-white/8 pt-2 text-center sm:mt-3 sm:grid-cols-5 sm:gap-2 sm:pt-2.5">
        {/* Gross Profit */}
        <div className="min-w-0">
          <p className="truncate text-[8px] font-medium text-slate-400 sm:text-[10px]">
            Gross Profit
          </p>
          <p
            className={`truncate font-mono text-[8.5px] font-semibold tabular-nums sm:text-xs ${
              quote.grossProfitUsdt >= 0 ? 'text-slate-100' : 'text-red-300'
            }`}
          >
            {formatSignedUsdt(quote.grossProfitUsdt, 3)}
          </p>
          <p className="truncate font-mono text-[7.5px] text-slate-400 tabular-nums sm:text-[10px]">
            {formatSignedAr(quote.grossProfitUsdt, arRate)}
          </p>
        </div>

        {/* Total Fees (3 x 0.1%) */}
        <div className="min-w-0">
          <p className="truncate text-[8px] font-medium text-slate-400 sm:text-[10px]">
            Frais (3×0.1%)
          </p>
          <p className="truncate font-mono text-[8.5px] font-semibold text-amber-300 tabular-nums sm:text-xs">
            -{formatUsdt(quote.totalFeeUsdt, 3)}
          </p>
          <p className="truncate font-mono text-[7.5px] text-slate-400 tabular-nums sm:text-[10px]">
            -{formatAr(quote.totalFeeUsdt, arRate)}
          </p>
        </div>

        {/* Net Profit (après frais & slip.) */}
        <div className="min-w-0">
          <p className="truncate text-[7.5px] font-semibold text-slate-300 sm:text-[10px]">
            <span className="sm:hidden">Net (frais+slip.)</span>
            <span className="hidden sm:inline">Net Profit (après frais &amp; slip.)</span>
          </p>
          <p
            className={`truncate font-mono text-[8.5px] font-bold tabular-nums sm:text-xs ${
              isNetPositive ? 'text-[#00E676]' : 'text-red-400'
            }`}
          >
            {formatSignedUsdt(quote.netProfit, 3)}
          </p>
          <p
            className={`truncate font-mono text-[7.5px] font-semibold tabular-nums sm:text-[10px] ${
              isNetPositive ? 'text-emerald-300' : 'text-red-300'
            }`}
          >
            {formatSignedAr(quote.netProfit, arRate)} ({formatSignedPct(quote.netProfitPct)})
          </p>
        </div>

        {/* Liquidité indicator */}
        <div className="min-w-0 border-t border-white/6 pt-1 sm:border-t-0 sm:pt-0">
          <p className="truncate text-[8px] font-medium text-slate-400 sm:text-[10px]">
            Liquidité
          </p>
          <p className={`truncate font-mono text-[9px] font-bold sm:text-xs ${liquidityColorClass}`}>
            {quote.liquidityLevel}
          </p>
          <p className="truncate font-mono text-[7.5px] text-slate-500 tabular-nums sm:text-[10px]">
            Carnet ${formatSpaceInt(quote.topBookDepthUsdt)}
          </p>
        </div>

        {/* Slippage indicator (% + USDT + Ar cost) */}
        <div className="col-span-2 min-w-0 border-t border-white/6 pt-1 sm:col-span-1 sm:border-t-0 sm:pt-0">
          <p className="truncate text-[8px] font-medium text-slate-400 sm:text-[10px]">
            Slippage ({quote.estimatedSlippagePct.toFixed(2)}% + {quote.slippageBufferPct.toFixed(2)}% buf.)
          </p>
          <p
            className={`truncate font-mono text-[8.5px] font-bold tabular-nums sm:text-xs ${
              isHighSlippage ? 'text-red-400' : 'text-amber-200'
            }`}
          >
            -{formatUsdt(quote.slippageCostUsdt, 3)}
          </p>
          <p className="truncate font-mono text-[7.5px] text-slate-400 tabular-nums sm:text-[10px]">
            -{formatAr(quote.slippageCostUsdt, arRate)}
          </p>
        </div>
      </div>

      {/* Exact transparent breakdown equation line: (%B - %A) - 0.30% - Slippage% = Take Profit% */}
      <p className="mt-1.5 rounded bg-[#050A08]/80 px-2 py-1 text-center font-mono text-[7.5px] text-slate-400 tabular-nums sm:text-[10px]">
        <span className="text-slate-300">
          ({formatSignedPct(quote.changePctB)} − ({formatSignedPct(quote.changePctA)}))
        </span>
        {' − '}
        <span className="text-amber-300">{quote.totalFeePct.toFixed(2)}%</span>
        {' − '}
        <span className="text-amber-200">
          {(quote.estimatedSlippagePct + quote.slippageBufferPct).toFixed(2)}%
        </span>
        {' = '}
        <span className={`font-bold ${isNetPositive ? 'text-[#00E676]' : 'text-red-400'}`}>
          {formatSignedPct(quote.netProfitPct)}
        </span>
        <span className="hidden text-slate-500 sm:inline">
          {' '}
          ({formatSignedUsdt(quote.netProfit, 3)})
        </span>
      </p>

      {/* Warning Notice (only rendered when Liquidity is Low, Slippage is too high, or Net Profit <= 0) */}
      {warnings.length > 0 && (
        <div
          role="status"
          className="mt-2 flex items-center justify-center gap-1.5 rounded-md border border-red-400/35 bg-red-500/[0.08] px-2.5 py-1 text-[9.5px] font-medium text-red-300 sm:text-xs"
        >
          <AlertTriangle className="h-3 w-3 shrink-0 text-red-400 sm:h-3.5 sm:w-3.5" />
          <span className="truncate">{warnings.join(' · ')}</span>
        </div>
      )}

      {/* BOTTOM OF THE SAME OUTER BOX: Full-width action button — green ONLY when Net Profit > 0 & target met */}
      <div className="mt-2 border-t border-[#00E676]/15 pt-2 sm:mt-3 sm:pt-3">
        <button
          type="button"
          disabled={!isReady}
          onClick={() => onClaim(id)}
          className={`min-h-[38px] w-full rounded-md px-4 py-2 text-xs font-extrabold tracking-[0.14em] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E676] sm:min-h-[44px] sm:rounded-lg sm:text-sm ${
            isReady
              ? 'animate-claim-pulse cursor-pointer border border-[#69F0AE] bg-[#00E676] text-[#04120B] hover:bg-emerald-300 active:scale-[0.99]'
              : 'cursor-not-allowed border border-slate-600/30 bg-white/[0.03] text-slate-500'
          }`}
        >
          {buttonLabel}
        </button>

        {lastClaimFlash && (
          <div className="mt-1.5 text-center">
            <p className="animate-flash-confirm inline-flex items-center justify-center gap-1 font-mono text-[10px] font-semibold text-[#00E676] tabular-nums sm:text-xs">
              <CheckCircle2 className="h-3 w-3 shrink-0" />
              <span>{lastClaimFlash}</span>
            </p>
          </div>
        )}
      </div>
    </article>
  );
}
