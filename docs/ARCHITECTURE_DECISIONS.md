# Architecture Decisions: Crossword Game

Milestone 0 document, revision 2. Date: 2026-12-31. **Confirmed**: decided by the owner in the Milestone 0 review; reopened only for a concrete technical blocker. **Proposed**: accepted as the working baseline when the owner approved Milestone 0; can still change before the milestone that builds it. **Provisional**: deliberately left open until evidence exists.
Labels: [V] verified · [P] proposed · [A] assumption · [M] missing.

| # | Decision | Status | Hard to reverse? |
|---|---|---|---|
| 001 | Static web app, local-only, no backend | Confirmed | Moderate |
| 002 | React 19, TypeScript, Vite 8 | Confirmed | High |
| 003 | TypeScript 6.0, not 7 | Confirmed | Easy |
| 004 | Pure rule modules with enforced boundaries | Confirmed | High |
| 005 | IndexedDB through `idb` | Confirmed | High |
| 006 | Reward ledger with unique keys | Proposed | High |
| 007 | Free-form grids | Proposed | High |
| 008 | Deterministic generation limited by work, not time | Determinism Confirmed; limits Proposed | Moderate |
| 009 | Curated puzzles built ahead with the same engine | Curation and review Confirmed; method Proposed | Moderate |
| 010 | Daily identity from UTC date and a published schedule | UTC Confirmed; schedule Proposed | High once live |
| 011 | Touch input: in-game keyboard preferred | **Provisional until the M3a review** | Easy until M3b, then moderate |
| 012 | Hash routing | Proposed | Moderate |
| 013 | Workbox through `vite-plugin-pwa`, player-approved updates | PWA Confirmed; tooling Proposed | Easy |
| 014 | Small dependency set | Proposed | Easy |
| 015 | Progress transfer by whole-file, single-transaction import | Feature Confirmed; design Proposed | High once files exist |
| 016 | Gates plus integer weighted scores for generated grids | Proposed | Moderate |
| 017 | Separate licensing and provenance per kind of asset | Confirmed: code MIT, content All Rights Reserved | High for provenance |
| 018 | Theme decided without the database | Confirmed in the M1 review | Easy |

---

## ADR-001: Static web app, local-only, no backend

**Context.** The Spec asks for offline play and advises against unnecessary authentication. Nothing in the first release needs a server.
**Decision.** Ship static files. Store progress in the browser.
**Alternatives.** *Hosted database with accounts:* progress on several devices, but adds sign-in, privacy duties, cost and sync conflicts before the game is proven. *Anonymous cloud backup:* similar cost, weaker benefit.
**Trade-offs.** Progress stays in one browser and can be lost if browser data is cleared or evicted. ADR-015 reduces this by letting the player keep a file. No trustworthy leaderboards.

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
**Decision.** `engine`, `game` and `progression` are plain functions that receive time and randomness as arguments. A DOM-free TypeScript configuration and a syntax-tree lint rule enforce this (TD §3). The rule lists what is *allowed* and cannot be switched off by a comment.
**Alternatives.** *Convention only:* erodes over time. *Separate packages in a monorepo:* stronger, but more tooling than one app needs. *A list of forbidden names:* the first version did this, and the M1 review found several ways around it. *A state library:* unnecessary when one reducer covers a session.
**Trade-offs.** Some wiring code between React and the rules, and one small lint rule to maintain. A new harmless global must be added to the list by hand.

## ADR-005: IndexedDB through `idb`

**Context.** Requirements were listed first (TD §7.1): frequent non-blocking saves, atomic multi-record updates, queries.
**Decision.** IndexedDB with the small `idb` wrapper.
**Alternatives.** *localStorage:* synchronous, with no transactions, so a crash could grant stars without XP. *Dexie:* convenient but larger than needed. *SQLite in the browser:* a large download for small data.
**Trade-offs.** More setup, explicit migrations, and care with transaction lifetimes.

## ADR-006: Reward ledger with unique keys

**Context.** Rewards must be granted exactly once despite replays, double clicks, crashes and several tabs.
**Decision.** Each reward is a record with a unique key such as `level:c01-l03`, written in the same transaction as the completion. Total XP is the sum.
**Alternatives.** *An XP counter plus "already rewarded" flags:* the two can disagree, and copies from two devices cannot be merged safely.
**Consequence.** The same property makes importing progress safe (ADR-015).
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
**Trade-offs.** The new puzzle appears at different local times, for example 07:00 in UTC+7 and 19:00 the previous evening in UTC−5. The app shows the reset in the player's own time zone to soften this. The owner has confirmed UTC.

## ADR-011: Touch input, in-game keyboard preferred (provisional)

**Status.** **Not decided.** Preferred initial design only. Final decision by the owner after the M3a prototype review (OD-14).
**Context.** The Spec allows a native or an on-screen keyboard and lists focus loss and duplicate characters as problems to avoid. The arguments below are expectations, not test results.

| | 1. In-game keyboard | 2. Native text input |
|---|---|---|
| Expected strengths | Fixed, known height; no autocorrect or composition; same behaviour in all browsers | Familiar layout, voice and swipe input, system accessibility features |
| Expected weaknesses | Must be built and made accessible; no swipe or voice input | Covers much of the screen, may shift the page, differs between systems and keyboards |

