# OpeningIQ — Master the First Move

Interactive chess opening learning platform featuring 2D & 3D Three.js boards, branching ECO variation trees, spaced-repetition training, tactical trap drills, repertoire management, analytics, and a **Stockfish 19 + Gemini** position-grounded AI Chess Coach.

</div>

---

## Features

- **Opening Explorer & 3-Column Analysis Workspace** ([`ExplorerView.tsx`](src/views/ExplorerView.tsx), [`WorkspaceView.tsx`](src/views/WorkspaceView.tsx))
  - 15 curated ECO chess openings (`1.e4`, `1.d4`, and `Flank`) with branching move trees, move-by-move explanations, board arrows, square highlights, history, objectives, strengths/weaknesses, and common mistakes:
    - *1.e4*: Sicilian Defense (`B20`), Italian Game (`C50`), Ruy Lopez (`C60`), King's Gambit (`C30`), Caro-Kann Defense (`B10`), French Defense (`C00`), Scandinavian Defense (`B01`), Vienna Game (`C25`), Pirc Defense (`B07`)
    - *1.d4*: Queen's Gambit (`D06`), London System (`D02`), King's Indian Defense (`E60`), Nimzo-Indian Defense (`E20`), Catalan Opening (`E00`)
    - *Flank*: English Opening (`A10`)
- **Interactive 2D & 3D Chessboards** ([`InteractiveChessboard.tsx`](src/components/InteractiveChessboard.tsx), [`Chess3DScene.tsx`](src/components/Chess3DScene.tsx), [`ChessPieces.tsx`](src/components/ChessPieces.tsx))
  - Legal move validation powered by `chess.js`, Web Audio synthesized move/capture/check/training sounds, and 4 board themes (`obsidian`, `emerald`, `walnut`, `slate`).
- **Training Arena & SM-2 Spaced Repetition** ([`TrainingView.tsx`](src/views/TrainingView.tsx), [`evaluator.ts`](src/chess/evaluator.ts))
  - 4 training modes: **Guided Learning**, **Repertoire Memorization**, **Guess the Next Move**, and **Spaced Repetition** (SM-2 scheduling).
  - XP progression, leveling, daily streaks, accuracy tracking, and achievement unlocks.
- **Opening Traps** ([`TrapsView.tsx`](src/views/TrapsView.tsx), [`traps.ts`](src/chess/traps.ts))
  - 6 interactive trap drills: Fried Liver Attack (`C57`), Légal's Mate (`C41`), Blackburne Shilling Trap (`C50`), Noah's Ark Trap (`C71`), Siberian Trap (`B21`), and Elephant Trap (`D51`).
- **My Repertoire** ([`RepertoireView.tsx`](src/views/RepertoireView.tsx))
  - Build custom White/Black opening lines on an interactive board, view merged prefix trees, import/export PGN lines, and launch custom-line training drills.
- **Stockfish 19 + Gemini AI Chess Coach** ([`CoachView.tsx`](src/views/CoachView.tsx), [`stockfish.ts`](src/chess/stockfish.ts), [`server.ts`](server.ts))
  - Live **Stockfish 19** (`lite-single` WebAssembly) runs in a browser Web Worker (`public/stockfish/stockfish-19-lite-single.js` + `.wasm`) with configurable search depth (`d10`, `d14`, `d18`), MultiPV top-3 candidate lines, clickable SAN continuations, and best-move board arrows.
  - Falls back to server-side Stockfish (`POST /api/stockfish`) or the local alpha-beta heuristic ([`evaluator.ts`](src/chess/evaluator.ts)) if Web Workers are unavailable.
  - `POST /api/coach` grounds **Gemini** (`@google/genai`, `gemini-4-hydrogen`) responses in the live FEN, PGN move history, opening metadata, and Stockfish 19 evaluation/principal variation.
- **Overview & Statistics Dashboard** ([`DashboardView.tsx`](src/views/DashboardView.tsx))
  - Mastery progress by playing style (Radar chart), session accuracy trend (Area chart via `recharts`), 8-week (56-day) training activity heatmap, and weak-line recommendations.
