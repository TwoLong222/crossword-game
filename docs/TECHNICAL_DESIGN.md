# Technical Design: Crossword Game

Milestone 0 document. Status: **awaiting owner review**. Date: 2026-12-31.
Labels: [V] verified · [P] proposed · [A] assumption · [M] missing. Game rules and their numbers are defined in [PRD.md](PRD.md) §5 and not repeated here. Reasons and alternatives are in [ARCHITECTURE_DECISIONS.md](ARCHITECTURE_DECISIONS.md).

Unless labelled otherwise, everything in this document is proposed.

---

## 1. Verified environment

| Fact | How |
|---|---|
| The repository is empty: no commits, no files, no remote branches | `git log --all`, `git ls-remote`, GitHub API |
| The repository is public, with default branch `main` and no licence | GitHub API |
| Node 22.24.0, npm 10.9.9, 4 CPU cores, 15 GB RAM | Command output |
| Chromium is preinstalled. Firefox and WebKit can be downloaded since the owner allowed Playwright's two download hosts on 2026-12-31. WebKit also needs `playwright install-deps webkit`. Both must be reinstalled in each new container | Installed and launched both |
| The proposed stack installs, type-checks, lints, tests and builds together. A built page ran React, hash routing, a module worker, IndexedDB and Valibot in Chromium 159, Firefox 155 and WebKit 26.6. Firefox and WebKit also expose Web Locks, `storage.persist` and service workers | Throwaway project outside the repository |
| That skeleton's JavaScript is 73.0 KB gzipped. A minimal Preact page is 5.8 KB | Vite build output |
| `typescript-eslint` 8.79.0 refuses to install with TypeScript 7.1.2 (it requires `<6.1.0`) | npm `ERESOLVE` |
| `vite-plugin-pwa` 2.0.0 brings 4 moderate advisories through `glob` and `minimatch`, which are build-time only | `npm audit` |

Not verified: GitHub Actions availability for this repository (the API path is blocked from here), service-worker behaviour, Safari itself (WebKit on Linux is close but not the same), and real phones.

## 2. Stack

| Concern | Choice | Version checked [V] |
|---|---|---|
| Language | TypeScript, strict, `noUncheckedIndexedAccess` | 6.0.3 (**not** 7.x, see above) |
| UI | React | 19.3.1 |
| Build | Vite + `@vitejs/plugin-react` | 8.4.6 / 6.4.0 |
| Routing | wouter with hash locations | 3.13.0 |
| Local database | IndexedDB through `idb` | 8.0.4 |
| Data decoding | Valibot | 1.6.0 |
| PWA | `vite-plugin-pwa` (Workbox) | 2.0.0 |
| Styling | CSS Modules + custom properties | built in |
| Unit tests | Vitest, fast-check, fake-indexeddb, Testing Library, jsdom | 5.1.2 / 5.0.1 / 6.2.9 / 16.3.3 / 31.3.0 |
| Browser tests | Playwright + axe | **1.63.0**, matching the installed Chromium / 4.14.1 |
| Lint | ESLint + typescript-eslint | 10.17.0 / 8.79.0 |
| Package manager | npm, exact versions, committed lockfile. Node ≥ 22.22.2 (required by jsdom) | 10.9.9 |

There are six runtime dependencies: `react`, `react-dom`, `wouter`, `idb`, `valibot` and Workbox's small registration helper. There is no state library, CSS framework, component kit or backend.

## 3. Architecture

```
┌───────────────────────────────────────────────────────────┐
│ app/  features/  ui/        React: screens and components │
└──────┬───────────────┬──────────────────┬─────────────────┘
       │               │                  │
       ▼               ▼                  ▼
┌────────────┐  ┌─────────────┐   ┌───────────────┐
│ content/   │  │persistence/ │   │ workers/      │   browser APIs
│ load,decode│  │ IndexedDB   │   │ generation    │   live here
└──────┬─────┘  └──────┬──────┘   └───────┬───────┘
       │               │                  │
       ▼               ▼                  ▼
┌───────────────────────────────────────────────────────────┐
│ progression/ → game/ → engine/        config/             │
│ Pure TypeScript: no DOM, no clock, no random, no storage  │
└───────────────────────────────────────────────────────────┘
```

