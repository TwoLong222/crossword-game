# Product Requirements: Crossword Game

Milestone 0 document, revision 2. Status: **approved by the owner on 2026-12-31**.

**Labels:** [V] verified by inspection or execution · [P] proposed · [A] assumption · [M] missing, needs the owner. **Confirmed** marks an owner decision from the Milestone 0 review (§9.1).
**Source:** the owner's "Product Specification & Project Blueprint" v1.0, cited as "Spec §n".
Unlabelled requirements restate the Spec. Anything this document adds or interprets is labelled.

Related: [TECHNICAL_DESIGN.md](TECHNICAL_DESIGN.md) · [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) · [ARCHITECTURE_DECISIONS.md](ARCHITECTURE_DECISIONS.md)

---

## 1. Product

A standalone crossword game for desktop and mobile web, installable as a PWA. Players solve puzzles in a campaign, a daily challenge and free play, and earn stars, XP and achievements.

**Not in this product:** any LexiFlow code, database, authentication, vocabulary or review history; spaced repetition; language-learning features (Spec §1.2).

**Not in the first release:** accounts and any backend (**Confirmed**); cloud sync, leaderboards, multiplayer, purchases, ads, analytics and a player-facing puzzle editor [P].

### Release targets

| Item | Target |
|---|---|
| Campaign | 5 chapters × 10 levels = 50 puzzles. Data-driven, not hard-coded |
| Daily challenge | 90 scheduled days at launch, then a defined rotation (§5.2) [P] |
| Free play | 3 difficulties, several themed packs, generated on the device |
| Progress file | Export and import of all progress as JSON (**Confirmed**) |
| Browsers | Current Chrome, Edge, Firefox and Safari, "where practical" |

## 2. Players [A]

- **Casual player:** short sessions on a phone, often interrupted. Needs instant resume and one-handed input.
- **Regular solver:** desktop keyboard, comes for the daily. Needs fast, predictable cursor behaviour.
- **Completionist:** replays for three stars and achievements. Needs transparent rules.

## 3. User journeys

1. **First run.** Open the site → Home → *Campaign* → Chapter 1, Level 1 is unlocked → solve → completion screen with stars and XP → *Next level*.
2. **Interrupted puzzle.** Browser closes mid-puzzle → reopen → Home shows *Continue* → puzzle opens **paused** with letters, hints and elapsed time restored → *Resume*.
3. **Daily.** Home shows today's status → play → score, time and streak recorded once → a replay is allowed but earns nothing.
4. **Free play.** Choose difficulty, size and pack → short generating state → play. If generation fails, a prebuilt puzzle opens instead.
5. **Stuck player.** Select word → open hints → each hint shows its cost before use → use → the score impact is shown.
6. **Offline.** With the app opened online at least once, the campaign, free play and already-downloaded dailies all work. A daily that was never downloaded shows an explanation, not an error.
7. **App update.** A new version is announced and applied only when the player accepts, never in the middle of a puzzle.
8. **Storage unavailable.** (e.g. blocked by the browser) The game is playable, with a persistent notice that progress will not be saved.
9. **Moving or protecting progress.** Settings → *Export progress* saves a file → on another device or after data loss, *Import progress* → the app checks the file and shows what it contains → *Merge* or *Replace* → a backup is made, then the import is applied. *Undo last import* is available afterwards.

## 4. Problems found in the Spec, and proposed resolutions

These are places where the Spec's rules conflict or leave a gap. Each changes how the game plays. The review approved the product direction in principle but did not address these individually, so they are the working baseline and can still be changed before the milestone that builds them. Those tied to an open decision are listed in §9.2.

