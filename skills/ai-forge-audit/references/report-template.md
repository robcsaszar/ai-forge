# Report template

The audit report. Loaded in Phase 3. The findings-only path renders the `## Ecosystem` and `## Repository` sections from it and nothing below them.

````markdown
# AI Forge Audit
_<YYYY-MM-DD> — <N> artifacts evaluated (<S> skills, <A> agents)_

## Ecosystem

| Check | Artifacts | Finding |
|-------|-----------|---------|
| trigger_collision | ai-forge-X, ai-forge-Y | keyword overlap 0.52 — compete for the same triggers |
| stale_reference | ai-forge-Z | links `references/gone.md` but the file does not exist |
| same_job | ai-forge-X, ai-forge-Y | either would be a correct choice for "<request>" — merge or add a joint example |

_No ecosystem issues found._ ← when clean

## Repository

_Baseline <short sha> · <N> resident skills in <root> · ~<T> tokens per message (estimate)_

| Check | Artifact | Where | Finding |
|-------|----------|-------|---------|
| path_renamed | ai-forge-Z | SKILL.md:41 | `src/old.ts` was renamed to `src/new.ts` |
| undeclared_capability | ai-forge-X | scripts/send.sh:2 | executes network — run `ai-forge-recap` |

_No repository issues found._ ← when clean

## Grade Summary

| Artifact | Type | Grade | Score |
|----------|------|-------|-------|
| ai-forge-X | Skill | F | 55/120 (46%) |
| writer | Agent | D | 78/120 (65%) |
| ai-forge-Z | Skill | B | 98/120 (82%) |

## Needs Work

### ai-forge-X — F (55/120, 46%) [Skill]

1. <improvement 1 from judge>
2. <improvement 2>
3. <improvement 3>

### writer — D (78/120, 65%) [Agent]

1. <improvement 1>
2. <improvement 2>

## Passing (B+)

| Artifact | Type | Grade | Score |
|----------|------|-------|-------|
| ai-forge-Z | Skill | B | 98/120 (82%) |

## Not graded

| Artifact | Reason |
|----------|--------|
| ai-forge-Y | ERR — <judge error message> |
````
