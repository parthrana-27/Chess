import React, { useState } from 'react';
import { CheckCircle2, FlaskConical, Loader2, Play, X, XCircle } from 'lucide-react';
import { cn } from '../lib/utils';

interface EvalCaseResultItem {
  id: string;
  title: string;
  category: string;
  latencyMs: number;
  engineSummary: string;
  bestMoveSan: string;
  grade: {
    score: number;
    passed: boolean;
    illegalMoves: string[];
    matchedTopMove: boolean;
    evalPolarityAligned: boolean;
    sectionsMatched: number;
    wordCount: number;
    notes: string[];
  };
  answerPreview: string;
}

interface EvalSuiteReportResponse {
  mode: 'offline' | 'live';
  thinkingLevel: 'LOW' | 'MEDIUM';
  depth: number;
  totalCases: number;
  passedCases: number;
  passRate: number;
  averageScore: number;
  averageLatencyMs: number;
  results: EvalCaseResultItem[];
}

interface CoachEvalModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Interactive modal for running the AI Coach deterministic & live Gemini+Stockfish eval suite.
 */
export const CoachEvalModal: React.FC<CoachEvalModalProps> = ({ open, onClose }) => {
  const [mode, setMode] = useState<'offline' | 'live'>('offline');
  const [thinkingLevel, setThinkingLevel] = useState<'LOW' | 'MEDIUM'>('LOW');
  const [depth, setDepth] = useState<8 | 10 | 12>(10);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<EvalSuiteReportResponse | null>(null);

  if (!open) return null;

  const runSuite = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch('/api/eval/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, thinkingLevel, depth }),
      });
      const data = (await res.json()) as EvalSuiteReportResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to run Coach Eval suite.');
      }
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run Coach Eval suite.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-label="AI Coach Evaluation Lab"
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0D1322]">
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <FlaskConical className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-stone-950 dark:text-white">
                AI Coach LLM Eval Suite
              </h2>
              <p className="text-xs text-stone-500 dark:text-slate-400">
                Checks move legality via chess.js, Stockfish 19 alignment, and 5-section formatting across 8 benchmark positions.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close eval modal"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-stone-50 px-6 py-3 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="inline-flex rounded-lg border border-stone-200 bg-white p-0.5 dark:border-slate-800 dark:bg-slate-900">
              {(['offline', 'live'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={running}
                  onClick={() => setMode(m)}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-semibold capitalize transition-colors',
                    mode === m
                      ? 'bg-stone-950 text-white dark:bg-white dark:text-stone-950'
                      : 'text-stone-500 hover:text-stone-900 dark:text-slate-400'
                  )}
                >
                  {m === 'offline' ? 'Offline Grader Check' : 'Live Gemini + Stockfish'}
                </button>
              ))}
            </div>

            {mode === 'live' && (
              <div className="inline-flex rounded-lg border border-stone-200 bg-white p-0.5 dark:border-slate-800 dark:bg-slate-900">
                {(['LOW', 'MEDIUM'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    disabled={running}
                    onClick={() => setThinkingLevel(lvl)}
                    className={cn(
                      'rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-colors',
                      thinkingLevel === lvl
                        ? 'bg-emerald-700 text-white dark:bg-emerald-500 dark:text-slate-950'
                        : 'text-stone-500 dark:text-slate-400'
                    )}
                  >
                    Thinking: {lvl}
                  </button>
                ))}
              </div>
            )}

            <div className="inline-flex rounded-lg border border-stone-200 bg-white p-0.5 dark:border-slate-800 dark:bg-slate-900">
              {([8, 10, 12] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={running}
                  onClick={() => setDepth(d)}
                  className={cn(
                    'rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-colors',
                    depth === d
                      ? 'bg-stone-950 text-white dark:bg-white dark:text-stone-950'
                      : 'text-stone-500 dark:text-slate-400'
                  )}
                >
                  SF d{d}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={running}
            onClick={() => void runSuite()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-stone-950 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50 dark:bg-white dark:text-stone-950"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            {running ? 'Running 8 Cases...' : 'Run Eval Suite'}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {!report && !running && !error && (
            <div className="rounded-xl border border-dashed border-stone-300 p-8 text-center text-xs text-stone-500 dark:border-slate-800 dark:text-slate-400">
              Choose <strong>Offline Grader Check</strong> (instant baseline verification) or{' '}
              <strong>Live Gemini + Stockfish</strong> (calls Gemini across all 8 benchmark positions), then click{' '}
              <strong>Run Eval Suite</strong>.
            </div>
          )}

          {report && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Pass Rate</div>
                  <div className="font-display text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                    {Math.round(report.passRate * 100)}%
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-slate-400">
                    {report.passedCases}/{report.totalCases} passed
                  </div>
                </div>
                <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Avg Score</div>
                  <div className="font-display text-2xl font-bold text-stone-950 dark:text-white">
                    {report.averageScore}/100
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-slate-400">
                    {report.mode} · SF d{report.depth}
                  </div>
                </div>
                <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Avg Latency</div>
                  <div className="font-display text-2xl font-bold text-stone-950 dark:text-white">
                    {report.averageLatencyMs}ms
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-slate-400">per position</div>
                </div>
                <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">Illegal Moves</div>
                  <div className="font-display text-2xl font-bold text-stone-950 dark:text-white">
                    {report.results.reduce((acc, r) => acc + r.grade.illegalMoves.length, 0)}
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-slate-400">hallucinations caught</div>
                </div>
              </div>

              <div className="space-y-2.5">
                {report.results.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-stone-200 bg-white p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/70"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {item.grade.passed ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                        )}
                        <span className="font-semibold text-stone-900 dark:text-white">
                          {item.title}
                        </span>
                        <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-stone-600 dark:bg-slate-800 dark:text-slate-300">
                          {item.category}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 font-mono text-[11px]">
                        <span className="text-stone-500 dark:text-slate-400">
                          Best: <strong>{item.bestMoveSan}</strong>
                        </span>
                        <span className="text-stone-500 dark:text-slate-400">
                          Sections: {item.grade.sectionsMatched}/5
                        </span>
                        <span className="text-stone-500 dark:text-slate-400">
                          {item.grade.wordCount}w · {item.latencyMs}ms
                        </span>
                        <span
                          className={cn(
                            'rounded px-1.5 py-0.5 font-bold',
                            item.grade.passed
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          )}
                        >
                          {item.grade.score}/100
                        </span>
                      </div>
                    </div>
                    {item.grade.notes.length > 0 && (
                      <p className="mt-1.5 font-mono text-[11px] text-amber-700 dark:text-amber-300">
                        {item.grade.notes.join(' · ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