| # | Problem | Proposed resolution [P] |
|---|---|---|
| S1 | **Showing "correctly completed words" (§5.1) makes Check Word (§6.3) worthless**, since the player already sees which words are right. | Per-difficulty setting. **Easy:** correct words are confirmed at once, and Check Word is hidden. **Medium/Hard:** words are confirmed only by a check or reveal. |
| S2 | **A live score (§10.3) leaks answers**: +100 on a word says it is right. | The in-game HUD shows the **maximum score still available**, which only falls as hints are used. The real score is computed at completion. |
| S3 | **"Perfect Grid: complete every answer correctly" (§8) is the same as completing any puzzle**, since completion requires every answer to be right. | Define it through *accuracy* (§5.5): every word right the first time. |
| S4 | **Three stars require "accuracy" (§7.1), which is never defined.** | Same definition, §5.5. |
| S5 | **XP "exactly once for each eligible completion" (§7.2), but generated puzzles never run out**, so free play is an XP farm. | Reduced XP, at most 5 rewarded free-play puzzles per UTC day. |
| S6 | **"No unintended word is created by adjacent cells" (§9.4) and the seed-and-intersect algorithm (§9.3) describe a free-form grid**, not a dense newspaper grid. | Adopt free-form explicitly. Words interlock, many letters belong to only one word, and there is no symmetry. |
| S7 | **"Users changing devices" (§3.2), but the first release is local-only.** | The daily *puzzle* is identical on every device. *Progress* does not follow automatically; the player can move it with an exported file. The UI says so. |
| S8 | **The roadmap (§15) has no content work**, though 50 levels, dailies and packs need a large reviewed clue bank. | Add a parallel content track. See the implementation plan. |
| S9 | **"Levels └── Puzzles" (§3.1) may mean several puzzles per level.** | One puzzle per level [A]. |
| S10 | **XP has no stated purpose.** | Show the total only. Player levels are left as an open decision. |

## 5. Game rules

All numbers here are proposed starting values [P]. They live in configuration, not in code, and are to be tuned by playtesting.

### 5.1 Campaign

- A level unlocks when the previous one is completed with at least one star. A chapter unlocks when the previous chapter's last level is completed.
- Strict ordering cannot trap a player, because Reveal Word always allows completion.
- Mix: Ch 1 = 10 Easy; Ch 2 = 5 Easy + 5 Medium; Ch 3 = 10 Medium; Ch 4 = 5 Medium + 5 Hard; Ch 5 = 10 Hard (15 / 20 / 15 in total).
- Replays keep the best stars, best score and best time independently. Replays earn no XP.

### 5.2 Daily challenge

**Which puzzle is today's**

- The day runs from **00:00 to 24:00 UTC**, worldwide (**Confirmed**). The challenge is identified by the UTC date, e.g. `2027-03-14`, never by the player's local date.
- Each date maps to one pre-generated, reviewed puzzle in a published schedule. **A published date never changes to a different puzzle.** Clue typos may be corrected.
- After the schedule ends, dates rotate through the frozen first 90 puzzles, so all devices still agree.
- Device, browser, language, time zone and progress have no influence on the choice.

**What the player sees**

- A countdown to the next puzzle, and the reset time in their own time zone, correct through daylight-saving changes. Example: "New puzzle in 5 h 12 min (7:00 AM GMT+7)".
- The challenge named by its UTC date. In the Americas the new challenge appears the previous evening, so its name can be a day ahead of the local calendar. A short note explains that days change at midnight UTC.

**Wrong clocks.** When online, the app corrects a wrong device clock using the web server's time. Offline it uses the last known correction. Without a trusted server, a player who deliberately changes their clock while offline cannot be stopped. That only affects their own local streak.

**Rewards and streak**

- The reward is granted once per date. The streak counts consecutive UTC dates.
- A daily started before midnight UTC stays open, and counts for its own date if finished within 120 minutes after it [P].
- Past dailies cannot be started for credit. A browsable archive is out of scope [P].

### 5.3 Difficulty and size

Difficulty and size are separate choices. Difficulty sets the vocabulary, clues and density:

