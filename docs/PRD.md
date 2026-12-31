# Product Requirements: Crossword Game

Milestone 0 document. Status: **awaiting owner review**. Date: 2026-12-31.

**Labels:** [V] verified by inspection or execution · [P] proposed · [A] assumption · [M] missing, needs the owner.
**Source:** the owner's "Product Specification & Project Blueprint" v1.0, cited as "Spec §n".
Unlabelled requirements restate the Spec. Anything this document adds or interprets is labelled.

Related: [TECHNICAL_DESIGN.md](TECHNICAL_DESIGN.md) · [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) · [ARCHITECTURE_DECISIONS.md](ARCHITECTURE_DECISIONS.md)

---

## 1. Product

A standalone crossword game for desktop and mobile web, installable as a PWA. Players solve puzzles in a campaign, a daily challenge and free play, and earn stars, XP and achievements.

**Not in this product:** any LexiFlow code, database, authentication, vocabulary or review history; spaced repetition; language-learning features (Spec §1.2).

**Not in the first release [P]:** accounts, cloud sync, leaderboards, multiplayer, purchases, ads, analytics, a player-facing puzzle editor.

### Release targets

| Item | Target |
|---|---|
| Campaign | 5 chapters × 10 levels = 50 puzzles. Data-driven, not hard-coded |
| Daily challenge | 90 scheduled days at launch, then a defined rotation (§5.2) [P] |
| Free play | 3 difficulties, several themed packs, generated on the device |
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

## 4. Problems found in the Spec, and proposed resolutions

These are places where the Spec's rules conflict or leave a gap. Each needs the owner's agreement because it changes how the game plays.

| # | Problem | Proposed resolution [P] |
|---|---|---|
| S1 | **Showing "correctly completed words" (§5.1) makes Check Word (§6.3) worthless**, since the player already sees which words are right. | Per-difficulty setting. **Easy:** correct words are confirmed at once, and Check Word is hidden. **Medium/Hard:** words are confirmed only by a check or reveal. |
| S2 | **A live score (§10.3) leaks answers**: +100 on a word says it is right. | The in-game HUD shows the **maximum score still available**, which only falls as hints are used. The real score is computed at completion. |
| S3 | **"Perfect Grid: complete every answer correctly" (§8) is the same as completing any puzzle**, since completion requires every answer to be right. | Define it through *accuracy* (§5.5): every word right the first time. |
| S4 | **Three stars require "accuracy" (§7.1), which is never defined.** | Same definition, §5.5. |
| S5 | **XP "exactly once for each eligible completion" (§7.2), but generated puzzles never run out**, so free play is an XP farm. | Reduced XP, at most 5 rewarded free-play puzzles per UTC day. |
| S6 | **"No unintended word is created by adjacent cells" (§9.4) and the seed-and-intersect algorithm (§9.3) describe a free-form grid**, not a dense newspaper grid. | Adopt free-form explicitly. Words interlock, many letters belong to only one word, and there is no symmetry. |
| S7 | **"Users changing devices" (§3.2), but the first release is local-only.** | The daily *puzzle* is identical on every device. *Progress* does not follow the player until cloud sync exists. The UI says so. |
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

- The day runs from **00:00 to 24:00 UTC**, worldwide. The identity is the UTC date, e.g. `2027-03-14`. The screen shows the time left until the next puzzle in local terms.
- Each date maps to one pre-generated, reviewed puzzle in a published schedule. **A published date never changes to a different puzzle.** Clue typos may be corrected.
- After the schedule ends, dates rotate through the frozen first 90 puzzles, so all devices still agree.
- When online, the app corrects a wrong device clock using the web server's time. Offline it uses the device clock plus the last known correction. Without a trusted server, a player who deliberately changes their clock while offline cannot be stopped. That only affects their own local streak.
- The reward is granted once per date. The streak counts consecutive UTC dates. A daily started before midnight UTC counts for its own date if finished within 120 minutes after it.
- Past dailies cannot be started for credit. A browsable archive is out of scope.

### 5.3 Difficulty

| | Easy | Medium | Hard |
|---|---|---|---|
| Maximum grid | 9×9 | 11×11 | 13×13 |
| Words | 7–10 | 11–15 | 15–20 |
| Answer length | 3–7 | 3–9 | 4–12 |
| Familiarity tier (1 common – 5 rare) | 1–2 | 1–3 | 2–5 |
| Clue style | Direct | Direct, indirect | Indirect, oblique |
| Minimum share of letters that are crossed | 28% | 24% | 20% |
| Correct words confirmed instantly | Yes | No | No |

**Why 13 columns is the limit:** at 320 px wide with 4 px margins, 13 columns give exactly 24 px cells, the WCAG 2.2 AA minimum target size. A 14th column falls below it.

