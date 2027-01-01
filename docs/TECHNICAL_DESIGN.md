# Technical Design: Crossword Game

Milestone 0 document, revision 2. Status: **approved by the owner on 2026-12-31**.
Labels: [V] verified · [P] proposed · [A] assumption · [M] missing. **Confirmed** marks an owner decision from the Milestone 0 review (PRD §9.1). Game rules and their numbers are defined in [PRD.md](PRD.md) §5 and not repeated here. Reasons and alternatives are in [ARCHITECTURE_DECISIONS.md](ARCHITECTURE_DECISIONS.md).

Unless labelled otherwise, everything in this document is proposed. **Only the Milestone 1 foundation is implemented** (see the implementation plan); the rest is design. Numeric targets are targets, not results.

---

## 1. Verified environment

Checked during Milestone 0 on 2026-12-31. The first two rows were updated later.

| Fact | How |
|---|---|
| The repository was empty when the project started. The approved documents and Milestone 1 are on `main` since 2026-12-31 | `git log --all`, `git ls-remote`, working tree |
| The repository is public, with default branch `main` | GitHub API |
| Node 22.24.0, npm 10.9.9, 4 CPU cores, 15 GB RAM | Command output |
| Chromium is preinstalled. Firefox and WebKit can be downloaded since the owner allowed Playwright's two download hosts on 2026-12-31. WebKit also needs `playwright install-deps webkit`. Both must be reinstalled in each new container | Installed and launched both |
| The proposed stack installs, type-checks, lints, tests and builds together. A built page ran React, hash routing, a module worker, IndexedDB and Valibot in Chromium 159, Firefox 155 and WebKit 26.6. Firefox and WebKit also expose Web Locks, `storage.persist` and service workers | Throwaway project outside the repository |
| That skeleton's JavaScript is 73.0 KB gzipped. A minimal Preact page is 5.8 KB | Vite build output |
| `typescript-eslint` 8.79.0 refuses to install with TypeScript 7.1.2 (it requires `<6.1.0`) | npm `ERESOLVE` |
| `vite-plugin-pwa` 2.0.0 brings 4 moderate advisories through `glob` and `minimatch`, which are build-time only | `npm audit` |

| Declared licences of the runtime packages: MIT (`react`, `react-dom`, `valibot`, `workbox-window`), ISC (`idb`), Unlicense (`wouter`) | npm metadata |

Not verified: GitHub Actions availability for this repository (the API path is blocked from here), service-worker behaviour, Safari itself (WebKit on Linux is close but not the same), and real phones.

## 2. Stack

| Concern | Choice | Version checked [V] |
|---|---|---|
| Language (**Confirmed**) | TypeScript, strict, `noUncheckedIndexedAccess` | 6.0.3 (**not** 7.x, see above) |
| UI (**Confirmed**) | React | 19.3.1 |
| Build (**Confirmed**) | Vite + `@vitejs/plugin-react` | 8.4.6 / 6.4.0 |
| Routing | wouter with hash locations | 3.13.0 |
| Local database (**Confirmed**) | IndexedDB through `idb` | 8.0.4 |
| Data decoding | Valibot | 1.6.0 |
| PWA | `vite-plugin-pwa` (Workbox) | 2.0.0 |
| Styling | CSS Modules + custom properties | built in |
| Unit tests | Vitest, fast-check, fake-indexeddb, Testing Library, jsdom | 5.1.2 / 5.0.1 / 6.2.9 / 16.3.3 / 31.3.0 |
| Browser tests | Playwright + axe | **1.63.0**, matching the installed Chromium / 4.14.1 |
| Lint | ESLint + typescript-eslint | 10.17.0 / 8.79.0 |
| Package manager | npm, exact versions, committed lockfile. Node 22.22.2+, 24.15+ or 26+ (required by jsdom) | 10.9.9 |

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
| `progression/` | Unlocking, stars kept, XP ledger, achievements, daily identity, streaks, statistics, merging two progress sets | `game`, `engine`, `config` |
| `content/` | Fetching and decoding puzzles, chapters, schedule, clue bank | `engine`, `config` |
| `persistence/` | Database, migrations, repositories, completion transaction, export, import and backups | `progression`, `game`, `engine`, `config` |
| `workers/` | Worker entry point and its client | `engine`, `content`, `config` |
| `app/`, `features/`, `ui/` | Shell, screens, shared components | all |

The rows for `content/`, `workers/` and `persistence/` list `config`, because they need its types and defaults. The owner confirmed this in the M1 review.

**Enforcement** for the pure modules (`engine`, `config`, `game`, `progression`), in place since M1:

- ESLint import restrictions enforce the table.
- They compile under a separate `tsconfig` without DOM or Node types.
- A project lint rule (`tools/eslint-pure-module.js`) works on the syntax tree. Global names are an **allowlist**, so anything unforeseen is rejected. `Math.random`, the current time, the local time zone, `Intl`, locale-dependent sorting, dynamic imports, `import.meta`, `declare` and JSX are all rejected, in every script file type.
- Comments cannot switch lint rules or compiler checks off in these folders.
- *Known limit:* the rule does not follow values. A date string held in a variable and passed to `new Date(value)` is not detected. Daily-challenge tests run in several time zones for that reason (§8).

