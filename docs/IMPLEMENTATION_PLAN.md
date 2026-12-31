# Implementation Plan: Crossword Game

Milestone 0 document. Status: **awaiting owner review**. Date: 2026-12-31.
Labels: [V] verified · [P] proposed · [A] assumption · [M] missing. Requirement IDs refer to [PRD.md](PRD.md); section numbers to [TECHNICAL_DESIGN.md](TECHNICAL_DESIGN.md) ("TD"). File lists are proposed and may be adjusted in each milestone's own plan.

---

## 1. How each milestone runs

Per Spec §16: read the docs → inspect the code → short plan with files and risks → implement the approved scope → run tests, typecheck and build → review the diff → report → **stop for approval**. Nothing is committed or pushed without the owner's approval.

### Gate for every milestone from M1 on

- `npm run check` passes: typecheck (both configurations), lint, unit tests, content validation, production build.
- Browser tests for the delivered screens pass in Chromium, and from M3 also in Firefox and WebKit.
- New game rules have tests that name the rule.
- The report states what ran, what did not, and known limitations.

## 2. Proposed changes to the Spec's roadmap

| Change [P] | Reason |
|---|---|
| Add a **content track** (§4) alongside M2–M5 | 50 levels and 90 dailies need a reviewed clue bank, and the engine cannot be benchmarked realistically without one |
| Save and resume a session in **M3**; M6 hardens it | Gameplay cannot be judged on a phone if every interruption loses the puzzle |
| Build the one-time reward transaction in **M4**, not M6 | XP and stars are unsafe without it |
| Run accessibility and phone-layout tests from **M3**; M7 is the final audit | Late fixes to the grid would mean rework |

Milestone order and scope are otherwise unchanged.

## 3. Dependencies

```
M0 → M1 ──→ M3 → M4 → M5 → M6 → M7
      └→ M2 ─┘    ▲    ▲
          └→ content track
```

M2 needs only the project setup from M1. M3 needs both.

## 4. Content track

| Step | With | Output | Done when |
|---|---|---|---|
| C1 | M2 | Bank format and validator, ≥ 400 entries across tiers | Validator passes; benchmark runs on this bank |
| C2 | M4 | Bank of ~800; 50 campaign puzzles | All validate; each marked reviewed by a person |
| C3 | M5 | Bank of ~1,200; 90 dailies; packs; ≥ 10 fallback puzzles per difficulty and size offered | As above; each pack offered meets the failure-rate target |

The build rejects unreviewed puzzles in the campaign, daily and fallback sets. Owner decisions OD-1, OD-2 and OD-3 shape this track.

## 5. Milestones

### M0: Discovery and architecture

Four documents, no source code. **Done when** the owner approves them, with or without changes.

### M1: Core foundation

**Needs:** approval of the stack, OD-1, OD-6.

| Files | Purpose |
|---|---|
| `package.json`, lockfile, `tsconfig*.json`, `vite.config.ts`, `eslint.config.js`, `playwright.config.ts`, `.gitignore`, `README.md` | Tooling with exact versions and module boundaries |
| `index.html`, `src/app/{main,App,routes,ErrorBoundary}.tsx` | Shell, hash routes, error screen |
| `src/ui/{tokens.css,Button,Dialog,Screen}` | Design tokens, light/dark themes, basic components |
| `src/features/{home,settings,not-found}/` | Home with entries for later modes, theme setting |
| `src/persistence/{db,migrations,settingsRepo,memoryStore}.ts` | Database, first migration, in-memory fallback |
| `.github/workflows/ci.yml` | Same checks on GitHub, if the owner wants CI |

**Tests:** settings survive reload; storage-blocked notice; migration from an empty database; theme; unknown route; layouts at 320, 768 and 1280 px; axe on each screen; a deliberate boundary violation makes lint fail.
**Acceptance:** the shell runs at all widths in both themes and the gate passes.

### M2: Puzzle engine

**Needs:** M1 setup, OD-2, OD-3, OD-13.

| Files | Purpose |
|---|---|
| `src/engine/{types,rng,grid,placement}.ts` | Model, seeded random, TD §5.1 rules |
| `src/engine/{generator,quality,difficulty}.ts` | Search, gates, index |
| `src/engine/{numbering,extract,validate,serialize}.ts` | Numbering, independent validation, JSON |
| `src/config/difficulty.ts`, `src/content/{schemas,bank}.ts` | Settings, decoding |
| `scripts/{validate-content,bench-generator}.ts`, `content/bank/` | Validation, benchmark, C1 |

**Tests**

- *Examples:* across and down crossings, conflicts, each edge of the grid, side-by-side words, end-to-end words, shared start cells, numbering against hand-made grids.
- *Invalid puzzles:* one fixture per validator rule, each rejected for the right reason.
- *Properties (fast-check):* every generated puzzle validates; serialize → parse is lossless; place → undo restores the grid; same seed → same puzzle.
- *Failure:* empty pool, single word, no shared letters, budget exhausted.
- *Backtracking:* a small pool where the greedy first choice fails and only backtracking succeeds.
- *Determinism:* stored seeds give identical results in Node, Chromium, Firefox and WebKit.

