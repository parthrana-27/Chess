import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { motion } from 'motion/react';
import {
  Award,
  CheckCircle2,
  Clock,
  Cpu,
  Flame,
  HelpCircle,
  Loader2,
  Play,
  RotateCcw,
  Swords,
  Target,
  Trophy,
  Undo2,
  XCircle,
} from 'lucide-react';
import { OPENINGS } from '../chess/openings';
import {
  ACHIEVEMENTS,
  analyzePosition,
  formatMovesToPgn,
  getMainLineNodes,
} from '../chess/evaluator';
import { analyzeWithStockfish, pickStockfishMove } from '../chess/stockfish';
import type { BoardArrow, MoveNode, OpeningData, SideColor, TrainingMode } from '../chess/types';
import { InteractiveChessboard } from '../components/InteractiveChessboard';
import { useProgress } from '../context/ProgressContext';
import { cn, playChessSound } from '../lib/utils';

interface TrainingViewProps {
  initialOpening?: OpeningData;
  initialMoves?: string[];
  initialColor?: SideColor;
  initialLabel?: string;
}

const MODE_LABELS: Record<TrainingMode, { label: string; desc: string }> = {
  guided: {
    label: 'Guided Learning',
    desc: 'Shows move arrows and explanations as you practice each step.',
  },
  memorize: {
    label: 'Repertoire Memorization',
    desc: 'Pure recall without hints for maximum XP and mastery gain.',
  },
  guess: {
    label: 'Guess the Next Move',
    desc: 'Test your opening intuition move by move with streak bonuses.',
  },
  spaced: {
    label: 'Spaced Repetition',
    desc: 'Prioritizes openings due for review and previously missed moves.',
  },
  spar: {
    label: 'Play vs. Stockfish',
    desc: 'Spar live from any opening against Stockfish at adjustable ELO.',
  },
};

const SPAR_ELO_PRESETS: Array<{ label: string; elo: number | null }> = [
  { label: '1320', elo: 1320 },
  { label: '1600', elo: 1600 },
  { label: '1900', elo: 1900 },
  { label: '2200', elo: 2200 },
  { label: 'Max', elo: null },
];