| | Easy | Medium | Hard |
|---|---|---|---|
| Default size (campaign, daily) | Small | Medium | Large |
| Answer length, limited by the grid | 3–7 | 3–9 | 4–12 |
| Familiarity tier (1 common – 5 rare) | 1–2 | 1–3 | 2–5 |
| Clue style | Direct | Direct, indirect | Indirect, oblique |
| Minimum share of letters that are crossed | 28% | 24% | 20% |
| Difficulty index band (0–1000) | 0–279 | 280–499 | 500–1000 |
| Correct words confirmed instantly | Yes | No | No |

| | Small | Medium | Large |
|---|---|---|---|
| Maximum grid | 9×9 | 11×11 | 13×13 |
| Words | 7–10 | 11–15 | 15–20 |

**Why 13 columns is the limit:** at 320 px wide with 4 px margins, 13 columns give exactly 24 px cells, the WCAG 2.2 AA minimum target size. A 14th column falls below it.

**Difficulty index.** Weighted from familiarity (35%), clue style (30%), word length (15%), scarcity of crossings (12%) and word count (8%). A puzzle outside its label's band is rejected. Formula: technical design §5.5.

**Layout quality.** Every grid must also meet minimums for crossings, fill, compactness and across/down balance. Free play, and only free play, may accept slightly lower layout minimums (for example 25% instead of 28% crossed letters on Easy) before falling back; difficulty and validity are never relaxed. Formulas, weights and gates: technical design §5.3 and §5.6.

**Free play** offers only the combinations of difficulty, size and pack that passed the benchmarks (technical design §5.11). None has been measured yet. If generation fails, the player gets a ready-made puzzle and is told so.

### 5.4 Grid, input and navigation

| Action | Behaviour |
|---|---|
| Tap/click a cell | Select it, keeping the current direction if a word runs that way. Tapping the selected cell switches direction |
| Tap/click a clue | Select its word, at the first empty cell |
| Type into an **empty** cell | Fill it, then go to the next empty cell in the word (wrapping). If the word is full, stay |
| Type over a **filled** cell | Replace it, then go to the next unlocked cell. Stay at the word's end |
| Backspace | Clear the cell. If already empty, step back one and clear that |
| Delete | Clear the cell without moving |
| Arrow key | Across the current direction: first switch direction if a word crosses here. Otherwise move to the next letter cell |
| Space / Enter | Switch direction |
| Page Down / Page Up | Next / previous clue |
| Home / End | First / last cell of the word |
| Tab | Leaves the grid normally, so keyboard users are never trapped |

- Confirmed and revealed cells are **locked** against editing, which prevents overwriting completed words.
- Input accepts A–Z. Answers contain no spaces, digits or punctuation. The clue shows word breaks for multi-word answers, e.g. "(3,5)".
- **Touch typing is provisional.** The preferred initial design is an in-game keyboard; the alternative is the phone's own keyboard. Both are prototyped and tested in M3, and the owner decides after reviewing the results (OD-14). The behaviour in the table above applies to either.
- Clue, grid and clue-bar selection are one piece of state, so they cannot disagree.

### 5.5 Completion and accuracy

- **Completion** is automatic, when every letter cell matches the solution.
- If the grid is full but wrong, the game says something is not right, without saying where and at no cost.
- **Accuracy** = words right the first time ÷ all words. A word is judged once, when it is full and the player has moved to another word (or completed the puzzle), so a typo fixed straight away is not punished. A word finished with Reveal Word does not count as right. The judgement is silent during play.

### 5.6 Hints

| Hint | Effect | Score penalty | Hint units |
|---|---|---|---|
| Check Word | Marks wrong letters in the word. Locks it if correct and full | 10 | 1 |
| Reveal Letter | Fills the selected cell, or the word's first wrong or empty cell if the selected one is right | 25 | 2 |
| Check Puzzle | Marks all wrong letters. Locks correct full words | 25 | 3 |
| Reveal Word | Fills and locks the word. Asks for confirmation | 50, and the word earns nothing | 6 |

- Letter penalties are capped at 50 per word, so revealing letters is never worse than revealing the word.
- Cost is shown before use. Hints that would do nothing are disabled and cost nothing.
- Every use is recorded in the session with its type, target and time.