Time and randomness are always passed in as arguments.

## 4. Data model

Puzzle definitions never contain player state (Spec §11).

### 4.1 Content (read-only)

```ts
type Difficulty = 'easy' | 'medium' | 'hard';
type Direction = 'across' | 'down';

interface Puzzle {
  schemaVersion: 1;
  id: string;                  // 'c01-l03', 'd-2027-03-14', or a generated ID (§5.9)
  revision: number;            // raised for clue corrections; answers never change under one ID
  title: string;
  difficulty: Difficulty;
  width: number;
  height: number;
  rows: string[];              // 'CAT#' style; '#' is a blocked cell
  words: PuzzleWord[];
  meta: { source: 'curated' | 'generated'; packId?: string; engineVersion: number;
          seed?: string; metrics: PuzzleMetrics;   // §5.3 and §5.5
          relaxed: boolean;                        // §5.6; always false for curated puzzles
          reviewed: boolean };                     // the finished puzzle as a whole, by a person;
                                                   // separate from the review of its clues
}
interface PuzzleWord {
  id: string;                  // '5A', '12D'
  number: number; direction: Direction; row: number; col: number;
  answer: string;              // A–Z only
  clue: string;                // the text, copied when the puzzle is built
  clueId: string | null;       // the Clue it came from; null only in test fixtures
  enumeration: string;         // '5' or '3,5'
}
interface Chapter { id: string; order: number; title: string; levels: Level[] }
interface Level   { id: string; order: number; puzzleId: string }
interface BankEntry {
  answer: string; enumeration: string; familiarity: 1|2|3|4|5;
  family: string;              // shared by related forms, e.g. RUN, RUNS, RUNNER
  packs: string[];
  clues: Clue[];               // at least one; no review status or provenance at this level
}
interface Clue {
  id: string;                  // stable, unique in the bank, never reused
  text: string;                // the current wording
  style: 1|2|3;                // direct, indirect, oblique
  review: { status: 'unreviewed' | 'approved' | 'rejected';
            by: string | null; on: string | null };
  provenance: {
    author: 'ai-draft' | 'human';                       // who wrote the first wording
    draftedBy: string; draftedOn: string;
    sourceId: string;                                   // the batch, listed in content/SOURCES.md
    draftText: string | null;                           // the AI's wording, never changed; null if author is 'human'
    editedBy: string | null; editedOn: string | null;   // the person whose wording replaced the draft
    externalSources: string[];                          // sources consulted while drafting; empty by rule (LD-4)
  };
  flags?: string[];            // e.g. 'fits-no-difficulty-level'
  note?: string;
}
```

**Review and provenance belong to each clue, never to the bank entry**, because one answer can have several clues of different origin and status. This is the only definition of the record; [CONTENT_WORKFLOW.md](CONTENT_WORKFLOW.md) §3 explains how it is used. Consequences:

- An entry is *usable* if at least one of its clues is `approved`. Only approved clues can be chosen. "Reviewed entry" in these documents means a usable entry.
- Whether a wording is AI-drafted or human-edited is derived, not stored twice: `author: 'ai-draft'` with `editedBy: null` is AI-drafted; with `editedBy` set it is human-edited, and `draftText` keeps the original.
- The content build rejects a puzzle if a `clueId` is missing, unknown or not approved, or if its text differs from the approved wording.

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
  startedAt: number; updatedAt: number; completedAt?: number;    // UTC ms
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
interface CompletionRecord { sessionId: string; puzzleId: string;
                          context: GameSession['context']; difficulty: Difficulty;
                          score: number; timeMs: number; hintUnits: number; accuracy: number;
                          stars: 1|2|3; completedAt: number }
interface RewardEntry   { key: string; kind: 'level'|'daily'|'free'|'achievement';
                          xp: number; grantedAt: number; utcDate: string }
interface PlayerAchievement { id: string; unlockedAt: number }
interface PlayerProfile { id: string; createdAt: number;
                          abandonedMs: Record<string, number> }   // per installation, so merging never double-counts
```

**Total XP is the sum of the reward ledger**, never a separate counter. Two copies cannot disagree, and merging devices later is a set union.

## 5. Puzzle engine

All thresholds, weights and budgets in this section are **starting values [P]**. They live in `config/`, will be calibrated in Milestone 2 against the real clue bank, and have not been tested by any generator run.

### 5.1 Grid rules

A letter grid is valid when **every horizontal or vertical run of two or more letters is a listed word**, and all words form one connected group. To keep that true, a placement is **rejected outright**, before any scoring, unless:

1. it lies inside the grid;
2. the cells immediately before its start and after its end are empty or outside the grid;
3. each occupied cell it covers holds the same letter and is not already part of a word in the same direction;
4. each empty cell it covers has empty neighbours on both perpendicular sides;
5. it crosses at least one existing word, except for the first word;
6. its answer is not already in the puzzle, and neither is another entry of the same `family`.

No score, weight or relaxation can make an illegal placement acceptable.

### 5.2 Generation

```
eligible pool   filter bank by difficulty, pack, length; normalize; remove duplicates
                keep only entries with an approved clue of a suitable style
                pick one such clue per entry (seeded)
