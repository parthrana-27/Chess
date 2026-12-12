export interface CoachStreamRequest {
  question: string;
  fen: string;
  openingName: string;
  eco?: string;
  moveHistory: string[];
  evalSummary: string;
  bestMove: string;
  pvLine: string;
  engineName?: string;
  engineDepth?: number;
  topLines?: string[];
  history?: Array<{ role: 'user' | 'coach'; text: string }>;
}

export interface CoachStreamCallbacks {
  onMeta?: (engineMeta: string) => void;
  onDelta: (deltaText: string) => void;
}

/**
 * Streams a position-grounded coaching explanation from POST /api/coach over SSE.
 */
export async function streamCoachExplanation(
  payload: CoachStreamRequest,
  callbacks: CoachStreamCallbacks,
  signal?: AbortSignal
): Promise<string> {
  const res = await fetch('/api/coach', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      ...payload,
      stream: true,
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
    callbacks.onDelta(data.answer);
    return data.answer;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';

  const applyFrame = (rawFrame: string) => {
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

      if (evt.type === 'meta' && evt.engineName) {
        const label = `${evt.engineName}${evt.engineDepth ? ` · d${evt.engineDepth}` : ''}`;
        callbacks.onMeta?.(label);
      } else if (evt.type === 'delta' && evt.text) {
        fullText += evt.text;
        callbacks.onDelta(evt.text);
      } else if (evt.type === 'error') {
        throw new Error(evt.error || 'Unable to reach AI Coach.');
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
      applyFrame(frame);
    }
  }

  if (buffer.trim()) {
    applyFrame(buffer);
  }

  return fullText;
}
