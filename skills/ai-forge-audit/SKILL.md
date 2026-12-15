---
name: ai-forge-audit
description: "Checks every skill and agent in a repo as one roster — same-job conflicts, stale repo references, undeclared capabilities, standing token tax — and grades each one. Use when reviewing overall skill/agent quality, onboarding a repo that already has skills, finding where to invest improvement effort, or after bulk changes. Triggers are audit all skills, grade report, skill health check, where to focus, audit agents, stale skills, skill token budget, skill conflicts, skill security scan. Don't use for a single artifact — that's ai-forge-judge."
compatibility: "Needs node. Staleness checks run read-only git commands. Writes only under .ai-forge/ (baseline, provenance, retired list, run traces); the optional usage-log hook appends there too. No network access."
---

# AI Forge Audit

Run the deterministic roster and repository checks, then batch-run ai-forge-judge across every skill and agent in the repo. One consolidated report — findings, grades, priority order. No artifact is changed; the only files written are sidecar state under `.ai-forge/`, and only when the user asks to onboard, stamp, or retire.

Requires the `ai-forge-judge` skill. If it is not available in this environment (no `ai-forge-judge` under any platform's `skills/` root, and invoking it fails), stop: "ai-forge-judge skill not found — install it before running audit."

---

## Workflow

### Phase 0 — Deterministic checks

Run both from the repo root before grading anything — they cost no model call. `<skill-dir>` is this skill's directory (`.claude/skills/ai-forge-audit` in a Claude install). Omit `--roots` to scan every `.<vendor>/skills` directory in the repo; add `--include-user` when a user-level install may shadow a project skill.

```sh
node <skill-dir>/scripts/check-ecosystem.cjs
node <skill-dir>/scripts/scan-repo.cjs
```

**MANDATORY — READ [`references/repo-scan.md`](references/repo-scan.md)** for the finding-to-action table, the sidecar layout, and the same-job confirmation step. Do NOT load [`references/ci-and-hooks.md`](references/ci-and-hooks.md) unless the user asks to wire CI, pre-commit, or the usage log.

Both scripts are local: no network access. `check-ecosystem.cjs` only reads. `scan-repo.cjs` reads the roots, runs read-only `git` commands, and writes under `.ai-forge/` only for `--init`, `--stamp`, `--retire`, and `--trace`.

`check-ecosystem.cjs` returns `errors` and `warnings` for roster-level problems no per-artifact grade can see — trigger collisions, duplicate and shadowed names, name/directory mismatches, stale reference links, orphaned reference files, dated model pins, body word budgets, broken skill-graph routes — plus `same_job_candidates`. `scan-repo.cjs` returns what the repository does to the roster: repo paths, flags, and symbols a skill cites that changed since the baseline commit; capabilities a bundle has and does not declare; resident token cost per root; provenance drift; lifecycle; and a `triage` order.

These are properties of the roster and the repo, not of any single artifact. Eight skills can each score an A while two of them do the same job, a third cites a file renamed last month, and a fourth ships a script that posts to a URL its description never mentions.

- **`staleness.compared` is false** — there is no baseline. Say so in the report. When the user asked to onboard, or agrees, run `node <skill-dir>/scripts/scan-repo.cjs --init`, render the `triage` list, and stop: grading an unknown roster of legacy skills comes after the user picks where to start.
- **`same_job_candidates` is non-empty** — confirm the ten highest-scoring pairs by reading both bodies, per the reference. Report only confirmed pairs as `same_job`.
- **`word_budget` on a skill that covers several separate jobs** — offer the entry-plus-components split in the reference; do not offer it when moving text to `references/` is enough.
- **`undeclared_capability` or `remote_bootstrap`** — add "run `ai-forge-recap`" to that artifact's row: a pattern scan sees what a bundle can do, not whether that matches its stated intent.

**Findings only.** When the user asks only about the roster or the repo — stale references, capabilities, token cost, conflicts — render the Phase 0 sections and stop. Phases 1–3 cost one judge run per artifact; run them when grades are wanted.

Render the findings as `## Ecosystem` and `## Repository` sections above the grade summary, in the reply unless the user names a file. If a script is missing or errors, head its section with `⚠ checks skipped — validator unavailable: <reason>` and continue to Phase 1 — these checks are additive, not a gate, but their absence must be visible, since they are exactly what per-artifact grades cannot see.

### Phase 1 — Discover

Discovery is **platform-agnostic** — scan every platform's roots, not just Claude's. Two constraints shape how:

- **Glob excludes hidden directories.** A pattern naming `.claude/…` from the repo root matches nothing; you MUST pass `path` pointing *inside* each root.
- **Agent extensions differ by platform.** Skills are always `SKILL.md`; agents are `.md`, `.agent.md`, or `.toml`.

For each root below, Glob with the listed `path` + `pattern`. A root that doesn't exist raises a `Directory does not exist` error — treat that as "no artifacts under this root" and continue to the next; it is not a failure. Conventions mirror the Platform Detection table in [`ai-forge-create/references/agents-taxonomy.md`](../ai-forge-create/references/agents-taxonomy.md).

**Skills** — `pattern: */SKILL.md` for each `path`:
`.claude/skills` · `.github/skills` · `.codex/skills` · `.gemini/skills` · `.agents/skills`

**Agents** — `path` and `pattern` per platform:

| path | pattern |
|------|---------|
| `.claude/agents` | `*.md` |
| `.github/agents` | `*.agent.md` |
| `.codex/agents` | `*.toml` |
| `.gemini/agents` | `*.md` |

The artifact name is the match's parent directory (skills) or file stem (agents). `.agents/skills` is a cross-tool alias for `.gemini/skills` — if a name appears under both, count it once (`.agents/` wins). When the same skill name exists under two *different* platforms, report each separately, labelled by platform.

If zero artifacts found across all roots: output "No skills or agents found." and stop.

### Phase 2 — Evaluate

If N > 10: output "About to run N evaluations — this may take several minutes. Proceed? (y/n)" and stop if denied. With no user present, proceed and say so in the report.

For each discovered artifact, sequentially (do not parallelize — parallel evaluation risks context overflow and makes progress unreadable):

1. Invoke `ai-forge-judge` on it in its grade-only mode: the grade line and the numbered improvements, no full report.
2. From the judge output, extract and record:
   - Artifact name
   - Type (Skill / Agent)
   - Grade (A/B/C/D/F)
   - Score (X/Y, Z%)
   - Numbered Improvements: up to 5 items (prefer compounding improvements — fixing X enables Y to score higher; deprioritize cosmetic when structural issues exist)

Emit a one-line status per artifact as each evaluation completes:

```text
✓ ai-forge-create     C  (87/120, 73%)  [Skill]
✓ writer              A  (108/120, 90%)  [Agent]
✓ ai-forge-apply      D  (74/120, 62%)  [Skill]
```

If an artifact's judge run errors: record `ERR` and the error message; continue to the next. Do not abort — one failed run must not discard the results already collected.

### Phase 3 — Render Report

Sort results by grade ascending: F → D → C → B → A, never by name — the report's job is to surface where effort is needed most.

Split artifacts into two groups:

- **Needs Work**: grade below B (< 80%)
- **Passing**: grade B or above (≥ 80%)

Output a single markdown report:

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

## Skipped

| Artifact | Reason |
|----------|--------|
| some-dir | No SKILL.md found |
````

If all artifacts pass: omit the "Needs Work" section.
If no artifacts pass: omit the "Passing" section.
If nothing was skipped: omit the "Skipped" section.

---

## NEVER

- **NEVER display full judge reports inline for each artifact**
  **Instead:** Extract only grade, score, and top 1–5 numbered improvements per artifact.
  **Why:** Unfiltered judge output for 6+ artifacts floods the context window.

- **NEVER apply any fixes during an audit run**
  **Instead:** Output the report only. Direct the user to `ai-forge-apply` or `ai-forge-update` for remediation. Sidecar writes the user asked for (`--init`, `--stamp`, `--retire`) are not fixes.
  **Why:** Mixing diagnosis with treatment makes it impossible to know what the baseline was.

- **NEVER report per-artifact grades without the deterministic pass**
  **Instead:** Run Phase 0 first and render its findings above the grade summary.
  **Why:** Grades are per-artifact by construction. A roster where every skill scores A can still be unroutable because two descriptions compete, and no grade will ever show it.

- **NEVER recommend deleting a `never_opened` skill, or text no run has read**
  **Instead:** Recommend a change in how it loads — a file-scoped rule, `paths:`, or manual invocation — and measure again.
  **Why:** Text that never entered an agent's context is unmeasured, not useless. Pruning it removes knowledge on zero evidence; keeping it resident on zero evidence is the same mistake in the other direction.
