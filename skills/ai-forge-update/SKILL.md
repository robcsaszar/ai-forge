---
name: ai-forge-update
description: "Updates an existing SKILL.md or agent definition. Use when an existing skill or agent needs revision, modification, or improvement, when an audit reports a stale reference, an undeclared capability, or a same-job conflict in it, when it does not trigger, or when it is ported to another platform. Don't use for creating new artifacts (ai-forge-create), or for only reporting on one — scoring (ai-forge-judge), drift (ai-forge-recap), behavior (ai-forge-eval). Triggers are edit SKILL.md, fix this skill, this skill is stale, update this agent, harden this skill, merge duplicate skills."
---

# AI Forge Update

Understand before touching, confirm before applying, judge after. `<skills root>` is the `skills` directory that holds this skill.

**No user to answer** (called by an agent or a schedule, or told not to ask): Phase 0 drift takes `(i)gnore`, the Phase 1 loop takes `(c)ontinue` on the stated change only, `ai-forge-apply` gets the stated change pre-approved (its accept-all), Phase 2 with zero changes applied takes `(q)uit`, and Phase 3 takes `(n)o` — list the judge findings, apply none; the zero-findings prompt takes `(a)ccept`. The recap confirm is skipped. Scan findings loaded as drafts in Phase 1 are listed under Assumptions and not applied. A missing target still stops. List each assumption in the close-out.

**Light path.** One edit the user states exactly (a description fix, one line) → Phase 0 recap and drift check, without the recap confirm prompt, the four-point consistency check on that one edit, `ai-forge-apply` on it, Phase 3 once (`prior-guard.cjs --check`, then one judge run); skip the elicitation loop, its reference, and the prior record.

---

## Phase 0 — Load & Recap

**Skip condition**: If an `ai-forge-recap` result for the same artifact is already in the conversation context, verify the name matches, skip the recap below, and proceed to Phase 1 using that recap; the platform-constraint load still applies, and no prior record can be taken — say so in the close-out.

Identify the target: a name, a pasted path, or a file in context. None identified → ask once: "Which skill or agent do you want to update? (name or path)". The file does not exist → stop: "Can't find [name] — check the path and re-invoke."

**MANDATORY — Before reading the artifact, load platform constraints:**

- **For agents:** identify the target platform from the file path and extension using the table in [`ai-forge-create/references/agents-taxonomy.md`](../ai-forge-create/references/agents-taxonomy.md), then read that platform's section for frontmatter schema, file naming, line limits, and key constraints.
- **For skills:** reference the bundled spec at `ai-forge-judge/references/agentskills-spec.md` for frontmatter validation.

**Porting to another platform?** That is a conversion, not an update: it writes a **new** target-platform file and never the source path. READ [`references/porting.md`](references/porting.md) and follow it, with [`ai-forge-create/references/conversion-guide.md`](../ai-forge-create/references/conversion-guide.md) for the field mapping; do not load either otherwise.

**Skill with no `.ai-forge/protected/<name>.json`?** Before reading the body, read [`references/prior-protection.md`](references/prior-protection.md) and record the lines the model would not write unaided — after you read the body, the sample is a paraphrase. Then read the artifact completely. Produce a structured recap:

```text
## [Name] — Recap

**Does:** [1–2 sentences: core task and when it fires]
**Type:** [Skill / Agent]
**Pattern:** [Tool / Process / Navigation / Mindset / Philosophy] (skills only)
**Workflow:** [numbered phases or key steps, one line each]
**NEVER rules:** [count] covering [topics]
**References:** [list references/ files, or "none"]
```

**Drift check**: compare the frontmatter `description` field against the actual implementation. If they diverge, surface the discrepancy:

```text
Drift detected: [what the description says] vs [what the artifact actually does]
(s)uggest fixes / (i)gnore and continue
```

On `(s)`: produce a corrected description and add it to the Phase 1 change list as item 0. On `(i)`: proceed without changing the description.

Confirm with user: `Does this match your understanding? (y)es / (n)o`

On `(n)`: ask what's incorrect, revise the recap, and re-confirm before proceeding.

---

## Phase 1 — Change Elicitation Loop

**Goal**: A numbered change list that is specific, unambiguous, and consistent with the existing artifact. Do not touch the file until the list is confirmed: an edit written from an ambiguous request has to be undone by hand, and the undo is where expert lines get lost.

**Read the evidence first.** If `evals/` results, `.ai-forge/benchmarks/` or `.ai-forge/history/` entries, or run transcripts exist for this artifact, read them before asking what to change. When `ai-forge-audit` is installed and the repo has `.ai-forge/baseline.json`, run `node <skills root>/ai-forge-audit/scripts/scan-repo.cjs` from the repo root (it reads that baseline) and load every finding whose `skill` field is this artifact's name as a draft change. Observed friction beats recalled friction — only one of them is in the transcript. When `.ai-forge/candidates/<name>/` holds candidate runs, read them too: a rejected candidate's `fixed` assertions are repairs worth re-proposing without its `broken` ones, and the benchmark's `priority_order` names the eval to fix first.

**MANDATORY — READ [`references/iteration-guide.md`](references/iteration-guide.md)** before eliciting: how to size the change (iterate vs redesign), and how to translate a reported symptom into an actual edit.

If the change is a redesign — wrong phases, wrong scope, over half the body moving — say so and hand off to `ai-forge-create` rather than patching.

Two change types have their own procedure — load the reference only for that type:

- **Two skills do the same job** (an audit `same_job` row, or found in Phase 0) → [`references/conflict-resolution.md`](references/conflict-resolution.md): merge, or one joint worked example in each. Its acceptance test is a co-load eval case, which `ai-forge-eval` defines.
- **Harden** — move a mature skill's fixed step order and gates into a script, when its lifecycle tier in `.ai-forge/history/` is `mature` or `proficient`, or the user says it runs often → [`references/harden.md`](references/harden.md).

### Loop

Elicit changes, paraphrase back with the updated change list and consistency check, then ask:

```text
(c)ontinue / (r)evise
```

On `(r)`: collect more input, update the change list, loop again.
On `(c)`: lock the numbered list and proceed to Phase 2.

After each response, produce:

```text
## Proposed changes

1. [Change — specific enough to apply unambiguously]
2. ...

## Consistency check

[ ] Rule conflict: [conflicting rule text, or "none"]
[ ] Duplicate guidance: [overlapping section, or "none"]
[ ] Principles violation: [issue, or "none"]
[ ] Scope unclear: [vague term that needs scoping, or "none"]
```

### What triggers each consistency flag

**Rule conflict**: a new NEVER contradicts an existing one, or a new step breaks the flow order. **Duplicate guidance**: ask "merge or replace?". **Principles violation**: a NEVER with no WHY or INSTEAD, or a rule that restates default behavior. **Scope unclear**: "make it shorter", "improve it" — resolve to named sections or criteria before the item joins the list.

Loop does not advance on ambiguity, and all four checks run every iteration — "add a NEVER rule" sounds trivial and frequently introduces a rule conflict. Every item in the confirmed list must be independently actionable.

**One behavior per iteration** (why: iteration guide). When the artifact has an `evals/` suite, re-run it with `ai-forge-eval` after each behavior change and treat a failure as a regression; a list of independent wording fixes may run once, after Phase 3.

---

## Phase 2 — Apply Changes

Invoke `ai-forge-apply` on the confirmed change list from Phase 1. Apply each item the user approves; skip declined items. After apply completes, show a concise diff summary:

```text
## Changes applied

- [file]:[lines] — [one-line description]
```

If apply applied zero changes, do not run Phase 3 — judging an unchanged file returns the same grade. Show apply's last status board and offer `(r)evise change list / (q)uit`.

If a change added or removed a phase, a decision tree, or the NEVER list, run the decision tree in `ai-forge-create/references/skill-patterns.md` again (skills) and confirm the pattern in the recap still holds; a different pattern is a redesign — say so and hand off to `ai-forge-create`.

**Line limits**: skill body ≤ 200 lines; agent body ≤ 300 lines — the whole body loads on every invocation, and the judge marks a longer one down. An overflow moves to `references/` as a new change item through `ai-forge-apply`, never as an unapproved edit.

---

## Phase 3 — Judge & Apply

For a skill, first run `node <skills root>/ai-forge-update/scripts/prior-guard.cjs --check <skill-dir> --strict` from the repo root; on exit 10, READ [`references/prior-protection.md`](references/prior-protection.md) and restore the line or release it with run evidence before judging. Invoke `ai-forge-judge` on the modified artifact — never skip it: an added rule can contradict an older one or push the body past its limit, and only a read of the whole file shows it. Its items are labelled `[defect]` or `[suggestion]`. No defects → the report has no question: go to Phase 4 and list the suggestions in the close-out, applied only when the user asks. With defects it ends with one question — `Step through the defects with ai-forge-apply? (y)es / (n)o` — and that is the only prompt on that turn; do not ask it again. On `(y)`: invoke `ai-forge-apply` on the defects; applied findings are a behavior change (the judge grades the text, not the behavior), so re-run the `evals/` suite and report it in the close-out's **Eval** field; then proceed to Phase 4. On `(n)`: treat it as zero findings applied and use the prompt below.

If apply applied zero findings (every item skipped or marked obsolete), surface:

```text
No judge findings applied — (a)ccept current grade / (r)evise scope / (q)uit
```

On `(a)`: go to Phase 4 with the current grade. On `(q)`: stop; the Phase 2 changes stay. On `(r)`, return to Phase 1 with the judge report's improvement list pre-loaded as draft — twice at most; a third `(r)` means the scope is wrong, so stop and say so.

If apply stalls on an item (same rejection after 3 revisions), surface:

```text
Stuck on [item] — (a)ccept current state / (r)evise scope / (s)kip
```

`(a)` keeps the item's last edit, `(s)` undoes it and marks it skipped — apply continues either way; `(r)` is the `(r)` above. No user → `(s)`.

---

## Phase 4 — Save & Close

`ai-forge-apply` wrote each approved change to the artifact's own path in Phases 2 and 3. Confirm the file on disk holds them — `git diff --stat <path>` in a git repo, or re-read the changed lines; on `(q)uit`, the applied changes stay and the close-out lists them.

Print the close-out:

```text
## ai-forge-update — done

**File:** [path] ([N] lines, pattern: [Tool/Process/...])
**Applied:** [count] / [total] proposed changes
**Judge:** [grade] — [N defects fixed / M open] · [K suggestions listed, not applied] · [done / not done]
**Eval:** [pass counts after the change / "no suite" / "not run — reason"]
**Prior record:** [recorded / checked clean / findings / not taken — reason]
**Assumptions:** [each choice made with no user, or "none"]
```

---

## NEVER

- **NEVER remove or generalize a protected line because it reads better or a judge finding says so**
  **Instead:** Keep it, or release it with `prior-guard.cjs --release` and a cited run.
  **Why:** The lines furthest from the model's default are the expert content; a rewrite with no run behind it deletes them and the grade goes up.

- **NEVER apply Phase 2 changes outside ai-forge-apply**
  **Why:** With a user present, per-item approval is their only veto point before the file is written; with none, apply still keeps the undo and evidence checks.