**Acceptance:** all pass; the benchmark is reported against NFR-04; failure rate ≤ 1% per difficulty, or the settings are revised with the owner.
**Main risk:** R2.

### M3: Gameplay

**Needs:** M1, M2, OD-7.

| Files | Purpose |
|---|---|
| `src/game/{session,reducer,navigation,hints,accuracy,completion,timer,score}.ts` | Rules as pure functions |
| `src/config/scoring.ts` | Values |
| `src/features/play/{PlayScreen,Grid,Cell,ClueList,ClueBar,Keyboard,HintMenu,PauseDialog,Hud}.tsx` | Interface |
| `src/features/play/{useSession,useInput,useTimer}.ts` | Browser event wiring |
| `src/persistence/sessionRepo.ts` | Autosave, resume, tab lock |

**Order:** the 13×13 phone layout comes first (R5), before other UI work.

**Tests:** a table-driven test for every row of PRD §5.4; every hint and penalty, including caps and disabled cases; accuracy timing; full-but-wrong grid; score examples; timer across pause and hidden tab; restart. In the browser: solve by keyboard only, solve by touch only, close and reopen mid-puzzle, axe, no duplicate letters on fast typing, input latency (NFR-03), no leaked listeners after 20 open/close cycles.
**Acceptance:** a fixture puzzle can be completed on desktop and an emulated phone, and resumed after a killed tab.

### M4: Campaign and progression

**Needs:** M3, C2, OD-9, OD-11, OD-12.

| Files | Purpose |
|---|---|
| `src/progression/{unlock,stars,rewards,achievements,stats}.ts`, `src/config/{rewards,achievements}.ts` | Rules |
| `src/persistence/{completeSession,progressRepo}.ts` | TD §7.3 transaction |
| `src/features/{campaign,completion,stats}/` | Screens |
| `content/campaign.json`, `content/puzzles/`, `scripts/build-content.ts` | 50 levels |

**Tests:** unlocking inside and across chapters; star limits exactly at and just past each threshold; best results on replay; each achievement at and just below its condition; completing the same session twice, concurrently, and after a failure injected at each step, always giving one reward; adding a sixth chapter through data alone.
**Acceptance:** play from level 1 to 2 and across a chapter boundary with correct stars, XP and achievements after reload.

### M5: Daily challenge and free play

**Needs:** M4, C3, OD-5, OD-8.

| Files | Purpose |
|---|---|
| `src/progression/{daily,streak}.ts`, `src/content/{schedule,serverTime}.ts` | Identity, streaks, trusted date |
| `src/workers/{generator.worker,generatorClient}.ts` | Background generation, watchdog, fallback |
| `src/features/{daily,freeplay}/`, `content/{daily,fallback}/` | Screens and content |

**Tests:** the same puzzle for one instant in time zones from UTC−12 to UTC+14; date, month, year and leap-day boundaries; schedule end and rotation; wrong device clock; grace period; streak gaps; free-play XP cap; no campaign effect; worker crash, timeout and failure all opening a fallback; UI responsive while generating.
**Acceptance:** all three modes are playable, and every forced generation failure still leads to a playable puzzle.

### M6: Persistence and PWA

**Needs:** M5, OD-4, OD-10.

| Files | Purpose |
|---|---|
| `vite.config.ts`, `public/icons/`, `src/app/{registerServiceWorker,UpdatePrompt,OfflineNotice}` | Manifest, caching, updates |
| `src/persistence/{recovery,quota,persist}.ts` | Quarantine, quota, storage request |
| `src/persistence/backup.ts` | Only if OD-10 is approved |

**Tests:** offline cold start after one online visit; full offline completion; missing daily offline; an update waiting during play and applied on request; an old tab with a newer database; corrupt record; quota error; two tabs; migrations from every earlier fixture.
**Acceptance:** the last success criterion of PRD §10 is demonstrated on a production build.

### M7: Quality assurance

Full suite in all three engines; real iPhone and Android checks by the owner; manual screen-reader pass; Lighthouse; generation and bundle benchmarks; dependency audit; production build.
**Acceptance:** every NFR has a recorded measurement or a waiver from the owner, with no known defect that loses progress or blocks play.

## 6. Testing strategy

| Layer | Tool | Covers |
|---|---|---|
| Pure rules | Vitest, fast-check | Engine, game, progression. Target ≥ 95% branch coverage in these modules [P] |
| Storage | Vitest + fake-indexeddb | Transactions, migrations, recovery. Key cases repeated in a real browser |
| Components | Testing Library | Focus, labels, states not worth a browser test |
| Browser | Playwright + axe | Journeys in PRD §3, offline, touch, layout |
| Content | `validate-content` | Every shipped puzzle and bank entry |
| Performance | Benchmark scripts | NFR-01 to NFR-04 |

Time and randomness are injected, so no test depends on the real date or on waiting.

**Environment limits [V]:** Chromium is preinstalled; Firefox and WebKit must be installed in each new container (a check of both succeeded). WebKit on Linux and emulated phones do **not** replace Safari on a real iPhone. No result will be claimed for a browser it has not run in.

## 7. What is needed to start M1

1. Approval of these documents, or requested changes.
2. OD-1: language.
3. OD-6: local-only first release.

OD-2 (clue authorship) is not needed until M2, but it has the longest lead time.
