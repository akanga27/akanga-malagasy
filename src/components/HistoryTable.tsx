import { useState } from 'react';
import { History, Trash2 } from 'lucide-react';
import { HistoryEntry, StrategyId } from '../types/trading';
import { formatAr, formatSignedAr, formatSignedPct, formatSignedUsdt, formatUsdt } from '../utils/simulator';

interface HistoryTableProps {
  entries: HistoryEntry[];
  arRate: number;
  onClear: () => void;
}

export function HistoryTable({ entries, arRate, onClear }: HistoryTableProps) {
  const [filter, setFilter] = useState<'ALL' | StrategyId | 'MANUEL'>('ALL');
  const [confirmClear, setConfirmClear] = useState(false);

  const filteredEntries =
    filter === 'ALL'
      ? entries
      : entries.filter((entry) => entry.strategy === filter);

  const handleConfirmClear = () => {
    onClear();
    setFilter('ALL');
    setConfirmClear(false);
  };

  return (
    <section
      aria-labelledby="historique-heading"
      className="rounded-lg border border-[#00E676]/30 bg-[#09120E]/95 sm:rounded-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#00E676]/15 px-3.5 py-3 sm:px-5 sm:py-4">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[#00E676]" />
          <h2 id="historique-heading" className="font-display text-sm font-bold text-slate-50 sm:text-lg">
            Historique
          </h2>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums sm:text-xs">
            {entries.length} {entries.length <= 1 ? 'cycle' : 'cycles'}
          </span>
        </div>

        {entries.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div
              role="group"
              aria-label="Filtrer l'historique par stratégie"
              className="flex items-center gap-1 rounded-lg border border-[#00E676]/20 bg-[#050A08] p-0.5"
            >
              {(['ALL', 'TS1', 'TS2', 'MANUEL'] as const).map((option) => {
                const active = filter === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setFilter(option)}
                    className={`min-h-[30px] cursor-pointer rounded-md px-2 text-[10.5px] font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#00E676] sm:px-2.5 sm:text-xs ${
                      active
                        ? 'bg-[#00E676] text-[#04120B]'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {option === 'ALL' ? 'Tous' : option === 'MANUEL' ? 'Manuel' : option}
                  </button>
                );
              })}
            </div>

            {confirmClear ? (
              <div className="flex items-center gap-1 rounded-lg border border-red-400/40 bg-[#050A08] p-0.5">
                <button
                  type="button"
                  onClick={handleConfirmClear}
                  className="min-h-[30px] cursor-pointer rounded-md bg-red-500 px-2.5 text-[11px] font-bold whitespace-nowrap text-white transition-colors hover:bg-red-400 focus-visible:outline-2 focus-visible:outline-red-400 sm:text-xs"
                >
                  Confirmer
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[30px] cursor-pointer rounded-md px-2 text-[11px] font-medium whitespace-nowrap text-slate-300 transition-colors hover:bg-white/10 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-[#00E676] sm:text-xs"
                >
                  Annuler
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#00E676]/25 bg-[#050A08] px-2.5 text-[11px] font-semibold whitespace-nowrap text-slate-300 transition-colors hover:border-red-400/50 hover:text-red-300 focus-visible:outline-2 focus-visible:outline-[#00E676] sm:text-xs"
                aria-label="Effacer tout l'historique"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Effacer</span>
              </button>
            )}
          </div>
        )}
      </div>

      {filteredEntries.length === 0 ? (
        <div className="px-4 py-8 text-center sm:px-5 sm:py-10">
          <p className="text-xs font-medium text-slate-300 sm:text-sm">
            Aucun cycle exécuté pour le moment
          </p>
          <p className="mt-1 text-[11px] text-slate-500 sm:text-xs">
            Lorsque TS1 ou TS2 atteint votre Take Profit, cliquez sur JE CLAIM ou activez Robot Claim pour enregistrer le cycle ici.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#00E676]/15 text-[10px] font-medium tracking-wider text-slate-400 uppercase sm:text-[11px]">
                <th className="px-4 py-2.5 sm:px-5 sm:py-3">Heure</th>
                <th className="px-3 py-2.5 sm:px-4 sm:py-3">Stratégie</th>
                <th className="px-3 py-2.5 sm:px-4 sm:py-3">Chemin</th>
                <th className="px-3 py-2.5 text-right sm:px-4 sm:py-3">Investissement</th>
                <th className="px-3 py-2.5 text-right sm:px-4 sm:py-3">Profit / Perte</th>
                <th className="px-4 py-2.5 text-right sm:px-5 sm:py-3">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {filteredEntries.map((row) => {
                const isGain = row.netProfit >= 0;
                return (
                  <tr
                    key={row.id}
                    className="transition-colors hover:bg-[#00E676]/[0.03]"
                  >
                    <td className="px-4 py-2.5 font-mono text-[11px] whitespace-nowrap text-slate-400 tabular-nums sm:px-5 sm:py-3 sm:text-xs">
                      {row.timestamp}
                    </td>
                    <td className="px-3 py-2.5 font-display text-xs font-extrabold whitespace-nowrap text-[#00E676] sm:px-4 sm:py-3 sm:text-sm">
                      {row.strategy}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] whitespace-nowrap text-slate-200 sm:px-4 sm:py-3 sm:text-xs">
                      Ar <span className="text-[#00E676]">→</span>{' '}
                      <span className="text-red-300">{row.coinA}(-)</span>{' '}
                      <span className="text-[#00E676]">&lt;&gt;</span>{' '}
                      <span className="text-[#00E676]">{row.coinB}(+)</span>{' '}
                      <span className="text-[#00E676]">=</span> Ar
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-[11px] whitespace-nowrap text-slate-200 tabular-nums sm:px-4 sm:py-3 sm:text-xs">
                      <div>{formatAr(row.investment, arRate)}</div>
                      <div className="text-[10px] text-emerald-300/80">
                        {formatUsdt(row.investment, 2)}
                      </div>
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono text-[11px] font-bold whitespace-nowrap tabular-nums sm:px-4 sm:py-3 sm:text-xs ${
                        isGain ? 'text-[#00E676]' : 'text-red-400'
                      }`}
                    >
                      <div>
                        <span>{formatSignedAr(row.netProfit, arRate)}</span>
                        <span className="ml-1 text-[10px] opacity-80">
                          ({formatSignedPct(row.netProfitPct)})
                        </span>
                      </div>
                      <div className="text-[10px] font-semibold opacity-85">
                        {formatSignedUsdt(row.netProfit, 2)}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right text-[11px] font-medium whitespace-nowrap text-[#00E676]/90 sm:px-5 sm:py-3 sm:text-xs">
                      {row.status} · {row.mode === 'robot' ? 'Robot' : 'Manuel'}
                      {row.orderType ? ` · ${row.orderType}` : ''}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