| Module | Owns | May import |
|---|---|---|
| `engine/` | Grid, placement, generation, numbering, validation, difficulty index, seeded random | nothing |
| `config/` | Difficulty, scoring, star, XP and achievement values | types only |
| `game/` | One session: input, navigation, hints, timer arithmetic, completion, score | `engine`, `config` |
| `progression/` | Unlocking, stars kept, XP ledger, achievements, daily identity, streaks, statistics | `game`, `engine`, `config` |
| `content/` | Fetching and decoding puzzles, chapters, schedule, clue bank | `engine` |
| `persistence/` | Database, migrations, repositories, completion transaction | `progression`, `game`, `engine` |
| `workers/` | Worker entry point and its client | `engine`, `content` |
| `app/`, `features/`, `ui/` | Shell, screens, shared components | all |

**Enforcement:** the pure modules compile under a separate `tsconfig` without DOM types, so using `window` or `document` there is a compile error. ESLint import restrictions enforce the table. Time and randomness are always passed in as arguments.

## 4. Data model

Puzzle definitions never contain player state (Spec §11).

### 4.1 Content (read-only)

```ts
type Difficulty = 'easy' | 'medium' | 'hard';
type Direction = 'across' | 'down';

interface Puzzle {
  schemaVersion: 1;
  id: string;                  // 'c01-l03', 'd-2027-03-14', or a generated ID (§5.5)
  revision: number;            // raised for clue corrections; answers never change under one ID
  title: string;
  difficulty: Difficulty;
  width: number;
  height: number;
  rows: string[];              // 'CAT#' style; '#' is a blocked cell
  words: PuzzleWord[];
  meta: { source: 'curated' | 'generated'; packId?: string; engineVersion: number;
          seed?: string; difficultyIndex: number; reviewed: boolean };
}
interface PuzzleWord {
  id: string;                  // '5A', '12D'
  number: number; direction: Direction; row: number; col: number;
  answer: string;              // A–Z only
  clue: string;
  enumeration: string;         // '5' or '3,5'
}
interface Chapter { id: string; order: number; title: string; levels: Level[] }
interface Level   { id: string; order: number; puzzleId: string }
interface BankEntry {
  answer: string; enumeration: string; familiarity: 1|2|3|4|5;
  clues: { text: string; style: 1|2|3 }[];   // direct, indirect, oblique
  packs: string[]; provenance: string; reviewed: boolean;
}
```

"Validation status" (Spec §9.1) is not a stored flag, because a stored flag can be wrong. `validatePuzzle` returns a `ValidPuzzle` branded type, and gameplay accepts only that type.

`PuzzleClue` is folded into `PuzzleWord`, because each placed word has exactly one clue.

### 4.2 Player data

```ts
interface GameSession {
  id: string;                                 // random UUID
  context: { mode: 'campaign'; levelId: string }
         | { mode: 'daily'; date: string }
         | { mode: 'free' };
  puzzleId: string; puzzleRevision: number;
  puzzle?: Puzzle;                            // full copy, generated puzzles only
  status: 'playing' | 'paused' | 'completed' | 'abandoned';
  startedAt: number; completedAt?: number;    // UTC ms
  activeMs: number;                           // excludes paused time
  cells: string;                              // one character per cell
  revealed: number[]; locked: number[];       // cell indexes
  judged: Record<string, boolean>;            // word ID → right the first time
  hints: { type: HintType; target: string; atActiveMs: number }[];
  score?: number;
  rev: number;                                // increases on every save
}
interface LevelProgress { levelId: string; stars: 1|2|3; bestScore: number; bestTimeMs: number;
                          fewestHintUnits: number; firstCompletedAt: number; completions: number }
interface DailyRecord   { date: string; puzzleId: string; score: number; timeMs: number;
                          completedAt: number; countsForStreak: boolean }
interface CompletionRecord { sessionId: string; puzzleId: string; mode: string; difficulty: Difficulty;
                          score: number; timeMs: number; hintUnits: number; accuracy: number;
                          stars: 1|2|3; completedAt: number }
interface RewardEntry   { key: string; kind: 'level'|'daily'|'free'|'achievement';
                          xp: number; grantedAt: number; utcDate: string }
interface PlayerAchievement { id: string; unlockedAt: number }
interface PlayerProfile { id: string; createdAt: number; abandonedActiveMs: number }
```

