---
name: ai-forge-apply
description: "HITL (Human-In-The-Loop) application of a numbered list of changes, one item at a time, each approved by the user. Use when stepping through ai-forge-judge findings or any numbered changes that need per-item review. Triggers are apply these, go through each one, step through the findings, apply improvements. Don't use for bulk refactors, one-shot changes, changes that don't need per-item review, or a skill change with no numbered list yet (ai-forge-update)."
---

# AI Forge Apply (HITL)

One change at a time, one approval at a time — no bundling, no skipping ahead.

**Core question for every item:** What's the smallest change that makes this finding false? Apply only that — nothing more. Verify: if any part of the change were removed, would the finding still be true? If yes, the change is too large.

## Workflow

### 1. Read the list

Parse the numbered improvement list from context — the latest judge report or the list the user gave. A judge list labels each item `[defect]` or `[suggestion]`: the board holds the defects, and suggestions join it only when the user asks for them. A single item needs no board: after the git questions, announce it, apply it, show the change, and ask `(a)pprove, (r)evise, (s)kip, (o)bsolete, (Q)uit?`. If there are multiple lists, or an item's intent is unclear, ask once before starting — never mid-loop. If the response does not resolve the ambiguity, stop: "Still unclear which list to apply — please re-invoke with the target list quoted directly."

If improvements reference specific files, verify them: a target is stale when the file is missing, or the text or line range the item cites is not in it. Run this check after the uncommitted-changes question — a stash can remove the text an item cites. If a target is stale, ask on its own turn, before the git opt-in and the board: "⚠ Target may be stale — <file> has changed since evaluation. Items may not apply cleanly. (c)ontinue / (Q)uit?"

If ALL items reference stale or missing targets, skip the board entirely: "⚠ All targets stale — re-run the evaluation against the current state rather than forcing through outdated findings." Then stop.

If items have dependencies (item 3 requires item 1), note the dependency at the board level. Do not re-order — apply in sequence and mark dependent items `[○]` if their prerequisite was skipped.

Settle git before the board — see **Git Workflow › Before the board**. Each git question is its own turn; the board is not shown until the last one is answered. If the working directory is not a git repo, note this at the top of the board and skip all commit steps:

```text
ℹ No git repo — changes will be applied but not committed.
```

Display the full status board upfront: all items with `[ ]` markers. Symbols: `[ ]` pending, `[✓]` done, `[→]` in progress, `[–]` skipped, `[○]` obsolete. Then ask, alone, with nothing else on the turn:

```text
(A)pprove all / (s)tart / (Q)uit?
```

`A` here applies every item in order with no per-item prompt; the checks in step b still run. `Q` stops with nothing applied. Any other input — lowercase `a` and `q` included — is the stop signal of step d.

### 2. Apply each one

Repeat for every item in order:

#### a. Announce

Show `─── #N of M ───` and the full improvement description.

#### b. Apply

If the smallest change requires touching more than one logical unit (function, section, rule), the improvement is under-scoped: apply only the first unit, and add each remaining unit to the board as its own item (`#N.b`, `#N.c`), so `[✓]` always means that part of the finding is fixed.

Do not touch adjacent code, bundle items, or anticipate the next improvement. If applying this item overlaps with a later item (same lines, same function), apply only what's needed now and note the overlap in the change summary: two items in one change cannot be approved independently, which defeats the loop.

If the item is a security or capability finding (an unsafe span, an undeclared network call, a credential read), the smallest change is a deletion or a narrower scope. Do not add warnings, wrappers, or boilerplate around the span — remove it, then say what the artifact can no longer do.

If the item deletes or rewrites text on the grounds that it is unused, check the evidence it cites. No run cited, or a run that never read the artifact, says nothing about that text: mark the item `[○]` with "unmeasured — no run read this" and move on. A run that read the artifact and shows the text unused is evidence — apply the item.

