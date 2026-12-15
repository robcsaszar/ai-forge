# Repo Scan

How `scripts/scan-repo.cjs` and the sidecar state work, what each finding means, and how to wire the checks into CI and hooks. Loaded in Phase 0.

## Contents

- [Sidecar layout](#sidecar-layout)
- [Commands](#commands)
- [Findings and what to do](#findings-and-what-to-do)
- [Onboarding an established repo](#onboarding-an-established-repo)
- [Confirming same-job candidates](#confirming-same-job-candidates)
- [Residency tiers and rule conversion](#residency-tiers-and-rule-conversion)
- [CI, pre-commit, and the usage log](#ci-pre-commit-and-the-usage-log)

## Sidecar layout

All forge state lives in one directory at the repo root. No scan writes into a skill directory, so every `SKILL.md` stays portable across harnesses.

```text
.ai-forge/
  baseline.json            commit + per-skill hash, resident tokens, referenced repo paths   (commit it)
  sources.json             provenance stamps: origin, upstream commit, bundle hash           (commit it)
  graveyard.json           retired skill names with the reason                               (commit it)
  benchmarks/<skill>.json  last benchmark payload — written by ai-forge-eval                 (commit it)
  history/<skill>.json     every benchmark run + lifecycle roll-up                           (commit it)
  protected/<skill>.json   lines the model would not write unaided — written by ai-forge-update  (commit it)
  candidates/<skill>/<id>.json  rejected or pending candidate runs — written by ai-forge-eval   (commit it)
  traces/<skill>.json      observed run actions vs the static profile                        (commit it)
  tools.json               optional: {"tools": [...]} — full tool names the harness exposes   (commit it)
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
| `scan-repo.cjs --actions <skill>` | nothing | Every external or irreversible action in the bundle with its file and line, plus the body's rule lines — input for `ai-forge-recap`'s rule-to-action table |
| `scan-repo.cjs --trace <trials.json> --skill <name> [--strict]` | `traces/<skill>.json` | Compare the `observed` actions of eval trials with the static profile and the declaration |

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
| `runtime_undeclared` | error | A run did something — command class, network host, write outside the workspace, env read — that the static scan did not find and the skill does not declare | Read the transcript. Either the skill instructs it in prose the scan cannot see (declare it), or the run left the skill's scope (add the rule that forbids it) |
| `runtime_unstated` | warning | A run did something the static scan found and the description never states | Declare it |
| `unknown_tool` | error | The skill names `mcp__<server>__<tool>` and `.ai-forge/tools.json` does not list it | Correct the name. A wrong tool name fails at run time, after the skill is trusted |
| `unknown_tool_server` | warning | The skill names a tool on an MCP server no config file in the repo declares | Add the server, or state the requirement in `compatibility` |
| `unpinned_dependency` | info | A package is installed or run with no version | Pin it when the skill ships to others |
| `bloated_description` | warning | Resident text over the token budget on every message | Cut to trigger conditions |
| `trigger_bid` | warning | The description commands the router ("you MUST read this before…") | State conditions; bids raise cost for the whole roster and dilute every other skill |
| `slot_pressure` | warning / error | The root is near or past the auto-trigger slot limit | Move skills down a residency tier — see below |
| `never_opened` | warning | 0 opens across the logged sessions | The text is UNMEASURED. Change how it loads; do not prune it |
| `provenance_drift` | warning | A stamped copy differs from the stamped upstream | Port the change upstream, or sync and stamp again |
| `retired_name_in_use` | warning | A live skill carries a graveyard name | Confirm the revival was deliberate |
| `retire_candidate` | warning | Lifecycle history recommends retirement | Decide with the user; `--retire` records it |

`check-ecosystem.cjs` roster findings:

| Check | Level | Meaning | Action |
|---|---|---|---|
| `trigger_collision` | warning | Two descriptions share enough keywords to compete for the same triggers | Differentiate them or add negative triggers through `ai-forge-update` |
| `duplicate_name` | warning | One name is installed in more than one root; install location decides which copy runs | Keep one copy, or stamp the copy and track it as provenance |
| `near_duplicate_name` | warning | Names are identical after separators are removed | Rename one |
| `name_directory_mismatch` | error | Frontmatter `name` differs from the directory name; the skill does not resolve | Make them match |
| `stale_reference` | error | `SKILL.md`, or a Markdown file under `references/`, links a file that does not exist | Restore the file or fix the link |
| `orphaned_reference` | warning | A file under `references/` is never named in `SKILL.md`; it never loads | Link it with a load condition, or delete it |
| `pinned_model` | error | Frontmatter pins a dated model ID | Use a family alias or omit the field |
| `word_budget` | warning | The body is over the word budget and loads whole on every invocation | Move depth to `references/`; see Split offer below |

`check-ecosystem.cjs` reports skill graphs (`graphs` in its output) with three findings:

| Check | Level | Meaning | Action |
|---|---|---|---|
| `broken_route` | error | An entry links to a component `SKILL.md` that does not exist, or a component names an entry that does not exist | Fix the link or the `component-of` value |
| `unreachable_component` | error | A component names an entry whose body never mentions it | Add the route, or drop `component-of` |
| `resident_component` | warning | A component lacks `disable-model-invocation: true`, so the router can pick it past its entry and it costs resident tokens | Set the flag |

**Split offer.** On `word_budget` for a skill whose body holds several jobs that never run in the same session, offer a split into an entry skill and component skills, built with `ai-forge-create` (it holds the layout). One job with long detail → move detail to `references/`; a graph adds a routing hop and is the wrong fix.

**Runtime trace.** `--trace` reads what trials recorded under `observed` (`ai-forge-eval` defines the field and records it). The trace is what the run reported or a hook logged. It shows actions that occurred in those runs; it does not show that no other action can occur. Report it as "observed", never as "safe". Tool names are checked; tool parameter names are not.

`unresolved_paths` in the report lists cited paths that match nothing in the repo. Most are files the skill creates at run time, which is why they are listed and not raised. Read them once at onboarding.

A static capability profile says what a bundle *can* do. It cannot say whether that matches what the skill *claims* to do — a script that always returns success is clean to a pattern scan. That semantic check is `ai-forge-recap`, run on every skill this scan flags.

## Onboarding an established repo

`--init` is the first run in a repo that already has skills. It changes no skill.

1. `node <skill-dir>/scripts/scan-repo.cjs --init`, then commit `.ai-forge/baseline.json`.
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

## CI, pre-commit, and the usage log

Wiring for all three is in [`ci-and-hooks.md`](ci-and-hooks.md). Load it only when the user asks for it.