**Total XP is the sum of the reward ledger**, never a separate counter. Two copies cannot disagree, and merging devices later is a set union.

## 5. Puzzle engine

### 5.1 Grid rules

A letter grid is valid when **every horizontal or vertical run of two or more letters is a listed word**, and all words form one connected group. To keep that true, placing a word requires that:

1. it lies inside the grid;
2. the cells immediately before its start and after its end are empty or outside the grid;
3. each occupied cell it covers holds the same letter and is not already part of a word in the same direction;
4. each empty cell it covers has empty neighbours on both perpendicular sides;
5. it crosses at least one existing word, except for the first word;
6. its answer is not already in the puzzle.

### 5.2 Generation

```
eligible pool   filter bank by difficulty, pack, length, reviewed; normalize; remove duplicates
sample          seeded subset of about 100 candidates, balanced by length
for attempt in 1..maxAttempts:
    place a long seed word near the centre
    depth-first search:
        list legal placements using a letter → cells index
        rank by integer score:
            + crossings, + compactness, + direction balance, + difficulty fit
            + small seeded variation
        try the best K; undo and backtrack on a dead end
        stop when the attempt's node budget is spent
        at target size: check the quality gates; keep if acceptable
crop to bounding box → number → choose clues → validate → return
```

- **Budgets:** starting values are K = 5, 20,000 nodes per attempt and 20 attempts, to be calibrated in Milestone 2.
- **Quality gates:** word count, share of crossed letters, fill of the bounding box, across/down balance, difficulty index within its band.
- **Result type:** `{ ok: true, puzzle } | { ok: false, reason }`. An empty pool, an exhausted budget and unmet quality are distinct reasons. The engine does not throw for expected failures.

### 5.3 Numbering

Scan cells left to right, top to bottom. A cell gets the next number if it starts an across run or a down run of two or more letters. One cell may start both and shares the number.

### 5.4 Validation

The validator **re-derives words from `rows` alone** and compares them with `words`. It does not reuse the generator's bookkeeping, so a generator bug cannot approve itself. It checks bounds, characters, exact match between extracted and listed words, crossings, numbering, connectivity, duplicate answers, non-empty clues, clues that contain their own answer, enumeration, size limits, and a simulated solve from the stored answers. It returns all problems found, not just the first.

It proves consistency, **not** uniqueness of the solution (PRD §8).

### 5.5 Determinism

The same inputs must give the same puzzle on every browser:

- in-house seeded generator, integer-only ranking, explicit tie-breaks, no locale-dependent sorting;
- **limits count nodes, never time**, because a time limit would give different results on fast and slow devices;
- the ID carries all inputs: `gen:v{engine}:{pack}@{bankVersion}:{difficulty}:{size}:{seed}`.

Saved free-play sessions keep a full copy of their puzzle, so an engine or bank update never breaks a game in progress.

### 5.6 Running in the app

Generation runs in a Web Worker. The page sets a 5 s watchdog. On timeout, crash or failure it terminates the worker and opens a puzzle from a bundled, reviewed **fallback pool** that the player has not seen recently.

### 5.7 Benchmarks

