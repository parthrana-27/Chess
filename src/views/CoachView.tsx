import React, { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { Brain, Cpu, Loader2, RotateCcw, Send } from 'lucide-react';
import { OPENINGS } from '../chess/openings';
import { analyzePosition, formatMovesToPgn } from '../chess/evaluator';
import { InteractiveChessboard } from '../components/InteractiveChessboard';
import { useProgress } from '../context/ProgressContext';
import { cn, playChessSound } from '../lib/utils';

export interface CoachPositionContext {
  openingName: string;
  eco: string;
  fen: string;
  moveHistory: string[];
  evalSummary: string;
  bestMove: string;
  pvLine: string;
}

interface CoachViewProps {
  initialContext?: CoachPositionContext | null;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'coach';
  text: string;
}

const SUGGESTED_PROMPTS = [
  'Why is this opening move played here?',
  'Explain the pawn structure and typical middlegame plans.',
  'What are the most common beginner mistakes to avoid?',
  'How does this compare to a similar opening system?',
];

export const CoachView: React.FC<CoachViewProps> = ({ initialContext }) => {
  const { progress } = useProgress();
  const [selectedOpeningId, setSelectedOpeningId] = useState<string>(OPENINGS[0].id);
  const [moves, setMoves] = useState<string[]>(
    initialContext?.moveHistory?.length
      ? initialContext.moveHistory
      : OPENINGS[0].startingMoves.slice(0, 6)
  );
  const [customOpeningTitle, setCustomOpeningTitle] = useState<string | null>(
    initialContext?.openingName ?? null
  );
  const [customEco, setCustomEco] = useState<string | null>(initialContext?.eco ?? null);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'coach',
      text: 'I analyze your live chessboard position using the built-in chess engine evaluation and verified ECO opening data. Play moves on the board or select any opening on the left, then ask me about pawn structures, strategic plans, or common mistakes.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emblemFailed, setEmblemFailed] = useState(false);

  const activeOpening = useMemo(
    () => OPENINGS.find((o) => o.id === selectedOpeningId) ?? OPENINGS[0],
    [selectedOpeningId]
  );

  const { fen, lastMove } = useMemo(() => {
    const c = new Chess();
    let last: { from: string; to: string } | null = null;
    for (const san of moves) {
      const m = c.move(san);
      if (m) last = { from: m.from, to: m.to };
    }
    return { fen: c.fen(), lastMove: last };
  }, [moves]);

  const evaluation = useMemo(() => analyzePosition(fen, 2), [fen]);

  const handleLoadOpening = (openingId: string) => {
    const found = OPENINGS.find((o) => o.id === openingId);
    if (!found) return;
    setSelectedOpeningId(found.id);
    setCustomOpeningTitle(null);
    setCustomEco(null);
    setMoves(found.startingMoves.slice(0, 6));
  };

  const handleBoardMove = ({ from, to, promotion }: { from: string; to: string; promotion?: string }) => {
    const c = new Chess(fen);
    const played = c.move({ from, to, promotion: promotion ?? 'q' });
    if (!played) return false;
    playChessSound(played.captured ? 'capture' : 'move', progress.soundEnabled);
    setMoves((prev) => [...prev, played.san]);
    return true;
  };

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          fen,
          openingName: customOpeningTitle ?? activeOpening.name,
          eco: customEco ?? activeOpening.eco,
          moveHistory: moves,
          evalSummary: evaluation.summary,
          bestMove: evaluation.bestMoveSan,
          pvLine: evaluation.pv.join(' '),
          history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok || !data.answer) {
        throw new Error(data.error || 'The AI Coach could not respond right now.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `c_${Date.now()}`,
          role: 'coach',
          text: data.answer!,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Coach.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 lg:px-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-emerald-500/30 bg-slate-900">
            {!emblemFailed ? (
              <img
                src="/src/assets/images/coach_grandmaster_emblem_1796740557330.jpg"
                alt="OpeningIQ AI Chess Coach emblem"
                referrerPolicy="no-referrer"
                onError={() => setEmblemFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-500/20 to-violet-500/20">
                <Brain className="h-6 w-6 text-emerald-400" />
              </div>
            )}
          </div>
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              AI Chess Coach
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Engine-grounded strategic explanations tailored to the exact board position.
            </p>
          </div>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left: Grounded Interactive Board + Engine Readout */}
        <div className="glass-panel rounded-2xl p-5 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <select
              aria-label="Load opening position for AI Coach"
              value={selectedOpeningId}
              onChange={(e) => handleLoadOpening(e.target.value)}
              className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {OPENINGS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.eco} · {o.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label="Reset coach board"
              onClick={() => setMoves([])}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:border-emerald-400 dark:border-slate-700 dark:text-slate-300"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

          <InteractiveChessboard
            fen={fen}
            orientation={activeOpening.color}
            interactive
            theme={progress.boardTheme}
            lastMove={lastMove}
            arrows={
              evaluation.bestMoveFrom && evaluation.bestMoveTo
                ? [{ from: evaluation.bestMoveFrom, to: evaluation.bestMoveTo, color: 'cyan' }]
                : []
            }
            onMove={handleBoardMove}
          />

          <div className="mt-4 space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold text-stone-950 dark:text-white">
                <Cpu className="h-3.5 w-3.5 text-emerald-800 dark:text-emerald-400" />
                Engine Evaluation
              </span>
              <span className="font-mono font-bold tabular-nums text-emerald-800 dark:text-emerald-400">
                {evaluation.summary}
              </span>
            </div>
            <p className="font-mono text-[11px] text-stone-600 dark:text-slate-300">
              Best Move: <strong className="text-amber-800 dark:text-amber-300">{evaluation.bestMoveSan || '—'}</strong>
              {evaluation.pv.length > 0 && ` · PV: ${evaluation.pv.join(' ')}`}
            </p>
            <p className="truncate font-mono text-[11px] text-stone-500 dark:text-slate-400">
              Moves: {moves.length > 0 ? formatMovesToPgn(moves) : 'Starting position'}
            </p>
          </div>
        </div>

        {/* Right: Coaching Chat Interface */}
        <div className="glass-panel flex h-[640px] flex-col rounded-2xl p-5 lg:col-span-7">
          <div className="mb-3 flex flex-wrap gap-2 border-b border-slate-200/70 pb-3 dark:border-slate-800/80">
            {SUGGESTED_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => void sendQuestion(q)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-emerald-400 hover:text-emerald-700 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:border-emerald-500/50 dark:hover:text-emerald-300"
              >
                {q}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto pr-1">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  'max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap',
                  msg.role === 'user'
                    ? 'ml-auto bg-stone-950 font-medium text-white dark:bg-white dark:text-stone-950'
                    : 'border border-stone-200 bg-white text-stone-800 dark:border-slate-800 dark:bg-slate-900/85 dark:text-slate-200'
                )}
              >
                {msg.role === 'coach' && (
                  <div className="mb-1 flex items-center gap-1.5 font-mono text-[11px] font-semibold text-emerald-800 dark:text-emerald-400">
                    <Brain className="h-3 w-3" />
                    OpeningIQ Grandmaster Coach
                  </div>
                )}
                {msg.text}
              </div>
            ))}
            {loading && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-500" />
                Evaluating position and preparing coaching notes...
              </div>
            )}
            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(input);
            }}
            className="mt-4 flex items-center gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-800/80"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              aria-label="Ask the AI Chess Coach a question"
              placeholder="Ask about pawn structure, piece development, or plans..."
              className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-stone-950 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-stone-800 disabled:opacity-45 dark:bg-white dark:text-stone-950 dark:hover:bg-stone-200 whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              Ask Coach
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
