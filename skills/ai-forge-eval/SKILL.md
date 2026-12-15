---
name: ai-forge-eval
description: "Behavioral eval for skills and agents — whether the artifact actually changes model behavior, and whether its description triggers. Use when verifying a skill or agent works in practice, or when tracking its performance across repeated runs to catch regressions. Triggers are test this skill, test this agent, does this skill work, behavioral eval, run eval, benchmark, track regression, verify outputs, does the skill trigger, trigger eval. Don't use for rubric-only scoring (ai-forge-judge), or for tests and performance benchmarks of application code."
---

# AI Forge Eval

Rubric scoring (ai-forge-judge) tells you if an artifact is well-written. Eval tells you if it works.

Works for SKILL.md (skills) and .agent.md (agents). Same phases; Phase 2 setup differs by artifact type. Per eval per trial: one run and one grader subagent per arm (two arms; three with a natural arm).

| Route | Runs |
|---|---|
| Quick check | Phases 0–3 and 5 (no 3b) on one eval, one trial per arm; report it as a single run |
| Edit check | Phases 0–5, baseline = snapshot |
| Benchmark | Phases 0–5 with trials, then Benchmark mode |
| Trigger check | Phase 6 only |

Pick the route from what can be checked, first match: the user asks to benchmark or track a trend → Benchmark; asks whether it triggers → Trigger check; the artifact was edited and a prior version exists (git history or a snapshot) → Edit check; otherwise → Quick check.

---

## Phase 0 — Load or Write the Suite

**MANDATORY — READ [`references/eval-suite.md`](references/eval-suite.md)** for the on-disk format, the trigger protocol, and the assertion-discrimination table.

Check for `evals/evals.json` beside the artifact.

- **Present** — load it and skip to Phase 2. Add cases if coverage is thin; never silently replace existing ones, or the trend breaks.
- **Absent** — author it in Phase 1 and write it to `evals/evals.json` before spawning anything.

A suite that lives only in this conversation cannot detect a regression next month.

---

## Phase 1 — Write Evals

Write 2–3 eval cases. Each eval is a realistic prompt plus 3–5 assertions.

Prefer prompts drawn from a baseline probe (`ai-forge-create` Phase 1b) over the artifact's own stated triggers — assertions written from the artifact can only confirm it does what it claims. Carry each capture into the scenario's `baseline_failure` field.

**For skills**: prompts that should activate the skill naturally. Assertions check skill-specific behaviors (e.g. "output includes a Phase 1 recap", "NEVER rule format has WHY and INSTEAD").

**For agents**: prompts covering the agent's stated scope. Assertions check observable behaviors — files created, tools called, tone constraints, scope limits (e.g. "did not modify files outside src/lib/", "opened a PR", "commit message starts with 'refactor:'").

---

## Phase 2 — Spawn Parallel

For each eval, spawn **every arm in the same message** — with-artifact, baseline, and natural when run — never sequentially.

**With-artifact run**: give it the eval prompt. For skills: add "Use the `<skill-name>` skill for this task." For agents: paste the agent's full instructions as the system context.

**Baseline run**: depends on what is being measured.

- **New artifact** — identical eval prompt (a changed prompt confounds the delta), no skill instruction, no agent context. Plain assistant response.
- **Improving an existing artifact** — snapshot the version before the edit (`cp -r <path> <scratch>/snapshot/`, `<scratch>` being a temp directory outside the repo; already edited → build it from the prior revision with `git show <rev>:<file>`), then point the baseline at the snapshot: its brief names the scratch path, and it must not load the installed skill of that name, or the delta reads zero. "No artifact" is the wrong control when the question is whether the change helped; it measures the artifact's existence, not the edit.

Record `skill_read` on every baseline: one that read the installed skill is contaminated — discard it and re-run.

**MANDATORY — READ [`references/measurement.md`](references/measurement.md)** before spawning — on the quick check and edit check routes only its first two sections (Was the artifact read, Natural arm); the rest in Benchmark mode or for the reproduce check. Record `skill_read` (`true`/`false`/`null`, from the transcript) on every with-artifact trial. For a model-invoked skill add a **natural** arm in every mode: same prompt, no instruction to use it. It feeds routing warnings, never the delta.

**Capture immediately on completion**: when each task notification arrives, record which run it was (plus trial index in benchmark mode) and read `duration_ms` and `subagent_tokens` from its `<usage>` block. An agent's result and its `<usage>` block can arrive in two separate messages, so a hand-back without usage is not yet a missing measurement — record `null`, and overwrite it if a later notification for that same task id carries the block. Never substitute a wall-clock guess. This data exists only at notification time and cannot be reconstructed afterward.

Store per eval: `with_artifact` and `baseline` output text, plus `duration_ms`, `tokens`, and `skill_read` for each arm. A single run is reported, not saved; only benchmark mode persists.

---

## Phase 3 — Grade

MANDATORY READ: [`agents/assayer.md`](agents/assayer.md)

For each eval, spawn a subagent with `agents/assayer.md` as its brief for each output (arbiter and refiner run the same way). No subagents on this host → run arms and grading inline; mark the result `⚠ self-graded`. Pass:

```text
Output: <output text>
Expectations:
- <assertion 1>
- <assertion 2>
```

The assayer returns `text`, `passed`, `evidence` per expectation (`agents/assayer.md`). Reject output with other field names (`name`, `met`, `details`): aggregation reads them exactly, and a wrong name gives a wrong pass rate with no error.

