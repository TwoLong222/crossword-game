# Architecture Decisions: Crossword Game

Milestone 0 document. Date: 2026-12-31. All decisions have status **Proposed** until the owner approves them.
Labels: [V] verified · [P] proposed · [A] assumption · [M] missing.

| # | Decision | Hard to reverse? |
|---|---|---|
| 001 | Static web app, local-only, no backend | Moderate |
| 002 | React, TypeScript, Vite | High |
| 003 | TypeScript 6.0, not 7 | Easy |
| 004 | Pure rule modules with enforced boundaries | High |
| 005 | IndexedDB through `idb` | High |
| 006 | Reward ledger with unique keys | High |
| 007 | Free-form grids | High |
| 008 | Deterministic generation limited by work, not time | Moderate |
| 009 | Curated puzzles built ahead with the same engine | Moderate |
| 010 | Daily identity from UTC date and a published schedule | High once live |
| 011 | In-game keyboard, no hidden text field | Moderate |
| 012 | Hash routing | Moderate |
| 013 | Workbox through `vite-plugin-pwa`, player-approved updates | Easy |
| 014 | Small dependency set | Easy |

---

## ADR-001: Static web app, local-only, no backend

**Context.** The Spec asks for offline play and advises against unnecessary authentication. Nothing in the first release needs a server.
**Decision.** Ship static files. Store progress in the browser.
**Alternatives.** *Hosted database with accounts:* progress on several devices, but adds sign-in, privacy duties, cost and sync conflicts before the game is proven. *Anonymous cloud backup:* similar cost, weaker benefit.
**Trade-offs.** Progress stays on one browser and can be lost if browser data is cleared or evicted. No trustworthy leaderboards. The data model is designed to merge later (TD §7.5).

## ADR-002: React, TypeScript, Vite

**Context.** About eight screens, one demanding interactive component, strong accessibility and testing needs.
**Decision.** React 19 with Vite 8.
**Alternatives.**

- *Preact:* much smaller. A minimal page measured 5.8 KB against 73 KB for the React skeleton, though the latter also includes routing, database and decoding libraries [V]. It would need compatibility checks with React-oriented libraries.
- *Svelte:* small and pleasant, with a smaller testing and accessibility ecosystem.
- *Next.js or similar:* its server features have no use here.
- *Game engine or canvas:* would mean rebuilding text, focus and screen-reader support by hand.

**Trade-offs.** Up to about 65 KB more on first load, by the measurements above, cached afterwards. Game rules live outside React (ADR-004), so changing the UI library later would affect only the UI.

## ADR-003: TypeScript 6.0, not 7

**Context.** The newest TypeScript is 7.1.2, but `typescript-eslint` 8.79.0 requires `<6.1.0`, and npm refuses to install them together [V].
**Decision.** Pin 6.0.3. Upgrade when the linter supports 7.
**Alternatives.** *TypeScript 7 with Biome:* faster, but it would replace the established type-aware lint rules. *Forcing the install:* unsupported.
**Trade-offs.** Slower type checks, which is negligible at this size.

## ADR-004: Pure rule modules with enforced boundaries

**Context.** The Spec requires engine and progression logic independent of the UI, with every important rule tested.
**Decision.** `engine`, `game` and `progression` are plain functions that receive time and randomness as arguments. A DOM-free TypeScript configuration and lint rules enforce this.
**Alternatives.** *Convention only:* erodes over time. *Separate packages in a monorepo:* stronger, but more tooling than one app needs. *A state library:* unnecessary when one reducer covers a session.
**Trade-offs.** Some wiring code between React and the rules.

## ADR-005: IndexedDB through `idb`

**Context.** Requirements were listed first (TD §7.1): frequent non-blocking saves, atomic multi-record updates, queries.
**Decision.** IndexedDB with the small `idb` wrapper.
**Alternatives.** *localStorage:* synchronous, with no transactions, so a crash could grant stars without XP. *Dexie:* convenient but larger than needed. *SQLite in the browser:* a large download for small data.
**Trade-offs.** More setup, explicit migrations, and care with transaction lifetimes.

## ADR-006: Reward ledger with unique keys

**Context.** Rewards must be granted exactly once despite replays, double clicks, crashes and several tabs.
**Decision.** Each reward is a record with a unique key such as `level:c01-l03`, written in the same transaction as the completion. Total XP is the sum.
**Alternatives.** *An XP counter plus "already rewarded" flags:* the two can disagree, and copies from two devices cannot be merged safely.
**Trade-offs.** Totals are computed rather than read. At a few thousand records this is trivial.

## ADR-007: Free-form grids

