---
name: ai-forge-audit
description: "Checks every skill in a repo as one roster — same-job conflicts, stale repo references, undeclared capabilities, standing token tax — and grades each skill and agent. Use when reviewing overall skill/agent quality, onboarding a repo that already has skills, finding where to invest improvement effort, or after bulk changes. Triggers are audit all skills, grade every skill, skill health check, which skill needs work first, audit agents, stale skills, skill token budget, skill conflicts, skill security scan. Don't use for a single artifact — grading it is ai-forge-judge, checking its description is ai-forge-recap."
compatibility: "Needs node. Staleness checks run read-only git commands. Writes only under .ai-forge/ (baseline, provenance, retired list, run traces) and, when the user names one, the report file; the optional usage-log hook appends under .ai-forge/ too. No network access."
---

# AI Forge Audit

Run the deterministic roster and repository checks, then batch-run ai-forge-judge across every skill and agent in the repo. One consolidated report — findings, grades, priority order. No artifact is changed; the only files written are a report file the user names and sidecar state under `.ai-forge/`, the latter only when the user asks to onboard, stamp, retire, or trace (the optional usage-log hook appends there too). Both scripts are local: no network access; `git` runs read-only.

| The user wants | Run |
|---|---|
| Roster or repo findings only | Phase 0, then stop |
| To onboard a repo that has skills | Phase 0 with `--init`, the `triage` list, then stop |
| Grades | Phases 0–3 |

