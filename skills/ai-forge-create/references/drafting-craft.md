# Drafting Craft

Techniques for writing the body once the description and pattern are settled. Loaded in Phase 3.

## Contents

- [Leading words](#leading-words)
- [Degrees of freedom](#degrees-of-freedom)
- [Execution surface](#execution-surface)
- [Complexity contract](#complexity-contract)
- [Residency](#residency)
- [Completion criteria](#completion-criteria)
- [NEVER rules format](#never-rules-format)
- [Size-limit rationale](#size-limit-rationale)

## Leading words

A _leading word_ is a compact pretrained concept that anchors a region of behaviour — e.g. _fog
of war_, _tracer bullets_, _red loop_. Repeat the token, not the meaning. Each repetition
recruits the model's existing priors and accumulates a distributed definition without spending
definition tokens.

Leading words serve double duty: in the body they anchor execution (same behaviour each run); in
the description they anchor invocation (a description that shares a word with the user's prompt
triggers more reliably — use the exact words you would type when triggering the skill).

Hunt for collapses: "fast, deterministic, low-overhead" → _tight_. Every collapse is tokens
freed and the agent's hook sharpened.

## Degrees of freedom

Match specificity to task fragility:

| Freedom | Form | When |
|---------|------|------|
| High | Text instructions | Multiple valid approaches; context decides |
| Medium | Pseudocode or parameterised scripts | Preferred pattern with acceptable variation |
| Low | Exact scripts, no parameters | Fragile ops, must-follow sequence, data migrations |

A code review needs High. A database migration needs Low.

**Calibrate per section, not per artifact.** Freedom decreases as the artifact moves from
thinking to acting: analysis tolerates latitude, planning less, execution least. An artifact
that spans all three needs all three settings. Getting it wrong in either direction has a
signature — low freedom everywhere is brittle and breaks on unexpected input; high freedom
everywhere produces inconsistent output with no quality floor.

## Execution surface

A skill conditions a model; nothing executes it. Whatever the body leaves open — where the file is, what the output looks like, which of two reasonable formats to use, when to stop — is decided again on every run. Most unstable skills never crash: the agent completes with confidence and an output that fails on a detail the body never pinned.

For a Process or Tool artifact, close the decisions the author can close:

| Element | Write | Not |
|---|---|---|
| Entry point | `node scripts/build-report.cjs --input data/raw.csv` | "run the report script" |
| Target files | `src/billing/invoice.ts`, named in the step | "find the relevant file" |
| Order | Numbered steps where order matters | A paragraph that mentions all of them |
| Output | The file path and its format, with a sample | "produce a summary" |
| Completion | A check the agent can run | "when it looks right" |
| Checkpoints | "If `out/stage1.json` exists, skip to step 3" | Steps that restart from zero |
| Defaults | The threshold, the canonical source, the parsing quirk | "choose a sensible value" |

A rule that names a command or a path the context does not already make obvious is the kind that changes behaviour. A rule that restates a principle is not.

Naming target paths and an ordered procedure is expert content, not a checkbox procedure. The test is whether the agent could have inferred it: "open the file, edit it, save it" is noise; "the fix goes in `parser/tokens.ts`, and the snapshot must be regenerated before the type check" is the skill.

When a step must come out the same every run, ship it as a script (see `skills-taxonomy.md` › Script or prose) with its inputs, outputs, and exit codes stated in the body.

## Complexity contract

A skill is a cost on every task it triggers for. One that prescribes a single heavy pipeline makes simple requests slower and sometimes wrong, because it displaces the two-command approach the agent would have taken. State the contract near the top of the body:

```markdown
**Use the full procedure when** [the condition that justifies it].
**Not for** [the routine case] — there, [the light path, in one or two lines].
**Cost:** [what the full path spends — subagents, long runs — when it is high].
```

Mark optional steps as optional. Give a fallback for a mandated tool the agent cannot debug: what to do when it fails twice.

## Residency

Decide how the artifact loads before polishing its description. The description of an auto-triggered skill is in context on every message, and routing degrades as the roster grows.

| The artifact is | Load it as |
|---|---|
| A guardrail that must fire unasked | Auto-triggered skill — keep these few |
| A workflow a person or another skill invokes by name | `disable-model-invocation: true` — no resident cost |
| A convention for certain file types or directories | An instruction file with a glob, or `paths:` — it loads when a matching file is read, which is when it applies |
| Rarely needed reference material | A `references/` file of an existing skill, or a document fetched on demand |

A skill offered on every turn is easy to ignore. The same text attached to the files it governs is in context at the moment it matters.

## Completion criteria

Every step ends on a completion criterion — the condition that tells the agent the work is done.
Make it **checkable** (can the agent tell done from not-done?) and **exhaustive** ("every
modified file reviewed", not "produce a list"). A vague criterion invites premature completion:
visible later steps pull the agent forward before the current one is finished. If a criterion is
irreducibly fuzzy and rushing is observed, split the sequence — hide later steps in a separate
Phase or file so they are not yet in context.

## NEVER rules format

A prohibition is a last resort, not a quality signal. Before writing one, try explaining the
reasoning instead — a model that understands why a constraint exists honours it in cases the
rule never anticipated, and a wall of prohibitions where an explanation would do reads as rigor
while delivering less of it.

When a prohibition is genuinely the right form (the failure-form table in
[`baseline-probe.md`](baseline-probe.md) says when), it must carry all three parts:

```text
- **NEVER [specific construct/pattern]**
  **Instead:** [concrete alternative]
  **Why:** [non-obvious failure mode this avoids]
```

Vague warnings ("be careful", "avoid errors") are prohibited. So is a prohibition whose **Why**
restates the rule — if the reason is obvious, the rule is redundant with what the model already
does.

## Size-limit rationale

Why the size limits in `SKILL.md` Phase 3 pair a line count with a word count, and why the skill
line count is 200.

Words are what actually load; lines are the eyeball proxy. The two numbers are set to bind at
roughly the same point (markdown prose runs 6–9 words per line) — if one limit fired far earlier
than the other, the looser one would be decoration.

The 200-line skill budget is a deliberate house rule well under the spec's 500-line ceiling: a
pack about token economy holds itself tighter than the limit.
