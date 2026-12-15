# Measurement

What an eval run must record before its pass rate means anything about the artifact. Loaded in Phase 2.

## Contents

- [Was the artifact read](#was-the-artifact-read)
- [Natural arm](#natural-arm)
- [Mechanism labels](#mechanism-labels)
- [Two-stage gate](#two-stage-gate)
- [Reproduce check](#reproduce-check)
- [Co-load case](#co-load-case)
- [Library mode](#library-mode)
- [Observed actions](#observed-actions)
- [Lifecycle](#lifecycle)

## Was the artifact read

A with-artifact run can pass without the artifact ever entering its context. The pass is then a fact about the model, and keeping, cutting, or praising the artifact on that evidence is wrong in every direction.

Record `skill_read` on every with-artifact and natural trial:

| Value | When |
|---|---|
| `true` | The transcript shows the artifact loaded: a skill-tool call naming it, a file read of its `SKILL.md`, or (agents) its instructions in the system context |
| `false` | The transcript is available and shows no load |
| `null` | No transcript, and no usage log entry — unknown |

Sources, in order: the run's transcript; `.ai-forge/usage/skill-opens.ndjson` when the usage hook is installed (match on the run's session id); the subagent's own statement of which files it read (weakest — mark it in the report). Never infer `true` from a good output.

Text that never entered context is **UNMEASURED**. Never cut it and never credit it on that run. Change how it loads, then measure again.

## Natural arm

The with-artifact arm tells the run to use the artifact, so it measures "does it work when loaded". It cannot measure "does it load". Add a third arm when the artifact is a model-invoked skill:

- **`natural`** — same prompt, artifact installed where the harness discovers it, **no** instruction to use it.

`natural` trials carry `skill_read` and `pass_rate`. A skill that passes when forced and opens in under half of natural runs is reported in `routing_warnings`. The fix is in the description or the residency tier (a file-scoped rule, `paths:`), not in the body.

## Mechanism labels

`aggregate-benchmark.cjs` labels each eval and the run:

| `mechanism` | Meaning | Gate |
|---|---|---|
| `effective` | Read, and the with-arm beats the baseline | — |
| `neutral` | Read, no difference | Fails a staged gate (no net gain) |
| `counterproductive` | Read, and the with-arm is worse, or an assertion passes only without it | Fails |
| `none` | No with-artifact run read it — skill bypass | Fails: the pass rate is unmeasured |
| `unmeasured` | `skill_read` was not recorded | No verdict; say so in the report |

## Two-stage gate

For a candidate change to an existing artifact (baseline = snapshot of the current version), spend little until the change shows promise:

1. **Screen** — 2 trials per arm, `--stage screen`. Verdict `proceed` needs a net gain and no eval degraded past `--max-regression`. `stop` ends the work on this change.
2. **Confirm** — 3 trials per arm, `--stage confirm`. Adds the full gate (minimum pass rate, flaky, regression vs prior). Verdict `retain` or `reject`.

Keep a change only on `retain`. A change that helps one eval and degrades another is rejected — the aggregate hides the trade.

A rejected variant that fixed one eval is still information. Aggregate it with `--candidate <id>`: the run is stored under `.ai-forge/candidates/<artifact>/<id>.json` with the assertions it `fixed` and `broken` against the active benchmark, and the active benchmark and history stay untouched. `partial_repair: true` marks a candidate that fixed something and broke something — the next attempt takes its fixed steps and leaves the rest. Only a version with a `confirm` pass replaces the artifact; a candidate file is never a release.

**What to repair first.** With history, each eval carries `priority` = |its pass rate − the artifact's long-run success rate|, and `summary.priority_order` lists evals by it. The eval furthest from the artifact's norm is the most informative one: start there, not at the lowest score. Give each eval a `category` so `by_category` shows whether a change moved one kind of task or all of them.

## Reproduce check

An artifact authored in this session was tested by an agent that had the authoring conversation, the scratch files, and the half-built workspace. A fresh session has none of them.

Run once before the first ship, and after any change to bundled scripts:

1. Copy the frozen artifact directory — nothing else — into an empty scratch directory.
2. Spawn a fresh subagent whose brief contains only the eval prompt and the path of the copy. No summary of what the artifact does, no hints from this conversation.
3. Grade it with the same assertions.

A case that passes in-session and fails here names a dependency on leftover state: an unstated input path, a file the authoring session created, a step the author did by hand. Fix the artifact (state the path, ship the script, add the checkpoint), never the brief.

No subagents on this host → mark the result `⚠ reproduce check skipped — no fresh context available`. Do not claim it.

## Co-load case

When `ai-forge-audit` reports a same-job pair, a single-skill eval cannot see the failure: each skill passes alone. Add one case with `"co_load": ["<other-skill>"]`:

- Both skills are available to the run.
- Assertions are the **exclusive rules** of each skill — rules only one of the two states. Two or three per skill.
- Pass means rules from both sides hold in the same output.

Takeover shows as every assertion from one skill passing and every assertion from the other failing. This case is the acceptance test for a merge or a joint worked example.

## Library mode

The with-artifact arm hands the model one skill. A deployed skill competes with every other installed skill, and with memory. Three access levels, each a harder test:

| Arm | The run gets | Measures |
|---|---|---|
| `with_artifact` | This skill, with an instruction to use it | Whether the content works once read |
| `natural` | This skill installed, no instruction | Whether the description triggers |
| `library` | The whole installed roster, no instruction | Whether it triggers against competitors, and whether a competitor's rules interfere |

A `library` trial records `skill_read` and `opened_first` — the name of the first skill the run opened, or `null`. Add `"memory": "on"` or `"off"` when the harness has a memory feature and you ran both.

`--mode library` turns the arm into a gate: it fails when an eval has no library trial, when under half the library trials read the skill (trigger miss — fix the description, not the body), or when the library pass rate is more than `--max-regression` below the with-artifact rate (interference — find the competitor in `misrouted` and resolve it as a same-job conflict). A memory-on rate under the memory-off rate is a routing warning.

Opt-in. Run it only where the harness discovers skills by itself in the spawned run; a subagent that is handed a list of skill files is a `natural` arm with extra text, and the number means nothing. Say which one you ran.

## Observed actions

To pair the static capability scan with what a run did, record on each non-baseline trial:

```json
"observed": { "commands": ["curl", "git push"], "network": ["api.example.com"],
              "writes_outside": ["~/.config/x"], "env_reads": ["API_TOKEN"] }
```

Take the values from the transcript or a tool-call hook log, not from the run's own summary. Then `node <skills root>/ai-forge-audit/scripts/scan-repo.cjs --trace <trials.json> --skill <name>` reports what was observed and not declared. Runs with no `observed` field are reported as not traced.

## Lifecycle

With `--state .ai-forge`, the script appends every run to `.ai-forge/history/<artifact>.json` and rolls up:

| Field | Definition |
|---|---|
| `measured_runs` | Runs where the artifact was read |
| `utility` | Mean over measured runs of `0.5 + delta`, clamped to 0–1. 0.5 is no lift |
| `tier` | `budding` (0 measured runs) → `growing` (≥1) → `mature` (≥4, success ≥0.70) → `proficient` (≥10, success ≥0.85) |
| `retire_recommended` | Utility under 0.35 after ≥2 measured runs, or ≥2 counterproductive runs |

Unread runs never count toward retirement. On `retire_recommended`, tell the user and stop — retirement is their decision. When they agree, record the name with `ai-forge-audit`'s `scan-repo.cjs --retire`, so a later authoring run does not rebuild the same skill under the same name.