A script generates 200 puzzles per difficulty with fixed seeds from the **real bank**, not a toy list. It reports p50/p95/max time, nodes, failure rate and quality distribution. The first run sets the baseline; the targets are in PRD NFR-04. Acceptance: failure rate ≤ 1% before fallback.

## 6. Gameplay

- **Session as a pure reducer:** `reduce(state, action, puzzle, config) → state`. Actions include `typeLetter`, `backspace`, `delete`, `move`, `selectCell`, `selectClue`, `toggleDirection`, `hint`, `pause`, `resume` and `tick`. The entire game can be played in tests without a browser.
- **Selection is one value**, `{ cell, direction }`. The active word and the highlighted clue are derived from it.
- **Input:** hardware keys, in-game keys and pointer events are translated into the same actions. Keys are read from the focusable grid, not from a hidden text field, which avoids autocorrect, viewport jumps and duplicate characters from mobile text composition. Key events during composition or with Ctrl/Alt/Meta are ignored.
- **Timer:** accumulates differences of a monotonic clock while playing. It is not computed from wall-clock start and end, so sleep and clock changes do not corrupt it. The display updates once a second in its own component, without re-rendering the grid.
- **Rendering:** at most 169 cells as DOM elements. Cells are memoized, so a key press re-renders only what changed. No canvas and no virtualization.
- **Accessibility:** ARIA grid with one tab stop. Each cell announces position, clue number, letter and state. A polite live region announces clue changes and check results. State is shown by shape or icon as well as colour. Animation respects reduced-motion.
- **Layout:** wide screens place clues beside the grid. Phones show header, grid, current-clue bar and keyboard, with full clue lists in a sheet.

## 7. Persistence

### 7.1 What is needed

| Need | Consequence |
|---|---|
| Save on every letter without blocking | Asynchronous storage |
| Grant stars, XP and achievements **all together or not at all** | Transactions across several stores |
| Query history for statistics | Indexed records |
| Read the theme before first paint | One small synchronous value |

IndexedDB meets the first three. The theme preference is mirrored in `localStorage`.

**Stores:** `profile`, `settings`, `sessions` (index on context and status), `levelProgress`, `dailyRecords`, `completions` (index on date), `rewards` (index on kind + date), `achievements`, `meta`.

### 7.2 Autosave

Each change queues a save. At most one write is in flight and the newest state wins. The timer is saved every 5 s and when the page is hidden. There is no reliance on `beforeunload`, which mobile browsers often skip.

### 7.3 Completion transaction

One read-write transaction covers all affected stores:

1. Read the session. If already `completed`, return the recorded result and stop.
2. Check the stored letters against the puzzle, then compute score, stars and accuracy from the session record. Values from the UI are not accepted.
3. Write the completion record and best results.
4. Add ledger entries under unique keys: `level:{id}`, `daily:{date}`, `free:{puzzleId}`, `achievement:{id}`. An existing key means no second reward.
5. Evaluate achievements against the updated data.
6. Mark the session completed and commit with strict durability.

A crash before the commit leaves the puzzle full but unrewarded. On the next load the same step runs again and completes. All computation between reads and writes is synchronous, because IndexedDB closes a transaction that waits on anything else.

### 7.4 Failure handling

| Situation | Behaviour |
|---|---|
| Storage blocked or unavailable | In-memory play with a persistent notice |
| Quota exceeded | Drop old abandoned sessions, retry, then notify |
| A record fails decoding | Quarantine that record, keep the rest, tell the player |
| Older schema | Versioned migrations, each tested with a saved fixture |
| Newer schema (an old tab after an update) | Ask for a reload; write nothing |
| Same session in two tabs | A Web Lock allows one writer. The other tab offers to take over |

**Browser eviction.** WebKit announced that Safari deletes script-writable storage after seven days of Safari use without interaction with the site; Home Screen apps keep a separate counter. Whether `navigator.storage.persist()` prevents this is unconfirmed. The app will request persistent storage after the first completion and encourage installation, but **local-only progress cannot be guaranteed**. PRD OD-10 proposes file export as the remedy.

