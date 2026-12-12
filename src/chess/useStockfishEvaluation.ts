import { useEffect, useMemo, useRef, useState } from 'react';
import { analyzePosition } from './evaluator';
import { analyzeWithStockfish, terminateStockfishWorker } from './stockfish';
import type { StockfishEvaluation } from './types';
import { formatEvalScore } from '../lib/utils';

let activeSubscribers = 0;

export interface UseStockfishOptions {
  enabled?: boolean;
  depth?: number;
  multiPv?: number;
}

export interface UseStockfishResult {
  evaluation: StockfishEvaluation | null;
  analyzing: boolean;
}

/**
 * Wraps the synchronous local heuristic evaluator in a StockfishEvaluation shape
 * so the UI has an instant baseline before Stockfish 19 finishes deeper search.
 */
function buildFallbackEvaluation(fen: string): StockfishEvaluation {
  const local = analyzePosition(fen, 2);
  return {
    ...local,
    engine: 'Local Heuristic',
    topLines: local.bestMoveSan
      ? [
          {
            multipv: 1,
            centipawns: local.centipawns,
            mateIn: local.mateIn,
            scoreLabel: formatEvalScore(local.centipawns, local.mateIn),
            bestMoveSan: local.bestMoveSan,
            bestMoveFrom: local.bestMoveFrom,
            bestMoveTo: local.bestMoveTo,
            pv: local.pv,
            depth: local.depth,
          },
        ]
      : [],
  };
}

/**
 * Shared React hook that evaluates a chess position using the browser Stockfish 19 WASM
 * worker, falling back to POST /api/stockfish and the local heuristic when needed.
 */
export function useStockfishEvaluation(
  fen: string,
  options: UseStockfishOptions = {}
): UseStockfishResult {
  const enabled = options.enabled ?? true;
  const depth = options.depth ?? 14;
  const multiPv = options.multiPv ?? 3;

  const [sfEvaluation, setSfEvaluation] = useState<StockfishEvaluation | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const latestFenRef = useRef<string>('');

  const fallbackEvaluation = useMemo<StockfishEvaluation | null>(() => {
    if (!enabled) return null;
    return buildFallbackEvaluation(fen);
  }, [fen, enabled]);

  useEffect(() => {
    if (!enabled) return;
    activeSubscribers += 1;
    return () => {
      activeSubscribers = Math.max(0, activeSubscribers - 1);
      if (activeSubscribers === 0) {
        terminateStockfishWorker();
      }
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setSfEvaluation(null);
      setAnalyzing(false);
      return;
    }

    latestFenRef.current = fen;
    setSfEvaluation(null);
    setAnalyzing(true);
    const controller = new AbortController();

    analyzeWithStockfish(fen, {
      depth,
      multiPv,
      signal: controller.signal,
      onProgress: (partial) => {
        if (!controller.signal.aborted && latestFenRef.current === fen) {
          setSfEvaluation(partial);
        }
      },
    })
      .then((result) => {
        if (!controller.signal.aborted && latestFenRef.current === fen) {
          setSfEvaluation(result);
          setAnalyzing(false);
        }
      })
      .catch(async (err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') return;

        try {
          const res = await fetch('/api/stockfish', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fen, depth: Math.min(12, depth), multiPv }),
            signal: controller.signal,
          });
          if (res.ok) {
            const serverEval = (await res.json()) as StockfishEvaluation;
            if (!controller.signal.aborted && latestFenRef.current === fen) {
              setSfEvaluation({
                ...serverEval,
                engine: 'Stockfish 19',
              });
              setAnalyzing(false);
              return;
            }
          }
        } catch {
          // Ignore server fallback failures and keep local heuristic baseline
        }

        if (!controller.signal.aborted && latestFenRef.current === fen) {
          setAnalyzing(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [fen, enabled, depth, multiPv]);

  if (!enabled) {
    return { evaluation: null, analyzing: false };
  }

  return {
    evaluation: sfEvaluation ?? fallbackEvaluation,
    analyzing,
  };
}
