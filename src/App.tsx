import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookMarked,
  Brain,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crown,
  FileSearch,
  Keyboard,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  ShieldAlert,
  Sun,
  Swords,
  X,
} from 'lucide-react';
import { OPENINGS } from './chess/openings';
import type { ChessComOpeningWeakness } from './chess/chessCom';
import type { AppView, OpeningData, RepertoireLine, SideColor } from './chess/types';
import { useProgress } from './context/ProgressContext';
import type { CoachPositionContext } from './views/CoachView';
import type { ReviewGameRequest } from './views/ReviewView';
import { cn, getThemeTransitionOrigin } from './lib/utils';

const LandingView = lazy(() =>
  import('./views/LandingView').then((m) => ({ default: m.LandingView }))
);
const ExplorerView = lazy(() =>
  import('./views/ExplorerView').then((m) => ({ default: m.ExplorerView }))
);
const WorkspaceView = lazy(() =>
  import('./views/WorkspaceView').then((m) => ({ default: m.WorkspaceView }))
);
const TrainingView = lazy(() =>
  import('./views/TrainingView').then((m) => ({ default: m.TrainingView }))
);
const TrapsView = lazy(() =>
  import('./views/TrapsView').then((m) => ({ default: m.TrapsView }))
);
const RepertoireView = lazy(() =>
  import('./views/RepertoireView').then((m) => ({ default: m.RepertoireView }))
);
const ReviewView = lazy(() =>
  import('./views/ReviewView').then((m) => ({ default: m.ReviewView }))
);
const DashboardView = lazy(() =>
  import('./views/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const CoachView = lazy(() =>
  import('./views/CoachView').then((m) => ({ default: m.CoachView }))
);
const SettingsView = lazy(() =>
  import('./views/SettingsView').then((m) => ({ default: m.SettingsView }))
);

const ViewFallback: React.FC = () => (
  <div className="mx-auto flex min-h-[50vh] max-w-7xl items-center justify-center p-8 text-xs font-medium text-stone-500 dark:text-slate-400">
    Loading workspace...
  </div>
);

const SIDEBAR_ITEMS: Array<{ id: AppView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'explorer', label: 'Opening Explorer', icon: Compass },
  { id: 'training', label: 'Training Arena', icon: Swords },
  { id: 'traps', label: 'Opening Traps', icon: ShieldAlert },
  { id: 'repertoire', label: 'My Repertoire', icon: BookMarked },
  { id: 'review', label: 'Game Review', icon: FileSearch },
  { id: 'coach', label: 'AI Coach', icon: Brain },
  { id: 'statistics', label: 'Statistics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const { user, progress, darkMode, setDarkMode, signIn, signOut } = useProgress();

  const [view, setView] = useState<AppView>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'overview';
    }
    return 'landing';
  });

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeOpening, setActiveOpening] = useState<OpeningData>(OPENINGS[0]);
  const [trainingCustom, setTrainingCustom] = useState<{
    moves?: string[];
    color?: SideColor;
    label?: string;
    key: number;
  }>({ key: 0 });
  const [coachContext, setCoachContext] = useState<CoachPositionContext | null>(null);
  const [reviewRequest, setReviewRequest] = useState<ReviewGameRequest | null>(null);

  // Global search & modals
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    return OPENINGS.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        o.eco.toLowerCase().includes(q) ||
        o.style.toLowerCase().includes(q)
    ).slice(0, 6);
  }, [globalSearch]);

  // Global keyboard shortcuts (/, Escape, ? for help)
  useEffect(() => {
    let lastGTime = 0;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape') {
        setShortcutsOpen(false);
        setProfileMenuOpen(false);
        setSearchFocused(false);
        setMobileMenuOpen(false);
        return;
      }

      if (isInput) return;

      if (e.key === '/') {
        e.preventDefault();
        if (view === 'landing') setView('explorer');
        window.setTimeout(() => searchInputRef.current?.focus(), 40);
      } else if (e.key === '?') {
        setShortcutsOpen((prev) => !prev);
      } else if (e.key.toLowerCase() === 'g') {
        lastGTime = Date.now();
      } else if (Date.now() - lastGTime < 800) {
        const key = e.key.toLowerCase();
        if (key === 'e') setView('explorer');
        if (key === 't') setView('training');
        if (key === 'd') setView('overview');
        if (key === 'r') setView('repertoire');
        if (key === 'v') setView('review');
        if (key === 'c') setView('coach');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view]);

  const handleSelectOpening = (opening: OpeningData, target: 'workspace' | 'training' = 'workspace') => {
    setActiveOpening(opening);
    if (target === 'training') {
      setTrainingCustom({ key: Date.now() });
      setView('training');
    } else {
      setView('workspace');
    }
    setGlobalSearch('');
    setSearchFocused(false);
    setMobileMenuOpen(false);
  };

  const handleTrainCustomLine = (line: RepertoireLine) => {
    const matched = OPENINGS.find((o) => o.id === line.openingId) ?? OPENINGS[0];
    setActiveOpening(matched);
    setTrainingCustom({
      moves: line.moves,
      color: line.color,
      label: line.name,
      key: Date.now(),
    });
    setView('training');
  };

  const handleAskCoach = (ctx: CoachPositionContext) => {
    setCoachContext(ctx);
    setView('coach');
  };

  const handleReviewGame = (pgn: string, orientation: SideColor) => {
    setReviewRequest({ pgn, orientation, key: Date.now() });
    setView('review');
  };

  const handleDrillWeakness = (weakness: ChessComOpeningWeakness) => {
    const matched = weakness.matchedOpeningId
      ? OPENINGS.find((o) => o.id === weakness.matchedOpeningId)
      : undefined;
    if (matched && weakness.color === matched.color) {
      setActiveOpening(matched);
      setTrainingCustom({ key: Date.now() });
    } else {
      setActiveOpening(matched ?? OPENINGS[0]);
      setTrainingCustom({
        moves: weakness.sampleMoves,
        color: weakness.color,
        label: `${weakness.openingName} (${weakness.eco})`,
        key: Date.now(),
      });
    }
    setView('training');
  };

  // LANDING PAGE SHELL (Clean 3-zone top bar)
  if (view === 'landing') {
    return (
      <div className="min-h-screen bg-[#FAFAF8] text-stone-900 dark:bg-[#0D1016] dark:text-stone-100">
        <header className="sticky top-0 z-40 border-b border-stone-200/90 bg-white/95 backdrop-blur-sm dark:border-slate-800/80 dark:bg-[#0D1016]/95">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4 lg:px-10">
            <button
              type="button"
              onClick={() => setView('landing')}
              className="inline-flex items-center gap-2 font-display text-xl font-bold tracking-tight text-stone-950 dark:text-white whitespace-nowrap shrink-0"
            >
              <Crown className="h-5 w-5 text-emerald-800 dark:text-emerald-400" />
              OpeningIQ
            </button>

            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600 dark:text-slate-300">
              <button
                type="button"
                onClick={() => setView('explorer')}
                className="transition-colors hover:text-stone-950 dark:hover:text-white whitespace-nowrap shrink-0"
              >
                Explorer
              </button>
              <button
                type="button"
                onClick={() => setView('training')}
                className="transition-colors hover:text-stone-950 dark:hover:text-white whitespace-nowrap shrink-0"
              >
                Training
              </button>
              <button
                type="button"
                onClick={() => setView('traps')}
                className="transition-colors hover:text-stone-950 dark:hover:text-white whitespace-nowrap shrink-0"
              >
                Traps
              </button>
              <button
                type="button"
                onClick={() => setView('repertoire')}
                className="transition-colors hover:text-stone-950 dark:hover:text-white whitespace-nowrap shrink-0"
              >
                Repertoire
              </button>
              <button
                type="button"
                onClick={() => setView('coach')}
                className="transition-colors hover:text-stone-950 dark:hover:text-white whitespace-nowrap shrink-0"
              >
                AI Coach
              </button>
            </nav>

            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={() => setView('overview')}
                className="rounded-lg bg-stone-950 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-stone-800 dark:bg-white dark:text-stone-950 dark:hover:bg-stone-200 whitespace-nowrap shrink-0"
              >
                Open Dashboard
              </button>
            </div>
          </div>
        </header>

        <main>
          <Suspense fallback={<ViewFallback />}>
            <LandingView onNavigate={setView} onSelectOpening={handleSelectOpening} />
          </Suspense>
        </main>

        <footer className="border-t border-stone-200/90 bg-white py-8 dark:border-slate-800/80 dark:bg-[#0D1016]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-stone-500 dark:text-slate-400 lg:px-10">
            <span className="font-display text-sm font-semibold text-stone-800 dark:text-slate-300">
              OpeningIQ — Master the First Move
            </span>
            <div className="flex items-center gap-6">
              <button type="button" onClick={() => setView('explorer')} className="hover:text-stone-950 dark:hover:text-white">
                Openings
              </button>
              <button type="button" onClick={() => setView('training')} className="hover:text-stone-950 dark:hover:text-white">
                Training Arena
              </button>
              <button type="button" onClick={() => setView('settings')} className="hover:text-stone-950 dark:hover:text-white">
                Settings
              </button>
            </div>
          </div>
        </footer>
      </div>
    );
  }

  // WORKSPACE APP SHELL (Collapsible Sidebar + Top Utility Bar)
  return (
    <div className="flex min-h-screen bg-[#FAFAF8] text-stone-900 dark:bg-[#0D1016] dark:text-stone-100">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-stone-200/90 bg-white transition-all duration-200 lg:flex dark:border-slate-800/80 dark:bg-[#11151E]',
          sidebarCollapsed ? 'w-[76px]' : 'w-[248px]'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-stone-200/80 px-4 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => setView('landing')}
            className="inline-flex items-center gap-2.5 overflow-hidden font-display text-lg font-bold tracking-tight text-stone-950 dark:text-white whitespace-nowrap"
          >
            <Crown className="h-5 w-5 shrink-0 text-emerald-800 dark:text-emerald-400" />
            {!sidebarCollapsed && <span>OpeningIQ</span>}
          </button>
          <button
            type="button"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="rounded-lg p-1.5 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="flex-1 space-y-0.5 overflow-y-auto p-3">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              view === item.id || (item.id === 'explorer' && view === 'workspace');
            return (
              <button
                key={item.id}
                type="button"
                title={sidebarCollapsed ? item.label : undefined}
                onClick={() => setView(item.id)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap',
                  active
                    ? 'bg-stone-900 text-white dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-950 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-emerald-300 dark:text-emerald-400' : 'text-stone-400')} />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {!sidebarCollapsed && (
          <div className="border-t border-stone-200/80 p-4 dark:border-slate-800/80">
            <div className="rounded-lg border border-stone-200/80 bg-[#FAFAF8] p-3 text-xs dark:border-slate-800 dark:bg-slate-900/90">
              <div className="flex items-center justify-between font-semibold text-stone-900 dark:text-white">
                <span>Level {progress.level}</span>
                <span className="font-mono tabular-nums text-emerald-800 dark:text-emerald-400">
                  {progress.xp} XP
                </span>
              </div>
              <p className="mt-1 text-[11px] text-stone-500 dark:text-slate-400">
                {progress.currentStreak}-day study streak · {progress.repertoires.length} lines
              </p>
            </div>
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col border-r border-slate-800 bg-white dark:bg-[#0A0F1C]">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setView('landing');
                  setMobileMenuOpen(false);
                }}
                className="inline-flex items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-white"
              >
                <Crown className="h-5 w-5 text-emerald-500" />
                OpeningIQ
              </button>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {SIDEBAR_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium',
                      active
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-600 dark:text-slate-400'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-stone-200/90 bg-white/95 px-4 backdrop-blur-sm lg:px-8 dark:border-slate-800/80 dark:bg-[#0D1016]/95">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-stone-600 hover:bg-stone-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Global Opening Search */}
            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                ref={searchInputRef}
                type="search"
                value={globalSearch}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setGlobalSearch(e.target.value)}
                aria-label="Global search for chess openings"
                placeholder="Jump to opening or ECO (press /)"
                className="w-full rounded-lg border border-stone-200 bg-[#FAFAF8] py-2 pl-9 pr-3 text-xs text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:bg-slate-950"
              />

              {searchFocused && searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-lg dark:border-slate-700 dark:bg-[#141923]">
                  {searchResults.map((op) => (
                    <button
                      key={op.id}
                      type="button"
                      onMouseDown={() => handleSelectOpening(op, 'workspace')}
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-stone-100 dark:hover:bg-slate-800"
                    >
                      <div>
                        <span className="font-semibold text-stone-900 dark:text-white">{op.name}</span>
                        <span className="ml-2 text-stone-500 dark:text-slate-400">{op.style}</span>
                      </div>
                      <span className="font-mono font-semibold text-emerald-800 dark:text-emerald-400">
                        {op.eco}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Utility Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-label="View keyboard shortcuts"
              onClick={() => setShortcutsOpen(true)}
              className="hidden rounded-lg p-2 text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 sm:inline-flex dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Keyboard className="h-4 w-4" />
            </button>

            <button
              type="button"
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={(e) => setDarkMode(!darkMode, getThemeTransitionOrigin(e))}
              className="rounded-lg p-2 text-stone-500 transition-transform duration-300 hover:bg-stone-100 hover:text-stone-900 active:scale-90 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-stone-600" />}
            </button>

            {/* Profile Menu */}
            <div className="relative">
              <button
                type="button"
                aria-label="Open account menu"
                onClick={() => setProfileMenuOpen((p) => !p)}
                className="inline-flex items-center gap-2 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800 transition-colors hover:border-stone-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-900/10 font-display text-xs font-bold text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-300">
                  {(user?.displayName || progress.displayName).slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden max-w-[110px] truncate sm:inline">
                  {user?.displayName || progress.displayName}
                </span>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-2xl dark:border-slate-700 dark:bg-[#0D1322]">
                  <div className="border-b border-slate-200/70 px-3 py-2 text-xs dark:border-slate-800">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {user?.displayName || progress.displayName}
                    </div>
                    <div className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                      Level {progress.level} · {progress.xp} XP
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setView('settings');
                      setProfileMenuOpen(false);
                    }}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Settings
                  </button>
                  {user ? (
                    <button
                      type="button"
                      onClick={() => {
                        void signOut();
                        setProfileMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        void signIn();
                        setProfileMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      Sign in with Google
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Active View Content */}
        <main className="flex-1">
          <Suspense fallback={<ViewFallback />}>
            {view === 'overview' && (
              <DashboardView
                mode="overview"
                onSelectOpening={handleSelectOpening}
                onNavigateTraining={() => setView('training')}
                onDrillWeakness={handleDrillWeakness}
                onReviewGame={handleReviewGame}
                onAskCoach={handleAskCoach}
              />
            )}
            {view === 'statistics' && (
              <DashboardView
                mode="statistics"
                onSelectOpening={handleSelectOpening}
                onNavigateTraining={() => setView('training')}
                onDrillWeakness={handleDrillWeakness}
                onReviewGame={handleReviewGame}
                onAskCoach={handleAskCoach}
              />
            )}
            {view === 'explorer' && (
              <ExplorerView onSelectOpening={handleSelectOpening} />
            )}
            {view === 'workspace' && (
              <WorkspaceView
                opening={activeOpening}
                onSelectOpening={(op) => setActiveOpening(op)}
                onTrainOpening={(op) => handleSelectOpening(op, 'training')}
                onAskCoach={handleAskCoach}
              />
            )}
            {view === 'training' && (
              <TrainingView
                key={`${activeOpening.id}-${trainingCustom.key}`}
                initialOpening={activeOpening}
                initialMoves={trainingCustom.moves}
                initialColor={trainingCustom.color}
                initialLabel={trainingCustom.label}
              />
            )}
            {view === 'traps' && <TrapsView />}
            {view === 'repertoire' && (
              <RepertoireView
                onTrainCustomLine={handleTrainCustomLine}
                onOpenOpening={(op) => handleSelectOpening(op, 'workspace')}
              />
            )}
            {view === 'review' && (
              <ReviewView
                onAskCoach={handleAskCoach}
                initialReviewRequest={reviewRequest}
              />
            )}
            {view === 'coach' && <CoachView initialContext={coachContext} />}
            {view === 'settings' && <SettingsView />}
          </Suspense>
        </main>
      </div>

      {/* Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-label="Keyboard shortcuts"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#0D1322]">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Keyboard Shortcuts
              </h2>
              <button
                type="button"
                aria-label="Close shortcuts dialog"
                onClick={() => setShortcutsOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                ['/', 'Focus global opening search'],
                ['← / →', 'Step previous / next move in Workspace'],
                ['F', 'Flip chessboard orientation'],
                ['G then E', 'Go to Opening Explorer'],
                ['G then T', 'Go to Training Arena'],
                ['G then D', 'Go to Dashboard Overview'],
                ['G then R', 'Go to My Repertoire'],
                ['G then V', 'Go to PGN Game Review'],
                ['G then C', 'Go to AI Chess Coach'],
              ].map(([k, desc]) => (
                <div
                  key={k}
                  className="flex items-center justify-between rounded-lg border border-slate-200/70 px-3 py-2 dark:border-slate-800"
                >
                  <span className="text-slate-600 dark:text-slate-300">{desc}</span>
                  <kbd className="rounded bg-slate-200 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:bg-slate-800 dark:text-emerald-300">
                    {k}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
