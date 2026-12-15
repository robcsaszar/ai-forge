# Prior protection

Which lines of a skill the model would not have written on its own, and how to keep an update from smoothing them away. Loaded in Phase 0 when the artifact is a skill and no record exists, and in Phase 3 when the check reports a finding.

## Contents

- [Why](#why)
- [Record](#record)
- [Check](#check)
- [Release](#release)
- [Limits](#limits)

## Why

A rewrite with no run feedback pulls the text toward what the model writes by default. The lines that differ most from that default — an exact flag, a threshold, an order that looks wrong and is right — are the lines the skill exists for, and they are the first to be reworded into something generic. A grade does not see the loss: the smoother text scores the same or higher.

## Record

1. **Sample the prior before reading the skill body.** Give a fresh subagent only the skill's `name` and a one-line topic in your own words. Ask it to write the skill it would ship. It must not see the body, the description, or the references: a sample that saw the skill is a paraphrase, and every line then looks like prior.
2. Save the draft to a scratch file.
3. Run, from the repo root:

```sh
node <skills root>/ai-forge-update/scripts/prior-guard.cjs --record <skill-dir> --prior <draft.md> --model <model-id>
```

The script writes `.ai-forge/protected/<name>.json`: each body line with no sentence in the draft at token overlap ≥ 0.5, or with a backtick literal the draft does not contain. `--threshold` moves the overlap bar. The record names the model: a prior is a property of one model, so re-record when the default model changes.

No subagent available → skip the record and say so in the close-out. Do not sample the prior in the session that has read the skill.

## Check

```sh
node <skills root>/ai-forge-update/scripts/prior-guard.cjs --check <skill-dir> --strict
```

| Finding | Meaning | Action |
|---|---|---|
| `protected_line_removed` | A recorded line is in neither the body nor `references/*.md` | Restore it, or release it with evidence |
| `protected_line_changed` | A recorded line survives reworded (overlap ≥ 0.6) | Compare the two; restore every literal, number, and order the rewording dropped |
| `stale_record` | The record is for an earlier body with many lines gone | Re-record after the update closes |

`recorded: false` means no record exists: nothing is protected, and the check passes. Exit 10 with `--strict` on any finding.

A line moved into `references/` counts as present. A line generalized in place does not.

## Release

A protected line is not frozen. It is released by evidence that it does not carry behavior:

- a run that read the skill and failed **because of** the line, or
- two measured runs, with and without the line, and no difference on the assertion that covers it.

```sh
node <skills root>/ai-forge-update/scripts/prior-guard.cjs --release <skill-dir> --line <hash> --evidence "<run id and what it showed>"
```

"Reads better", "is redundant", and a judge finding with no run behind it are not evidence. Without evidence the line stays, and the change item is marked obsolete.

## Limits

- The prior sample is a model call. The record step cannot run in CI; the check step can.
- Token overlap is lexical. A line the model would write in different words is recorded as protected; the cost is one unneeded confirmation.
- One sample is one draw. A line absent from one draft can appear in another. Protection errs toward keeping text.
