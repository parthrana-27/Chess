import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { flushSync } from 'react-dom';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from '../lib/firebase';
import type { ChessComSyncSnapshot } from '../chess/chessCom';
import { normalizeChessComUsername } from '../chess/chessCom';
import type {
  BoardTheme,
  OpeningMasteryRecord,
  RepertoireLine,
  SideColor,
  TrainingMode,
  TrainingSessionRecord,
  UserProgressState,
} from '../chess/types';
import {
  ACHIEVEMENTS,
  calculateLevelFromXp,
  calculateSessionXp,
  formatMovesToPgn,
  updateSpacedRepetition,
} from '../chess/evaluator';
import { getTodayDateKey, type ThemeTransitionOrigin } from '../lib/utils';

const STORAGE_KEY = 'openingiq_progress_v1';

function makePastDate(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function createInitialSeedState(): UserProgressState {
  const today = getTodayDateKey();
  return {
    displayName: 'Club Tactician',
    xp: 640,
    level: calculateLevelFromXp(640).level,
    currentStreak: 4,
    longestStreak: 7,
    lastTrainedDate: today,
    totalSessions: 9,
    totalMovesAttempted: 68,
    totalMovesCorrect: 59,
    bookmarkedOpeningIds: ['sicilian-defense', 'italian-game', 'queens-gambit', 'caro-kann-defense'],
    unlockedAchievementIds: ['first-blood', 'flawless-line'],
    boardTheme: 'walnut',
    soundEnabled: true,
    solvedTrapIds: ['fried-liver-attack'],
    mastery: {
      'italian-game': {
        openingId: 'italian-game',
        masteryPercent: 86,
        sessionsCompleted: 3,
        correctMoves: 19,
        totalMoves: 21,
        easeFactor: 2.6,
        intervalDays: 4,
        nextReviewDate: makePastDate(-2),
        weakMoveIndices: [],
      },
      'sicilian-defense': {
        openingId: 'sicilian-defense',
        masteryPercent: 68,
        sessionsCompleted: 2,
        correctMoves: 13,
        totalMoves: 18,
        easeFactor: 2.35,
        intervalDays: 2,
        nextReviewDate: today,
        weakMoveIndices: [5, 7],
      },
      'queens-gambit': {
        openingId: 'queens-gambit',
        masteryPercent: 79,
        sessionsCompleted: 2,
        correctMoves: 15,
        totalMoves: 18,
        easeFactor: 2.5,
        intervalDays: 3,
        nextReviewDate: makePastDate(-1),
        weakMoveIndices: [6],
      },
      'caro-kann-defense': {
        openingId: 'caro-kann-defense',
        masteryPercent: 54,
        sessionsCompleted: 1,
        correctMoves: 6,
        totalMoves: 11,
        easeFactor: 2.2,
        intervalDays: 1,
        nextReviewDate: today,
        weakMoveIndices: [3, 5],
      },
      'london-system': {
        openingId: 'london-system',
        masteryPercent: 91,
        sessionsCompleted: 2,
        correctMoves: 16,
        totalMoves: 17,
        easeFactor: 2.7,
        intervalDays: 5,
        nextReviewDate: makePastDate(-3),
        weakMoveIndices: [],
      },
    },
    repertoires: [
      {
        id: 'rep-italian-main',
        ownerId: 'local',
        name: 'Italian Game — Giuoco Pianissimo',
        color: 'white',
        eco: 'C50',
        openingId: 'italian-game',
        pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6',
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6'],
        notes: 'Solid tournament choice. Follow with O-O, Re1, and Nbd2–f1–g3.',
        masteryScore: 86,
        reviewCount: 4,
        mistakeCount: 1,
        nextReviewAt: makePastDate(-2),
        createdAtIso: new Date().toISOString(),
        updatedAtIso: new Date().toISOString(),
      },
      {
        id: 'rep-qg-classical',
        ownerId: 'local',
        name: "Queen's Gambit — Classical Pin",
        color: 'white',
        eco: 'D06',
        openingId: 'queens-gambit',
        pgn: '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O',
        moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O'],
        notes: 'Apply pressure to d5; follow with Nf3, Rc1, and Bd3.',
        masteryScore: 79,
        reviewCount: 3,
        mistakeCount: 2,
        nextReviewAt: makePastDate(-1),
        createdAtIso: new Date().toISOString(),
        updatedAtIso: new Date().toISOString(),
      },
      {
        id: 'rep-sicilian-najdorf',
        ownerId: 'local',
        name: 'Sicilian Najdorf — 6.Be3 e5',
        color: 'black',
        eco: 'B90',
        openingId: 'sicilian-defense',
        pgn: '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be3 e5',
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5'],
        notes: 'Watch out for the d5 outpost; keep ...Be6 and ...Be7 ready.',
        masteryScore: 68,
        reviewCount: 2,
        mistakeCount: 3,
        nextReviewAt: today,
        createdAtIso: new Date().toISOString(),
        updatedAtIso: new Date().toISOString(),
      },
      {
        id: 'rep-caro-kann',
        ownerId: 'local',
        name: 'Caro-Kann — Classical Bf5',
        color: 'black',
        eco: 'B18',
        openingId: 'caro-kann-defense',
        pgn: '1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5 5. Ng3 Bg6',
        moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6'],
        notes: 'Remember 6.h4 h6! to preserve a retreat square on h7.',
        masteryScore: 54,
        reviewCount: 1,
        mistakeCount: 4,
        nextReviewAt: today,
        createdAtIso: new Date().toISOString(),
        updatedAtIso: new Date().toISOString(),
      },
    ],
    sessions: [
      {
        id: 'sess-seed-1',
        openingId: 'italian-game',
        openingName: 'Italian Game',
        mode: 'guided',
        color: 'white',
        accuracy: 100,
        correctMoves: 5,
        totalMoves: 5,
        xpEarned: 100,
        dateKey: makePastDate(6),
        timestampIso: new Date(Date.now() - 6 * 86400000).toISOString(),
      },
      {
        id: 'sess-seed-2',
        openingId: 'queens-gambit',
        openingName: "Queen's Gambit",
        mode: 'memorize',
        color: 'white',
        accuracy: 80,
        correctMoves: 4,
        totalMoves: 5,
        xpEarned: 94,
        dateKey: makePastDate(4),
        timestampIso: new Date(Date.now() - 4 * 86400000).toISOString(),
      },
      {
        id: 'sess-seed-3',
        openingId: 'sicilian-defense',
        openingName: 'Sicilian Defense',
        mode: 'guess',
        color: 'black',
        accuracy: 67,
        correctMoves: 4,
        totalMoves: 6,
        xpEarned: 75,
        dateKey: makePastDate(3),
        timestampIso: new Date(Date.now() - 3 * 86400000).toISOString(),
      },
      {
        id: 'sess-seed-4',
        openingId: 'london-system',
        openingName: 'London System',
        mode: 'memorize',
        color: 'white',
        accuracy: 92,
        correctMoves: 11,
        totalMoves: 12,
        xpEarned: 145,
        dateKey: makePastDate(2),
        timestampIso: new Date(Date.now() - 2 * 86400000).toISOString(),
      },
      {
        id: 'sess-seed-5',
        openingId: 'italian-game',
        openingName: 'Fried Liver Attack',
        mode: 'trap',
        color: 'white',
        accuracy: 100,
        correctMoves: 4,
        totalMoves: 4,
        xpEarned: 75,
        dateKey: makePastDate(1),
        timestampIso: new Date(Date.now() - 1 * 86400000).toISOString(),
      },
      {
        id: 'sess-seed-6',
        openingId: 'caro-kann-defense',
        openingName: 'Caro-Kann Defense',
        mode: 'spaced',
        color: 'black',
        accuracy: 78,
        correctMoves: 7,
        totalMoves: 9,
        xpEarned: 106,
        dateKey: today,
        timestampIso: new Date().toISOString(),
      },
    ],
  };
}

function loadLocalProgress(): UserProgressState {
  if (typeof window === 'undefined') return createInitialSeedState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSeedState();
    const parsed = JSON.parse(raw) as Partial<UserProgressState>;
    const seed = createInitialSeedState();
    return {
      ...seed,
      ...parsed,
      mastery: { ...seed.mastery, ...(parsed.mastery ?? {}) },
      repertoires: Array.isArray(parsed.repertoires) ? parsed.repertoires : seed.repertoires,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : seed.sessions,
      bookmarkedOpeningIds: Array.isArray(parsed.bookmarkedOpeningIds)
        ? parsed.bookmarkedOpeningIds
        : seed.bookmarkedOpeningIds,
      unlockedAchievementIds: Array.isArray(parsed.unlockedAchievementIds)
        ? parsed.unlockedAchievementIds
        : seed.unlockedAchievementIds,
      solvedTrapIds: Array.isArray(parsed.solvedTrapIds) ? parsed.solvedTrapIds : seed.solvedTrapIds,
    };
  } catch {
    return createInitialSeedState();
  }
}