**Decision for now.** Build both behind one input-adapter interface (TD §6), so that game rules, tests and saved data do not depend on the outcome. Desktop typing is the same either way.
**How it will be decided.** Tests and pass criteria are in the implementation plan, M3a. If neither passes everything, the owner sees the failures and chooses; offering both as a setting is a possible outcome.
**Trade-offs.** Some prototype work is thrown away.

| Result | In-game keyboard | Native input |
|---|---|---|
| 320 px viewport | Not tested | Not tested |
| 375 px viewport | Not tested | Not tested |
| Desktop physical keyboard | Not tested | Not tested |
| Mobile touch input | Not tested | Not tested |
| Focus management | Not tested | Not tested |
| Accessibility and screen readers | Not tested | Not tested |
| Browser keyboard behaviour | Not tested | Not tested |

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

## ADR-015: Progress transfer by whole-file, single-transaction import

**Context.** Without accounts, a file is the only way to move progress or protect it from browser data loss. A faulty import could destroy the very thing it is meant to protect.
**Decision.** A versioned JSON file with a checksum. Validate everything first, back up and verify, compute the result in memory, then write it in one transaction (TD §7.6). Any invalid record rejects the whole file. Merge is the default.
**Alternatives.** *Importing the valid parts of a damaged file:* saves more in rare cases, but leaves the player with progress nobody can describe. *Writing store by store with a repair log:* more code and more ways to fail than using the database's own transactions. *Copying the raw database:* ties the file to internal details. *Encrypting or signing:* the key would be in the public app, so it would only look secure.
If both sides hold the same reward with different XP, the higher one is kept, so a merge can never cost the player XP.
**Trade-offs.** One damaged record makes a file unusable; checking each export before offering it lowers that risk. Storage needs room for up to three backups. Every released file version must stay importable.

## ADR-016: Gates plus integer weighted scores for generated grids

**Context.** "Good grid" must be measurable, tunable and identical on every device.
**Decision.** Three separate steps (TD §5.3–5.5): a placement score guides the search; hard minimum gates decide acceptance, and a weighted layout score ranks what passed; a difficulty index checks the label. All in integers, with complete tie-breaks.
**Alternatives.** *One combined score:* simpler, but a very compact grid could hide poor crossings, and the wrong label could be bought with good looks. *Decimal numbers:* natural, but rounding and summing order can change a comparison and so the puzzle. *A learned model:* no data to learn from.
**Trade-offs.** More settings to calibrate. All starting weights are judgement, not measurement, until the M2 benchmarks.

## ADR-017: Separate licensing and provenance per kind of asset

**Context.** Code, puzzles, word sources, fonts and images have different owners, rules and risks. Provenance is easy to record at creation and nearly impossible to reconstruct later.
**Decision.** Record provenance per item from the first one and check it automatically (TD §13). For clues the item is the individual clue, not the answer (TD §4.1). Keep licence choices separate per subject. The owner chooses every licence. **Chosen on 2026-12-31: MIT for source code, All Rights Reserved for puzzles and clues, in one public repository.** Fonts, images and the logo are still open.
**Alternatives.** *One licence for the whole repository:* simple, but would also license the puzzles, perhaps unintentionally. *Deciding at release:* leaves no records to rely on.
**Trade-offs.** A little extra work for every asset. Two sets of terms in one repository are easily misread, so the scope must be stated next to both.

## ADR-018: Theme decided without the database

**Context.** The first M1 version treated `localStorage` as a copy of the database. When the database was blocked, slow or newer, the fallback default overwrote that copy: the theme flashed and the player's choice was lost.
**Decision.** The player's choice in `localStorage` decides the theme. The database holds a copy for export and restores the choice if `localStorage` was cleared (TD §7.1). Only a real choice is ever written.
**Alternatives.** *Database first, without writing fallbacks:* keeps the choice, but still flashes whenever the two differ. *`localStorage` only:* simplest, but the theme would be missing from exported progress.
**Trade-offs.** One setting lives in two places. If a write to `localStorage` fails, the value is removed, so that an old choice cannot return.

---

## Open questions

Product decisions still open are in [PRD.md](PRD.md) §9.2, and licensing decisions LD-1 to LD-6 in PRD §11.6. Technical questions still open:

| # | Question | Resolved by |
|---|---|---|
| T1 | Do the gates, weights and size targets hold with the real clue bank, above all on 13×13? | M2 benchmarks |
| T2 | Smallest pack that still generates reliably? | M2, M5 benchmarks |
| T3 | Does 13×13 fit comfortably on small phones with the browser bar visible? | M3a prototype |
| T4 | Which real devices are available, iPhone and Android, and who runs the native-keyboard and screen-reader checks? | Owner, before M3a |
| T5 | Does Safari keep the data of an installed app in practice? | Real-device check in M6–M7 |
| T6 | Is GitHub Actions enabled for the repository? | Answered: yes, first run on 2026-12-31 |
| T8 | Hard excludes familiarity tier 1, so an oblique clue for a very common word fits no level. 19 clues of batch 1 are affected | **Rules unchanged by the owner's decision.** The clues stay flagged for later review ([CONTENT_WORKFLOW.md](CONTENT_WORKFLOW.md) §8) |
| T7 | Can an installed iOS app save and open the progress file reliably? | Real-device check in M6 |
