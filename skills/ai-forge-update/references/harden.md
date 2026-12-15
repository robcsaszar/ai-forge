# Harden

Moving a skill's control flow out of prose and into a script. Loaded when the change is a harden request, or when lifecycle history marks a multi-step skill `mature` or `proficient`.

## Contents

- [When it pays](#when-it-pays)
- [What moves and what stays](#what-moves-and-what-stays)
- [Procedure](#procedure)
- [The hash key](#the-hash-key)
- [Limits](#limits)

## When it pays

Each run of a prose workflow, the model works out the same ordering, branching, and stop conditions again, and sometimes works them out differently. Enforcing that structure in code removes the repeated reasoning and the variance. The same state machine written out as better prose, with nothing enforcing it, does not give the gain — enforcement does.

Harden only when all three hold:

- The skill runs often (lifecycle tier `mature` or `proficient`, or the user says so).
- Its steps have a fixed order with branches on **observable** values (an exit code, a file's presence, a parsed field).
- Its evals pass. Hardening a skill that is still changing freezes the wrong thing.

Do not harden Mindset or Philosophy skills, or any step whose branch condition is a judgment.

## What moves and what stays

| Moves to the script (control) | Stays in `SKILL.md` (knowledge) |
|---|---|
| Step order and loop limits | Why a step exists and what good output looks like |
| Branches on observable values | Decisions that need judgment |
| Variable bindings between steps (paths, ids, parsed values) | Domain facts, trade-offs, failure warnings |
| Verification gates and exit conditions | What to do when the script stops |
| Idempotent checkpoints (skip a step whose output exists) | — |

## Procedure

1. Mark each step in the body **C** (control: a script can decide it) or **K** (knowledge: the model must).
2. Write one entry point in `scripts/` — zero dependencies where possible — that runs the C steps in order, prints a named checkpoint after each, and exits non-zero with the reason on a failed gate. Where a K step sits between C steps, the script stops with `NEEDS: <what the model must supply>` and resumes from the checkpoint when called again with it.
3. Replace the C steps in the body with one instruction: the exact command, its inputs and outputs by path, and what each exit code means. Keep every K passage unchanged — do not reword expert content while moving control out.
4. State the fallback: when the script cannot run or stops on an unexpected state, the body says to read `references/<original-procedure>.md`, which holds the prose procedure as it was. The return path to the full text must stay lossless.
5. Add the capability the script needs to the description or `compatibility`, then re-run `ai-forge-audit`'s `scan-repo.cjs` — a new script is a new attack surface.
6. Re-run the eval suite with the snapshot as baseline, including the reproduce check. Accept on `retain`.

## The hash key

A compiled wrapper is valid for one version of the package. Record the package hash at harden time and check it before trusting the wrapper:

```sh
node <skills-root>/ai-forge-audit/scripts/scan-repo.cjs --hash <skill>
```

Store the value in the wrapper's own output header or in `.ai-forge/baseline.json` (written by `--init`). A different hash means the knowledge changed after the control flow was frozen: re-derive the C/K split before the next run.

## Limits

A hardened skill runs faster and more consistently. It is not more correct. The script enforces the order of steps that were right when it was written; when the repository or the task changes, it enforces stale steps with full confidence. Staleness checks and evals stay mandatory after hardening.
