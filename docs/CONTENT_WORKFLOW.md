# Content Workflow: Clues and Puzzles

Status: the rules in §1 and the terms in §7 are **Confirmed** by the owner. The detailed procedure in §2–§6 is **proposed**. Date: 2026-12-31.
Labels: [V] verified · [P] proposed · [A] assumption · [M] missing. **Confirmed** marks an owner decision. Decision IDs refer to [PRD.md](PRD.md) §9 and §11.6.

This document describes how clues are written, reviewed and released. It contains no real clues.

## 1. Rules set by the owner (Confirmed, 2026-12-31)

1. Claude drafts original clues. The owner reviews them.
2. No external word lists, and no copying of existing crossword clues.
3. Every entry carries its provenance.
4. AI-drafted clues stay **unreviewed** until the owner explicitly approves them. Nothing else can change that status.
5. No real clue content is pushed to the public repository until the content licensing and this workflow are documented.
6. The repository stays public. Source code is under the MIT License. Puzzle and clue content is All Rights Reserved.
7. The difficulty rules are not changed to fit individual clues. Clues that fit no level stay flagged (§8).

## 2. Where content lives

| Content | Place | Public? |
|---|---|---|
| Drafts and review sheets | Outside the repository. Files are exchanged directly with the owner, who keeps the master copy | No |
| Approved content | `content/bank/`, only after the gate in §6 | Yes: readable by anyone, but not licensed for reuse |
| This workflow, formats and checks | Repository | Yes |

Pushing to a public repository cannot be fully undone: copies and history may remain after deletion. That is why drafts never enter the repository, not even on a branch.

Tests in the repository use made-up fixtures, never real clues.

## 3. Record for each clue

Review and provenance belong to the **clue**, not to the answer, because one answer can have several clues of different origin.

```ts
interface Clue {
  id: string;                    // stable, never reused
  text: string;
  style: 1 | 2 | 3;              // direct, indirect, oblique
  review: { status: 'unreviewed' | 'approved' | 'rejected'; by: string | null; on: string | null };
  provenance: {
    author: 'ai-draft' | 'human';
    draftedBy: string; draftedOn: string;
    sourceId: string;            // the batch, listed in content/SOURCES.md
    externalSources: string[];   // empty unless LD-4 changes
    editedBy: string | null;     // the person whose wording replaced the draft
  };
  flags?: string[];              // e.g. 'fits-no-difficulty-level'
  note?: string;
}
```

An answer can be used only through clues whose status is `approved`.

## 4. Drafting

- Written from general knowledge. No word list, dictionary file, clue database or published puzzle is consulted.
- Familiarity (1–5) and style are the drafter's judgment, for the reviewer to correct.
- Known crossword puns are avoided. A clue built on a traditional riddle says so in its note.
- **Limit of the claim.** Original drafting does not guarantee that a wording is unique. Short definitions can match a published clue by chance, and an AI model cannot fully trace what influenced a sentence. No search for matches has been made.
- Mechanical checks before review: letters A–Z, 3–12 letters, no duplicate answer or clue, no clue that repeats its answer, length, American spelling, complete provenance.

## 5. Review

1. Claude sends a batch as a spreadsheet and as data.
2. For each clue the owner chooses **Approve**, **Edit** (their own wording) or **Reject**. Blank means unreviewed.
3. The owner returns the sheet. Partly reviewed sheets are fine.
4. Claude transfers exactly those decisions, and records reviewer and date. An edit sets `editedBy` and approves the new wording only.
5. Claude reports the counts and any clue it could not transfer.

What counts as approval: a decision in the sheet, or a clear written statement naming the batch or the clues. Silence, a merged pull request, passing checks or an automated message do **not** count. If the text of an approved clue changes later, it returns to `unreviewed`.

The reviewer checks: true, clear, inoffensive, not dated, only one good answer of that length, fair familiarity, and not recognized from a published puzzle.

## 6. Gate before any clue is pushed

All must be true:

- [ ] The owner has approved this workflow.
- [x] The content terms are decided: All Rights Reserved (LD-2).
- [x] The repository's visibility is decided: public (OD-3).
- [x] `LICENSE-CONTENT.md` states those terms and that the MIT License does not cover content.
- [ ] The `content/` folder has a notice pointing to it.
- [ ] Every clue in the push is `approved` and has complete provenance.
- [ ] The owner has approved that specific push.

A check that fails on unapproved clues or missing provenance will be added with the content validator in M2 [P]. Until then the gate is followed by hand.

## 7. Licensing (Confirmed, 2026-12-31)

| Subject | Terms |
|---|---|
| Source code | MIT License (LD-1): [`LICENSE`](../LICENSE) |
| Puzzles, clues, answer bank and daily schedule | **All Rights Reserved** (LD-2): [`LICENSE-CONTENT.md`](../LICENSE-CONTENT.md). Not covered by the MIT License |
| Repository | Public (OD-3) |

This is a record of the owner's decisions, not legal advice. What follows from them:

- Anyone can read content in the public repository, and players receive it with the game. Neither gives permission to reuse it.
- GitHub's terms let other users view and fork a public repository on GitHub, content included.
- The boundary must be visible in the files, because readers often assume that one license covers a whole repository: `LICENSE-CONTENT.md`, a notice in `content/`, and a sentence in the README. The `LICENSE` file keeps the unchanged MIT text, so that tools recognize it.
- Protection of wording that is purely AI-drafted may be weak. The US Copyright Office's 2025 report says that prompts alone generally do not make output copyrightable, while sufficient human authorship, or creative selection, arrangement and modification, can. Other countries differ (PRD §11.2). The record in §3 keeps apart what was drafted by AI, what a person selected and what a person rewrote.

The copyright holder is named as `TwoLong222`, as decided by the owner.

Considered and not chosen: keeping content in a private repository, and publishing it under an open content license.

## 8. Status of batches

| Batch | Clues | Status |
|---|---|---|
| `batch-001` | 440 clues for 400 answers | With the owner for review. **0 approved, 440 unreviewed.** Not in the repository |

**Flagged for later review: 19 clues that fit no difficulty level.** They are oblique clues for the most common words (familiarity 1). Easy and Medium do not use oblique clues, and Hard does not use familiarity 1. By the owner's decision the difficulty rules stay as they are. These clues keep the flag `fits-no-difficulty-level`, and no puzzle can use them, even if approved, while the rules stand:

`C0007`, `C0069`, `C0071`, `C0075`, `C0083`, `C0123`, `C0126`, `C0132`, `C0176`, `C0184`, `C0230`, `C0237`, `C0285`, `C0291`, `C0335`, `C0342`, `C0394`, `C0398`, `C0403`