### 5.7 Score

`score = multiplier × max(0, 100 × earned words + 200 completion + bonuses − penalties)`, rounded to a whole number.

- **Earned word:** at least one of its letters was entered by the player rather than revealed.
- **Bonuses:** no hints +150; accuracy 100% +100; within target time +100.
- **Multiplier:** Easy 1.0, Medium 1.25, Hard 1.5.
- **Target time:** words × 25 s (Easy), 35 s (Medium), 50 s (Hard). Paused time is excluded.

*Example:* a flawless 8-word Easy puzzle scores 800 + 200 + 150 + 100 + 100 = 1,350. Speed is worth 7% of that.

### 5.8 Stars

| | Easy | Medium | Hard |
|---|---|---|---|
| ★ | Complete the puzzle | same | same |
| ★★ | ≤ 2× target time and ≤ 8 hint units | same, ≤ 8 units | same, ≤ 10 units |
| ★★★ | ≤ target time, 0 units, accuracy ≥ 85% | ≤ target time, ≤ 2 units, ≥ 85% | ≤ target time, ≤ 4 units, ≥ 80% |

### 5.9 XP

| Source | XP | Granted |
|---|---|---|
| Campaign level | 50 / 80 / 120 by difficulty, + 10 per star | First completion of the level |
| Daily | 100 | Once per date |
| Free play | 15 / 25 / 40 | Once per puzzle, at most 5 per UTC day |
| Achievement | As listed in §5.10 | Once |

### 5.10 Achievements

| ID | Name | Condition | XP |
|---|---|---|---|
| `first-steps` | First Steps | Complete 1 puzzle | 25 |
| `no-hints` | No Hints Needed | Complete a puzzle with no reveals and no checks | 50 |
| `perfect-grid` | Perfect Grid | Accuracy of 100% | 50 |
| `speed-solver` | Speed Solver | Complete within target time | 50 |
| `explorer` | Explorer | Complete 10 different puzzles | 100 |
| `dedicated` | Dedicated Player | 7-day daily streak | 150 |
| `mastermind` | Mastermind | Complete all of Chapter 5, by fixed chapter ID | 200 |

### 5.11 Sessions

- States: `playing ⇄ paused → completed`, or `abandoned` when restarted.
- Pausing hides the grid and clues. Leaving the tab or app pauses automatically.
- One unfinished session is kept per level, one per daily date and one for free play. Starting a new free-play puzzle over an unfinished one asks first.
- Restart begins a new session with an empty grid and zero time. It never affects earned rewards.

### 5.12 Progress export and import

**Confirmed** for the first public release, delivered in M6. Limits marked [P] are proposals. File format, merge rules and transactions: technical design §7.6.

- **Export** saves all progress to one JSON file: level results, daily history, completions, rewards, achievements, unfinished puzzles and settings. The file carries version numbers and an integrity check.
- **Check first.** An import is fully validated before anything changes. The player sees a comparison of current and imported progress.
- **Merge** (default) combines both: best results are kept, histories are joined, and no reward is counted twice. **A merge never lowers total XP, stars or best results.** Importing the same file again changes nothing.
- **Replace** makes progress equal to the file, after a second confirmation. It can lower XP and stars, and the confirmation says so when it would.
- **Backup.** The current progress is always backed up and the backup verified first. If that is impossible, the import does not run. The three newest backups are kept [P].
- **All or nothing.** An import either applies completely or changes nothing, even if the browser closes during it.
- **Undo last import** restores the backup.

| File problem | What the player is told | Effect on progress |
|---|---|---|
| Not JSON, or not a file from this game | "This is not a Crossword Game progress file" | None |
| Damaged, edited or incomplete | "This file is damaged or incomplete" | None. No partial import |
| From a newer app version | "Update the app, then try again" | None |
| From an older version | Converted automatically | Normal import |
| Contains unknown levels or puzzles | Imported and kept, with a note | Normal import |
| Too large (over 20 MB [P]) | "This file is too large" | None |