A puzzle's difficulty comes from a weighted index of familiarity, clue style, word length, crossings and word count, never from grid size alone. A puzzle whose index falls outside its label's band is rejected. Free-play size options are Small (9), Medium (11) and Large (13), limited to combinations proven to generate reliably.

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
- Touch devices use an **in-game keyboard** rather than the system one.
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
| FR-13 | Same daily puzzle on every device for a UTC date | 3.2 | 5 |
| FR-14 | Free play by difficulty, size and pack, with no effect on the campaign | 3.3 | 5 |
| FR-15 | Bounded generation, with validation before play and a prebuilt fallback | 9 | 2, 5 |
| FR-16 | Every puzzle validated: curated at build time, generated at run time | 9.4 | 2 |
| FR-17 | Statistics as listed in Spec §10.5 | 10.5 | 4, 5 |
| FR-18 | Autosave and resume after an unexpected close | 11.1 | 3, 6 |
| FR-19 | Installable, with offline play of bundled and downloaded content | 2.2, 11.2 | 6 |
| FR-20 | Player-controlled updates | 2.2 | 6 |
| FR-21 | Clear loading, error, offline and storage-unavailable states | 13.4 | 1, 3, 5, 6 |

## 7. Non-functional requirements

Targets are proposed [P] and measured in the stated conditions.

| ID | Requirement |
|---|---|
| NFR-01 | Initial JavaScript ≤ 130 KB gzipped. A bare skeleton of the proposed stack measured 73 KB [V] |
| NFR-02 | Largest Contentful Paint ≤ 2.5 s in Lighthouse's simulated mobile profile |
| NFR-03 | Key press to painted letter ≤ 50 ms at p95 on a 13×13 grid with 4× CPU throttling |
| NFR-04 | Generation p95 ≤ 150 / 400 / 1,000 ms (Easy / Medium / Hard) in the reference container, off the main thread. The hard limit is 5 s, then fallback |
| NFR-05 | Abrupt tab closure loses at most the last keystroke and 5 s of timer |
| NFR-06 | WCAG 2.2 AA: keyboard-only play, screen-reader labels, contrast, 24 px targets, reduced motion |
| NFR-07 | Layout works from 320 px wide upward, portrait and landscape |
| NFR-08 | No third-party requests at run time, and no personal data collected |
| NFR-09 | Engine, game rules and progression have no UI or browser dependency, enforced by tooling |
| NFR-10 | Repeatedly opening and closing puzzles leaks no listeners, timers or workers |

## 8. Content requirements

Content is the largest non-technical dependency.

- **Volume estimate.** The 50 levels hold about 650 clue placements (15×9 + 20×13 + 15×17). Ninety dailies add roughly 1,170. A bank of about **1,200 reviewed answer entries** would keep repetition modest [P].
- **Each entry has:** answer, one or more clues with a style rating, familiarity tier, pack tags, provenance and review status.
- **Clue rules:** original wording; must not contain the answer or an obvious form of it; no offensive terms; no facts that go out of date; American spelling [A].
- **Uniqueness.** We can prove that a grid is consistent and that the stored answers complete it. We cannot prove that no other answer fits a clue, so the game makes no such claim. Review looks for ambiguous clues.
- **Licensing.** Clues are not copied from any published crossword. Princeton states WordNet may be used commercially under its licence, with its notice retained. The sources on SUBTLEX word-frequency data contradict each other on commercial use, so it is **not used**, even though an npm package of it is labelled ISC. Tiers are assigned editorially.

## 9. Open product decisions

Work proceeds on the default unless the owner says otherwise.

| ID | Decision | Default | Needed by |
|---|---|---|---|
| OD-1 | Language of interface and puzzles [M] | English, American spelling, A–Z | M1 |
| OD-2 | Who writes and approves about 1,200 clues [M] | Claude drafts original entries, the owner reviews | M2 |
| OD-3 | The GitHub repository is **public** [V], so all answers and clues are readable, and there is no licence file [V] | Leave as is; no licence is added without instruction | M2 |
| OD-4 | Hosting [M] | Any static host. The design works on all of them | M6 |
| OD-5 | Daily boundary | 00:00 UTC | M5 |
| OD-6 | Local-only first release, without accounts | Yes | M1 |
| OD-7 | Instant confirmation on Easy only (S1) | Yes | M3 |
| OD-8 | Free-play XP with a daily cap (S5) | Yes, 5 per day | M5 |
| OD-9 | Whether XP leads to player levels (S10) | Total only | M4 |
| OD-10 | Export/import of progress as a file. Not in the Spec, but the only protection against browser data loss without accounts | Recommended; **not built unless approved** | M6 |
| OD-11 | Final name, logo and visual identity [M] | Placeholder "Crossword Game" | M4 |
| OD-12 | Time limits affect ★★ and ★★★, which disadvantages some players. Offer an untimed mode? | Not in the first release | M4 |
| OD-13 | Add the content track to the roadmap (S8) | Yes | M2 |

## 10. Definition of success for the first release

- All FRs are delivered, and all NFRs are measured and met or explicitly waived by the owner.
- 50 campaign levels, 90 dailies and the fallback pool all pass automated validation and human review.
- A player can install the app, go offline, complete a campaign level, close the browser and find everything intact.
