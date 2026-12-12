import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Synthesized Web Audio sound effects for chess moves (zero external assets)
let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export type SoundEffect = 'move' | 'capture' | 'check' | 'correct' | 'wrong' | 'complete';

export function playChessSound(type: SoundEffect, enabled: boolean): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const playTone = (freq: number, dur: number, gainPeak: number, wave: OscillatorType = 'triangle', delay = 0) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + delay);
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + delay + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    };

    switch (type) {
      case 'move':
        playTone(210, 0.075, 0.14, 'triangle');
        playTone(120, 0.055, 0.09, 'sine', 0.01);
        break;
      case 'capture':
        playTone(320, 0.09, 0.18, 'sawtooth');
        playTone(150, 0.08, 0.14, 'triangle', 0.015);
        break;
      case 'check':
        playTone(540, 0.12, 0.14, 'sine');
        playTone(720, 0.14, 0.12, 'sine', 0.07);
        break;
      case 'correct':
        playTone(523.25, 0.1, 0.12, 'sine');
        playTone(659.25, 0.14, 0.12, 'sine', 0.07);
        break;
      case 'wrong':
        playTone(185, 0.14, 0.15, 'sawtooth');
        playTone(145, 0.18, 0.12, 'sawtooth', 0.08);
        break;
      case 'complete':
        playTone(523.25, 0.12, 0.13, 'sine', 0);
        playTone(659.25, 0.12, 0.13, 'sine', 0.09);
        playTone(783.99, 0.16, 0.14, 'sine', 0.18);
        playTone(1046.5, 0.28, 0.14, 'sine', 0.28);
        break;
    }
  } catch {
    // Ignore audio errors in headless or restricted contexts
  }
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatEvalScore(cp: number, mateIn: number | null): string {
  if (mateIn !== null) {
    const whiteFavored = mateIn === 0 ? cp >= 0 : mateIn > 0;
    return `${whiteFavored ? '+' : '-'}M${Math.abs(mateIn)}`;
  }
  const pawns = cp / 100;
  if (Math.abs(pawns) < 0.05) return '0.00';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
}

export interface ThemeTransitionOrigin {
  x: number;
  y: number;
}

/**
 * Resolves viewport coordinates for circular light/dark theme ripple transitions.
 */
export function getThemeTransitionOrigin(event: {
  clientX: number;
  clientY: number;
  currentTarget: EventTarget | null;
}): ThemeTransitionOrigin {
  if (event.clientX > 0 || event.clientY > 0) {
    return { x: event.clientX, y: event.clientY };
  }
  const el = event.currentTarget as HTMLElement | null;
  if (el && typeof el.getBoundingClientRect === 'function') {
    const rect = el.getBoundingClientRect();
    return {
      x: Math.round(rect.left + rect.width / 2),
      y: Math.round(rect.top + rect.height / 2),
    };
  }
  return { x: 0, y: 0 };
}