**Context.** The Spec's algorithm (seed word, then intersections) and its rule against unintended adjacent words both describe interlocking free-form grids.
**Decision.** Adopt that style explicitly, with minimum crossing ratios to keep grids from becoming sparse.
**Alternatives.** *Dense symmetrical newspaper grids:* nearly every letter is crossed, which needs a far larger word list, usually with obscure filler, and a different algorithm. It conflicts with "common vocabulary" on Easy.
**Trade-offs.** Expert solvers may find crossings less helpful. Some letters depend on a single clue, so clue quality matters more.

## ADR-008: Deterministic generation limited by work, not time

**Context.** Generated puzzles must be reproducible for debugging, testing and stable IDs, and must never hang.
**Decision.** Seeded random numbers, integer scoring and a node budget inside the engine. A 5 s watchdog outside it, followed by a prebuilt puzzle.
**Alternatives.** *Time limit inside the engine:* simpler, but the same seed would give different puzzles on different devices. *Generating on a server:* breaks offline play.
**Trade-offs.** Slow devices take longer for the same work. The watchdog covers the extreme case.

## ADR-009: Curated puzzles built ahead with the same engine

**Context.** Campaign and daily puzzles must be reviewed and stable.
**Decision.** Scripts generate candidates, a person reviews them, and the resulting JSON is committed. The build validates every file.
**Alternatives.** *Generating from fixed seeds at run time:* less data, but any engine change would alter published puzzles, and nobody would have reviewed them. *Hand-made grids:* highest quality, slowest, and still possible, since the format does not care about the origin.
**Trade-offs.** Review takes human time, and content adds to the download.

## ADR-010: Daily identity from UTC date and a published schedule

**Context.** The same day must give the same puzzle on every device, and the Spec forbids blind trust in the local clock.
**Decision.** Identity is the UTC date looked up in an append-only schedule. The clock is corrected from server response headers when online.
**Alternatives.** *Each player's local date:* a new puzzle at local midnight feels natural, but two players can have different "today" puzzles, and travelling changes the day. *One fixed regional time zone:* suits a regional audience, but adds daylight-saving cases. *A hash of the date over the puzzle list:* changes past results whenever the list grows.
**Trade-offs.** The new puzzle appears at different local times, for example 07:00 in UTC+7 and 19:00 the previous evening in UTC−5. The boundary is easy to change before launch and hard to change after.

## ADR-011: In-game keyboard, no hidden text field

**Context.** The Spec allows a native or an on-screen keyboard and lists focus loss and duplicate characters as problems to avoid.
**Decision.** Touch devices use a keyboard drawn by the game. Hardware keys are read from the focused grid.
**Alternatives.** *Hidden text field with the system keyboard:* familiar layout and voice input, but it covers much of the screen, shifts the page, and brings autocorrect and text composition.
**Trade-offs.** We must build and make accessible a keyboard. Players lose their system layout and swipe typing. To be confirmed on real phones.

## ADR-012: Hash routing

**Context.** Hosting is undecided (OD-4), and some static hosts cannot redirect unknown paths to the app.
**Decision.** URLs such as `/#/play/c01-l03`.
**Alternatives.** *Normal paths:* cleaner, but they need host-specific rules and a known base path.
**Trade-offs.** Less attractive URLs and no per-page search indexing, which a game does not need.

## ADR-013: Workbox through `vite-plugin-pwa`, player-approved updates

**Context.** Hand-written service workers are easy to get wrong, and a bad one can leave players on a broken version.
**Decision.** Use the plugin, in the mode that waits for approval before updating.
**Alternatives.** *Hand-written worker:* no dependency, more risk. *Automatic updates:* could reload during a puzzle.
**Trade-offs.** Version 2.0.0 brings 4 moderate advisories in `glob`/`minimatch` [V]. They run only at build time on our own files and do not ship to players. The suggested fix is a downgrade to 1.1.0. Recheck in M6.

## ADR-014: Small dependency set

**Context.** The Spec asks to avoid unnecessary dependencies.
**Decision.** Add a library only when it removes real risk or substantial code. Valibot is included because every loaded file and stored record must be checked and typed.
**Alternatives.** *Hand-written decoders:* no dependency, but repetitive and easy to let drift from the types. *Tailwind, component kits, state libraries, date libraries:* no need identified.
**Trade-offs.** A little more of our own code for styling and components.

---

## Open questions

Product decisions OD-1 to OD-13 are in [PRD.md](PRD.md) §9. Technical questions still open:

| # | Question | Resolved by |
|---|---|---|
| T1 | Do the crossing and size targets hold with the real clue bank? | M2 benchmark |
| T2 | Smallest pack that still generates reliably? | M2, M5 benchmark |
| T3 | Does 13×13 fit comfortably on small phones with the browser bar visible? | M3 prototype |
| T4 | Which real devices can the owner test on, iPhone in particular? | Owner, before M7 |
| T5 | Does Safari keep the data of an installed app in practice? | Real-device check in M6–M7 |
| T6 | Is GitHub Actions enabled for the repository? | Owner, M1 |
