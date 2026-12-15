# Benchmarking

Statistical extension of the five-phase eval. Loaded only in **Benchmark mode** (repeated trials, persisted trend, regression gating). Skip for single-run behavioral eval.

## Contents

- [Run order](#run-order)
- [Trial protocol](#trial-protocol)
- [Aggregation](#aggregation)
- [Flaky detection](#flaky-detection)
- [Gating thresholds](#gating-thresholds)
- [Stale-guard (artifact hash)](#stale-guard-artifact-hash)
- [Trial-results schema (agent writes)](#trial-results-schema-agent-writes)
- [benchmark.json schema (script writes)](#benchmarkjson-schema-script-writes)
- [Running the aggregate script](#running-the-aggregate-script)

## Run order

- **Trials** — each eval runs N times (default 3). A candidate change gates in two stages: `--stage screen` at 2, then `--stage confirm` at 3. Per eval, spawn all N trials of every arm in ONE message, drain that eval's notifications capturing `<usage>` per Phase 2, then move to the next eval. Never spawn every eval's trials at once.
- **Aggregate** — from the repo root, `node <skill-dir>/scripts/aggregate-benchmark.cjs --trials <scratch.json> --artifact <path> --state .ai-forge` returns per-eval mean/std-dev, flaky and discrimination flags, deltas vs prior, lifecycle, and a gate verdict; `--candidate`: `measurement.md`, Two-stage gate; `--mode library`: `measurement.md`, Library mode. If it **cannot run** (no `node`, script missing, usage error), report the raw per-trial results with `⚠ no aggregate — validator unavailable: <reason>` and do not hand-compute a gate verdict; a gate verdict is a claim about statistical significance and must not be estimated. A verdict of FAIL always blocks.
- **Persist** — `--state` writes `.ai-forge/benchmarks/<artifact-name>.json` and appends `.ai-forge/history/<artifact-name>.json`; commit both.
- **Report** — Phase 5 table with mean±std-dev columns plus `mechanism` and the gate verdict. On gate fail, verdict is "regressed — not ready". On `lifecycle.retire_recommended`, ask the user.

## Trial protocol

- Run each eval **N times** (default 3). More trials → tighter variance estimate; 3 is the floor for a meaningful std-dev.
- Per eval, spawn all N trials of every arm (2N subagents — N with-artifact, N baseline — or 3N with a natural arm) in **one** message. Drain that eval's notifications, capturing each `<usage>` block on arrival (Phase 2), then move to the next eval.
- Do **not** spawn every eval's trials at once: a 3-eval × 3-trial suite is 18 subagents (27 with a natural arm), and interleaved notifications make per-arrival `<usage>` capture unreliable. Bounded batching (2N or 3N per eval) keeps it tractable.
- Identical prompt across every trial and every arm — only the artifact instruction differs (see the eval NEVER rules).

## Aggregation

Per eval, per arm, collect the N trials' `pass_rate`, `tokens`, `duration_ms`. Compute:

- **Mean** — arithmetic mean of the N values.
- **Std-dev** — *sample* standard deviation (n−1 denominator). With n < 2, std-dev is 0.
- **Delta** — `with_artifact.pass_rate_mean − baseline.pass_rate_mean`.

`null` usage fields (notification lacked a `<usage>` block) are excluded from that metric's mean; pass_rate is always present (from the assayer). The `aggregate-benchmark.cjs` script does all of this — do not compute by hand.

## Flaky detection

An eval is **flaky** when its with-artifact `pass_rate_std` exceeds `max_flaky_std` (default 0.2). Flaky evals gate a benchmark: a skill that passes inconsistently is not shippable even if its mean is high. Report the flag; recommend more trials or a scope/trigger fix.

## Gating thresholds

Defaults (override via script flags):

| Threshold | Flag | Default | Gate fails when |
|---|---|---|---|
| Min pass rate | `--min-pass-rate` | 0.8 | any eval's with-artifact `pass_rate_mean` < it |
| Max flaky std | `--max-flaky-std` | 0.2 | any eval's with-artifact `pass_rate_std` > it |
| Max regression | `--max-regression` | 0.1 | any eval regresses vs prior by more than it (same artifact only) |
| Bypass | — | — | no with-artifact trial of an eval has `skill_read: true` while at least one has `false` |
| Net gain | `--stage` | off | with a stage set: summary delta ≤ 0, or any eval's delta < −`max_regression` |
| Stage trials | `--stage` | off | fewer than 2 (`screen`) or 3 (`confirm`) trials per arm |
| Library | `--mode library` | off | an eval has no `library` trial; library read rate < 0.5; or with-artifact minus library pass rate > `max_regression` |

At `--stage screen` the minimum-pass-rate and flaky gates are skipped: two trials cannot carry them. Stage verdicts are `proceed` / `stop` and `retain` / `reject`. See [`measurement.md`](measurement.md) for when to use each.

Gate fail → verdict **"regressed — not ready"** (we do not publish; the gate blocks the "ready" verdict, nothing external).

## Stale-guard (artifact hash)

The script stores a SHA-256 of the artifact file in `benchmark.json`. On the next run it compares hashes:

- **Hash unchanged** → vs-prior deltas are real drift; the regression threshold gates.
- **Hash changed** → the artifact was edited; vs-prior deltas are labelled `"artifact_changed": true` and do **not** gate on regression (you expect change). Absolute thresholds (min pass rate, flaky) still gate.

This prevents the failure of silently comparing two different artifacts as if they were the same skill over time.

## Trial-results schema (agent writes)

Write the captured trials to a scratch JSON, then pass its path to the script:

```json
{
  "artifact": "ai-forge-recap",
  "artifact_path": ".claude/skills/ai-forge-recap/SKILL.md",
  "n_trials": 3,
  "evals": [
    {
      "eval_id": 1,
      "prompt": "<eval prompt>",
      "trials": [
        { "trial": 1, "arm": "with_artifact", "pass_rate": 0.8, "tokens": 12000, "duration_ms": 14200,
          "skill_read": true,
          "expectations": [ { "text": "output has a Phase 1 header", "passed": true } ] },
        { "trial": 1, "arm": "baseline",      "pass_rate": 0.4, "tokens": 9000,  "duration_ms": 9100,
          "expectations": [ { "text": "output has a Phase 1 header", "passed": false } ] }
      ]
    }
  ]
}
```

`tokens` = `subagent_tokens`, `duration_ms` from each notification's `<usage>` block; use `null` when absent.

`skill_read` is `true`, `false`, or `null` (unknown) on `with_artifact` and `natural` trials. `arm` may also be `"natural"` — the artifact installed, no instruction to use it. Natural trials feed `routing_warnings` and never the gate. Trial files without `skill_read` still aggregate; their `mechanism` is `unmeasured`.

Optional fields: `category` on an eval (free text; rolled up in `by_category`); `arm: "library"` trials with `skill_read`, `opened_first`, and `memory` (`"on"`/`"off"`); `observed` on any non-baseline trial. [`measurement.md`](measurement.md) defines them.

`expectations` is optional but worth including — it is the per-assertion grading from the assayer, verbatim (`text`, `passed`, `evidence`). When present in both arms, the script classifies each assertion by whether it actually discriminates between them:

| Verdict | Meaning |
|---|---|
| `discriminating` | Passes with the artifact, fails without — real signal |
| `non_discriminating` | Passes in both arms; measures the model, not the artifact |
| `broken_or_unreachable` | Fails in both arms; broken assertion or beyond model capability |
| `artifact_hurting` | Passes without the artifact but fails with it — **gates the benchmark** |
| `flaky` | Inconsistent across trials |

Non-discriminating assertions are the quiet failure: a suite made of them reports a healthy pass rate while measuring nothing. They surface in `assertion_warnings` rather than gating, since replacing them is an authoring decision.

## benchmark.json schema (script writes)

```json
{
  "artifact": "ai-forge-recap",
  "artifact_hash": "sha256:…",
  "timestamp": "2026-07-09T12:00:00.000Z",
  "n_trials": 3,
  "thresholds": { "min_pass_rate": 0.8, "max_flaky_std": 0.2, "max_regression": 0.1 },
  "evals": [
    {
      "eval_id": 1,
      "with_artifact": { "pass_rate_mean": 0.8, "pass_rate_std": 0.0, "tokens_mean": 12000, "duration_ms_mean": 14000 },
      "baseline":      { "pass_rate_mean": 0.4, "pass_rate_std": 0.0, "tokens_mean": 9000,  "duration_ms_mean": 9100 },
      "delta_mean": 0.4,
      "flaky": false,
      "mechanism": "effective"
    }
  ],
  "summary": { "with_pass_rate_mean": 0.8, "baseline_pass_rate_mean": 0.4, "delta_mean": 0.4, "read_rate": 1, "mechanism": "effective" },
  "stage": { "name": "confirm", "trials_per_arm": 3, "verdict": "retain" },
  "gate": { "passed": true, "failures": [] },
  "routing_warnings": [],
  "lifecycle": { "runs": 4, "measured_runs": 4, "success_rate": 0.8, "utility": 0.9, "harmful_runs": 0, "tier": "mature", "retire_recommended": false, "reasons": [] },
  "comparison": { "prior_timestamp": "…", "artifact_changed": false, "regressions": [] }
}
```

The payload also carries, when the inputs allow: `summary.delta_interval` (95% bootstrap interval of the mean delta over evals, 2,000 resamples, `--seed` fixes it; needs ≥ 2 evals — an interval that spans 0 means the lift is not shown, whatever the mean), `summary.priority_order` and per-eval `priority` (needs history), `by_category`, `library` (with `--mode library` or library trials), and `candidate` (with `--candidate`).

## Running the aggregate script

```bash
node scripts/aggregate-benchmark.cjs \
  --trials <scratch-trial-results.json> \
  --artifact <path-to-artifact-file> \
  --state .ai-forge [--stage screen|confirm]
```

- `--state <dir>` reads the prior run from `<dir>/benchmarks/<artifact-name>.json`, writes the new payload there, and appends the run to `<dir>/history/<artifact-name>.json`. State lives in the sidecar, never in the artifact directory.
- Without `--state` the script writes nothing: the payload prints to stdout only, `--prior <file>` names the comparison run, and there is no `lifecycle` block.
- `stage` and `lifecycle` appear in the payload only when `--stage` and `--state` are passed.
- `--candidate <id>` (needs `--state`) writes only `<dir>/candidates/<artifact-name>/<id>.json`: per-eval `fixed` and `broken` assertion lists against the active benchmark, and `candidate.partial_repair` / `candidate.promote`. The active benchmark, the history, and the lifecycle are not written. `promote` is true only with `--stage confirm`, a passed gate, and nothing broken.
- `--mode library` adds the library gate. Any other `--mode` value, or a `--candidate` id outside `[A-Za-z0-9._-]`, exits 2.
- Errors (bad JSON, missing artifact) go to stderr with exit 1.