The app suggests an export after the 1st, 10th and every 25th completed campaign level [P], can be dismissed, and explains that the built-in backups do not survive the browser deleting its data.

## 6. Functional requirements

"M" is the milestone that delivers it.

| ID | Requirement | Spec | M |
|---|---|---|---|
| FR-01 | Home with Continue, Campaign, Daily, Free Play, progress summary, Settings | 10.1 | 1, 4, 5 |
| FR-02 | Light and dark themes, following the system by default | 10 | 1 |
| FR-03 | Render the grid with all states in Spec §5.1, not relying on colour alone | 5.1 | 3 |
| FR-04 | Keyboard and touch input as in §5.4 | 5.2 | 3 |
| FR-05 | Across/Down clues with number, text, length and state, in sync with the grid | 5.3 | 3 |
| FR-06 | Automatic completion detection and the completion screen | 5.4, 10.4 | 3, 4 |
| FR-07 | Four hint types, costs shown, each use recorded | 6 | 3 |
| FR-08 | Timer with pause, automatic pause and restart | 5, 10.3 | 3 |
| FR-09 | Configurable scoring and stars | 7 | 3, 4 |
| FR-10 | Campaign with unlocking, locked states and current-level highlight | 3.1, 10.2 | 4 |
| FR-11 | Rewards granted exactly once, even after a crash, double click or second tab | 7.2, 12 | 4 |
| FR-12 | Achievements evaluated independently of the UI | 8 | 4 |
| FR-13 | Same daily puzzle on every device for a UTC date, in every time zone (§5.2) | 3.2 | 5 |
| FR-14 | Free play by difficulty, size and pack, with no effect on the campaign | 3.3 | 5 |
| FR-15 | Bounded generation, with validation before play and a prebuilt fallback | 9 | 2, 5 |
| FR-16 | Every puzzle validated: curated at build time, generated at run time | 9.4 | 2 |
| FR-17 | Statistics as listed in Spec §10.5 | 10.5 | 4, 5 |
| FR-18 | Autosave and resume after an unexpected close | 11.1 | 3, 6 |
| FR-19 | Installable, with offline play of bundled and downloaded content | 2.2, 11.2 | 6 |
| FR-20 | Player-controlled updates | 2.2 | 6 |
| FR-21 | Clear loading, error, offline and storage-unavailable states | 13.4 | 1, 3, 5, 6 |
| FR-22 | Export all progress to a versioned JSON file (§5.12) | Owner review | 6 |
| FR-23 | Import with prior validation, merge or replace, verified backup, no partial result, and undo (§5.12) | Owner review | 6 |
| FR-24 | Countdown and reset time in the player's time zone (§5.2) | Owner review | 5 |
| FR-25 | Third-party notices and credits readable in the app [P] | – (§11) | 7 |

## 7. Non-functional requirements

These are proposed targets [P], **not results**. The only measurements so far are the bundle sizes in NFR-01. Each is measured in the milestone named in the implementation plan.

| ID | Requirement |
|---|---|
| NFR-01 | Initial JavaScript ≤ 130 KB gzipped. **M1 measurement: 75 KB** at the first M1 build, 76 KB after the M1 review fixes [V]. No puzzle code is included yet |
| NFR-02 | Largest Contentful Paint ≤ 2.5 s in Lighthouse's simulated mobile profile |
| NFR-03 | Key press to painted letter ≤ 50 ms at p95 on a 13×13 grid with 4× CPU throttling |
| NFR-04 | Generation p95 ≤ 150 / 400 / 1,000 ms (Small / Medium / Large grids) in the reference container, off the main thread. The hard limit is 5 s, then fallback |
| NFR-05 | Abrupt tab closure loses at most the last keystroke and 5 s of timer |
| NFR-06 | WCAG 2.2 AA: keyboard-only play, screen-reader labels, contrast, 24 px targets, reduced motion |
| NFR-07 | Layout works from 320 px wide upward, portrait and landscape |
| NFR-08 | No third-party requests at run time, and no personal data collected |
| NFR-09 | Engine, game rules and progression have no UI or browser dependency, enforced by tooling |
| NFR-10 | Repeatedly opening and closing puzzles leaks no listeners, timers or workers |
| NFR-11 | Free-play generation: failure rate ≤ 1% for every combination offered, shown by the sampling method in technical design §5.11 |

