# Implementation Plan: Crossword Game

Milestone 0 document, revision 2. Status: **approved by the owner on 2026-12-31**.
Labels: [V] verified · [P] proposed · [A] assumption · [M] missing. **Confirmed** marks an owner decision (PRD §9.1). Requirement IDs refer to [PRD.md](PRD.md); section numbers to [TECHNICAL_DESIGN.md](TECHNICAL_DESIGN.md) ("TD"). File lists are proposed and may be adjusted in each milestone's own plan.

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
| Split **M3** into prototypes (M3a) and gameplay (M3b), with an owner review between them | The touch-input decision depends on tested prototypes (requested in the owner's review) |
| Add progress export and import to **M6** (**Confirmed**) | Requested in the owner's review; it depends on all progress types from M3–M5 |
| Add a **public release gate** after M7 (§8) | Licensing decisions must be settled before release, not before each milestone |

Milestone order and scope are otherwise unchanged. The changes not marked Confirmed are proposals.

## 3. Dependencies

```
M0 → M1 → M2 → M3a → [owner review] → M3b → M4 → M5 → M6 → M7 → release gate
           │                                 ▲    ▲
           └── C1 ───────────────────────── C2 ─ C3      content track
```

- **M3a** needs only the shell from M1 and a fixture puzzle that passes the M2 validator.
- **M4** needs C2, and **M5** needs C3 and the M2 benchmarks, which decide what free play offers.
- **M6 import/export** needs the sessions of M3, the reward ledger and transaction of M4, and the daily records of M5. To avoid later rework, `updatedAt`, `dataRev`, the installation ID and the completion `context` are part of the database from the milestone that first writes them.

## 4. Content track

| Step | With | Output | Done when |
|---|---|---|---|
| C1 | M2 | Bank format and validator, ≥ 400 **reviewed** entries (each with at least one approved clue) across tiers, lengths and at least 3 topics; `content/SOURCES.md` | Validator passes, including review status and provenance of every clue; benchmarks run on this bank |
| C2 | M4 | Bank of ~800; 50 campaign puzzles | All validate; each marked reviewed by a person |
| C3 | M5 | Bank of ~1,200; 90 dailies; packs; ≥ 10 fallback puzzles per difficulty and size offered | As above; every combination offered passes the benchmark at this bank version |

The build rejects unreviewed puzzles in the campaign, daily and fallback sets. How clues are drafted, reviewed and released: [CONTENT_WORKFLOW.md](CONTENT_WORKFLOW.md). OD-2, OD-3 and LD-1 to LD-4 are decided. Pushing puzzle content to the public repository publishes it, so the gate in that document applies first.

## 5. Milestones

### M0: Discovery and architecture

Four documents, no source code. **Approved** by the owner on 2026-12-31.

### M1: Core foundation

**Needs:** final approval of M0. The stack, language and no-account decisions are Confirmed.

| Files | Purpose |
|---|---|
| `package.json`, lockfile, `.npmrc`, `tsconfig*.json`, `vite.config.ts`, `eslint.config.js`, `playwright.config.ts`, `.gitignore`, `README.md` | Tooling with exact versions |
| `tools/{eslint-pure-module.js,csp.ts}` | Module boundaries (TD §3), Content Security Policy (TD §10) |
| `index.html`, `public/{theme-init,startup-fallback}.js` | Theme before first paint; message if the game cannot start |
| `src/app/{main,App,routes,ErrorBoundary,StorageNotice}.tsx`, `src/app/{theme,versionChannel}.ts` | Shell, hash routes, crash screen, notices, theme, outdated-tab detection |
| `src/ui/{tokens.css,Button,Screen}` | Design tokens, light/dark themes, basic components |
| `src/features/{home,settings,not-found}/`, `src/config/settings.ts` | Home with entries for later modes, theme setting |
| `src/persistence/{db,migrations,errors,settingsRepo,memoryStore,storage}.ts` | Database, first migration, time limits, error types, in-memory fallback |
| `.github/workflows/ci.yml` | Typecheck, lint, unit tests and build for pull requests and `main` |

**Tests:** settings survive reload; every storage failure in TD §7.4 marked M1, including a genuinely stuck database; the saved theme survives all of them without a flash; outdated tabs; crash screen and ways out; failure to start; migration from an empty database; unknown route; layouts at 320, 768 and 1280 px, and 200% text at 320 px; axe on each screen; every forbidden pattern of TD §3 is rejected and harmless look-alikes are not; the production policy.
**Acceptance:** the shell runs at all widths in both themes and the gate passes.

**As built** (merged by the owner on 2026-12-31):

- `Dialog` is moved to M3, where it is first used.
- The CI workflow had its first real run on pull request 1 and passed there and on `main` (2026-12-31). Browser tests are not part of it yet; adding them as a second job is proposed for M3 [P].
- Content validation joins `npm run check` in M2, when content exists.
- The database has only the `settings` store. Later milestones add theirs as migrations.
- `playwright-core` is pinned through `overrides`, because the axe package otherwise installs a second, newer copy.
- An outdated tab is detected when the database is upgraded or a newer build opens in another tab. Checking the server for a newer version comes with the update prompt in M6, so detection of outdated deployments is incomplete until then.
- A theme change does not reach other open tabs at once. They show it after a reload. No milestone is assigned yet [P].
- The static boundary check does not track date values through variables (TD §3).

### M2: Puzzle engine

**Needs:** M1 setup, OD-13. Without C1 the engine can be built and tested on fixtures, but **not** benchmarked for acceptance.

| Files | Purpose |
|---|---|
| `src/engine/{types,rng,grid,placement}.ts` | Model, seeded random, TD §5.1 rules |
| `src/engine/{preflight,generator,ranking,metrics,difficulty}.ts` | TD §5.2–5.6: pool checks, search, placement score, layout metrics, index |
| `src/engine/{numbering,extract,validate,serialize}.ts` | Numbering, independent validation, JSON |
| `src/config/{difficulty,generator}.ts`, `src/content/{schemas,bank}.ts` | Weights, gates, budgets, bands; decoding |
| `scripts/{validate-content,bench-generator}.ts`, `content/bank/`, `content/SOURCES.md`, `docs/benchmarks/` | Validation, benchmark sets B1–B8 and recorded results, C1 |

**Tests**

- *Examples:* across and down crossings, conflicts, each edge of the grid, side-by-side words, end-to-end words, shared start cells, numbering against hand-made grids.
- *Invalid puzzles:* one fixture per validator rule, each rejected for the right reason.
- *Properties (fast-check):* every generated puzzle validates; serialize → parse is lossless; place → undo restores the grid; same seed → same puzzle.
- *Failure:* empty pool, single word, no shared letters, budget exhausted.
- *Backtracking:* a small pool where the greedy first choice fails and only backtracking succeeds.
- *Metrics:* each formula against hand-calculated grids, including the worked example in TD §5.3 (CR 421, FR 760, GC 960, AB 1000); values exactly at and just below every gate; the extremes 0 and 1000; every tie-break level.
- *Difficult pools:* each preflight reason; `family` rule; relaxed result only in free play and always marked; validity never relaxed.
- *Determinism:* stored seeds give identical results in Node, Chromium, Firefox and WebKit.

**Benchmarks (TD §5.11).** Run B1–B8 on the C1 bank with 1,000 seeds per combination, split over the CPU cores. Record the results, versions and machine in `docs/benchmarks/`.

**Acceptance:** all tests pass; results are recorded for every set, **good or bad**; each combination is marked *offered* only if its failure rate is ≤ 1% with at most 4 failures in 1,000, its relaxed rate is ≤ 10%, and it meets NFR-04. The three default combinations (Easy/Small, Medium/Medium, Hard/Large) must qualify. If one does not, revised settings are proposed to the owner; the target is not quietly changed.
**Main risk:** R2.

### M3: Gameplay

**Needs:** M1, M2.

#### M3a: Touch-input and layout prototypes

Throwaway-quality screens around one validated 13×13 fixture. No scoring, hints or saving.

| Files | Purpose |
|---|---|
| `src/game/{navigation,typing}.ts` | Real rules of PRD §5.4, shared by both prototypes |
| `src/features/play/input/{InputAdapter,InGameKeyboard,NativeInput}.ts(x)` | The adapter interface and the two candidates |
| `src/features/play/input-lab/` | Test screen; deleted after the decision |

| Test | Automated here | Real device or person needed |
|---|---|---|
| 320 px and 375 px wide viewports (at 320×568 and 375×667 [P]): cell ≥ 24 px, no sideways scrolling, active cell and clue visible while typing | Layout for both; the system keyboard is **not** shown by browser emulation | Native candidate with the keyboard open |
| Desktop physical keyboard: every key in PRD §5.4, modifiers, fast typing | Chromium, Firefox, WebKit | – |
| Touch: tap, repeated tap, tap during typing, rotation | Emulated touch | Feel and accuracy |
| Focus: after typing, clue change, dialogs, app switch | Yes | App switch with system keyboard |
| Screen reader and accessibility | axe; roles, names and focus order | VoiceOver on iOS, TalkBack on Android |
| Browser keyboard: autocorrect, suggestions, capitals, composition, swipe typing, page shift, resizing | Synthetic events only | Required, iOS Safari and Android Chrome |

**Pass/fail for each candidate [P]:** 200 letters typed fast with no lost, doubled or misplaced letter; no unexpected focus loss; the active cell always visible; the puzzle completable by keyboard alone and with each screen reader; no serious axe finding.

**Output:** a results table in ADR-011 giving, for each cell, *passed*, *failed* or *not tested*, plus screenshots and a recommendation. Native-keyboard and screen-reader results cannot come from this environment. Which devices are available, and who runs those checks, is still missing [M] (T4). If they cannot be run, the ADR stays provisional and says so.

**Stop: the owner reviews the results and decides OD-14.** M3b does not start before that.

#### M3b: Gameplay

**Needs:** OD-7, OD-14.

| Files | Purpose |
|---|---|
| `src/game/{session,reducer,hints,accuracy,completion,timer,score}.ts` | Rules as pure functions |
| `src/config/scoring.ts` | Values |
| `src/features/play/{PlayScreen,Grid,Cell,ClueList,ClueBar,HintMenu,PauseDialog,Hud}.tsx` | Interface, with the chosen input adapter |
| `src/features/play/{useSession,useTimer}.ts` | Browser event wiring |
| `src/persistence/sessionRepo.ts` | Autosave, resume, tab lock, `dataRev` |

**Tests:** a table-driven test for every row of PRD §5.4; every hint and penalty, including caps and disabled cases; accuracy timing; full-but-wrong grid; score examples; timer across pause and hidden tab; restart. In the browser: solve by keyboard only, solve by touch only, close and reopen mid-puzzle, axe, input latency (NFR-03), no leaked listeners after 20 open/close cycles.
**Acceptance:** a fixture puzzle can be completed on desktop and an emulated phone, and resumed after a killed tab. The rejected adapter and the lab screen are gone.

### M4: Campaign and progression

**Needs:** M3, C2, OD-9, OD-11, OD-12, LD-5, LD-6 (for the assets used).

| Files | Purpose |
|---|---|
| `src/progression/{unlock,stars,rewards,achievements,stats}.ts`, `src/config/{rewards,achievements}.ts` | Rules |
| `src/persistence/{completeSession,progressRepo}.ts` | TD §7.3 transaction |
| `src/features/{campaign,completion,stats}/` | Screens |
| `content/campaign.json`, `content/puzzles/`, `scripts/build-content.ts` | 50 levels |

**Tests:** unlocking inside and across chapters; star limits exactly at and just past each threshold; best results on replay; each achievement at and just below its condition; completing the same session twice, concurrently, and after a failure injected at each step, always giving one reward; adding a sixth chapter through data alone.
**Acceptance:** play from level 1 to 2 and across a chapter boundary with correct stars, XP and achievements after reload.

### M5: Daily challenge and free play

**Needs:** M4, C3, OD-8. The UTC boundary is Confirmed.

| Files | Purpose |
|---|---|
| `tools/csp.ts` | Add `connect-src` and `worker-src` (TD §10) |
| `src/progression/{daily,streak}.ts`, `src/content/{schedule,serverTime}.ts` | TD §8: identity, next reset, streaks, corrected time |
| `src/features/daily/ResetCountdown.tsx` | Countdown and local reset time |
| `scripts/validate-content.ts` (extended) | Published dates never change their puzzle |
| `src/workers/{generator.worker,generatorClient}.ts` | Background generation, watchdog, fallback |
| `src/features/{daily,freeplay}/`, `content/{daily,fallback}/` | Screens and content |

**Tests:** the full time-zone table in TD §8, including reset text before and after the 2027 clock changes, rollover while open, and separate browser contexts with different zones, locales and clocks showing the same puzzle; a schedule edit that changes a published date fails the content check; schedule end and rotation; expired offset; grace period; streak gaps; free-play XP cap; no campaign effect; worker crash, timeout and failure all opening a fallback; UI responsive while generating.
**Acceptance:** all three modes are playable; every forced generation failure still leads to a playable puzzle, disclosed as ready-made; free play offers only benchmarked combinations; benchmarks are repeated on the C3 bank.

### M6: Persistence, progress transfer and PWA

**Needs:** M5, OD-4. Export and import are Confirmed.

| Files | Purpose |
|---|---|
| `vite.config.ts`, `tools/csp.ts`, `public/icons/`, `src/app/{registerServiceWorker,UpdatePrompt,OfflineNotice}` | Manifest, caching, update check, `manifest-src` (TD §10) |
| `src/persistence/{recovery,quota,persist}.ts` | Quarantine, quota, storage request |
| `src/progression/mergeProgress.ts` | Merge rules of TD §7.6, pure |
| `src/persistence/transfer/{schema,exportProgress,validateImport,applyImport,backups}.ts` | File format, checks, single-transaction apply, backup and undo |
| `src/features/settings/ProgressTransfer.tsx` | Export, import, preview, confirm, undo, reminder |
| `tests/fixtures/progress/` | One saved export for every released version, kept for good |

**Order:** hardening and migrations → export → validation → merge → backup and apply → interface → PWA.

**Tests: progress transfer**

- *Round trip:* export → import into an empty database gives identical progress, for generated random progress (fast-check) and for fixtures.
- *Merge properties:* importing twice equals importing once; the order of two files does not matter, apart from this device's settings and profile and the time of newly earned achievements; XP is never counted twice; **total XP after a merge is never lower than on either side**, including when both sides hold the same reward with different XP; no star, best result or achievement is ever lost.
- *Bad files:* not JSON, other JSON, empty, cut off, missing section, wrong count, wrong checksum, duplicate key, impossible value, wrong letter count, too large, newer version, clue-like text containing HTML. Each gives its own message and leaves the database **unchanged byte for byte**.
- *Older versions:* every fixture imports.
- *Failure injection:* an error at every step and at every write in the apply transaction, plus full storage during backup and during apply. The result is always completely old or completely new.
- *Killed browser* during backup and during apply, then restart, in a real browser.
- *Concurrency:* another tab saves during the import; two imports at once.
- *Recovery:* verification failure restores the backup; undo works, and undoing the undo works.

**Tests: PWA and storage:** offline cold start after one online visit; full offline completion; missing daily offline; an update waiting during play and applied on request; an old tab with a newer database; corrupt record; quota error; two tabs; migrations from every earlier fixture.

**Acceptance:** both player criteria in PRD §10 (offline and transfer) are demonstrated on a production build. Transfer runs in all three engines. Offline runs in Chromium, and in Firefox and WebKit as far as the test tool supports service workers there, which is unverified; gaps are reported. Saving the file on a real iPhone is checked, or reported as not tested.

### M7: Quality assurance

Full suite in all three engines; real iPhone and Android checks by the owner; manual screen-reader pass; Lighthouse; generation and bundle benchmarks; dependency audit; generated third-party notices shown in the app; asset and source records complete; production build.
**Acceptance:** every NFR has a recorded measurement or a waiver from the owner, with no known defect that loses progress or blocks play.

## 6. Testing strategy

| Layer | Tool | Covers |
|---|---|---|
| Pure rules | Vitest, fast-check | Engine, game, progression. Target ≥ 95% branch coverage in these modules [P] |
| Storage | Vitest + fake-indexeddb | Transactions, migrations, recovery, import and export. Key cases repeated in a real browser |
| Components | Testing Library | Focus, labels, states not worth a browser test |
| Browser | Playwright + axe | Journeys in PRD §3, offline, touch, layout |
| Content | `validate-content` | Every shipped puzzle and bank entry |
| Performance and generation quality | Benchmark scripts | NFR-01 to NFR-04, NFR-11 |

Time and randomness are injected, so no test depends on the real date or on waiting.

**Environment limits [V]:** Chromium is preinstalled; Firefox and WebKit must be installed in each new container (a check of both succeeded). WebKit on Linux and emulated phones do **not** replace Safari on a real iPhone. No result will be claimed for a browser it has not run in.

## 7. What is needed next

**To start M2:** the owner's go-ahead. **For its content part:** OD-13 (content track) and approved clues. The engine can be built on fixtures before these are settled.

## 8. Public release gate

After M7, and separate from it. The first public release happens only when:

1. every M7 criterion is met or waived by the owner;
2. LD-1 to LD-6 are resolved, with matching licence and notice files in place;
3. every shipped puzzle, clue, font, icon and image has a complete provenance record;
4. the campaign, dailies and fallback pool are marked reviewed by a person;
5. the owner approves the release.
