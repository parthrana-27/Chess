import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Brain, RotateCcw, Send, Square } from 'lucide-react';
import { OPENINGS } from '../chess/openings';
import { formatMovesToPgn } from '../chess/evaluator';
import { useStockfishEvaluation } from '../chess/useStockfishEvaluation';
import { CoachMessageContent } from '../components/CoachMessageContent';
import { EngineAnalysisCard, type StockfishDepthOption } from '../components/EngineAnalysisCard';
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
  streaming?: boolean;
  engineMeta?: string;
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
  const [sfDepth, setSfDepth] = useState<StockfishDepthOption>(14);
  const streamAbortRef = useRef<AbortController | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const activeOpening = useMemo(
    () => OPENINGS.find((o) => o.id === selectedOpeningId) ?? OPENINGS[0],
    [selectedOpeningId]
  );

  const { fen, lastMove, legalMoves } = useMemo(() => {
    const c = new Chess();
    let last: { from: string; to: string } | null = null;
    for (const san of moves) {
      const m = c.move(san);
      if (m) last = { from: m.from, to: m.to };
    }
    return { fen: c.fen(), lastMove: last, legalMoves: new Set(c.moves()) };
  }, [moves]);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  const { evaluation: stockfishEval, analyzing: sfAnalyzing } = useStockfishEvaluation(fen, {
    enabled: true,
    depth: sfDepth,
    multiPv: 3,
  });
  const evaluation = stockfishEval!;

  const handlePlaySanMove = (san: string) => {
    const c = new Chess(fen);
    try {
      const played = c.move(san);
      if (!played) return;
      playChessSound(played.captured ? 'capture' : 'move', progress.soundEnabled);
      setMoves((prev) => [...prev, played.san]);
    } catch {
      // Ignore illegal candidate click
    }
  };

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

  const stopStreaming = () => {
    streamAbortRef.current?.abort();
  };

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    const now = Date.now();
    const userMsg: ChatMessage = {
      id: `u_${now}`,
      role: 'user',
      text: trimmed,
    };
    const coachId = `c_${now + 1}`;
    const placeholderCoachMsg: ChatMessage = {
      id: coachId,
      role: 'coach',
      text: '',
      streaming: true,
      engineMeta: `${evaluation.engine} · d${evaluation.depth}`,
    };

    const historyPayload = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg, placeholderCoachMsg]);
    setInput('');
    setError(null);
    setLoading(true);

    const controller = new AbortController();
    streamAbortRef.current = controller;

    try {
      const res = await fetch('/api/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          stream: true,
          question: trimmed,
          fen,
          openingName: customOpeningTitle ?? activeOpening.name,
          eco: customEco ?? activeOpening.eco,
          moveHistory: moves,
          evalSummary: evaluation.summary,
          bestMove: evaluation.bestMoveSan,
          pvLine: evaluation.pv.join(' '),
          engineName: evaluation.engine,
          engineDepth: evaluation.depth,
          topLines: evaluation.topLines.map(
            (line) => `#${line.multipv} [${line.scoreLabel}] ${line.pv.join(' ')}`
          ),
          history: historyPayload,
        }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'The AI Coach could not respond right now.');
      }

      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('text/event-stream') || !res.body) {
        const data = (await res.json()) as { answer?: string; error?: string };
        if (!data.answer) {
          throw new Error(data.error || 'The AI Coach could not respond right now.');
        }
        setMessages((prev) =>
          prev.map((m) => (m.id === coachId ? { ...m, text: data.answer!, streaming: false } : m))
        );
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      const applyEvent = (rawFrame: string) => {
        for (const line of rawFrame.split('\n')) {
          if (!line.startsWith('data: ')) continue;
          const jsonStr = line.slice(6).trim();
          if (!jsonStr) continue;
          const evt = JSON.parse(jsonStr) as {
            type: 'meta' | 'delta' | 'done' | 'error';
            text?: string;
            error?: string;
            engineName?: string;
            engineDepth?: number;
          };

          if (evt.type === 'meta') {
            const label = evt.engineName
              ? `${evt.engineName}${evt.engineDepth ? ` · d${evt.engineDepth}` : ''}`
              : undefined;
            if (label) {
              setMessages((prev) =>
                prev.map((m) => (m.id === coachId ? { ...m, engineMeta: label } : m))
              );
            }
          } else if (evt.type === 'delta' && evt.text) {
            setMessages((prev) =>
              prev.map((m) => (m.id === coachId ? { ...m, text: m.text + evt.text } : m))
            );
          } else if (evt.type === 'error') {
            throw new Error(evt.error || 'Unable to reach AI Coach.');
          } else if (evt.type === 'done') {
            setMessages((prev) =>
              prev.map((m) => (m.id === coachId ? { ...m, streaming: false } : m))
            );
          }
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';
        for (const frame of frames) {
          applyEvent(frame);
        }
      }

      if (buffer.trim()) {
        applyEvent(buffer);
      }

      setMessages((prev) =>
        prev.map((m) => (m.id === coachId ? { ...m, streaming: false } : m))
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === coachId
              ? { ...m, streaming: false, text: m.text || 'Response stopped.' }
              : m
          )
        );
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== coachId || m.text.length > 0));
        setMessages((prev) =>
          prev.map((m) => (m.id === coachId ? { ...m, streaming: false } : m))
        );
        setError(err instanceof Error ? err.message : 'Unable to reach AI Coach.');
      }
    } finally {
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
      }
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

          <EngineAnalysisCard
            className="mt-4"
            evaluation={evaluation}
            analyzing={sfAnalyzing}
            targetDepth={sfDepth}
            onSelectDepth={setSfDepth}
            onPlayMove={handlePlaySanMove}
            footerText={`Moves: ${moves.length > 0 ? formatMovesToPgn(moves) : 'Starting position'}`}
          />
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
                  'rounded-2xl px-4 py-3 text-sm leading-relaxed',
                  msg.role === 'user'
                    ? 'ml-auto max-w-[85%] bg-stone-950 font-medium text-white whitespace-pre-wrap dark:bg-white dark:text-stone-950'
                    : 'max-w-[95%] border border-stone-200 bg-white text-stone-800 dark:border-slate-800 dark:bg-slate-900/85 dark:text-slate-200'
                )}
              >
                {msg.role === 'coach' && (
                  <div className="mb-2 flex items-center justify-between gap-2 border-b border-stone-200/70 pb-1.5 font-mono text-[11px] font-semibold text-emerald-800 dark:border-slate-800 dark:text-emerald-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Brain className="h-3 w-3" />
                      OpeningIQ Grandmaster Coach
                    </span>
                    {msg.engineMeta && (
                      <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800 dark:text-emerald-300">
                        {msg.engineMeta}
                      </span>
                    )}
                  </div>
                )}
                {msg.role === 'coach' ? (
                  <CoachMessageContent
                    text={msg.text}
                    streaming={msg.streaming}
                    legalMoves={legalMoves}
                    onPlayMove={handlePlaySanMove}
                  />
                ) : (
                  msg.text
                )}
              </div>
            ))}
            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}
            <div ref={chatEndRef} />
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
            {loading ? (
              <button
                type="button"
                onClick={stopStreaming}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-500/20 dark:text-rose-300 whitespace-nowrap"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-stone-950 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-stone-800 disabled:opacity-45 dark:bg-white dark:text-stone-950 dark:hover:bg-stone-200 whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5" />
                Ask Coach
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};