export const TrainingView: React.FC<TrainingViewProps> = ({
  initialOpening,
  initialMoves,
  initialColor,
  initialLabel,
}) => {
  const { progress, recordTrainingSession } = useProgress();

  const dueOpening = useMemo(() => {
    const sorted = [...OPENINGS].sort((a, b) => {
      const mA = progress.mastery[a.id]?.masteryPercent ?? 0;
      const mB = progress.mastery[b.id]?.masteryPercent ?? 0;
      return mA - mB;
    });
    return sorted[0];
  }, [progress.mastery]);

  const [selectedOpeningId, setSelectedOpeningId] = useState<string>(
    initialOpening?.id ?? OPENINGS[1].id
  );
  const [mode, setMode] = useState<TrainingMode>('guided');
  const [playerColor, setPlayerColor] = useState<SideColor>(
    initialColor ?? initialOpening?.color ?? OPENINGS[1].color
  );
  const [customLineMoves, setCustomLineMoves] = useState<string[] | null>(initialMoves ?? null);
  const [customLineName, setCustomLineName] = useState<string | null>(initialLabel ?? null);

  const selectedOpening = useMemo(
    () => OPENINGS.find((o) => o.id === selectedOpeningId) ?? OPENINGS[0],
    [selectedOpeningId]
  );

  const targetLine: MoveNode[] = useMemo(() => {
    if (customLineMoves && customLineMoves.length > 0) {
      return customLineMoves.map((san, idx) => ({
        id: `custom-${idx}`,
        san,
        explanation: `Custom repertoire move ${Math.floor(idx / 2) + 1}${idx % 2 === 0 ? '.' : '...'} ${san}.`,
      }));
    }
    return getMainLineNodes(selectedOpening.tree);
  }, [customLineMoves, selectedOpening]);

  const [ply, setPly] = useState(0);
  const [chessFen, setChessFen] = useState(() => new Chess().fen());
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [feedback, setFeedback] = useState<{
    status: 'idle' | 'correct' | 'wrong' | 'complete';
    message: string;
    square?: string;
  }>({ status: 'idle', message: 'Play the opening move for your side on the board.' });
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [attemptCount, setAttemptCount] = useState(0);
  const [moveStreak, setMoveStreak] = useState(0);
  const [bestMoveStreak, setBestMoveStreak] = useState(0);
  const [weakIndices, setWeakIndices] = useState<number[]>([]);
  const [completionSummary, setCompletionSummary] = useState<{
    accuracy: number;
    xpEarned: number;
    newlyUnlocked: string[];
  } | null>(null);

  const opponentTimerRef = useRef<number | null>(null);
  const sparAbortRef = useRef<AbortController | null>(null);
  const preserveSparMovesRef = useRef<string[] | null>(null);

  const matchedChessComElo = progress.chessCom?.recommendedSparElo ?? null;
  const [sparElo, setSparElo] = useState<number | null>(() => matchedChessComElo ?? 1600);
  const [sparMoves, setSparMoves] = useState<string[]>([]);
  const [sparThinking, setSparThinking] = useState(false);
  const [sparEvalSummary, setSparEvalSummary] = useState<string>('0.00 (Balanced)');
  const [sparPlayerMovesCount, setSparPlayerMovesCount] = useState(0);
  const [sparHintMove, setSparHintMove] = useState<{ san: string; from: string; to: string } | null>(null);
  const [sparLoadingHint, setSparLoadingHint] = useState(false);
  const [sparStartPly, setSparStartPly] = useState(0);

  const isPlayerTurnForPly = useCallback(
    (plyNum: number, side: SideColor) => {
      return side === 'white' ? plyNum % 2 === 0 : plyNum % 2 === 1;
    },
    []
  );

  const finishSparringSession = useCallback(
    (bannerMessage: string, movesPlayedByPlayer: number, accuracyScore: number) => {
      const total = Math.max(1, movesPlayedByPlayer);
      const { xpEarned, newlyUnlocked } = recordTrainingSession({
        openingId: selectedOpening.id,
        openingName: `${customLineName ?? selectedOpening.name} (Spar ${sparElo ?? 'Max'})`,
        mode: 'spar',
        color: playerColor,
        correctMoves: Math.round((accuracyScore / 100) * total),
        totalMoves: total,
      });
      playChessSound('complete', progress.soundEnabled);
      setCompletionSummary({ accuracy: accuracyScore, xpEarned, newlyUnlocked });
      setFeedback({ status: 'complete', message: bannerMessage });
    },
    [recordTrainingSession, selectedOpening, customLineName, sparElo, playerColor, progress.soundEnabled]
  );

  const runEngineTurn = useCallback(
    async (fenToPlay: string, movesSoFar: string[], playerMovesSoFar: number) => {
      sparAbortRef.current?.abort();
      const controller = new AbortController();
      sparAbortRef.current = controller;
      setSparThinking(true);
      setFeedback({
        status: 'idle',
        message: `Stockfish (${sparElo ? `${sparElo} ELO` : 'Max Strength'}) is thinking...`,
      });

      let chosen: { san: string; evalSummary: string } | null = null;
      try {
        const picked = await pickStockfishMove(fenToPlay, {
          elo: sparElo,
          moveTimeMs: 450,
          depth: sparElo === null ? 12 : 10,
          signal: controller.signal,
        });
        if (picked) {
          chosen = { san: picked.san, evalSummary: picked.evaluation.summary };
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        try {
          const res = await fetch('/api/stockfish', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fen: fenToPlay, depth: 8, multiPv: 1 }),
            signal: controller.signal,
          });
          if (res.ok) {
            const data = (await res.json()) as { bestMoveSan?: string; summary?: string };
            if (data.bestMoveSan) {
              chosen = { san: data.bestMoveSan, evalSummary: data.summary ?? '0.00' };
            }
          }
        } catch {
          // Fall back to local heuristic below
        }
      }

      if (controller.signal.aborted) return;

      if (!chosen) {
        const local = analyzePosition(fenToPlay, 2);
        if (local.bestMoveSan) {
          chosen = { san: local.bestMoveSan, evalSummary: local.summary };
        }
      }

      if (controller.signal.aborted || !chosen) {
        setSparThinking(false);
        return;
      }

      const oppChess = new Chess(fenToPlay);
      const played = oppChess.move(chosen.san);
      setSparThinking(false);
      if (!played) return;

      playChessSound(
        oppChess.inCheck() ? 'check' : played.captured ? 'capture' : 'move',
        progress.soundEnabled
      );

      const nextMoves = [...movesSoFar, played.san];
      setChessFen(oppChess.fen());
      setLastMove({ from: played.from, to: played.to });
      setSparMoves(nextMoves);
      setSparEvalSummary(chosen.evalSummary);

      if (oppChess.isGameOver()) {
        if (oppChess.isCheckmate()) {
          finishSparringSession(
            `Checkmate — Stockfish won with ${played.san}. Review the line or try again!`,
            playerMovesSoFar,
            65
          );
        } else {
          finishSparringSession(`Draw after ${played.san}! Solid sparring defense.`, playerMovesSoFar, 85);
        }
        return;
      }

      setFeedback({
        status: 'idle',
        message: `Stockfish played ${played.san}. Your turn!`,
      });
    },
    [sparElo, progress.soundEnabled, finishSparringSession]
  );

  const resetDrill = useCallback(
    (overrideColor?: SideColor, overrideLine?: MoveNode[]) => {
      if (opponentTimerRef.current) {
        window.clearTimeout(opponentTimerRef.current);
        opponentTimerRef.current = null;
      }
      sparAbortRef.current?.abort();
      setSparThinking(false);
      setSparHintMove(null);

      const side = overrideColor ?? playerColor;
      const line = overrideLine ?? targetLine;
      const startChess = new Chess();

      setPly(0);
      setHintLevel(0);
      setCorrectCount(0);
      setAttemptCount(0);
      setMoveStreak(0);
      setBestMoveStreak(0);
      setWeakIndices([]);
      setCompletionSummary(null);

      if (mode === 'spar') {
        const seedMoves =
          preserveSparMovesRef.current ??
          (customLineMoves && customLineMoves.length > 0
            ? customLineMoves
            : selectedOpening.startingMoves.slice(0, 6));
        preserveSparMovesRef.current = null;

        const c = new Chess();
        const applied: string[] = [];
        let last: { from: string; to: string } | null = null;
        for (const san of seedMoves) {
          const m = c.move(san);
          if (!m) break;
          applied.push(m.san);
          last = { from: m.from, to: m.to };
        }

        setChessFen(c.fen());
        setLastMove(last);
        setSparMoves(applied);
        setSparStartPly(applied.length);
        setSparPlayerMovesCount(0);
        setSparEvalSummary('0.00 (Ready)');

        const isMyTurn = c.turn() === (side === 'white' ? 'w' : 'b');
        if (!c.isGameOver() && !isMyTurn) {
          void runEngineTurn(c.fen(), applied, 0);
        } else {
          setFeedback({
            status: 'idle',
            message: `Sparring from ${customLineName ?? selectedOpening.name}. Play your move vs Stockfish (${sparElo ? `${sparElo} ELO` : 'Max'})!`,
          });
        }
        return;
      }

      setChessFen(startChess.fen());
      setLastMove(null);
      setSparMoves([]);
      setSparStartPly(0);
      setSparPlayerMovesCount(0);
      setFeedback({
        status: 'idle',
        message:
          side === 'white'
            ? 'Your move! Start the opening on the board.'
            : 'Opponent is making the first move...',
      });

      // If playing as Black, auto-play White's first move
      if (side === 'black' && line.length > 0) {
        opponentTimerRef.current = window.setTimeout(() => {
          const c = new Chess();
          const played = c.move(line[0].san);
          if (played) {
            playChessSound('move', progress.soundEnabled);
            setChessFen(c.fen());
            setLastMove({ from: played.from, to: played.to });
            setPly(1);
            setFeedback({
              status: 'idle',
              message: `Opponent played 1.${played.san}. Find Black’s opening response!`,
            });
          }
        }, 420);
      }
    },
    [
      playerColor,
      targetLine,
      mode,
      customLineMoves,
      selectedOpening,
      customLineName,
      sparElo,
      progress.soundEnabled,
      runEngineTurn,
    ]
  );

  useEffect(() => {
    resetDrill();
    return () => {
      if (opponentTimerRef.current) window.clearTimeout(opponentTimerRef.current);
      sparAbortRef.current?.abort();
    };
  }, [selectedOpeningId, playerColor, mode, customLineMoves]);

  // Expected move details for hints / guided arrows
  const expectedMoveMeta = useMemo(() => {
    if (mode === 'spar') return sparHintMove;
    if (ply >= targetLine.length) return null;
    if (!isPlayerTurnForPly(ply, playerColor)) return null;
    try {
      const c = new Chess(chessFen);
      const verbose = c.moves({ verbose: true });
      const targetSan = targetLine[ply].san;
      const found = verbose.find((m) => m.san === targetSan);
      return found ? { san: found.san, from: found.from, to: found.to } : null;
    } catch {
      return null;
    }
  }, [mode, sparHintMove, ply, targetLine, playerColor, chessFen, isPlayerTurnForPly]);

  const hintArrows: BoardArrow[] = useMemo(() => {
    if (mode === 'spar') {
      return sparHintMove
        ? [{ from: sparHintMove.from, to: sparHintMove.to, color: 'cyan' }]
        : [];
    }
    if (!expectedMoveMeta) return [];
    if (mode === 'guided' || hintLevel >= 2) {
      return [{ from: expectedMoveMeta.from, to: expectedMoveMeta.to, color: 'emerald' }];
    }
    return [];
  }, [expectedMoveMeta, mode, hintLevel, sparHintMove]);

  const hintSquares: string[] = useMemo(() => {
    if (mode === 'spar') return sparHintMove ? [sparHintMove.from] : [];
    if (!expectedMoveMeta) return [];
    if (hintLevel === 1) return [expectedMoveMeta.from];
    if (mode === 'guided') return [expectedMoveMeta.from];
    return [];
  }, [expectedMoveMeta, hintLevel, mode, sparHintMove]);

  const handleRequestSparHint = async () => {
    if (mode !== 'spar' || sparThinking || sparLoadingHint || completionSummary) return;
    setSparLoadingHint(true);
    try {
      const res = await analyzeWithStockfish(chessFen, { depth: 10, multiPv: 1 });
      if (res.bestMoveSan && res.bestMoveFrom && res.bestMoveTo) {
        setSparHintMove({ san: res.bestMoveSan, from: res.bestMoveFrom, to: res.bestMoveTo });
        setSparEvalSummary(res.summary);
        setHintLevel(2);
        return;
      }
    } catch {
      // Fall back to local heuristic below
    } finally {
      setSparLoadingHint(false);
    }
    const local = analyzePosition(chessFen, 2);
    if (local.bestMoveSan && local.bestMoveFrom && local.bestMoveTo) {
      setSparHintMove({ san: local.bestMoveSan, from: local.bestMoveFrom, to: local.bestMoveTo });
      setHintLevel(2);
    }
  };

  const handleUndoSparMove = () => {
    if (mode !== 'spar' || completionSummary || sparMoves.length <= sparStartPly) return;
    sparAbortRef.current?.abort();
    setSparThinking(false);
    setSparHintMove(null);

    const targetSide = playerColor === 'white' ? 'w' : 'b';
    const nextMoves = [...sparMoves];
    // Pop engine response + player move back to the player's turn
    while (nextMoves.length > sparStartPly) {
      nextMoves.pop();
      const checkChess = new Chess();
      for (const s of nextMoves) checkChess.move(s);
      if (checkChess.turn() === targetSide) break;
    }

    const rebuilt = new Chess();
    let last: { from: string; to: string } | null = null;
    for (const s of nextMoves) {
      const m = rebuilt.move(s);
      if (m) last = { from: m.from, to: m.to };
    }
    setChessFen(rebuilt.fen());
    setLastMove(last);
    setSparMoves(nextMoves);
    setSparPlayerMovesCount((prev) => Math.max(0, prev - 1));
    setFeedback({ status: 'idle', message: 'Move undone. Play another continuation!' });
  };

  const finishDrill = useCallback(
    (finalCorrect: number, finalAttempts: number, finalWeak: number[]) => {
      const accuracy = finalAttempts > 0 ? Math.round((finalCorrect / finalAttempts) * 100) : 100;
      const { xpEarned, newlyUnlocked } = recordTrainingSession({
        openingId: selectedOpening.id,
        openingName: customLineName ?? selectedOpening.name,
        mode,
        color: playerColor,
        correctMoves: finalCorrect,
        totalMoves: Math.max(1, finalAttempts),
        weakMoveIndices: finalWeak,
      });
      playChessSound('complete', progress.soundEnabled);
      setCompletionSummary({ accuracy, xpEarned, newlyUnlocked });
      setFeedback({
        status: 'complete',
        message: 'Line mastered! Review your session stats below.',
      });
    },
    [recordTrainingSession, selectedOpening, customLineName, mode, playerColor, progress.soundEnabled]
  );

  const handlePlayerMove = ({
    from,
    to,
    promotion,
  }: {
    from: string;
    to: string;
    promotion?: string;
  }) => {
    if (completionSummary) return false;

    if (mode === 'spar') {
      if (sparThinking) return false;
      const c = new Chess(chessFen);
      const expectedTurn = playerColor === 'white' ? 'w' : 'b';
      if (c.turn() !== expectedTurn) return false;

      const played = c.move({ from, to, promotion: promotion ?? 'q' });
      if (!played) return false;

      playChessSound(
        c.inCheck() ? 'check' : played.captured ? 'capture' : 'move',
        progress.soundEnabled
      );

      const nextMoves = [...sparMoves, played.san];
      const nextPlayerMoves = sparPlayerMovesCount + 1;
      setChessFen(c.fen());
      setLastMove({ from: played.from, to: played.to });
      setSparMoves(nextMoves);
      setSparPlayerMovesCount(nextPlayerMoves);
      setSparHintMove(null);
      setHintLevel(0);
      setCorrectCount((cnt) => cnt + 1);
      setAttemptCount((cnt) => cnt + 1);
      setMoveStreak((s) => {
        const next = s + 1;
        setBestMoveStreak((b) => Math.max(b, next));
        return next;
      });

      if (c.isGameOver()) {
        if (c.isCheckmate()) {
          finishSparringSession(`Checkmate! You defeated Stockfish with ${played.san}!`, nextPlayerMoves, 100);
        } else {
          finishSparringSession(`Draw achieved after ${played.san}. Well played!`, nextPlayerMoves, 88);
        }
        return true;
      }

      void runEngineTurn(c.fen(), nextMoves, nextPlayerMoves);
      return true;
    }

    if (ply >= targetLine.length) return false;
    if (!isPlayerTurnForPly(ply, playerColor)) return false;

    const c = new Chess(chessFen);
    const played = c.move({ from, to, promotion: promotion ?? 'q' });
    if (!played) return false; // Never accept illegal moves

    const expectedNode = targetLine[ply];
    const nextAttempts = attemptCount + 1;
    setAttemptCount(nextAttempts);

    if (played.san !== expectedNode.san) {
      playChessSound('wrong', progress.soundEnabled);
      setMoveStreak(0);
      setWeakIndices((prev) => (prev.includes(ply) ? prev : [...prev, ply]));
      setFeedback({
        status: 'wrong',
        square: to,
        message:
          mode === 'guided'
            ? `${played.san} is off-book. Try ${expectedNode.san} — ${expectedNode.explanation}`
            : `${played.san} isn’t the repertoire move here. Try again or use a Hint.`,
      });
      return false;
    }

    // Correct move!
    playChessSound('correct', progress.soundEnabled);
    const nextCorrect = correctCount + 1;
    const nextStreak = moveStreak + 1;
    setCorrectCount(nextCorrect);
    setMoveStreak(nextStreak);
    setBestMoveStreak((b) => Math.max(b, nextStreak));
    setHintLevel(0);
    setChessFen(c.fen());
    setLastMove({ from: played.from, to: played.to });

    const nextPly = ply + 1;
    setPly(nextPly);
    setFeedback({
      status: 'correct',
      square: played.to,
      message: `Great move! ${played.san} — ${expectedNode.explanation}`,
    });

    if (nextPly >= targetLine.length) {
      finishDrill(nextCorrect, nextAttempts, weakIndices);
      return true;
    }

    // Auto-play opponent's book response
    if (!isPlayerTurnForPly(nextPly, playerColor)) {
      const oppNode = targetLine[nextPly];
      opponentTimerRef.current = window.setTimeout(() => {
        const oppChess = new Chess(c.fen());
        const oppPlayed = oppChess.move(oppNode.san);
        if (oppPlayed) {
          playChessSound(oppPlayed.captured ? 'capture' : 'move', progress.soundEnabled);
          setChessFen(oppChess.fen());
          setLastMove({ from: oppPlayed.from, to: oppPlayed.to });
          const afterOppPly = nextPly + 1;
          setPly(afterOppPly);

          if (afterOppPly >= targetLine.length) {
            finishDrill(nextCorrect, nextAttempts, weakIndices);
          } else {
            setFeedback({
              status: 'idle',
              message: `Opponent answered ${oppPlayed.san}. Find the next move!`,
            });
          }
        }
      }, 460);
    }

    return true;
  };

  const accuracyLive =
    attemptCount > 0 ? Math.round((correctCount / attemptCount) * 100) : 100;
  const totalPlayerMoves = targetLine.filter((_, idx) =>
    isPlayerTurnForPly(idx, playerColor)
  ).length;
  const completedPlayerMoves = targetLine
    .slice(0, ply)
    .filter((_, idx) => isPlayerTurnForPly(idx, playerColor)).length;

  return (
    <div className="mx-auto max-w-7xl px-6 py-5 lg:px-10">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Opening Training Arena
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Practice verified opening lines with instant validation, opponent auto-responses, hints, and spaced repetition.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <Flame className="h-4 w-4 text-amber-500" />
            {progress.currentStreak}-day streak
          </span>
          <span aria-hidden="true" className="text-slate-400">·</span>
          <span>Level {progress.level} ({progress.xp} XP)</span>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="mb-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        {(Object.keys(MODE_LABELS) as TrainingMode[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              if (m === 'spaced') {
                setCustomLineMoves(null);
                setCustomLineName(null);
                setSelectedOpeningId(dueOpening.id);
                setPlayerColor(dueOpening.color);
              }
            }}
            className={cn(
              'rounded-xl border p-3.5 text-left transition-all',
              mode === m
                ? 'border-emerald-800/45 bg-emerald-50/70 shadow-sm dark:border-emerald-500/50 dark:bg-emerald-500/10'
                : 'border-stone-200/90 bg-white hover:border-stone-300 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-700'
            )}
          >
            <div className="font-display text-sm font-semibold text-stone-950 dark:text-white">
              {MODE_LABELS[m].label}
            </div>
            <p className="mt-1 text-xs leading-snug text-stone-500 dark:text-slate-400">
              {MODE_LABELS[m].desc}
            </p>
          </button>
        ))}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Board Column */}
        <div className="glass-panel rounded-2xl p-5 lg:col-span-7">
          {/* Controls Strip */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select opening to train"
                value={selectedOpeningId}
                onChange={(e) => {
                  const found = OPENINGS.find((o) => o.id === e.target.value);
                  if (found) {
                    setCustomLineMoves(null);
                    setCustomLineName(null);
                    setSelectedOpeningId(found.id);
                    setPlayerColor(found.color);
                  }
                }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {OPENINGS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.eco} · {o.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center rounded-xl bg-stone-100 p-1 dark:bg-slate-900">
                {(['white', 'black'] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => setPlayerColor(side)}
                    className={cn(
                      'rounded-lg px-3 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap',
                      playerColor === side
                        ? 'bg-stone-950 text-white dark:bg-white dark:text-stone-950'
                        : 'text-stone-600 hover:text-stone-950 dark:text-slate-400 dark:hover:text-white'
                    )}
                  >
                    Play {side}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {mode === 'spar' ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleRequestSparHint()}
                    disabled={Boolean(completionSummary) || sparThinking || sparLoadingHint}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-500/20 disabled:opacity-40 dark:text-amber-300 whitespace-nowrap"
                  >
                    {sparLoadingHint ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <HelpCircle className="h-3.5 w-3.5" />
                    )}
                    Best Move
                  </button>
                  <button
                    type="button"
                    onClick={handleUndoSparMove}
                    disabled={Boolean(completionSummary) || sparMoves.length <= sparStartPly}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-400 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 whitespace-nowrap"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Undo
                  </button>
                  {sparPlayerMovesCount >= 2 && !completionSummary && (
                    <button
                      type="button"
                      onClick={() =>
                        finishSparringSession(
                          'Sparring session completed and saved to your log.',
                          sparPlayerMovesCount,
                          90
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-300 whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Finish
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setHintLevel((h) => (h < 2 ? ((h + 1) as 1 | 2) : 2))}
                  disabled={Boolean(completionSummary) || !expectedMoveMeta}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-500/20 disabled:opacity-40 dark:text-amber-300 whitespace-nowrap"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  {hintLevel === 0 ? 'Hint' : hintLevel === 1 ? 'Show Arrow' : 'Hint Active'}
                </button>
              )}
              <button
                type="button"
                aria-label="Restart training drill"
                onClick={() => resetDrill()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-400 dark:border-slate-700 dark:text-slate-300 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restart
              </button>
            </div>
          </div>

          {mode === 'spar' && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60">
              <span className="inline-flex items-center gap-1.5 font-semibold text-stone-900 dark:text-white">
                {sparThinking ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Cpu className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                )}
                Stockfish Strength
              </span>
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Select Stockfish ELO">
                {matchedChessComElo !== null && (
                  <button
                    type="button"
                    onClick={() => setSparElo(matchedChessComElo)}
                    title={`Matched to @${progress.chessCom?.username} (${progress.chessCom?.primaryTimeClass} ${progress.chessCom?.primaryRating ?? ''})`}
                    className={cn(
                      'rounded-lg border px-2 py-1 font-mono text-[11px] font-semibold transition-colors',
                      sparElo === matchedChessComElo
                        ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                        : 'border-emerald-600/35 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                    )}
                  >
                    Chess.com {matchedChessComElo}
                  </button>
                )}
                {SPAR_ELO_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setSparElo(preset.elo)}
                    className={cn(
                      'rounded-lg px-2 py-1 font-mono text-[11px] font-semibold transition-colors',
                      sparElo === preset.elo
                        ? 'bg-stone-950 text-white dark:bg-white dark:text-stone-950'
                        : 'text-stone-600 hover:bg-stone-200/70 dark:text-slate-400 dark:hover:bg-slate-800'
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mx-auto max-w-[430px]">
            <InteractiveChessboard
              fen={chessFen}
              orientation={playerColor}
              interactive={!completionSummary}
              theme={progress.boardTheme}
              lastMove={lastMove}
              arrows={hintArrows}
              highlightedSquares={hintSquares}
              feedbackSquare={
                feedback.square && (feedback.status === 'correct' || feedback.status === 'wrong')
                  ? { square: feedback.square, status: feedback.status }
                  : null
              }
              onMove={handlePlayerMove}
            />
          </div>

          {/* Feedback Banner */}
          <div
            className={cn(
              'mt-4 flex items-start gap-3 rounded-xl border p-3.5 text-xs leading-relaxed',
              feedback.status === 'correct' || feedback.status === 'complete'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                : feedback.status === 'wrong'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                  : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300'
            )}
            data-testid="training-feedback"
          >
            {feedback.status === 'wrong' ? (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
            ) : feedback.status === 'correct' || feedback.status === 'complete' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            ) : (
              <Target className="mt-0.5 h-4 w-4 shrink-0 text-cyan-500" />
            )}
            <div>
              <p className="font-medium">{feedback.message}</p>
              {hintLevel >= 2 && expectedMoveMeta && (
                <p className="mt-1 font-mono text-[11px] text-amber-600 dark:text-amber-300">
                  Suggested move: {expectedMoveMeta.san} ({expectedMoveMeta.from} → {expectedMoveMeta.to})
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Telemetry & Completion Column */}
        <div className="space-y-5 lg:col-span-5">
          {/* Completion Celebration Card */}
          {completionSummary && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25 }}
              className="rounded-2xl border border-emerald-800/30 bg-white p-6 text-stone-950 shadow-lg dark:border-emerald-500/40 dark:bg-slate-900 dark:text-white"
              data-testid="training-complete-card"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-800 text-white dark:bg-emerald-500 dark:text-slate-950">
                  <Trophy className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-semibold">Drill Complete</h2>
                  <p className="text-xs text-stone-500 dark:text-emerald-300">
                    {customLineName ?? selectedOpening.name} ({playerColor})
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-center dark:border-slate-800 dark:bg-slate-950/60">
                <div>
                  <div className="font-display text-xl font-semibold tabular-nums text-emerald-800 dark:text-emerald-400">
                    {completionSummary.accuracy}%
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-slate-400">Accuracy</div>
                </div>
                <div>
                  <div className="font-display text-xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                    +{completionSummary.xpEarned}
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-slate-400">XP Earned</div>
                </div>
                <div>
                  <div className="font-display text-xl font-semibold tabular-nums text-stone-900 dark:text-white">
                    {bestMoveStreak}
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-slate-400">Best Streak</div>
                </div>
              </div>

              {completionSummary.newlyUnlocked.length > 0 && (
                <div className="mt-4 rounded-xl border border-amber-700/25 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <Award className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                    Achievement Unlocked
                  </div>
                  {completionSummary.newlyUnlocked.map((id) => {
                    const def = ACHIEVEMENTS.find((a) => a.id === id);
                    return def ? (
                      <p key={id} className="mt-1">
                        {def.title} (+{def.xpBonus} XP)
                      </p>
                    ) : null;
                  })}
                </div>
              )}

              <div className="mt-5 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => resetDrill()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-stone-950 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-stone-800 dark:bg-white dark:text-stone-950"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {mode === 'spar' ? 'Spar Again' : 'Drill Again'}
                </button>
                {mode !== 'spar' && (
                  <button
                    type="button"
                    onClick={() => {
                      preserveSparMovesRef.current = targetLine.slice(0, ply).map((n) => n.san);
                      setMode('spar');
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-700/40 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200 whitespace-nowrap"
                  >
                    <Swords className="h-3.5 w-3.5" />
                    Play Out vs. Stockfish
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setCustomLineMoves(null);
                    setCustomLineName(null);
                    const nextIdx = (OPENINGS.findIndex((o) => o.id === selectedOpening.id) + 1) % OPENINGS.length;
                    setSelectedOpeningId(OPENINGS[nextIdx].id);
                    setPlayerColor(OPENINGS[nextIdx].color);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-semibold text-stone-900 transition-colors hover:border-stone-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <Play className="h-3.5 w-3.5" />
                  Next Opening
                </button>
              </div>
            </motion.div>
          )}

          {/* Live Session Metrics */}
          <div className="glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-stone-950 dark:text-white">
                {mode === 'spar' ? 'Sparring Status' : 'Session Progress'}
              </h2>
              <span className="font-mono text-xs tabular-nums text-emerald-800 dark:text-emerald-400">
                {mode === 'spar'
                  ? `${sparPlayerMovesCount} moves played`
                  : `${completedPlayerMoves} / ${totalPlayerMoves} moves`}
              </span>
            </div>

            {mode === 'spar' ? (
              <div className="mt-3 flex items-center justify-between rounded-xl border border-stone-200/80 bg-stone-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                <span className="text-stone-500 dark:text-slate-400">Stockfish Eval</span>
                <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                  {sparEvalSummary}
                </span>
              </div>
            ) : (
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-800 transition-all duration-300 dark:bg-emerald-500"
                  style={{
                    width: `${totalPlayerMoves > 0 ? Math.round((completedPlayerMoves / totalPlayerMoves) * 100) : 0}%`,
                  }}
                />
              </div>
            )}

            <div className="mt-5 grid grid-cols-3 gap-4 border-t border-stone-200/80 pt-4 dark:border-slate-800/80">
              <div>
                <div className="font-display text-2xl font-semibold tabular-nums text-stone-950 dark:text-white">
                  {accuracyLive}%
                </div>
                <div className="text-xs text-stone-500 dark:text-slate-400">Accuracy</div>
              </div>
              <div>
                <div className="font-display text-2xl font-semibold tabular-nums text-emerald-800 dark:text-emerald-400">
                  {moveStreak}
                </div>
                <div className="text-xs text-stone-500 dark:text-slate-400">Move Streak</div>
              </div>
              <div>
                <div className="font-display text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                  {progress.mastery[selectedOpening.id]?.masteryPercent ?? 0}%
                </div>
                <div className="text-xs text-stone-500 dark:text-slate-400">Mastery</div>
              </div>
            </div>
          </div>

          {/* Move Sequence Played So Far */}
          <div className="glass-panel rounded-2xl p-5">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-stone-950 dark:text-white">
                Move Transcript
              </h3>
              <span className="font-mono text-xs text-stone-500 dark:text-slate-400">
                {customLineName ?? `${selectedOpening.eco} · ${selectedOpening.name}`}
              </span>
            </div>
            <p className="min-h-[3.5rem] rounded-xl bg-stone-100 p-3 font-mono text-xs leading-relaxed text-stone-700 dark:bg-slate-950/70 dark:text-slate-300">
              {mode === 'spar'
                ? sparMoves.length > 0
                  ? formatMovesToPgn(sparMoves)
                  : 'Play a move on the board to start sparring against Stockfish.'
                : ply > 0
                  ? formatMovesToPgn(targetLine.slice(0, ply).map((n) => n.san))
                  : 'No moves played yet. Drag or click a piece on the board to begin.'}
            </p>
          </div>

          {/* Spaced Repetition Queue */}
          <div className="glass-panel rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-stone-950 dark:text-white">
                <Clock className="h-4 w-4 text-emerald-800 dark:text-emerald-400" />
                Spaced Repetition Queue
              </h3>
              <span className="text-xs text-stone-500 dark:text-slate-400">Due for review</span>
            </div>
            <div className="space-y-2">
              {OPENINGS.slice()
                .sort(
                  (a, b) =>
                    (progress.mastery[a.id]?.masteryPercent ?? 0) -
                    (progress.mastery[b.id]?.masteryPercent ?? 0)
                )
                .slice(0, 4)
                .map((op) => {
                  const m = progress.mastery[op.id]?.masteryPercent ?? 0;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => {
                        setCustomLineMoves(null);
                        setCustomLineName(null);
                        setSelectedOpeningId(op.id);
                        setPlayerColor(op.color);
                      }}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-200/80 px-3 py-2.5 text-left text-xs transition-colors hover:border-emerald-500/50 dark:border-slate-800 dark:hover:border-emerald-500/40"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">{op.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {op.eco} · {op.color === 'white' ? 'White' : 'Black'}
                        </div>
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                        {m}%
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