If the target is a skill and `.ai-forge/protected/<skill>.json` exists, an item that removes or rewords a line listed there (`node <skills root>/ai-forge-update/scripts/prior-guard.cjs --check <skill-dir>` reports it after the edit; `<skills root>` is the `skills` directory that holds this skill; script absent → compare the edit with the record's lines by hand) needs a cited run that read the skill and shows the line fails or changes nothing. No such run → mark it `[○]` with "protected line — no run evidence". Moving the line to `references/` unchanged is allowed.

If an improvement requires non-edit actions (adding a dependency, creating a new file, running a command), describe the action in the change summary and let the user decide whether to perform it.

#### c. Show the change

```text
Changed: <file>:<lines> — <one-line description>
<concise diff summary — not the full file>
```

#### d. Ask

```text
(a)pprove, (r)evise, (s)kip, (o)bsolete, (A)ccept-all, s(k)ip-all, (Q)uit?
```

Wait. Do not advance until the user responds. Any input not in the table below is a stop signal: show the current board and ask "Stop here? (y) to pause, (c)ontinue from #N?" A pause ends the session like `Q`: the current edit is undone and the final board shown; a later run starts again at step 1, git questions included.

| Key | Mark | Advance to | Special |
|-----|------|------------|---------|
| `a` | `[✓]` | next item | — |
| `r` | — | re-apply same item | Collect one sentence — what was wrong with the change, not with the finding — then re-show. After 3 revisions: "Revised N times — skip and file a separate issue, or keep going?" A stuck item is under-specified; more attempts do not fix that. |
| `s` | `[–]` | next item | Note reason if given |
| `o` | `[○]` | next item | Already done / no longer applies / impossible |
| `A` | `[✓]` each | final board | Skip per-item prompts for remaining; the unmeasured and protected-line checks in step b still run and can mark an item `[○]` |
| `k` | `[–]` current + all remaining | final board | — |
| `Q` | `[–]` current + all remaining | final board | Stop now; the current item's edit is undone |

A skipped, obsolete, or quit item leaves no edit behind. Before each edit, keep the exact text of the span; to undo, write that text back — before marking the item, and before an `r` re-apply. Never undo with `git restore`, `git checkout`, or a stash: after `(c)ontinue` the file can hold the user's own uncommitted edits, and those commands discard them.

**e. Update the board** — after each decision, show the current state of all items using the status symbols. For accept-all (`A`): skip intermediate board updates — apply each remaining item silently, then show the final board once in step 3.

### 3. Done

When all items are processed, show the final board and a one-liner: `HITL complete. Applied: N  Skipped: M  Obsolete: O  Revised then applied: P`

## Git Workflow

**Default: no git operations.** Commits are opt-in only — never commit unless the user explicitly requests it, and never push: the human decides when.

### Before the board

Turns before the board, one per message, in this order: list-clarification question (when the list or an item is unclear; its stop comes before any stash) → uncommitted-changes question (when there are any) → stale-target question (when a target is stale) → git opt-in → branch question (git mode) → the board.

Check `git status --porcelain`. If uncommitted changes exist, warn and wait — this is the whole turn:

```text
⚠ Uncommitted changes detected. (s)tash / (c)ontinue / (Q)uit?
```

On `(s)tash`: run `git stash push -u -m ai-forge-apply`, then — only when that created an entry — `git stash pop` on every exit — Done (after the commit in git mode), `Q`, a pause, or the all-stale stop — and report any conflict; do not resolve it for the user.

Then, on its own turn, check if the user wants git integration:

```text
Git: (n)o git — just apply changes / (c)ommit when done? [default: n]
```

On `n` (or no response): skip all git operations for this session. Apply changes to working tree only.

On `c`: enable git mode. MANDATORY — READ [`references/git.md`](references/git.md) for the branch decision; it is one question per turn. Do not load it on `n`.

### After all items are processed (git mode only)

If git mode was enabled and at least one item was approved:

```text
All changes applied. Commit? (y)es / (n)o — leave staged
```

On `y`: stage and commit once. After `(c)ontinue` a file can also hold the user's own edits: stage only files this run alone changed, name each file that holds both, and leave its staging to the user. Message format: the repo's commit convention when it has one (its `AGENTS.md` or a commit-message hook) — otherwise `[<ticket>] <summary of all applied changes>`, the ticket number taken from the branch name, `[-]` when it has none. A commit hook fails → report its output and leave the files staged; never pass `--no-verify`.

On `n`: stage by the same rule and leave the files uncommitted.

## NEVER

- **NEVER put two prompts in one turn** — the uncommitted-changes warning, the git opt-in, the branch question and `(A)/(s)` are four turns, not one line; a human faced with two prompts encodes two answers in one reply ("n A") and the skill has no defined parse for that. One decision per message; the next prompt waits for the answer.
- **NEVER offer accept-all (`A`) before the status board has been shown** — the board is the plan review; after it, `A` is offered at the board and at every item.
- **NEVER treat lowercase `q` as a quit signal** — only uppercase `Q` quits; lowercase `q` is keyboard-adjacent to `a` and falls through to the unknown-input stop signal.