- **Cloud Sync & Offline Persistence** ([`ProgressContext.tsx`](src/context/ProgressContext.tsx), [`firebase.ts`](src/lib/firebase.ts))
  - Persists progress locally in `localStorage` (`openingiq_progress_v1`) and syncs automatically to Cloud Firestore when signed in with Google (Firebase Auth), guarded by [`firestore.rules`](firestore.rules).

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion, Lucide React, Recharts, Three.js |
| **Chess Engine & Rules** | `chess.js`, `stockfish` (Stockfish 19 WASM `lite-single`), custom negamax fallback evaluator |
| **Backend & AI** | Express 4, `@google/genai` (`gemini-4-hydrogen`), `dotenv`, `tsx` / Node.js |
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

Copy [`.env.example`](.env.example) to `.env` and set your Gemini API key (required for `POST /api/coach`) and optional `VITE_FIREBASE_*` variables (required for Google Sign-In & Firestore sync):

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

> **Note:** All client-side features—including the Opening Explorer, Training Arena, Opening Traps, Repertoire Builder, and live browser **Stockfish 19** analysis—work without `GEMINI_API_KEY`. Only the AI Coach chat (`POST /api/coach`) requires `GEMINI_API_KEY` (returns HTTP `503` if unset).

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
| `npm run build` | Builds client bundle into `dist/` and copies `public/` and `src/assets/` |
| `npm run preview` | Previews the Vite production build |
| `npm run lint` | Runs `tsc --noEmit` TypeScript typechecking |
| `npx eslint .` | Lints [`firestore.rules`](firestore.rules) with `@firebase/eslint-plugin-security-rules` |
| `npx tsx --test src/chess/*.test.ts` | Runs unit tests for chess rules, evaluator, openings, traps, and Stockfish UCI parser |

---

## API Endpoints ([`server.ts`](server.ts))

| Method & Path | Description |
| --- | --- |
| `GET /api/health` | Health check (`{ "status": "ok" }`) |
| `POST /api/stockfish` | Evaluates `{ fen, depth?, multiPv? }` using Node-side Stockfish 19 (`lite-single`) and returns MultiPV SAN lines |
| `POST /api/coach` | Generates a position-grounded GM coaching reply using Gemini (`gemini-4-hydrogen`) + Stockfish 19 context (`503` if `GEMINI_API_KEY` is missing) |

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
| `g` then `c` | Go to AI Coach |

---

## Project Structure

```text
├── public/
│   └── stockfish/              # Stockfish 19 lite-single JS + WASM worker files
├── src/
│   ├── assets/images/          # Landing backdrop & AI Coach emblem
│   ├── chess/
│   │   ├── evaluator.ts        # Local alpha-beta engine, PGN parser, SM-2 & XP logic
│   │   ├── openings.ts         # 15 ECO opening definitions & branching MoveNode trees
│   │   ├── stockfish.ts        # Stockfish 19 UCI parser & Web Worker manager
│   │   ├── traps.ts            # 6 interactive tactical opening trap drills
│   │   ├── types.ts            # Shared TypeScript domain interfaces
│   │   └── *.test.ts           # Unit tests (evaluator, openings/traps, stockfish)
│   ├── components/             # 2D/3D boards, pieces, and ErrorBoundary
│   ├── context/                # ProgressContext (localStorage + Firestore sync)
│   ├── lib/                    # Firebase initialization & audio/formatting helpers
│   ├── views/                  # Landing, Dashboard, Explorer, Workspace, Training, Traps, Repertoire, Coach, Settings
│   ├── App.tsx                 # App shell, navigation, search, keyboard shortcuts
│   ├── index.css               # Tailwind v4 styles & theme tokens
│   └── main.tsx                # React root entrypoint
├── server.ts                   # Express server (Vite middleware, /api/stockfish, /api/coach)
├── firebase.json               # Firebase CLI config (Firestore rules/indexes & Google Auth)
├── firestore.rules             # Firestore security rules
├── firestore.indexes.json      # Firestore composite indexes
├── firebase-blueprint.json     # Firestore data schema blueprint
├── security_spec.md            # Security invariants and adversarial test cases
├── eslint.config.mjs           # ESLint flat config for Firestore rules
├── tsconfig.json               # TypeScript configuration
└── vite.config.ts              # Vite + Tailwind + asset copy configuration
```

---

## Security & Firebase

Firestore access is locked down to verified authenticated owners under `/users/{userId}` with schema validation, immutable `createdAt`/`uid`/`ownerId` fields, append-only training session logs, and payload size bounds. See [`firestore.rules`](firestore.rules) and [`security_spec.md`](security_spec.md) for details.
