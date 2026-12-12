# OpeningIQ — Master the First Move

Interactive chess opening learning platform featuring 2D & 3D Three.js boards, branching ECO variation trees, spaced-repetition training, Stockfish 19 sparring, full-game PGN blunder review, Chess.com profile analytics, tactical trap drills, repertoire management, a **Stockfish 19 + Gemini** structured AI Chess Coach, and an automated Coach LLM evaluation suite.

---

## Features

- **Opening Explorer & Stockfish 19 Analysis Workspace** ([`ExplorerView.tsx`](src/views/ExplorerView.tsx), [`WorkspaceView.tsx`](src/views/WorkspaceView.tsx), [`useStockfishEvaluation.ts`](src/chess/useStockfishEvaluation.ts))
  - 15 curated ECO chess openings (`1.e4`, `1.d4`, and `Flank`) with branching move trees, move-by-move explanations, board arrows, square highlights, history, objectives, strengths/weaknesses, and common mistakes:
    - *1.e4*: Sicilian Defense (`B20`), Italian Game (`C50`), Ruy Lopez (`C60`), King's Gambit (`C30`), Caro-Kann Defense (`B10`), French Defense (`C00`), Scandinavian Defense (`B01`), Vienna Game (`C25`), Pirc Defense (`B07`)
    - *1.d4*: Queen's Gambit (`D06`), London System (`D02`), King's Indian Defense (`E60`), Nimzo-Indian Defense (`E20`), Catalan Opening (`E00`)
    - *Flank*: English Opening (`A10`)
  - Live **Stockfish 19** (`lite-single` WebAssembly) MultiPV evaluation, top-3 candidate lines (`d10` / `d14` / `d18`), eval bar, and best-move arrows directly in both Workspace and AI Coach.
- **Interactive 2D & Lazy-Loaded 3D Chessboards** ([`InteractiveChessboard.tsx`](src/components/InteractiveChessboard.tsx), [`Chess3DScene.tsx`](src/components/Chess3DScene.tsx), [`ChessPieces.tsx`](src/components/ChessPieces.tsx))
  - Legal move validation powered by `chess.js`, Web Audio synthesized move/capture/check/training sounds, on-demand Three.js 3D board loading, and 4 board themes (`obsidian`, `emerald`, `walnut`, `slate`).
- **Training Arena, SM-2 Spaced Repetition & Stockfish Sparring** ([`TrainingView.tsx`](src/views/TrainingView.tsx), [`evaluator.ts`](src/chess/evaluator.ts))
  - 5 training modes: **Guided Learning**, **Repertoire Memorization**, **Guess the Next Move**, **Spaced Repetition** (SM-2 scheduling), and **Play vs. Stockfish** (adjustable `UCI_Elo` from `1320–2600` or Max strength, auto-matched Chess.com ELO preset, hints, undo, and seamless transition from completed opening drills into middlegame sparring).
  - XP progression, leveling, daily streaks, accuracy tracking, and achievement unlocks.
- **Full-Game PGN Blunder Review** ([`ReviewView.tsx`](src/views/ReviewView.tsx), [`gameReview.ts`](src/chess/gameReview.ts))
  - Sweep complete PGN or SAN games (`d8` / `d10` / `d12`) with Stockfish 19, plot an interactive centipawn evaluation curve (`recharts`), classify every move (**Best**, **Good**, **Inaccuracy**, **Mistake**, **Blunder**), jump to the biggest turning point, and stream Gemini explanations for critical mistakes.
- **Chess.com Profile Sync & Opening Weakness Finder** ([`chessCom.ts`](src/chess/chessCom.ts), [`ChessComConnectCard.tsx`](src/components/ChessComConnectCard.tsx), [`DashboardView.tsx`](src/views/DashboardView.tsx), [`SettingsView.tsx`](src/views/SettingsView.tsx))
  - Link any public Chess.com username (`GET /api/chesscom/player/:username`) to sync Rapid/Blitz/Bullet/Daily ratings & W/L/D stats, auto-match Stockfish sparring strength, import recent games into PGN Game Review with one click, and rank weakest openings by color/ECO with **Auto-Drill**, **Review Loss**, and **Fix w/ Coach** actions.
- **Opening Traps** ([`TrapsView.tsx`](src/views/TrapsView.tsx), [`traps.ts`](src/chess/traps.ts))
  - 6 interactive trap drills: Fried Liver Attack (`C57`), Légal's Mate (`C41`), Blackburne Shilling Trap (`C50`), Noah's Ark Trap (`C71`), Siberian Trap (`B21`), and Elephant Trap (`D51`).
- **My Repertoire** ([`RepertoireView.tsx`](src/views/RepertoireView.tsx))
  - Build custom White/Black opening lines on an interactive board, view merged prefix trees, import/export PGN lines, and launch custom-line training drills.