interface ProgressContextValue {
  user: User | null;
  authReady: boolean;
  progress: UserProgressState;
  darkMode: boolean;
  setDarkMode: (dark: boolean, origin?: ThemeTransitionOrigin) => void;
  toggleBookmark: (openingId: string) => void;
  recordTrainingSession: (input: {
    openingId: string;
    openingName: string;
    mode: TrainingMode | 'trap';
    color: SideColor;
    correctMoves: number;
    totalMoves: number;
    weakMoveIndices?: number[];
    trapId?: string;
    customXp?: number;
  }) => { xpEarned: number; newlyUnlocked: string[] };
  addRepertoireLine: (line: {
    name: string;
    color: SideColor;
    eco: string;
    openingId: string;
    moves: string[];
    notes: string;
  }) => RepertoireLine;
  deleteRepertoireLine: (lineId: string) => void;
  updateSettings: (patch: Partial<Pick<UserProgressState, 'boardTheme' | 'soundEnabled' | 'displayName'>>) => void;
  syncChessComProfile: (username: string) => Promise<ChessComSyncSnapshot>;
  disconnectChessCom: () => void;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  syncNotice: string | null;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

export const ProgressProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [progress, setProgress] = useState<UserProgressState>(() => loadLocalProgress());
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [darkMode, setDarkModeState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem('openingiq_theme_v2');
    return saved ? saved === 'dark' : false;
  });
  const themeFallbackTimerRef = useRef<number | null>(null);

  const applyThemeClass = useCallback((dark: boolean) => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  }, []);

  const setDarkMode = useCallback(
    (dark: boolean, origin?: ThemeTransitionOrigin) => {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('openingiq_theme_v2', dark ? 'dark' : 'light');
      }

      if (typeof document === 'undefined' || typeof window === 'undefined') {
        setDarkModeState(dark);
        return;
      }

      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (prefersReducedMotion) {
        setDarkModeState(dark);
        applyThemeClass(dark);
        return;
      }

      const startViewTransition = (
        document as Document & {
          startViewTransition?: (cb: () => void) => { ready: Promise<void> };
        }
      ).startViewTransition;

      if (typeof startViewTransition === 'function') {
        const x = origin?.x ?? Math.round(window.innerWidth - 64);
        const y = origin?.y ?? 28;
        const endRadius = Math.hypot(
          Math.max(x, window.innerWidth - x),
          Math.max(y, window.innerHeight - y)
        );

        const transition = startViewTransition.call(document, () => {
          flushSync(() => {
            setDarkModeState(dark);
          });
          applyThemeClass(dark);
        });

        transition.ready
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${endRadius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: 560,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                pseudoElement: '::view-transition-new(root)',
              }
            );
          })
          .catch(() => {
            // View transition aborted or skipped; class state already updated
          });
        return;
      }

      // Smooth CSS color-morph fallback when View Transitions API is unavailable
      if (themeFallbackTimerRef.current !== null) {
        window.clearTimeout(themeFallbackTimerRef.current);
      }
      document.documentElement.classList.add('theme-transitioning');
      setDarkModeState(dark);
      applyThemeClass(dark);
      themeFallbackTimerRef.current = window.setTimeout(() => {
        document.documentElement.classList.remove('theme-transitioning');
        themeFallbackTimerRef.current = null;
      }, 520);
    },
    [applyThemeClass]
  );

  useEffect(() => {
    applyThemeClass(darkMode);
  }, [darkMode, applyThemeClass]);

  useEffect(() => {
    return () => {
      if (themeFallbackTimerRef.current !== null) {
        window.clearTimeout(themeFallbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage quota errors
    }
  }, [progress]);

  // Sync user profile to Firestore when signed in with verified Google account
  const persistProfileToFirestore = useCallback(
    async (uid: string, next: UserProgressState, isCreate: boolean) => {
      if (!auth?.currentUser?.emailVerified || !db) return;
      const profileRef = doc(db, 'users', uid);
      try {
        const payload = {
          uid,
          displayName: next.displayName.slice(0, 80) || 'Chess Player',
          xp: next.xp,
          level: next.level,
          currentStreak: next.currentStreak,
          longestStreak: next.longestStreak,
          lastTrainedDate: next.lastTrainedDate.slice(0, 16),
          totalSessions: next.totalSessions,
          totalMovesAttempted: next.totalMovesAttempted,
          totalMovesCorrect: Math.min(next.totalMovesCorrect, next.totalMovesAttempted),
          bookmarkedOpeningIds: next.bookmarkedOpeningIds.slice(0, 30),
          unlockedAchievementIds: next.unlockedAchievementIds.slice(0, 30),
          boardTheme: next.boardTheme,
          soundEnabled: next.soundEnabled,
          updatedAt: serverTimestamp(),
          ...(isCreate ? { createdAt: serverTimestamp() } : {}),
        };
        await setDoc(profileRef, payload, { merge: !isCreate });
      } catch (err) {
        handleFirestoreError(err, isCreate ? OperationType.CREATE : OperationType.UPDATE, `users/${uid}`);
      }
    },
    []
  );

  // Firebase Auth listener & one-time Firestore hydration
  useEffect(() => {
    if (!auth || !db) {
      setAuthReady(true);
      return;
    }
    const firestore = db;
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) return;

      const uid = firebaseUser.uid;
      try {
        const profileSnap = await getDoc(doc(firestore, 'users', uid));
        if (profileSnap.exists()) {
          const data = profileSnap.data();
          const [repSnap, masterySnap, sessSnap] = await Promise.all([
            getDocs(
              query(collection(firestore, 'users', uid, 'repertoires'), where('ownerId', '==', uid), limit(40))
            ),
            getDocs(
              query(collection(firestore, 'users', uid, 'mastery'), where('ownerId', '==', uid), limit(30))
            ),
            getDocs(
              query(
                collection(firestore, 'users', uid, 'sessions'),
                where('ownerId', '==', uid),
                orderBy('createdAt', 'desc'),
                limit(40)
              )
            ),
          ]);

          const cloudMastery: Record<string, OpeningMasteryRecord> = {};
          masterySnap.forEach((docSnap) => {
            const m = docSnap.data();
            cloudMastery[docSnap.id] = {
              openingId: m.openingId,
              masteryPercent: m.masteryPercent,
              sessionsCompleted: m.sessionsCompleted,
              correctMoves: m.correctMoves,
              totalMoves: m.totalMoves,
              easeFactor: m.easeFactor,
              intervalDays: m.intervalDays,
              nextReviewDate: m.nextReviewDate,
              weakMoveIndices: Array.isArray(m.weakMoveIndices) ? m.weakMoveIndices : [],
            };
          });

          const cloudRepertoires: RepertoireLine[] = repSnap.docs.map((d) => {
            const r = d.data();
            return {
              id: d.id,
              ownerId: r.ownerId,
              name: r.name,
              color: r.color,
              eco: r.eco,
              openingId: r.openingId,
              pgn: r.pgn,
              moves: Array.isArray(r.moves) ? r.moves : [],
              notes: r.notes ?? '',
              masteryScore: r.masteryScore ?? 0,
              reviewCount: r.reviewCount ?? 0,
              mistakeCount: r.mistakeCount ?? 0,
              nextReviewAt: r.nextReviewAt ?? getTodayDateKey(),
              createdAtIso: new Date().toISOString(),
              updatedAtIso: new Date().toISOString(),
            };
          });

          const cloudSessions: TrainingSessionRecord[] = sessSnap.docs.map((d) => {
            const s = d.data();
            return {
              id: d.id,
              openingId: s.openingId,
              openingName: s.openingName,
              mode: s.mode,
              color: s.color,
              accuracy: s.accuracy,
              correctMoves: s.correctMoves,
              totalMoves: s.totalMoves,
              xpEarned: s.xpEarned,
              dateKey: s.dateKey,
              timestampIso: new Date().toISOString(),
            };
          });

          setProgress((prev) => ({
            ...prev,
            displayName: data.displayName || firebaseUser.displayName || prev.displayName,
            xp: typeof data.xp === 'number' ? data.xp : prev.xp,
            level: typeof data.level === 'number' ? data.level : prev.level,
            currentStreak: typeof data.currentStreak === 'number' ? data.currentStreak : prev.currentStreak,
            longestStreak: typeof data.longestStreak === 'number' ? data.longestStreak : prev.longestStreak,
            lastTrainedDate: data.lastTrainedDate || prev.lastTrainedDate,
            totalSessions: typeof data.totalSessions === 'number' ? data.totalSessions : prev.totalSessions,
            totalMovesAttempted:
              typeof data.totalMovesAttempted === 'number' ? data.totalMovesAttempted : prev.totalMovesAttempted,
            totalMovesCorrect:
              typeof data.totalMovesCorrect === 'number' ? data.totalMovesCorrect : prev.totalMovesCorrect,
            bookmarkedOpeningIds: Array.isArray(data.bookmarkedOpeningIds)
              ? data.bookmarkedOpeningIds
              : prev.bookmarkedOpeningIds,
            unlockedAchievementIds: Array.isArray(data.unlockedAchievementIds)
              ? data.unlockedAchievementIds
              : prev.unlockedAchievementIds,
            boardTheme: (data.boardTheme as BoardTheme) || prev.boardTheme,
            soundEnabled: typeof data.soundEnabled === 'boolean' ? data.soundEnabled : prev.soundEnabled,
            mastery: Object.keys(cloudMastery).length > 0 ? { ...prev.mastery, ...cloudMastery } : prev.mastery,
            repertoires: cloudRepertoires.length > 0 ? cloudRepertoires : prev.repertoires,
            sessions: cloudSessions.length > 0 ? cloudSessions : prev.sessions,
          }));
        } else if (firebaseUser.emailVerified) {
          const initialName = firebaseUser.displayName || 'Chess Player';
          setProgress((prev) => {
            const merged = { ...prev, displayName: initialName };
            void persistProfileToFirestore(uid, merged, true).catch(() => {});
            return merged;
          });
        }
      } catch (err) {
        console.error('Could not hydrate cloud profile:', err);
      }
    });
    return unsubscribe;
  }, [persistProfileToFirestore]);

  const toggleBookmark = useCallback(
    (openingId: string) => {
      setProgress((prev) => {
        const exists = prev.bookmarkedOpeningIds.includes(openingId);
        const bookmarkedOpeningIds = exists
          ? prev.bookmarkedOpeningIds.filter((id) => id !== openingId)
          : [...prev.bookmarkedOpeningIds, openingId].slice(0, 30);
        const next = { ...prev, bookmarkedOpeningIds };
        if (user?.emailVerified) {
          void persistProfileToFirestore(user.uid, next, false).catch(() => {});
        }
        return next;
      });
    },
    [user, persistProfileToFirestore]
  );

  const recordTrainingSession = useCallback(
    (input: {
      openingId: string;
      openingName: string;
      mode: TrainingMode | 'trap';
      color: SideColor;
      correctMoves: number;
      totalMoves: number;
      weakMoveIndices?: number[];
      trapId?: string;
      customXp?: number;
    }) => {
      const today = getTodayDateKey();
      const accuracy =
        input.totalMoves > 0 ? Math.round((input.correctMoves / input.totalMoves) * 100) : 100;
      const baseXp =
        input.customXp ?? calculateSessionXp(accuracy, input.totalMoves, input.mode);

      let newlyUnlocked: string[] = [];
      let finalXpEarned = baseXp;

      setProgress((prev) => {
        const updatedMastery = updateSpacedRepetition(
          prev.mastery[input.openingId],
          input.openingId,
          input.correctMoves,
          input.totalMoves,
          input.weakMoveIndices ?? [],
          today
        );

        const nextSolvedTraps =
          input.trapId && !prev.solvedTrapIds.includes(input.trapId)
            ? [...prev.solvedTrapIds, input.trapId]
            : prev.solvedTrapIds;

        const isNewDay = prev.lastTrainedDate !== today;
        const nextStreak = isNewDay ? prev.currentStreak + 1 : Math.max(1, prev.currentStreak);
        const nextLongest = Math.max(prev.longestStreak, nextStreak);
        const nextSessionsTotal = prev.totalSessions + 1;

        const unlocked = new Set(prev.unlockedAchievementIds);
        const maybeUnlock = (id: string, cond: boolean) => {
          if (cond && !unlocked.has(id)) {
            unlocked.add(id);
            newlyUnlocked.push(id);
            const def = ACHIEVEMENTS.find((a) => a.id === id);
            if (def) finalXpEarned += def.xpBonus;
          }
        };

        maybeUnlock('first-blood', nextSessionsTotal >= 1);
        maybeUnlock('flawless-line', accuracy === 100);
        maybeUnlock('trap-hunter', nextSolvedTraps.length >= 2);
        maybeUnlock('repertoire-architect', prev.repertoires.length >= 3);
        maybeUnlock('five-day-streak', nextStreak >= 5);

        const nextXp = prev.xp + finalXpEarned;
        const nextLevel = calculateLevelFromXp(nextXp).level;
        const sessionId = `sess_${Date.now()}`;

        const sessionRecord: TrainingSessionRecord = {
          id: sessionId,
          openingId: input.openingId,
          openingName: input.openingName,
          mode: input.mode,
          color: input.color,
          accuracy,
          correctMoves: input.correctMoves,
          totalMoves: input.totalMoves,
          xpEarned: finalXpEarned,
          dateKey: today,
          timestampIso: new Date().toISOString(),
        };

        const nextState: UserProgressState = {
          ...prev,
          xp: nextXp,
          level: nextLevel,
          currentStreak: nextStreak,
          longestStreak: nextLongest,
          lastTrainedDate: today,
          totalSessions: nextSessionsTotal,
          totalMovesAttempted: prev.totalMovesAttempted + input.totalMoves,
          totalMovesCorrect: prev.totalMovesCorrect + input.correctMoves,
          unlockedAchievementIds: Array.from(unlocked).slice(0, 30),
          solvedTrapIds: nextSolvedTraps,
          mastery: {
            ...prev.mastery,
            [input.openingId]: updatedMastery,
          },
          sessions: [sessionRecord, ...prev.sessions].slice(0, 60),
        };

        if (user?.emailVerified && db) {
          const uid = user.uid;
          void persistProfileToFirestore(uid, nextState, false).catch(() => {});
          void setDoc(doc(db, 'users', uid, 'mastery', input.openingId), {
            ownerId: uid,
            ...updatedMastery,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
          void setDoc(doc(db, 'users', uid, 'sessions', sessionId), {
            ownerId: uid,
            openingId: input.openingId.slice(0, 64),
            openingName: input.openingName.slice(0, 100),
            mode: input.mode,
            color: input.color,
            accuracy,
            correctMoves: input.correctMoves,
            totalMoves: Math.max(1, input.totalMoves),
            xpEarned: finalXpEarned,
            dateKey: today,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }

        return nextState;
      });

      return { xpEarned: finalXpEarned, newlyUnlocked };
    },
    [user, persistProfileToFirestore]
  );

  const addRepertoireLine = useCallback(
    (lineInput: {
      name: string;
      color: SideColor;
      eco: string;
      openingId: string;
      moves: string[];
      notes: string;
    }): RepertoireLine => {
      const nowIso = new Date().toISOString();
      const id = `rep_${Date.now()}`;
      const sanitizedMoves = lineInput.moves.slice(0, 60);
      const newLine: RepertoireLine = {
        id,
        ownerId: user?.uid ?? 'local',
        name: lineInput.name.trim().slice(0, 120),
        color: lineInput.color,
        eco: (lineInput.eco.trim() || 'A00').slice(0, 10),
        openingId: (lineInput.openingId || 'custom').slice(0, 64),
        pgn: formatMovesToPgn(sanitizedMoves).slice(0, 2000),
        moves: sanitizedMoves,
        notes: lineInput.notes.trim().slice(0, 1000),
        masteryScore: 0,
        reviewCount: 0,
        mistakeCount: 0,
        nextReviewAt: getTodayDateKey(),
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };

      setProgress((prev) => {
        const nextRepertoires = [newLine, ...prev.repertoires];
        const unlocked = new Set(prev.unlockedAchievementIds);
        if (nextRepertoires.length >= 3) unlocked.add('repertoire-architect');
        const next = {
          ...prev,
          repertoires: nextRepertoires,
          unlockedAchievementIds: Array.from(unlocked).slice(0, 30),
        };

        if (user?.emailVerified && db) {
          const uid = user.uid;
          void setDoc(doc(db, 'users', uid, 'repertoires', id), {
            ownerId: uid,
            name: newLine.name,
            color: newLine.color,
            eco: newLine.eco,
            openingId: newLine.openingId,
            pgn: newLine.pgn,
            moves: newLine.moves,
            notes: newLine.notes,
            masteryScore: 0,
            reviewCount: 0,
            mistakeCount: 0,
            nextReviewAt: newLine.nextReviewAt,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
          void persistProfileToFirestore(uid, next, false).catch(() => {});
        }
        return next;
      });

      return newLine;
    },
    [user, persistProfileToFirestore]
  );

  const deleteRepertoireLine = useCallback(
    (lineId: string) => {
      setProgress((prev) => ({
        ...prev,
        repertoires: prev.repertoires.filter((r) => r.id !== lineId),
      }));
      if (user?.emailVerified && db) {
        void deleteDoc(doc(db, 'users', user.uid, 'repertoires', lineId)).catch(() => {});
      }
    },
    [user]
  );

  const updateSettings = useCallback(
    (patch: Partial<Pick<UserProgressState, 'boardTheme' | 'soundEnabled' | 'displayName'>>) => {
      setProgress((prev) => {
        const next = { ...prev, ...patch };
        if (user?.emailVerified) {
          void persistProfileToFirestore(user.uid, next, false).catch(() => {});
        }
        return next;
      });
    },
    [user, persistProfileToFirestore]
  );

  const syncChessComProfile = useCallback(async (rawUsername: string) => {
    const clean = normalizeChessComUsername(rawUsername);
    const res = await fetch(`/api/chesscom/player/${encodeURIComponent(clean)}`);
    const data = (await res.json()) as ChessComSyncSnapshot & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Failed to sync Chess.com profile.');
    }
    setProgress((prev) => ({
      ...prev,
      chessCom: data,
    }));
    return data;
  }, []);

  const disconnectChessCom = useCallback(() => {
    setProgress((prev) => ({
      ...prev,
      chessCom: null,
    }));
  }, []);

  const signIn = useCallback(async () => {
    try {
      setSyncNotice(null);
      await signInWithGoogle();
    } catch (err) {
      setSyncNotice(err instanceof Error ? err.message : 'Sign-in cancelled.');
    }
  }, []);

  const signOut = useCallback(async () => {
    await signOutUser();
  }, []);

  return (
    <ProgressContext.Provider
      value={{
        user,
        authReady,
        progress,
        darkMode,
        setDarkMode,
        toggleBookmark,
        recordTrainingSession,
        addRepertoireLine,
        deleteRepertoireLine,
        updateSettings,
        syncChessComProfile,
        disconnectChessCom,
        signIn,
        signOut,
        syncNotice,
      }}
    >
      {children}
    </ProgressContext.Provider>
  );
};

export function useProgress() {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress must be used inside ProgressProvider');
  return ctx;
}