## 8. Content requirements

Content is the largest non-technical dependency.

- **Curated and human-reviewed.** Every campaign and daily puzzle is reviewed by a person before release (**Confirmed**).
- **Volume estimate.** The 50 levels hold about 650 clue placements (15×9 + 20×13 + 15×17). Ninety dailies add roughly 1,170. A bank of about **1,200 reviewed answer entries**, each with at least one approved clue, would keep repetition modest [P].
- **Each answer entry has:** the answer, a familiarity tier, a word family, pack tags and one or more clues.
- **Each clue has:** a stable ID, its text, a style rating, **its own review status and its own provenance**. The entry itself has neither. Only approved clues can be used. Data model: technical design §4.1.
- **Clue rules:** drafted without consulting outside word lists, dictionaries, clue databases or published crosswords (§11.2); must not contain the answer or an obvious form of it; no offensive terms; no facts that go out of date; American spelling (**Confirmed**).
- **Uniqueness.** We can prove that a grid is consistent and that the stored answers complete it. We cannot prove that no other answer fits a clue, so the game makes no such claim. Review looks for ambiguous clues.
- **Provenance and licensing:** §11.

## 9. Product decisions

### 9.1 Confirmed in the Milestone 0 review

React 19, TypeScript 6 and Vite 8; the modular architecture, with engine and rules independent of React and the browser; three modes; curated, human-reviewed campaign and daily puzzles; deterministic, locally generated free play; PWA with offline support; IndexedDB through `idb`. Also:

| ID | Decision |
|---|---|
| OD-1 | English interface and puzzles, American spelling, A–Z |
| OD-5 | Daily boundary at 00:00 UTC |
| OD-6 | No accounts and no backend in the first release |
| OD-10 | JSON export and import in the first public release, built in M6 |
| OD-2 | Claude drafts original clues; the owner reviews them. Decided on 2026-12-31, after M1. Rules: [CONTENT_WORKFLOW.md](CONTENT_WORKFLOW.md) |
| LD-4 | No external word lists, dictionaries, clue databases or published crosswords are consulted, and no clues are copied. Decided on 2026-12-31, clarified on 2027-01-01 |
| OD-3 | The repository stays public, so all committed answers and clues are readable. Decided on 2026-12-31, after M1 |
| LD-1 | Source code: MIT License. Decided on 2026-12-31, after M1 |
| LD-2 | Puzzle and clue content: All Rights Reserved. Decided on 2026-12-31, after M1 |
| LD-3 | AI-drafted clues are accepted after explicit approval of each clue, with no minimum of human rewriting. Decided on 2027-01-01 |

These are not reopened without a concrete technical blocker.

### 9.2 Still open

Work proceeds on the default unless the owner says otherwise. None blocks M1.

| ID | Decision | Default | Needed by |
|---|---|---|---|
| OD-4 | Hosting [M] | Any static host. The design works on all of them | M6 |
| OD-7 | Instant confirmation on Easy only (S1) | Yes | M3 |
| OD-8 | Free-play XP with a daily cap (S5) | Yes, 5 per day | M5 |
| OD-9 | Whether XP leads to player levels (S10) | Total only | M4 |
| OD-11 | Final name, logo and visual identity [M] | Placeholder "Crossword Game" | M4 |
| OD-12 | Time limits affect ★★ and ★★★, which disadvantages some players. Offer an untimed mode? | Not in the first release | M4 |
| OD-13 | Add the content track to the roadmap (S8) | Yes | M2 |
| OD-14 | Touch input: in-game or system keyboard | **No default.** Decided from the M3 prototype results | During M3 |

