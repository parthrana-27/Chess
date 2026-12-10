import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { CheckCircle2, Flame, HelpCircle, RotateCcw, ShieldAlert, Trophy, XCircle } from 'lucide-react';
import { OPENING_TRAPS } from '../chess/traps';
import { formatMovesToPgn } from '../chess/evaluator';
import type { OpeningTrap } from '../chess/types';
import { InteractiveChessboard } from '../components/InteractiveChessboard';
import { useProgress } from '../context/ProgressContext';
import { cn, playChessSound } from '../lib/utils';

export const TrapsView: React.FC = () => {
  const { progress, recordTrainingSession } = useProgress();
  const [selectedTrap, setSelectedTrap] = useState<OpeningTrap>(OPENING_TRAPS[0]);
  const [stepIdx, setStepIdx] = useState(0);
  const [fen, setFen] = useState(() => new Chess().fen());
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [status, setStatus] = useState<'setup' | 'prompt' | 'wrong' | 'solved'>('setup');
  const [message, setMessage] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const timerRef = useRef<number | null>(null);

  const loadTrapToCriticalMoment = useCallback((trap: OpeningTrap) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    const firstPlayerIdx = trap.steps.findIndex((s) => s.isPlayerMove);
    const c = new Chess();
    let last: { from: string; to: string } | null = null;
    for (let i = 0; i < firstPlayerIdx; i++) {
      const m = c.move(trap.steps[i].san);
      if (m) last = { from: m.from, to: m.to };
    }
    setStepIdx(firstPlayerIdx);
    setFen(c.fen());
    setLastMove(last);
    setStatus('prompt');
    setShowHint(false);
    setMistakes(0);
    setMessage(
      trap.steps[firstPlayerIdx - 1]?.explanation ||
        'Your opponent just fell into the opening trap. Find the tactical refutation!'
    );
  }, []);

  useEffect(() => {
    loadTrapToCriticalMoment(selectedTrap);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [selectedTrap, loadTrapToCriticalMoment]);

  const currentStep = selectedTrap.steps[stepIdx];

  const hintArrow = useMemo(() => {
    if (!showHint || !currentStep || !currentStep.isPlayerMove) return [];
    const c = new Chess(fen);
    const move = c.moves({ verbose: true }).find((m) => m.san === currentStep.san);
    return move ? [{ from: move.from, to: move.to, color: 'amber' as const }] : [];
  }, [showHint, currentStep, fen]);

  const handleMove = ({ from, to, promotion }: { from: string; to: string; promotion?: string }) => {
    if (status === 'solved' || !currentStep || !currentStep.isPlayerMove) return false;
    const c = new Chess(fen);
    const played = c.move({ from, to, promotion: promotion ?? 'q' });
    if (!played) return false;

    if (played.san !== currentStep.san) {
      playChessSound('wrong', progress.soundEnabled);
      setMistakes((m) => m + 1);
      setStatus('wrong');
      setMessage(
        `${played.san} misses the tactical blow. ${currentStep.hint || 'Look for the forcing move!'}`
      );
      return false;
    }

    playChessSound(c.inCheck() ? 'check' : 'correct', progress.soundEnabled);
    setFen(c.fen());
    setLastMove({ from: played.from, to: played.to });
    setShowHint(false);

    const nextIdx = stepIdx + 1;
    if (nextIdx >= selectedTrap.steps.length) {
      const playerStepsCount = selectedTrap.steps.filter((s) => s.isPlayerMove).length;
      recordTrainingSession({
        openingId: selectedTrap.openingId,
        openingName: selectedTrap.name,
        mode: 'trap',
        color: selectedTrap.color,
        correctMoves: playerStepsCount,
        totalMoves: playerStepsCount + mistakes,
        trapId: selectedTrap.id,
        customXp: selectedTrap.xpReward,
      });
      playChessSound('complete', progress.soundEnabled);
      setStepIdx(nextIdx);
      setStatus('solved');
      setMessage(`Trap executed! ${currentStep.explanation} (+${selectedTrap.xpReward} XP)`);
      return true;
    }

    setStepIdx(nextIdx);
    setStatus('prompt');
    setMessage(`${played.san}! ${currentStep.explanation}`);

    // Auto-play opponent's forced reply
    const oppStep = selectedTrap.steps[nextIdx];
    if (oppStep && !oppStep.isPlayerMove) {
      timerRef.current = window.setTimeout(() => {
        const nextChess = new Chess(c.fen());
        const oppMove = nextChess.move(oppStep.san);
        if (oppMove) {
          playChessSound(oppMove.captured ? 'capture' : 'move', progress.soundEnabled);
          setFen(nextChess.fen());
          setLastMove({ from: oppMove.from, to: oppMove.to });
          setStepIdx(nextIdx + 1);
          setMessage(`Opponent replies ${oppMove.san} — ${oppStep.explanation} Finish the combination!`);
        }
      }, 520);
    }

    return true;
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 lg:px-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Opening Traps & Tactical Challenges
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Learn iconic opening traps from both sides so you can punish blunders and never fall victim yourself.
          </p>
        </div>
        <div className="font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
          {progress.solvedTrapIds.length} / {OPENING_TRAPS.length} traps mastered
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Trap Selector List */}
        <aside className="space-y-2.5 lg:col-span-4">
          {OPENING_TRAPS.map((trap) => {
            const solved = progress.solvedTrapIds.includes(trap.id);
            const active = selectedTrap.id === trap.id;
            return (
              <button
                key={trap.id}
                type="button"
                onClick={() => setSelectedTrap(trap)}
                className={cn(
                  'w-full rounded-2xl border p-4 text-left transition-all',
                  active
                    ? 'border-emerald-800/45 bg-emerald-50/70 shadow-sm dark:border-emerald-500/50 dark:bg-emerald-500/10'
                    : 'glass-panel hover:border-stone-400 dark:hover:border-slate-700'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-display text-sm font-semibold text-stone-950 dark:text-white">
                    {trap.name}
                  </div>
                  {solved ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-800 dark:text-emerald-400" />
                  ) : (
                    <span className="font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                      +{trap.xpReward} XP
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-stone-500 dark:text-slate-400">
                  <span className="font-mono text-emerald-800 dark:text-emerald-400">{trap.eco}</span>
                  {' · '}
                  {trap.openingName}
                  {' · '}
                  Play {trap.color}
                </p>
                <p className="mt-1.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                  {trap.tagline}
                </p>
              </button>
            );
          })}
        </aside>

        {/* Active Tactical Trap Board */}
        <section className="glass-panel rounded-2xl p-5 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {selectedTrap.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedTrap.openingName} ({selectedTrap.eco}) · {selectedTrap.difficulty} · Find the winning sequence as{' '}
                <strong className="capitalize text-slate-800 dark:text-slate-200">{selectedTrap.color}</strong>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowHint(true)}
                disabled={status === 'solved'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-500/20 disabled:opacity-40 dark:text-amber-300"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                Show Hint
              </button>
              <button
                type="button"
                onClick={() => loadTrapToCriticalMoment(selectedTrap)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-400 dark:border-slate-700 dark:text-slate-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </div>

          <div className="grid items-start gap-6 md:grid-cols-12">
            <div className="md:col-span-7">
              <InteractiveChessboard
                fen={fen}
                orientation={selectedTrap.color}
                interactive={status !== 'solved'}
                theme={progress.boardTheme}
                lastMove={lastMove}
                arrows={hintArrow}
                onMove={handleMove}
              />
            </div>

            <div className="space-y-4 md:col-span-5">
              <div
                className={cn(
                  'rounded-xl border p-4 text-xs leading-relaxed',
                  status === 'solved'
                    ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                    : status === 'wrong'
                      ? 'border-rose-500/45 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                      : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300'
                )}
              >
                <div className="mb-1.5 flex items-center gap-1.5 font-display text-xs font-bold">
                  {status === 'solved' ? (
                    <>
                      <Trophy className="h-4 w-4 text-emerald-500" />
                      Trap Mastered!
                    </>
                  ) : status === 'wrong' ? (
                    <>
                      <XCircle className="h-4 w-4 text-rose-500" />
                      Not Quite
                    </>
                  ) : (
                    <>
                      <Flame className="h-4 w-4 text-amber-500" />
                      Tactical Prompt
                    </>
                  )}
                </div>
                <p>{message}</p>
                {showHint && currentStep?.hint && status !== 'solved' && (
                  <p className="mt-2 font-medium text-amber-600 dark:text-amber-300">
                    Hint: {currentStep.hint}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-stone-200/90 bg-stone-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                <h3 className="mb-1.5 inline-flex items-center gap-1.5 font-display text-xs font-semibold text-stone-950 dark:text-white">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400" />
                  Key Tactical Idea
                </h3>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {selectedTrap.keyIdea}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-white/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                <h3 className="mb-1.5 font-display text-xs font-bold text-slate-900 dark:text-white">
                  Moves Played
                </h3>
                <p className="font-mono text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  {formatMovesToPgn(selectedTrap.steps.slice(0, stepIdx).map((s) => s.san))}
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