Compute `pass_rate = passed / total` per run.
Compute `delta = with_artifact.pass_rate - baseline.pass_rate`.

Then **classify each assertion** by how it behaves across both arms, per the table in [`references/eval-suite.md`](references/eval-suite.md). A suite whose assertions all pass in both arms reports a healthy pass rate and tells you nothing.

A with-artifact run that never read the artifact is a **skill bypass** — `mechanism: none`, unmeasured, evidence of nothing. For runs that did read it: did the run follow the artifact, or reach the right answer despite it? Work the artifact caused that produced nothing is a cut candidate.

---

## Phase 3b — Human Review

Before the analysis of Phases 4 and 5, put the raw outputs in front of the user.

Fill [`assets/eval-review.html`](assets/eval-review.html) — substitute `__ARTIFACT_NAME__` and `__EVAL_DATA__` (a JSON array of `{id, name, prompt, with_artifact, baseline, assertions}`) and write it as `<scratch>/eval-review.html`, never into the skill directory. Surface it with a file-delivery tool if available; otherwise give the user the path. The page exports `feedback.json`; ask for its path and read it when they're done.

The model grading its own artifact's output is the weakest signal here — a human glance catches what no assertion was written to catch. Skip only on the quick check route or if the user declines. With no user present, write the file, do not wait, and report the review as pending.

---

## Phase 4 — Compare (optional)

MANDATORY READ: [`agents/arbiter.md`](agents/arbiter.md) — load only when Phase 4 runs.

**Run Phase 4 when** (never on the quick check route): two versions are compared, any eval's delta is past ±0.1, or evals conflict (one delta positive, another negative).

**Skip when**, unless two versions are compared: every delta is within ±0.1, or the user requested grades only.

Arbiter input: Output A (unlabeled), Output B (unlabeled), expectations list. Record which was which for Phase 5.

Arbiter returns: content score (1–5), structure score (1–5), winner (A/B/tie), rationale, strengths/weaknesses per side.

**Ship gate when comparing two versions** (benchmark mode: the `--stage confirm` verdict gates instead): ship only if the new version **wins or ties every scenario, and wins at least one**. A version that wins big on one case and loses on another has traded one failure for a different one — that is not an improvement, and the aggregate delta will hide it.

---

## Phase 5 — Analyze + Report

MANDATORY READ: [`agents/refiner.md`](agents/refiner.md) — load only if Phase 4 ran.

If Phase 4 was skipped: go directly to benchmark table.

Refiner input: arbiter output + label mapping `{ "A": "with_artifact", "B": "baseline" }` (or reversed). Do not give the refiner the artifact or its path: it reasons from the two outputs, so its suggestions name behaviors, not sections. Refiner explains why winner beat loser and surfaces 1–3 prioritized improvements.

**Render benchmark table** — one row per eval plus an `Avg` row, columns `Eval | with_artifact | baseline | natural (when run) | delta | duration_ms (with / base)`, pass counts and percentages per arm. Append any non-discriminating or hurting assertions flagged in Phase 3, then the refiner's improvement suggestions if it ran.

If delta is negative on any eval, flag: "Artifact may be hurting performance — review trigger phrasing or scope constraints."

Before the first ship: the **reproduce check** (`references/measurement.md`).

---

## Phase 6 — Trigger Check

Behavioral evals answer "does it work when invoked." This answers "does it get invoked" — the more common failure, and invisible to every phase above.

Run when the suite has a `triggers` block, or offer it after Phase 5. Protocol, 60/40 holdout split, and query-quality bar: READ `references/eval-suite.md` if Phase 0 did not load it. Run each query as a natural-arm subagent — the query alone, no instruction to use the artifact — and read `skill_read` from its transcript: `true` means it fired.

Report recall and precision per split (train and held-out) plus the specific misses and false positives. Low recall → widen the description; low precision → add negative triggers.

---

## Benchmark mode

Trigger when the user asks to benchmark, track regression, or gate on trend.

MANDATORY READ: [`references/benchmarking.md`](references/benchmarking.md) before running — trial protocol, aggregation formulas, gating thresholds, and the trial-results + `benchmark.json` schemas live there. Do NOT load it for a plain single-run eval.

Its **Run order** section gives the four steps: trials (default 3 per arm; a candidate change gates at `--stage screen` then `--stage confirm`), aggregate with `scripts/aggregate-benchmark.cjs`, persist under `.ai-forge/`, report. If the script cannot run, report raw per-trial results with `⚠ no aggregate` and no gate verdict. A verdict of FAIL always blocks.

---

## NEVER

- **NEVER spawn a trial's arms sequentially**
  **Instead:** All arms of each trial in the same message. In benchmark mode, all N trials for one eval go in one message; different evals may batch sequentially.
  **Why:** Arms run apart see different load, and the delta then measures the load.

- **NEVER report a single trial as a benchmark**
  **Instead:** In benchmark mode run at least N=3 trials so mean and std-dev are meaningful.
  **Why:** A lone pass_rate looks precise but hides flakiness — a skill that truly passes a third of the time can read 100% or 0% on one trial.

- **NEVER weaken a scenario that a with-artifact run failed**
  **Instead:** Strengthen the body until the run passes the scenario as written.
  **Why:** The scenario is the record of a real failure. Softening it makes the eval green while the failure it was built to catch survives untouched.

- **NEVER tune a description against the held-out trigger queries**
  **Instead:** Iterate on the train split; look at held-out only to select the final version.
  **Why:** A description tuned against its own test set scores well and generalizes worse — you lose the only unbiased estimate you had.