Grades (Phases 1–3) require the `ai-forge-judge` skill; a findings-only or onboarding run does not. If grades are wanted and it is not available in this environment (no `ai-forge-judge` under any platform's `skills/` root, and invoking it fails), stop: "ai-forge-judge skill not found — install it before running audit." Offer the findings-only run.

---

## Workflow

### Phase 0 — Deterministic checks

Run both from the repo root before grading anything — they cost no model call. They cover skills only; agents get grades in Phase 2 and no roster checks — say so in the report when agents exist. `<skill-dir>` is this skill's directory (`.claude/skills/ai-forge-audit` in a Claude install). Omit `--roots` to scan every `.<vendor>/skills` directory in the repo; add `--include-user` when a user-level install may shadow a project skill.

```sh
node <skill-dir>/scripts/check-ecosystem.cjs
node <skill-dir>/scripts/scan-repo.cjs
```

**MANDATORY — READ [`references/repo-scan.md`](references/repo-scan.md)** — its Findings and Confirming same-job candidates sections on every run; the sidecar layout, onboarding, skill graphs, residency tiers, and `--trace` only when the run touches them (`--init`, a graph or `slot_pressure` finding, a trace request). Do NOT load [`references/ci-and-hooks.md`](references/ci-and-hooks.md) unless the user asks to wire CI, pre-commit, or the usage log.

`check-ecosystem.cjs` returns roster-level `errors` and `warnings` no per-artifact grade can see, plus `same_job_candidates`; `scan-repo.cjs` returns what the repository does to the roster, and a `triage` order.

These are properties of the roster and the repo, not of any single artifact. Eight skills can each score an A while two of them do the same job, a third cites a file renamed last month, and a fourth ships a script that posts to a URL its description never mentions.

- **`staleness.compared` is false** — there is no baseline. Say so in the report. When the user asked to onboard, or agrees, run `node <skill-dir>/scripts/scan-repo.cjs --init`, render the `triage` list, and stop: grading an unknown roster of legacy skills comes after the user picks where to start. The user declines, or no user is present → write nothing, say staleness was not compared, and continue.
- **`same_job_candidates` is non-empty** — confirm the ten highest-scoring pairs by reading both bodies, per the reference. Report only confirmed pairs as `same_job`.
- **`word_budget` on a skill that covers several separate jobs** — offer the entry-plus-components split in the reference; do not offer it when moving text to `references/` is enough.
- **`undeclared_capability` or `remote_bootstrap`** — add "run `ai-forge-recap`" to that artifact's row: a pattern scan sees what a bundle can do, not whether that matches its stated intent.

**Findings only.** When the user asks only about the roster or the repo — stale references, capabilities, token cost, conflicts — render the Phase 0 sections and stop. Phases 1–3 cost one judge run per artifact; run them when grades are wanted.

Render the findings as `## Ecosystem` and `## Repository` sections above the grade summary, in the reply unless the user names a file. If a script is missing or errors, head its section with `⚠ checks skipped — validator unavailable: <reason>` and continue to Phase 1 (on the findings-only path, stop after rendering) — these checks are additive, not a gate, but their absence must be visible, since they are exactly what per-artifact grades cannot see.

### Phase 1 — Discover

Discovery is **platform-agnostic** — scan every platform's roots, not just Claude's. Two constraints shape how:

- **Glob excludes hidden directories.** A pattern naming `.claude/…` from the repo root matches nothing; you MUST pass `path` pointing *inside* each root.
- **Agent extensions differ by platform.** Skills are always `SKILL.md`; agents are `.md`, `.agent.md`, or `.toml`.

For each root below, Glob with the listed `path` + `pattern`. A root that doesn't exist raises a `Directory does not exist` error — treat that as "no artifacts under this root" and continue to the next; it is not a failure.

**Skills** — when `scan-repo.cjs` ran, its `triage` list is the skill list: one entry per skill with its `path`; apply the `.agents`/`.gemini` rule below to it. Findings and grades then cover the same skills. Only when the script did not run, Glob `pattern: */SKILL.md` for each `path` the scripts would scan — every `.<vendor>/skills` directory at the repo root, plus `skills`; the usual ones:
`.claude/skills` · `.github/skills` · `.codex/skills` · `.gemini/skills` · `.agents/skills` · `skills`

**Agents** — `path` and `pattern` per platform:

| path | pattern |
|------|---------|
| `.claude/agents` | `*.md` |
| `.github/agents` | `*.agent.md` |
| `.codex/agents` | `*.toml` |
| `.gemini/agents` | `*.md` |

The artifact name is the match's parent directory (skills) or file stem (agents). `.agents/skills` is a cross-tool alias for `.gemini/skills` — if a name appears under both, count it once (`.agents/` wins: it is the copy more than one tool reads). When the same skill name exists under two *different* platforms, report each separately, labelled by platform.

If zero artifacts found across all roots: render the Phase 0 sections, then "No skills or agents found.", and stop.

### Phase 2 — Evaluate

If N > 10: output "About to run N evaluations — this may take several minutes. Proceed? (y/n)" and stop if denied. With no user present, proceed and say so in the report.

For each discovered artifact: one at a time when N ≤ 10 or there is no subagent tool; otherwise one subagent per artifact in grade-only mode, at most five at once, with a status line as each returns: the judge's references then load outside this context, which holds only grade lines.

- **In this context** — invoke `ai-forge-judge` on the artifact and ask for "grade only". It returns a grade line — `<name> — <letter> (<score>/<max>, <pct>%)` — and the Numbered Improvements, each labelled `[defect]` or `[suggestion]`, with no full report: full reports for six or more artifacts flood the context. Keep every defect and up to 3 suggestions (prefer compounding ones — fixing X enables Y to score higher).
- **Subagents** — every subagent gets the same brief and the same model, the one this session runs on, named in the spawn call, so grades compare: "Run ai-forge-judge on <path>, grade only. Return the grade line, every defect, and at most 3 suggestions, compounding ones first, each labelled, nothing else." The orchestrator only records what returns.

Either way, record the name, the type (Skill / Agent), the grade line, and the improvements.

Emit a one-line status per artifact as each evaluation completes:

```text
✓ ai-forge-create     C  (87/120, 73%)  [Skill]
✓ writer              A  (108/120, 90%)  [Agent]
✓ ai-forge-apply      D  (74/120, 62%)  [Skill]
```

If an artifact's judge run errors: record `ERR` and the error message; continue to the next. Do not abort — one failed run must not discard the results already collected.

### Phase 3 — Render Report

Sort results by grade ascending: F → D → C → B → A, by percentage ascending within a grade, never by name. Show each score with its own denominator (a rubric group that applies to one artifact changes it) — the report's job is to surface where effort is needed most.

Split artifacts into two groups:

- **Needs Work**: grade below B (< 80%)
- **Passing**: grade B or above (≥ 80%); a passing artifact's defects go in its row

Output a single markdown report. **MANDATORY — READ [`references/report-template.md`](references/report-template.md)** for its layout — on the findings-only path, use only its `## Ecosystem` and `## Repository` sections. It says when to omit a section. A Phase 0 error on a passing artifact stays in its Phase 0 section; the Passing row does not repeat it.

---

## NEVER

- **NEVER apply any fixes during an audit run**
  **Instead:** Output the report only. Direct the user to `ai-forge-apply` or `ai-forge-update` for remediation. Sidecar writes the user asked for (`--init`, `--stamp`, `--retire`) are not fixes.
  **Why:** Mixing diagnosis with treatment makes it impossible to know what the baseline was.

- **NEVER report per-artifact grades without the deterministic pass**
  **Instead:** Run Phase 0 first and render its findings above the grade summary; when a script cannot run, its section carries the `⚠ checks skipped` header instead.
  **Why:** Grades are per-artifact by construction. A roster where every skill scores A can still be unroutable because two descriptions compete, and no grade will ever show it.

- **NEVER recommend deleting a `never_opened` skill, or text no run has read**
  **Instead:** Recommend a change in how it loads — a file-scoped rule, `paths:`, or manual invocation — and measure again.
  **Why:** Text that never entered an agent's context is unmeasured, not useless. Pruning it removes knowledge on zero evidence; keeping it resident on zero evidence is the same mistake in the other direction.