preflight       reject pools that cannot work (§5.6)
sample          whole pool if ≤ 100 entries, else a seeded subset of 100 balanced by length
order seeds     entries by length (longest first), then seeded order
for attempt in 1..20:
    place seed word number `attempt` through the centre
    depth-first search:
        list legal placements using a letter → cells index        (§5.1)
        rank by placement score, keep the best K = 5              (§5.4)
        place one; on a dead end undo it and try the next
        stop when 20,000 nodes are spent
        at every state inside the word range: crop, compute metrics (§5.3, §5.5)
            all strict gates pass  → candidate result
            only relaxed gates pass → remember the best as a near miss
    stop early once a candidate has layout quality ≥ 600
choose best candidate → number → validate → return
```

The result is `{ ok: true, puzzle }` or `{ ok: false, reason }`, with reasons `empty-pool`, `pool-too-small`, `pool-not-connectable`, `budget-exhausted` and `quality-not-met`. The engine does not throw for expected failures.

### 5.3 Layout metrics

Measured on the grid **after cropping** to its bounding box of W × H cells. All values are integers from 0 to 1000 (per mille) and every division rounds down, so results are identical in every browser.

| Symbol | Meaning |
|---|---|
| n; A, D | Number of words; across words, down words |
| S | Sum of all word lengths |
| X | Crossed cells: cells that belong to both an across and a down word |
| C | Letter cells, `C = S − X` |
| E | Area in cells of the largest rectangle containing no letters |

| Metric | Formula | What it detects |
|---|---|---|
| **Crossing ratio** CR | `1000 × X / C` | Words that give the solver little help |
| **Bounding-box fill** FR | `1000 × C / (W × H)` | Sparse grids |
| **Compactness** GC | `(AR + 1000 − HE) / 2`, where `AR = 1000 × min(W,H) / max(W,H)` and `HE = 1000 × E / (W × H)` | Long thin shapes and one large hole, which FR alone misses |
| **Across/Down balance** AB | `1000 × min(A,D) / max(A,D)` | Grids that run mostly one way |

**Acceptance gates.** A grid is accepted only if *every* metric reaches its strict minimum. A strong value in one never compensates for a failure in another.

| Metric | Easy: relaxed / **strict** / target | Medium | Hard |
|---|---|---|---|
| CR | 250 / **280** / 340 | 210 / **240** / 300 | 170 / **200** / 260 |
| FR | 330 / **380** / 480 | 330 / **380** / 480 | 330 / **380** / 480 |
| GC | 600 / **700** / 850 | 600 / **700** / 850 | 600 / **700** / 850 |
| AB | 400 / **500** / 850 | 400 / **500** / 850 | 400 / **500** / 850 |

The word count must also be inside the range for the grid size, and the difficulty index inside its band (§5.5). Neither has a relaxed value.

**Layout quality** Q ranks accepted grids against each other:

`norm(m) = clamp(1000 × (m − strict) / (target − strict), 0, 1000)`
`Q = (40 × norm(CR) + 25 × norm(FR) + 20 × norm(GC) + 15 × norm(AB)) / 100`

Crossings weigh most because they affect solving. Balance weighs least because it is mainly visual. Values above target earn nothing extra, so one metric cannot dominate. Free play accepts any grid that passes the gates. Curated candidates also need **Q ≥ 500** before they reach human review.

**Ties** between finished grids: higher Q, then higher CR, then the lower attempt number, then the earlier one found.

*Are the thresholds plausible?* A fully regular lattice, with a word on every other row and column, gives CR of 384 / 375 / 368 on 9×9 / 11×11 / 13×13 and FR of about 790–800. The targets sit below that reference. But reaching the word count at the minimum CR on a full-size grid already implies FR of roughly 340–480 on 9×9, 400–550 on 11×11 and **480–640 on 13×13** (average lengths 5, 5.5 and 6.5). Large grids are therefore the least certain target, and their word range is the first value to revise if M2 shows trouble.

**Worked example** (arithmetic check of the formulas, not generator output):

```
S T O N E      Across: STONE, LYING, EYE     n = 6, S = 27, X = 8, C = 19, E = 2
A # L # A      Down:   SALT, OLIVE, EAGLE
L Y I N G      CR = 8000/19 = 421            FR = 19000/25 = 760
T # V # L      AR = 1000, HE = 80, GC = 960  AB = 1000
# # E Y E      Every layout gate passes, but 6 words is below the minimum of 7: rejected.
```

### 5.4 Candidate placement score

Applied only to placements that passed §5.1. Each term is an integer from 0 to 1000.

| Term | Formula | Weight |
|---|---|---|
| Crossings XT | `1000 × min(x, 3) / 3`, x = existing words crossed | 40 |
| Compact growth GT | `clamp(1000 − 1000 × ΔA / (maxW × maxH), 0, 1000)`, ΔA = growth of the bounding-box area | 20 |
| Difficulty fit DT | `1000 − abs(d − target)`, with entry difficulty d from §5.5; targets 100 / 300 / 620 | 15 |
| Openness OT | Average, over the newly filled cells, of the share (per mille) of unplaced candidates containing that letter; 0 if no new cell | 15 |
| Balance BT | 1000 if the direction is behind, 500 if level, 0 if ahead | 10 |

`score = (40 × XT + 20 × GT + 15 × DT + 15 × OT + 10 × BT) / 100 + J`

J is a variation of 0–40, so that different seeds give different puzzles. It is a hash of seed, attempt, depth and the candidate itself, so it does not depend on the order in which candidates are listed.

Openness is what helps difficult pools: it prefers words that leave common letters available to cross.

**Ties:** more crossings → smaller ΔA → answer in A–Z order → lower row → lower column → across before down. Because an answer appears only once in a pool, this always gives exactly one order.

### 5.5 Difficulty index

Describes how hard the finished puzzle should be, independently of layout quality. All terms are 0–1000.

| Term | Formula | Weight |
|---|---|---|
| Familiarity F | mean of `250 × (tier − 1)` | 35 |
| Clue style K | mean of `500 × (style − 1)` | 30 |
| Word length L | `clamp(1000 × (S − 3n) / (6n), 0, 1000)`: an average of 3 letters gives 0, and 9 gives 1000 | 15 |
| Few crossings U | `clamp(1000 × (400 − CR) / 250, 0, 1000)` | 12 |
| Word count N | `clamp(1000 × (n − 7) / 13, 0, 1000)` | 8 |

`DI = (35F + 30K + 15L + 12U + 8N) / 100`

| Label | Accepted band | Estimated typical value, by hand |
|---|---|---|
| Easy | 0–279 | 138 |
| Medium | 280–499 | 328 |
| Hard | 500–1000 | 652 |

Vocabulary and clues carry 65% of the weight, and size only 8%, so a large grid is not automatically "hard". A puzzle outside its band is rejected, never relabelled. For the single-entry difficulty d in §5.4: `d = (35 × tier term + 30 × style term + 15 × length term) / 80`.

The index is a prediction. It becomes trustworthy only after comparison with real solving times (R8).

**How the scores work together:** the placement score *guides the search*, layout quality *chooses between finished grids*, and the difficulty index *decides whether the label is honest*. They are never added together.

### 5.6 Small and difficult word pools

1. **Preflight.** Remove entries that share no letter with any other. Take the largest group connected by shared letters. If the pool is empty, smaller than the minimum word count, or that group is, fail immediately with the specific reason and no search.
2. **Small pool (≤ 100).** Use all of it. The 20 attempts start from different words.
3. **Few shared letters.** Openness (§5.4) steers towards usable letters, and backtracking recovers from poor choices.
4. **Repetitive patterns.** One entry per `family` prevents RUN, RUNS and RUNNER appearing together.
5. **Uneven lengths.** Sampling is balanced by length group. Words longer than the grid are filtered out first.
6. **Relaxed result.** If no attempt meets the strict gates, the best near miss that meets the *relaxed* gates may be used in **free play only**, marked `relaxed: true`. Validity, word count, difficulty band, answer eligibility and pack are never relaxed.
7. **Fallback.** Otherwise the player gets a prebuilt puzzle of the same difficulty and size, and is told it is a ready-made one.

A pack is offered at a given difficulty and size only if that exact combination passed the benchmark (§5.11). Packs that depend on fallback are not offered.

### 5.7 Numbering

Scan cells left to right, top to bottom. A cell gets the next number if it starts an across run or a down run of two or more letters. One cell may start both and shares the number.

### 5.8 Validation

The validator **re-derives words from `rows` alone** and compares them with `words`. It does not reuse the generator's bookkeeping, so a generator bug cannot approve itself. It checks bounds, characters, exact match between extracted and listed words, crossings, numbering, connectivity, duplicate answers, non-empty clues, clues that contain their own answer, enumeration, size limits, recomputed metrics, and a simulated solve from the stored answers. It returns all problems found, not just the first.

It proves consistency, **not** uniqueness of the solution (PRD §8).

### 5.9 Determinism

The same inputs must give the same puzzle on every browser:

- in-house seeded generator, integer-only formulas, the complete tie-breaks above, no locale-dependent sorting;
- **limits count nodes, never time**, because a time limit would give different results on fast and slow devices;
- the ID carries all inputs: `gen:v{engine}:{pack}@{bankVersion}:{difficulty}:{size}:{seed}`. Any change to a weight, gate or budget raises the engine version.

Saved free-play sessions keep a full copy of their puzzle, so an engine or bank update never breaks a game in progress.

### 5.10 Running in the app

Generation runs in a Web Worker. The page sets a 5 s watchdog. On timeout, crash or failure it terminates the worker and opens a puzzle from a bundled, reviewed **fallback pool** that the player has not seen recently.

### 5.11 Benchmarks

**Status: not run. No generator or clue bank exists, so no result, including any failure rate, is claimed.**

| Set | Content | Purpose |
|---|---|---|
| B1 Full bank | Every reviewed entry | Representative result |
| B2 Topic packs | Each real pack, separately | Representative result; decides which packs are offered |
| B3 Matrix | B1 and B2 at all 3 sizes × 3 difficulties | Decides which combinations are offered |
| B4 Small pools | 20, 40, 80 and 150 entries drawn from the bank | Smallest workable pool |
| B5 Few shared letters | The 100 entries with the lowest average letter overlap | Openness and backtracking |
| B6 Repetitive patterns | Entries sharing endings, beginnings or letter patterns | Variety, `family` rule |
| B7 Uneven lengths | 70% of 3–4 letters with 30% of 9–12; all short; all long | Length balancing |
| B8 Impossible pools | Empty, one word, no shared letters | Must fail quickly with the right reason |

B4–B7 are selected **from the real bank** by a fixed rule, not invented words.

**Reported for each set:** strict success, relaxed and failure rates; p50, p95 and maximum time; nodes used; the distribution of CR, FR, GC, AB, Q and DI; and how often the same answers recur across seeds.

**Definitions.** *Failure* means no playable generated grid, so the player would get the fallback. *Relaxed* means only the relaxed gates were met.

| Target [P] | Applies to |
|---|---|
| Failure rate ≤ 1% and relaxed rate ≤ 10% | Every combination offered to players (B1–B3) |
| Time limits in PRD NFR-04 | The same |
| No invalid puzzle, crash or overrun; rates reported without a pass mark | B4–B7 |
| Correct reason, within 50 ms | B8 |

**Sample size.** To support a claim of "≤ 1%", the 95% upper confidence bound must be at most 1%, not just the observed rate. Each combination therefore runs **1,000 seeds** and passes with **at most 4 failures** (upper bound 0.91%; 5 failures give 1.05%). The 200 runs in the first version of this document could not have shown it: even zero failures would leave a bound of 1.5%. A quick run of 50 seeds is for development only and never supports a claim.

**Representative** means a reviewed bank with at least 400 entries (content step C1). Results are recorded with bank version, engine version and machine, and re-measured when the bank grows (C2, C3).

## 6. Gameplay

- **Session as a pure reducer:** `reduce(state, action, puzzle, config) → state`. Actions include `typeLetter`, `backspace`, `delete`, `move`, `selectCell`, `selectClue`, `toggleDirection`, `hint`, `pause`, `resume` and `tick`. The entire game can be played in tests without a browser.
- **Selection is one value**, `{ cell, direction }`. The active word and the highlighted clue are derived from it.
- **Input:** every input method is an adapter that turns its events into the same session actions, so game rules do not know which one is in use. On desktop, keys are read from the focusable grid; events during text composition or with Ctrl/Alt/Meta are ignored.
- **Touch input is provisional.** Two adapters are prototyped in M3 behind this interface: (1) the in-game keyboard, preferred at this stage; (2) a real text input positioned over the active cell, using the system keyboard with autocorrect, autocapitalize and spellcheck off and handling `beforeinput`, `input` and composition events. The owner chooses after seeing the results (ADR-011), and the other adapter is then removed. Test plan: implementation plan, M3.
- **Timer:** accumulates differences of a monotonic clock while playing. It is not computed from wall-clock start and end, so sleep and clock changes do not corrupt it. The display updates once a second in its own component, without re-rendering the grid.
- **Rendering:** at most 169 cells as DOM elements. Cells are memoized, so a key press re-renders only what changed. No canvas and no virtualization.
- **Accessibility:** ARIA grid with one tab stop. Each cell announces position, clue number, letter and state. A polite live region announces clue changes and check results. State is shown by shape or icon as well as colour. Animation respects reduced-motion.
- **Layout:** wide screens place clues beside the grid. Phones show header, grid, current-clue bar and keyboard, with full clue lists in a sheet. Estimated height with a 13×13 grid and the in-game keyboard: 580 px at 320 px wide (24 px cells) and 632 px at 375 px wide (28 px cells), before any browser bars. A 320 × 568 screen is therefore already too short without a collapsing header.

## 7. Persistence

### 7.1 What is needed

| Need | Consequence |
|---|---|
| Save on every letter without blocking | Asynchronous storage |
| Grant stars, XP and achievements **all together or not at all** | Transactions across several stores |
| Query history for statistics | Indexed records |
| Show the right theme before first paint, **whatever happens to the database** | One small synchronous value, independent of it |

IndexedDB meets the first three. The theme is decided from `localStorage`:

1. The player's last choice in `localStorage` wins.
2. If it is missing, the database copy is used and written back to `localStorage`.
3. If both are missing, the game follows the device.

Only a choice by the player, or step 2, ever writes that value. A blocked, slow, damaged, emptied or newer database therefore cannot change or erase the theme. The database keeps a copy so that it can be exported (§7.6). *Known limit:* other open tabs show a new theme only after a reload.

**Stores:** `profile`, `settings`, `sessions` (index on context and status), `levelProgress`, `dailyRecords`, `completions` (index on date), `rewards` (index on kind + date), `achievements`, `backups` (§7.6), `meta`.

`meta` holds device-only values: installation ID, server-time offset, last import result, and `dataRev`, a counter raised inside **every** transaction that changes progress. It lets an import detect that something changed underneath it.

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
| Storage blocked or missing | In-memory play with a persistent notice (M1) |
| Storage does not answer within 4 s, on opening, reading or saving | The same, with its own message and a Reload button. A connection that opens late is closed (M1) |
| Quota exceeded | Its own notice (M1). From M6 also: drop old abandoned sessions and retry first |
| Any other storage error | Its own notice with a Reload button (M1) |
| A record fails decoding | Settings: defaults, a notice, and the record stays untouched until the next choice (M1). Progress records: quarantine, keep the rest, tell the player (M6) |
| Older schema | Versioned migrations, each tested with a saved fixture |
| Newer schema (an old tab after an update) | The tab closes its connection and asks for a reload **at once**, before any save fails. It writes nothing to the database (M1) |
| A newer build is open in another tab | The older tab asks for a reload at once. Tabs compare build times over a `BroadcastChannel` (M1). An old tab with no newer tab beside it is not detected until M6 adds update checks (§9) |
| Same session in two tabs | A Web Lock allows one writer. The other tab offers to take over |

**Browser eviction.** WebKit announced that Safari deletes script-writable storage after seven days of Safari use without interaction with the site; Home Screen apps keep a separate counter. Whether `navigator.storage.persist()` prevents this is unconfirmed. The app will request persistent storage after the first completion and encourage installation, but **progress in the browser alone cannot be guaranteed**. The remedy is a progress file kept by the player (§7.6).

### 7.5 If cloud sync is added

Not built now. It would reuse the merge rules of §7.6. A server would have to recompute scores from the letters and hints, never accept them from a client.

### 7.6 Progress export and import

**Confirmed** for the first public release, delivered in M6.

**File format**

```ts
interface ProgressExport {
  format: 'crossword-game-progress';
  exportVersion: 1;                  // version of this envelope
  dbSchemaVersion: number;           // version of the records inside
  appVersion: string; contentVersion: string;
  exportId: string; exportedAt: number;
  counts: Record<string, number>;    // records per section
  checksum: string;                  // SHA-256 of the data in canonical form (sorted keys)
  data: { profile, settings, sessions, levelProgress, dailyRecords,
          completions, rewards, achievements };
}
```

It holds all player progress, including unfinished puzzles. It excludes `meta`, `backups` and cached content. It contains no name, email or device identifier beyond a random installation ID. The checksum detects accidental damage; it is not protection against deliberate editing, which is harmless locally (§10).

All sections are read in one transaction, and the app checks the file with its own importer before offering it. Records quarantined as damaged (§7.4) are left out, and the player is told. Name: `crossword-progress-YYYY-MM-DD.json`. It is saved as a download, or through the system share sheet where files are supported. Behaviour in an installed iOS app is unverified [A] and needs a real device.

**Import steps.** Nothing is written to progress before step 7.

1. **Read.** Reject files over 20 MB [P] before parsing.
2. **Identify.** Valid JSON, right `format`, known version. Newer → ask the player to update the app. Older → convert in memory with the same migrations the database uses.
3. **Validate.** All sections present, every record decodes, counts and checksum match, no duplicate keys, values within range, session letters fit their puzzle. **One invalid record rejects the whole file.** Missing sections are an error, never read as "empty".
4. **Preview.** Show current and imported totals (levels, stars, XP, puzzles, last played). The player chooses *Merge* (default) or *Replace*; Replace needs a second confirmation.
5. **Lock.** Take an exclusive lock and pause play in other tabs.
6. **Back up.** Save the current progress to `backups` in its own strict transaction, read it back and verify it. If this fails, for example because storage is full, **stop**. This applies to merges too, since a merge cannot be undone otherwise.
7. **Apply.** The complete result is computed in memory first. Then a single transaction over all progress stores checks that `dataRev` still matches the backup, clears, writes everything and records the import. If the counter has moved, abort and return to step 6.
8. **Verify.** Read back and decode. Then refresh the theme mirror and reload other tabs.

Records for unknown but well-formed content IDs, for example from a newer content version, are kept and reported. Inconsistencies between sections, such as a level result without its reward, produce a warning rather than a rejection, so that a player recovering from damage is not locked out.

**Merge rules**, implemented as a pure function in `progression/`:

| Data | Rule |
|---|---|
| Rewards, achievements | Union by key. Same key: keep the **higher XP** and the **earlier** grant time. Never added together. Total XP after a merge is therefore at least as high as on either side |
| Completions | Union by session ID |
| Level results | Best stars, score, time and hint units separately; earliest first completion. The completion count is recounted from completions |
| Daily records | One per date: the earliest completion, then higher score, then lower session ID. Streaks are recalculated |
| Sessions with the same ID | Completed beats unfinished; then higher `rev`; then later `updatedAt` |
| Two unfinished sessions for the same slot | Keep the later `updatedAt`; mark the other abandoned |
| Abandoned play time | Highest value per installation ID |
| Profile and settings | Keep this device's; keep the earlier creation date |

Afterwards achievements are re-evaluated once, since combined progress may satisfy one. Importing the same file twice changes nothing the second time. Merging does not re-apply the daily free-play XP limit to rewards already granted.

**Replace** makes progress equal to the file. The local installation ID stays.

**Recovery**

| Failure | Result |
|---|---|
| Any problem in steps 1–6 | Existing progress untouched; the reason is shown in plain language |
| Error, full storage or closed browser during step 7 | IndexedDB discards the transaction; the old progress is intact |
| Browser closed after step 7 | The new progress is complete; the next start reports the finished import |
| Verification fails in step 8 | The backup is restored automatically by the same single-transaction step; the player is told |
| The player regrets it | *Undo last import* in Settings restores the backup, after backing up the current state |

The three newest backups are kept. They live in the same browser storage, so they protect against a bad import, **not** against the browser deleting site data. Only a file kept elsewhere does that, and the interface says so. If storage is unavailable, export still works from memory.

## 8. Daily challenge

The UTC boundary is **Confirmed**.

**Identifying the current challenge**

1. `now = device time + offset`.
2. `dateKey` = the UTC calendar date of `now`, e.g. `2027-03-14`. The device's time zone and locale are never used.
3. Look up `dateKey` in the published schedule: `{ puzzleId, revision, gridHash }`.
4. After the schedule ends: `frozen[(dayNumber − firstDay) mod 90]`. The list of 90 never grows, because a changing length would give different puzzles on devices with different cached versions.
5. Load the puzzle and check that its letter grid matches `gridHash`.

Steps 2–4 are pure functions that receive the time as an argument.

**Time correction.** At start, on return to the app and at rollover, an uncached same-origin request supplies the `Date` header (plus `Age`). The offset is that time minus the midpoint of the request in device time. Differences under 60 s are ignored, because the header only has one-second resolution. Offline, the last offset is used for up to 30 days. If the player corrects their clock while offline, that offset is wrong until the next connection; this is a known limit.

**Displaying the next reset.** `nextReset = 00:00 UTC of the following date`, one absolute instant. The screen shows:

- a countdown, "New puzzle in 5 h 12 min", computed from the corrected time;
- the same instant in the player's own time zone, using the browser's `Intl.DateTimeFormat`, with the weekday when it is not the player's current day: "Mon 7:00 AM GMT+7";
- the challenge's own name in UTC, "March 14 challenge", with a short note that days change at midnight UTC. West of UTC this can be a day ahead of the local calendar.

Formatting the instant, instead of adding a fixed number of hours, makes daylight saving correct automatically. For example, `Intl` in Node gives the New York reset as 7:00 PM EST on 13 March 2027 and 8:00 PM EDT on 14 March [V].

If the reset passes while the app is open, Home updates. A puzzle in progress stays open and keeps its own date (grace period: PRD §5.2).

**Same puzzle on every device**

- The date-to-puzzle mapping is published data, not a calculation from device state.
- Content checks compare the schedule with the version on `main` and fail if a published date is removed, or its puzzle ID or `gridHash` changes. Only clue wording and `revision` may change.
- A device with an older cached copy can therefore show older clue wording, but never a different grid.
- Files hold one complete month each. The app downloads the current and next month, so the daily works offline for at least the rest of the month.

**Testing time zones**

| What | How |
|---|---|
| Identity | One instant evaluated in Kiritimati (+14), Ho Chi Minh City (+7), Kathmandu (+5:45), London, New York, Lord Howe (half-hour daylight saving) and UTC−12 must give one `dateKey` |
| Boundary | 23:59:59.999 and 00:00:00.000 UTC, at a normal day, month end, year end and 29 February 2028 |
| Reset display | Expected local text before and after the 2027 clock changes in New York (14 March), London (28 March) and Lord Howe (4 April) |
| Browser | Playwright contexts with different time zones, locales and wrong clocks show the same puzzle ID and grid, online |
| Rollover | A controlled clock crosses midnight with the app open, in the background, and mid-puzzle |
| Offline | Saved offset, expired offset, missing month file |

## 9. PWA

| Content | Strategy |
|---|---|
| App shell, fonts, icons, campaign, clue bank, fallback pool | Precached at install. Expected to total under 1 MB [A]; to be measured |
| Daily month files | Content-hashed names, cache-first, current + next month fetched ahead |
| Schedule index | Network first, with the last copy kept for offline use |
| Server-time request | Network only, never cached |

- **Updates:** the new version waits. The player sees "Update available" outside active puzzles and chooses when to apply it.
- **Offline state:** decided by whether a request succeeds, not by `navigator.onLine`, which only reports a network connection.
- **Hosting:** static files with relative URLs and hash routes, so it runs on any static host, including under a sub-path, without rewrite rules.

## 10. Security and integrity

- All content and stored data is decoded at the boundary. Unknown IDs show a "not found" screen.
- Clues are rendered as text, never as HTML.
- **Content Security Policy**, in production builds since M1 (`tools/csp.ts`):

  `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'`

  It is a `<meta>` element, so it works on any host. The development server is exempt, because it needs inline styles and a WebSocket. Later milestones must extend it, each with its tests:

  | Milestone | Add | For |
  |---|---|---|
  | M5 | `connect-src 'self'` | Daily schedule, puzzle files, server time |
  | M5 | `worker-src 'self'` | Puzzle generation. Without it, workers fall back to `script-src`; stating it is clearer |
  | M6 | `manifest-src 'self'` | Installation |
  | M6 | `worker-src 'self'` (already added) | Service worker |
  | If a font is bundled | `font-src 'self'` | LD-5 |

  A `<meta>` policy **cannot** stop other sites from embedding the game: browsers ignore `frame-ancestors` there. That protection needs a response header, so it depends on the host (OD-4) and does not exist today.
