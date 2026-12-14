# Conflict Resolution

Resolving two skills that do the same job. Loaded when the change is a same-job conflict — reported by `ai-forge-audit`, or found in Phase 0.

## Contents

- [What goes wrong](#what-goes-wrong)
- [Choose: merge or joint example](#choose-merge-or-joint-example)
- [Merge](#merge)
- [Joint worked example](#joint-worked-example)
- [Verify](#verify)

## What goes wrong

Loaded together, two same-job skills do not blend. One takes over: all of its exclusive rules are followed and all of the other's are dropped. The task still passes, and the final answer almost never says which skill ran, so nothing fails loudly.

Two fixes that look right do not work:

- **A priority statement** ("when both apply, skill A wins") does not restore the dropped rules.
- **"Apply both skills"** recovers part of the rules on strong models and leaves interacting rules broken.

The conflict is decided at the first skill read, before any file is edited. Which skill is read first follows install location, not listing order.

## Choose: merge or joint example

List the **exclusive rules** of each skill first — rules only one of the two states. They are what takeover destroys, and they are the assertions for the verify step.

| Situation | Resolution |
|---|---|
| Same owner, same job, no reason for two files | **Merge** — the most reliable fix |
| Different owners, a vendored or plugin skill, or one side cannot be edited | **Joint worked example** in each file that can be edited |
| Exclusive rules contradict each other | Neither yet — the contradiction is a decision for the user. Resolve it, then pick a row above |
| A copy under two install locations | Delete the copy that should not run; it is not a conflict, it is a shadow |

## Merge

1. Build the merged change list: every exclusive rule from both skills, one description that covers both trigger sets, one body.
2. Write **one** joint worked example into the merged file (format below).
3. Keep one directory name. Record the dropped name with `ai-forge-audit`'s `scan-repo.cjs --retire <name> --reason "merged into <kept>"` so it is not recreated.
4. Update every artifact that names the dropped skill.

If the merged body passes the size limit, the two were not one job. Split by the axis that separates them and add reciprocal negative triggers instead.

## Joint worked example

Append one section at the **end** of each skill, naming the other:

```markdown
## Working with `<other-skill>`

Both skills apply to <the shared request>. One correct result that satisfies both:

<one complete, correct example — input, the steps taken, the output>

It follows <rule from this skill> and <rule from the other skill>.
```

The example must be **correct for both rule sets at once**. An example that is wrong, or that satisfies only one side, does not reduce takeover. Derive it by doing the task under both skills' rules and checking each exclusive rule against the result — do not write it from memory of either skill.

Use the same example text in both files. Keep it short enough to fit the body limit; it is the one section that may not move to `references/`, because a reference is not loaded at the first read.

## Verify

Add a co-load case to the suite of each skill (`ai-forge-eval`, `references/measurement.md` › Co-load case): both skills available, assertions drawn from each side's exclusive rules. The change is accepted when rules from both sides hold in the same run. Compare against a snapshot of the unresolved pair — the baseline arm should show the takeover the fix removes.