- **Streaming AI Chess Coach & LLM Eval Suite** ([`CoachView.tsx`](src/views/CoachView.tsx), [`CoachMessageContent.tsx`](src/components/CoachMessageContent.tsx), [`CoachEvalModal.tsx`](src/components/CoachEvalModal.tsx), [`src/eval/`](src/eval/coachDataset.ts))
  - `POST /api/coach` streams token-by-token Server-Sent Events (SSE) grounded in the active FEN, PGN move history, opening metadata, and Stockfish 19 MultiPV context into 5 structured sections (*Verdict*, *Key Ideas*, *Candidate Moves*, *Mistake to Avoid*, *Next Plan*) with clickable legal SAN pills and inline eval badges.
  - Automated 8-position benchmark (`npm run eval:coach`, `POST /api/eval/coach`, and the in-app **Coach Eval** modal) verifies move legality via `chess.js`, Stockfish eval polarity alignment, 5-section formatting, and target word budget in both deterministic `offline` and `live` Gemini modes.
- **Overview & Statistics Dashboard** ([`DashboardView.tsx`](src/views/DashboardView.tsx))
  - Mastery progress by playing style (Radar chart), session accuracy trend (Area chart via `recharts`), 8-week (56-day) training activity heatmap, Chess.com weakness breakdown, and weak-line recommendations.
- **Cloud Sync & Offline Persistence** ([`ProgressContext.tsx`](src/context/ProgressContext.tsx), [`firebase.ts`](src/lib/firebase.ts))
  - Persists progress locally in `localStorage` (`openingiq_progress_v1`) and syncs automatically to Cloud Firestore when signed in with Google (Firebase Auth), guarded by [`firestore.rules`](firestore.rules).

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8 (Rolldown lazy code splitting), Tailwind CSS v4, Motion, Lucide React, Recharts, Three.js |
| **Chess Engine & Rules** | `chess.js`, `stockfish` (Stockfish 19 WASM `lite-single` + Node runner), custom negamax fallback evaluator |
| **Backend & AI** | Express 4, `@google/genai` (`gemini-4-hydrogen` SSE + Eval), Chess.com Published-Data API proxy, `dotenv`, `tsx` / Node.js |
| **Auth & Persistence** | Firebase Auth (Google Sign-In), Cloud Firestore, `localStorage` |
| **Linting & Testing** | TypeScript (`tsc --noEmit`), ESLint 10 (`@firebase/eslint-plugin-security-rules`), `node:test` via `tsx --test` |

---

## Getting Started

### Prerequisites

- **Node.js** 22+ (tested on Node.js `v24.22.1`) and **npm**

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy [`.env.example`](.env.example) to `.env` and set your Gemini API key (required for `POST /api/coach` and live Coach evals) and optional `VITE_FIREBASE_*` variables (required for Google Sign-In & Firestore sync):

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"

VITE_FIREBASE_API_KEY="YOUR_FIREBASE_API_KEY"
VITE_FIREBASE_AUTH_DOMAIN="your-project.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="your-project"
VITE_FIREBASE_STORAGE_BUCKET="your-project.firebasestorage.app"
VITE_FIREBASE_MESSAGING_SENDER_ID="YOUR_SENDER_ID"
VITE_FIREBASE_APP_ID="YOUR_APP_ID"
VITE_FIREBASE_MEASUREMENT_ID=""
VITE_FIREBASE_FIRESTORE_DATABASE_ID="(default)"
```

> **Note:** Client-side features—including the Opening Explorer, Training Arena & Stockfish Sparring, Full-Game PGN Blunder Review, Chess.com profile/game sync, Opening Traps, Repertoire Builder, and offline Coach Eval grader checks—all work without `GEMINI_API_KEY`. Only live AI Coach chat and live Coach evals require `GEMINI_API_KEY` (returning HTTP `503` if unset).

### 3. Run Locally

Start the combined Express + Vite development server on port `3000`:

```bash
npm run dev
```

Open `http://localhost:3000` in your browser (or `http://localhost:3000/?autostart=1` to skip the landing page and open the Overview dashboard directly).

### Production Build & Run

```bash
npm run build
NODE_ENV=production npm run start
```

On Windows PowerShell:

```powershell
npm run build
$env:NODE_ENV = "production"; npm run start
```

---

## Scripts & Verification Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Runs `tsx server.ts` (Express API + Vite dev middleware on port `3000`) |
| `npm run start` | Runs `node server.ts` directly (serves built `dist/` when `NODE_ENV=production`) |
| `npm run build` | Builds code-split client bundles into `dist/` and copies `public/` and `src/assets/` |
| `npm run clean` | Cross-platform cleanup of `dist/` and `server.js` |
| `npm run preview` | Previews the Vite production build |
| `npm run lint` | Runs `tsc --noEmit` TypeScript typechecking |
| `npx eslint .` | Lints [`firestore.rules`](firestore.rules) with `@firebase/eslint-plugin-security-rules` |
| `npx tsx --test src/chess/*.test.ts src/components/*.test.ts src/eval/*.test.ts` | Runs all 22 unit tests (chess rules, evaluator, openings/traps, Stockfish UCI parser, Chess.com analyzer, coach parser, and eval graders) |
| `npm run eval:coach` | Runs the 8-position AI Coach evaluation benchmark in deterministic offline mode (pass `-- --live --thinking LOW` for live Gemini + Stockfish) |