- Answers ship to the browser and can be found with developer tools. Without a server this cannot be prevented; hiding them would only be cosmetic. The repository being public has the same effect.
- Imported files are untrusted input: size limit, strict decoding, text-only rendering, and no write before validation (§7.6).
- Local progress can be edited by its owner, directly or through an exported file. That is harmless without leaderboards, which must not be built on client-supplied scores.
- Runtime dependencies are audited on each change. Build-only advisories are reviewed rather than automatically blocking.

## 11. Repository layout

```
content/            bank/*.json  campaign.json  puzzles/  daily/  fallback/  SOURCES.md
docs/
public/             icons  fonts (if any)  ASSETS.md  theme-init.js  startup-fallback.js
scripts/            build-content.ts  validate-content.ts  bench-generator.ts  notices.ts
src/
  engine/  config/  game/  progression/      pure
  content/  persistence/  workers/           browser services
  app/  features/  ui/                       React
tests/unit/         module boundaries, build output
tests/e2e/          Playwright
tools/              lint rule for pure modules, Content Security Policy
.github/workflows/  CI
```

Unit tests sit beside the code they test. One package; no monorepo.

## 12. Risks

| # | Risk | Likelihood / impact | Mitigation |
|---|---|---|---|
| R1 | Clue bank too small, dull or ambiguous | High / high | Content track from M2, review status enforced by the build, themed packs only when large enough |
| R2 | Generator misses the targets, most likely on 13×13 or small themed pools; all thresholds are untested | Medium / high | Benchmarks B1–B8 in M2, relaxed gates, fallback pool, offering only proven combinations |
| R3 | Safari deletes local progress | Medium / high | Persistent storage request, install prompt, progress export with a reminder (M6) |
| R4 | WebKit on Linux misses problems specific to Safari and iOS | Medium / medium | Run Firefox and WebKit from M3. Real-device checks in M3a, M6 and M7, if devices are available (T4) |
| R5 | 13×13 plus keyboard is cramped on small phones: an estimated 580 px at 320 px wide and 632 px at 375 px, before browser bars | High / medium | Prototype this layout first in M3; collapsible header; fall back to 12×12 |
| R6 | The chosen touch input behaves badly with some system keyboards, input-method editors or screen readers | Medium / high | Two prototypes in M3, owner review, shared adapter interface so that switching does not touch game rules |
| R7 | Tooling versions move apart, as with TypeScript 7 | Medium / low | Exact versions, lockfile, deliberate upgrades |
| R8 | Difficulty index does not match real difficulty | Medium / medium | Configurable weights, playtest, compare with recorded solving times |
| R9 | An update breaks saved games | Low / high | Migrations with fixtures, embedded generated puzzles, revisions for curated ones |
| R10 | A bad import damages progress | Low / high | Full validation first, verified backup, one transaction, failure injected at every step in tests |
| R11 | Rights in puzzles, fonts or images are unclear at release | Medium / high | Provenance per item (§13), licensing gate before public release |

## 13. Licensing and provenance records

What must be decided is in PRD §11. This section covers how the facts are recorded.

| Subject | Record | Automatic check |
|---|---|---|
| Source code: MIT | `LICENSE` | Release gate fails if the file is missing |
| Runtime dependencies | `THIRD_PARTY_NOTICES`, generated from the lockfile and available in the app | A new or unknown licence fails the check until reviewed |
| Clues and puzzles: All Rights Reserved | `LICENSE-CONTENT.md`; notice in `content/`; `provenance` and `review` on every clue (§4.1) | Missing provenance or review fails the content build |
| Word sources | `content/SOURCES.md`: name, version, address, licence text, what was taken | Every `sourceId` must exist there |
| Fonts, icons, images | `public/ASSETS.md`: author, origin, licence, changes made | Every file in `public/` must be listed |