Licensing decisions are in §11.6. LD-1 to LD-4 are decided (§9.1); LD-5 and LD-6 are open.

## 10. Definition of success for the first release

- All FRs are delivered, and all NFRs are measured and met or explicitly waived by the owner.
- 50 campaign levels, 90 dailies and the fallback pool all pass automated validation and human review.
- A player can install the app, go offline, complete a campaign level, close the browser and find everything intact.
- A player can export their progress, import it into an empty browser and find the same levels, stars, XP, streak and achievements.
- Every licensing decision in §11 marked "before public release" is resolved.

## 11. Licensing and content provenance

This section states facts, the owner's decisions and what is still open. It is not legal advice. Each subject is separate: **the MIT License for the code does not license the puzzles.**

### 11.1 Source code

- **Confirmed: MIT License**, with `TwoLong222` as the copyright holder: [`LICENSE`](../LICENSE).
- The notice says 2026-2027. The code was first published on 31 December 2026 [V], and work continues in 2027. `LICENSE-CONTENT.md` uses the same years.
- Runtime packages declare MIT, ISC or Unlicense terms [V]. Their notices must accompany the released app.

### 11.2 Puzzles and clues

- **Confirmed: All Rights Reserved.** This covers puzzles, clues, the answer bank and the daily schedule. Terms: [`LICENSE-CONTENT.md`](../LICENSE-CONTENT.md). Details: [CONTENT_WORKFLOW.md](CONTENT_WORKFLOW.md) §7.
- Clues are drafted without consulting outside word lists, dictionaries, clue databases or published crosswords. This describes how they are made. It is **not proof** that a wording has never appeared elsewhere, or that AI output was not influenced by existing published wording.
- **No minimum amount of human rewriting is required (Confirmed).** The owner's explicit approval of an individual clue is enough.
- If clues are drafted with AI (OD-2), protection may be limited. The US Copyright Office's 2025 report says that prompts alone generally do not make output copyrightable, while sufficient human authorship, selection or modification can. Other countries differ. Each clue therefore records whether it was drafted by a person or by AI, keeps the AI's original wording, and names the person who edited it.

### 11.3 Word sources

- The bank is written entry by entry. No external word list or dictionary has been imported [V].
- WordNet: Princeton states that commercial use is allowed under its licence, with the notice kept. **Not used:** LD-4 rules it out.
- SUBTLEX word frequencies: sources contradict each other on commercial use, even though an npm package of the data is labelled ISC. **Not used**, for that reason and under LD-4.
- Using any outside source would need the owner to change LD-4 first, and a recorded licence check. Familiarity tiers are judgments, not taken from a list.

### 11.4 Fonts

- No font has been chosen. System fonts need no font licence and are the working assumption until OD-11 [P].
- If a font is bundled, its licence travels with it. Many open fonts, for example the npm package of Inter [V], use the SIL Open Font License, which asks for its notice to be included and may restrict font names on modified versions. Check the exact terms, including for reduced character sets, before use.

### 11.5 Icons, images and logo

- Only a placeholder favicon exists, drawn for the project with AI and recorded in `public/ASSETS.md`. Each file needs a recorded author, origin and licence. AI-generated images raise the same questions as §11.2.
- The game's name and logo should be checked for conflicts with existing trademarks before release.

### 11.6 Decisions for the owner

| ID | Decision | Needed by |
|---|---|---|
| LD-1 | **Confirmed:** MIT License, copyright holder `TwoLong222` | Decided |
| LD-2 | **Confirmed:** All Rights Reserved, in a public repository | Decided |
| LD-3 | **Confirmed:** AI-drafted clues are accepted after the owner's explicit approval of each clue. No minimum of human rewriting | Decided |
| LD-4 | **Confirmed:** no external word lists, dictionaries, clue databases or published crosswords | Decided |
| LD-5 | Font: system fonts, or a named font after a licence check | M4, together with OD-11 |
| LD-6 | Origin and terms of icons, images and logo; name check | M4 for use, confirmed before public release |