---

## API Endpoints ([`server.ts`](server.ts))

| Method & Path | Description |
| --- | --- |
| `GET /api/health` | Health check (`{ "status": "ok" }`) |
| `POST /api/stockfish` | Evaluates `{ fen, depth?, multiPv? }` using Node-side Stockfish 19 (`lite-single`) and returns centipawns, mate score, and MultiPV SAN lines |
| `POST /api/coach` | Streams SSE (`stream: true`) or returns JSON GM coaching grounded in FEN, PGN history, and Stockfish 19 context (`503` if `GEMINI_API_KEY` is missing) |
| `POST /api/eval/coach` | Runs the 8-case Coach benchmark suite (`{ mode: 'offline' \| 'live', thinkingLevel?, depth?, caseIds? }`) |
| `GET /api/chesscom/player/:username` | Fetches Chess.com profile, Rapid/Blitz/Bullet/Daily stats, up to 40 recent games, recommended Spar ELO, and opening weakness analysis |

---

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `/` | Focus global opening search |
| `?` | Toggle keyboard shortcuts modal |
| `Esc` | Close open menus/modals |
| `g` then `d` | Go to Overview |
| `g` then `e` | Go to Opening Explorer |
| `g` then `t` | Go to Training Arena |
| `g` then `r` | Go to My Repertoire |
| `g` then `v` | Go to PGN Game Review |
| `g` then `c` | Go to AI Coach |

---

## Project Structure

```text
├── public/
│   └── stockfish/              # Stockfish 19 lite-single JS + WASM worker files
├── scripts/
│   └── eval-coach.ts           # CLI runner for the AI Coach LLM eval suite
├── src/
│   ├── assets/images/          # Landing backdrop & AI Coach emblem
│   ├── chess/
│   │   ├── chessCom.ts         # Chess.com archive parser, Spar ELO mapper, weakness analyzer
│   │   ├── evaluator.ts        # Local alpha-beta engine, PGN parser, SM-2 & XP logic
│   │   ├── gameReview.ts       # Full-game Stockfish blunder sweep & move classifier
│   │   ├── openings.ts         # 15 ECO opening definitions & branching MoveNode trees
│   │   ├── stockfish.ts        # Stockfish 19 UCI parser & browser Web Worker manager
│   │   ├── stockfishNode.ts    # Shared Node.js Stockfish 19 engine runner
│   │   ├── traps.ts            # 6 interactive tactical opening trap drills
│   │   ├── types.ts            # Shared TypeScript domain interfaces
│   │   ├── useStockfishEvaluation.ts # Shared React hook for live Stockfish UI cards
│   │   └── *.test.ts           # Chess domain unit tests
│   ├── components/             # 2D/3D boards, ChessComConnectCard, CoachEvalModal, CoachMessageContent, EngineAnalysisCard, ErrorBoundary
│   ├── context/                # ProgressContext (localStorage + Firestore sync)
│   ├── eval/                   # Golden Coach dataset, prompt builder, graders, runner & tests
│   ├── lib/                    # Firebase initialization, SSE coach stream client, audio/formatting helpers
│   ├── views/                  # Lazy-loaded Landing, Dashboard, Explorer, Workspace, Training, Traps, Repertoire, Review, Coach, Settings
│   ├── App.tsx                 # App shell, navigation, search, keyboard shortcuts
│   ├── index.css               # Tailwind v4 styles & theme tokens
│   └── main.tsx                # React root entrypoint
├── server.ts                   # Express server (Vite middleware, /api/stockfish, /api/coach, /api/eval/coach, /api/chesscom/player)
├── firebase.json               # Firebase CLI config (Firestore rules/indexes & Google Auth)
├── firestore.rules             # Firestore security rules
├── firestore.indexes.json      # Firestore composite indexes
├── firebase-blueprint.json     # Firestore data schema blueprint
├── security_spec.md            # Security invariants and adversarial test cases
├── eslint.config.mjs           # ESLint flat config for Firestore rules
├── tsconfig.json               # TypeScript configuration
└── vite.config.ts              # Vite + Tailwind + Rolldown vendor chunking + asset copy configuration
```

---

## Security & Firebase

Firestore access is locked down to verified authenticated owners under `/users/{userId}` with schema validation, immutable `createdAt`/`uid`/`ownerId` fields, append-only training session logs, and payload size bounds. See [`firestore.rules`](firestore.rules) and [`security_spec.md`](security_spec.md) for details.