### 7.5 If cloud sync is added

Not built now, but the model is ready for it. Ledger, achievements and completions merge by union on their keys. Level results merge field by field, keeping the best. For sessions, completed beats unfinished, then the higher `rev` wins, and the losing copy is kept as abandoned. A server would have to recompute scores from the letters and hints, never accept them from a client.

## 8. Daily challenge

- Schedule files hold one month each and are written only as complete months. The app downloads the current and next month, so the daily works offline for at least the rest of the month.
- `dailyPuzzleId(utcDate, schedule)` is a pure function with no access to the clock.
- A separate time service supplies the date: device time plus an offset taken from the `Date` (and `Age`) response headers of an uncached same-origin request.
- After the schedule ends: `frozen[(dayNumber − firstDay) mod 90]`. The list of 90 never grows, because a changing length would give different puzzles on devices with different cached versions.

## 9. PWA

| Content | Strategy |
|---|---|
| App shell, fonts, icons, campaign, clue bank, fallback pool | Precached at install. Expected to total under 1 MB [A]; to be measured |
| Daily month files | Content-hashed names, cache-first, current + next month fetched ahead |
| Schedule index, server-time request | Network only, with the last copy kept in IndexedDB |

- **Updates:** the new version waits. The player sees "Update available" outside active puzzles and chooses when to apply it.
- **Offline state:** decided by whether a request succeeds, not by `navigator.onLine`, which only reports a network connection.
- **Hosting:** static files with relative URLs and hash routes, so it runs on any static host, including under a sub-path, without rewrite rules.

## 10. Security and integrity

- All content and stored data is decoded at the boundary. Unknown IDs show a "not found" screen.
- Clues are rendered as text, never as HTML. A Content Security Policy allows same-origin only.
- Answers ship to the browser and can be found with developer tools. Without a server this cannot be prevented; hiding them would only be cosmetic. The repository being public has the same effect.
- Local progress can be edited by its owner. That is harmless without leaderboards, which must not be built on client-supplied scores.
- Runtime dependencies are audited on each change. Build-only advisories are reviewed rather than automatically blocking.

## 11. Repository layout

```
content/            bank/*.json  campaign.json  puzzles/  daily/  fallback/
docs/
public/             icons
scripts/            build-content.ts  validate-content.ts  bench-generator.ts
src/
  engine/  config/  game/  progression/      pure
  content/  persistence/  workers/           browser services
  app/  features/  ui/                       React
tests/e2e/          Playwright
```

Unit tests sit beside the code they test. One package; no monorepo.

## 12. Risks

| # | Risk | Likelihood / impact | Mitigation |
|---|---|---|---|
| R1 | Clue bank too small, dull or ambiguous | High / high | Content track from M2, review status enforced by the build, themed packs only when large enough |
| R2 | Generator gives sparse grids or fails on small themed pools | Medium / high | Benchmark with the real bank in M2, quality gates, fallback pool |
| R3 | Safari deletes local progress | Medium / high | Persistent storage request, install prompt, OD-10 export |
| R4 | WebKit on Linux misses problems specific to Safari and iOS | Medium / medium | Run Firefox and WebKit from M3. Real iPhone check by the owner in M7 |
| R5 | 13×13 plus keyboard is cramped on small phones: about 610 px needed, and less may be visible with the browser bar showing | Medium / medium | Prototype this layout first in M3; collapsible header; fall back to 12×12 |
| R6 | Input-method editors interfere with typing | Medium / medium | No text field, ignore composition, in-game keyboard always available; test on real devices |
| R7 | Tooling versions move apart, as with TypeScript 7 | Medium / low | Exact versions, lockfile, deliberate upgrades |
| R8 | Difficulty index does not match real difficulty | Medium / medium | Configurable weights, playtest, compare with recorded solving times |
| R9 | An update breaks saved games | Low / high | Migrations with fixtures, embedded generated puzzles, revisions for curated ones |
