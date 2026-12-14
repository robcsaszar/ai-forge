# Repo Scan

How `scripts/scan-repo.cjs` and the sidecar state work, what each finding means, and how to wire the checks into CI and hooks. Loaded in Phase 0.

## Contents

- [Sidecar layout](#sidecar-layout)
- [Commands](#commands)
- [Findings and what to do](#findings-and-what-to-do)
- [Onboarding an established repo](#onboarding-an-established-repo)
- [Confirming same-job candidates](#confirming-same-job-candidates)
- [Residency tiers and rule conversion](#residency-tiers-and-rule-conversion)
- [CI and pre-commit](#ci-and-pre-commit)
- [Usage log hook](#usage-log-hook)

## Sidecar layout

All forge state lives in one directory at the repo root. No scan writes into a skill directory, so every `SKILL.md` stays portable across harnesses.

```text
.ai-forge/
  baseline.json            commit + per-skill hash, resident tokens, referenced repo paths   (commit it)
  sources.json             provenance stamps: origin, upstream commit, bundle hash           (commit it)
  graveyard.json           retired skill names with the reason                               (commit it)
  benchmarks/<skill>.json  last benchmark payload — written by ai-forge-eval                 (commit it)
  history/<skill>.json     every benchmark run + lifecycle roll-up                           (commit it)
  usage/skill-opens.ndjson which skill opened in which session — local telemetry             (gitignore it)
```

## Commands

Run from the repo root. Every command is deterministic and makes no network call. `git` is the only subprocess.

| Command | Writes | Use |
|---|---|---|
| `scan-repo.cjs` | nothing | Full report: capabilities, budget, provenance, lifecycle, staleness when a baseline exists |
| `scan-repo.cjs --init` | `baseline.json` | Stamp `HEAD` as the baseline. Run again after stale findings are fixed, to accept the new state |
| `scan-repo.cjs --since <ref> --changed-only --strict` | nothing | CI form. Prints `{"relevant": false}` and exits 0 when the diff touches no skill and no path a skill cites |
| `scan-repo.cjs --view-prompt` | nothing | The exact resident text each root injects, largest first, with token estimates |
| `scan-repo.cjs --stamp <skill> --origin <url> --commit <sha>` | `sources.json` | Record where a copied skill came from |
| `scan-repo.cjs --retire <skill> --reason "<text>"` | `graveyard.json` | Record a retired name so it is not regenerated |
| `scan-repo.cjs --hash <skill>` | nothing | SHA-256 package hash of one skill |

Default roots are every `.<vendor>/skills` directory in the repo plus `skills/`. `--include-user` adds every `~/.<vendor>/skills`. Token counts are estimates (characters / 4) — compare them with each other, not with a bill.

## Findings and what to do

| Check | Level | Meaning | Action |
|---|---|---|---|
| `path_removed`, `path_renamed` | error | A repo path the skill cites existed at the baseline and is gone or moved | Fix the cited line through `ai-forge-update`; the finding names it |
| `flag_removed`, `symbol_removed` | warning | A CLI flag or identifier the skill cites was deleted from a changed file | Read the cited line against the new source; update or confirm |
| `referenced_file_changed` | info | A cited file changed. The documented behaviour may no longer hold | Candidate only — check the skill's claim about that file |
| `undeclared_capability` | error / warning | The bundle executes (error) or instructs (warning) network, credential, or destructive actions the description and `compatibility` never mention | Declare it, narrow it, or delete it. Then `ai-forge-recap` for the semantic check |
| `remote_bootstrap` | error / warning | The bundle downloads and runs remote code | Remove it, or pin and vendor the script |
| `understated_permissions` | warning | `allowed-tools` is declared and omits a tool the bundle needs | Correct the declaration |
| `unpinned_dependency` | info | A package is installed or run with no version | Pin it when the skill ships to others |
| `bloated_description` | warning | Resident text over the token budget on every message | Cut to trigger conditions |
| `trigger_bid` | warning | The description commands the router ("you MUST read this before…") | State conditions; bids raise cost for the whole roster and dilute every other skill |
| `slot_pressure` | warning / error | The root is near or past the auto-trigger slot limit | Move skills down a residency tier — see below |
| `never_opened` | warning | 0 opens across the logged sessions | The text is UNMEASURED. Change how it loads; do not prune it |
| `provenance_drift` | warning | A stamped copy differs from the stamped upstream | Port the change upstream, or sync and stamp again |
| `retired_name_in_use` | warning | A live skill carries a graveyard name | Confirm the revival was deliberate |
| `retire_candidate` | warning | Lifecycle history recommends retirement | Decide with the user; `--retire` records it |

`unresolved_paths` in the report lists cited paths that match nothing in the repo. Most are files the skill creates at run time, which is why they are listed and not raised. Read them once at onboarding.

A static capability profile says what a bundle *can* do. It cannot say whether that matches what the skill *claims* to do — a script that always returns success is clean to a pattern scan. That semantic check is `ai-forge-recap`, run on every skill this scan flags.

## Onboarding an established repo

`--init` is the first run in a repo that already has skills. It changes no skill.

1. `node scripts/scan-repo.cjs --init`, then commit `.ai-forge/baseline.json`.
2. Read `triage` in the report: skills sorted by errors, then warnings, unresolved paths, and resident tokens.
3. Fix from the top. Legacy skills that rank low can wait — incremental adoption is the point.
4. Stamp copied skills with `--stamp` when their origin is known.

## Confirming same-job candidates

`check-ecosystem.cjs` returns `same_job_candidates`: pairs that share description terms, or commands and paths in the body. Lexical overlap is a filter, not a verdict. For each candidate, read both bodies and answer one question: **given the same request, would either skill be a correct choice?**

- **No** — different jobs with shared vocabulary. Drop the candidate.
- **Yes** — report a `same_job` row. When two same-job skills are loaded together, one takes over: its exclusive rules are followed and the other's are dropped, while the task still passes. Telling the model which skill has priority does not restore the dropped rules.

`cross_referenced: true` means each body already names the other, which is the precondition for a joint example. Resolution (merge, or a joint worked example in each file) is `ai-forge-update`'s job — the audit only reports.

## Residency tiers and rule conversion

A skill's description is resident text: it costs tokens on every message, and reliable routing stops well before 100 auto-trigger skills per harness. Place each skill on the lowest tier that still works.

| Tier | What belongs | Mechanism |
|---|---|---|
| Resident (keep under ~10) | Guardrails that must fire unasked | Auto-trigger description |
| Saved (10–30) | Project workflows a person or another skill invokes by name | `disable-model-invocation: true` — zero resident tokens |
| File-scoped | Conventions tied to file types or directories | A rule or instruction file with a glob, or `paths:` on the skill |
| Reference (long tail) | Rarely used material | Fetched on demand; nothing resident |

Recommend conversion to a file-scoped rule when a skill is `never_opened` and its body is a convention for specific files. A skill offered on every turn is easy to ignore; text that loads when a matching file is read is in context at the moment it applies.

## CI and pre-commit

A static `paths:` filter cannot know which source files a skill cites, so the job runs on every pull request and the script decides relevance in under a second.

```yaml
- uses: actions/checkout@v4
- run: git fetch --depth=1 origin ${{ github.event.pull_request.base.sha }}
- run: node <skills-root>/ai-forge-audit/scripts/check-ecosystem.cjs --strict
- run: node <skills-root>/ai-forge-audit/scripts/scan-repo.cjs --since ${{ github.event.pull_request.base.sha }} --changed-only --strict
```

Pre-commit (compares the baseline with the working tree, staged changes included):

```sh
node <skills-root>/ai-forge-audit/scripts/scan-repo.cjs --changed-only --strict
```

Exit 10 means at least one error-level finding. Warnings never fail the job. Run the LLM-backed phases only after both scripts pass.

## Usage log hook

`scripts/log-skill-open.cjs` reads a tool-call hook event on stdin and appends one line to `.ai-forge/usage/skill-opens.ndjson` when the call opens a skill — through a skill tool, or by reading a `SKILL.md`. It always exits 0, so it can never block a session. Register it as a pre-tool hook on the harness's skill tool, and on its file-read tool when skills are loaded by reading:

```json
{ "matcher": "Skill", "hooks": [{ "type": "command", "command": "node <skills-root>/ai-forge-audit/scripts/log-skill-open.cjs" }] }
```

The log answers two questions nothing else can: which skill opened **first** in a session (`first_in_session` — the first read is where a same-job conflict is decided), and which skills never open at all.
