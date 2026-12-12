import React from 'react';
import { Cpu, Loader2 } from 'lucide-react';
import type { StockfishEvaluation } from '../chess/types';
import { cn } from '../lib/utils';

export type StockfishDepthOption = 10 | 14 | 18;

const DEPTH_OPTIONS: readonly StockfishDepthOption[] = [10, 14, 18];

interface EngineAnalysisCardProps {
  evaluation: StockfishEvaluation;
  analyzing: boolean;
  targetDepth: StockfishDepthOption;
  onSelectDepth: (depth: StockfishDepthOption) => void;
  onPlayMove?: (san: string) => void;
  footerText?: string;
  className?: string;
}

/**
 * Shared Stockfish 19 MultiPV evaluation readout with depth selector and clickable candidate lines.
 */
export const EngineAnalysisCard: React.FC<EngineAnalysisCardProps> = ({
  evaluation,
  analyzing,
  targetDepth,
  onSelectDepth,
  onPlayMove,
  footerText,
  className,
}) => {
  return (
    <div
      className={cn(
        'space-y-2.5 rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/60',
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-stone-950 dark:text-white">
          <Cpu className="h-3.5 w-3.5 text-emerald-800 dark:text-emerald-400" />
          {evaluation.engine}
          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-800 dark:text-emerald-300">
            {analyzing && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
            d{evaluation.depth}
            {analyzing ? `/${targetDepth}` : ''}
          </span>
        </span>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-stone-200 bg-white p-0.5 dark:border-slate-800 dark:bg-slate-900">
            {DEPTH_OPTIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onSelectDepth(d)}
                aria-label={`Set Stockfish depth ${d}`}
                className={cn(
                  'rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors',
                  targetDepth === d
                    ? 'bg-stone-950 text-white dark:bg-white dark:text-stone-950'
                    : 'text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white'
                )}
              >
                d{d}
              </button>
            ))}
          </div>
          <span className="font-mono font-bold tabular-nums text-emerald-800 dark:text-emerald-400">
            {evaluation.summary}
          </span>
        </div>
      </div>

      <p className="font-mono text-[11px] text-stone-600 dark:text-slate-300">
        Best Move:{' '}
        <strong className="text-amber-800 dark:text-amber-300">
          {evaluation.bestMoveSan || '—'}
        </strong>
        {evaluation.pv.length > 0 && ` · PV: ${evaluation.pv.join(' ')}`}
      </p>

      {evaluation.topLines.length > 0 && (
        <div className="space-y-1 border-t border-stone-200/80 pt-2 dark:border-slate-800/80">
          {evaluation.topLines.map((line) => (
            <div
              key={line.multipv}
              className="flex items-center gap-2 font-mono text-[11px] text-stone-600 dark:text-slate-300"
            >
              <span className="w-4 shrink-0 text-stone-400 dark:text-slate-500">
                #{line.multipv}
              </span>
              <span className="w-12 shrink-0 rounded bg-stone-200/70 px-1 py-0.5 text-center text-[10px] font-semibold text-stone-800 dark:bg-slate-800 dark:text-slate-200">
                {line.scoreLabel}
              </span>
              {onPlayMove ? (
                <button
                  type="button"
                  onClick={() => onPlayMove(line.bestMoveSan)}
                  title={`Play ${line.bestMoveSan}`}
                  className="truncate text-left hover:text-emerald-700 hover:underline dark:hover:text-emerald-300"
                >
                  {line.pv.join(' ')}
                </button>
              ) : (
                <span className="truncate">{line.pv.join(' ')}</span>
              )}
            </div>
          ))}
        </div>
      )}

      {footerText && (
        <p className="truncate font-mono text-[11px] text-stone-500 dark:text-slate-400">
          {footerText}
        </p>
      )}
    </div>
  );
};
