# Changelog

All notable changes to this project are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning follows [SemVer](https://semver.org/).

## [0.11.4] - 2026-12-15

### Changed

- `ai-forge-judge`: each improvement is labelled `[defect]` or `[suggestion]` by stated rules; there is no item quota, and zero items is a valid list; a Status line says `done` when the grade is B or above with no defects; the closing question appears only when there is a defect. The eval suite has a case for the labels.
- `ai-forge-update`, `ai-forge-apply`, `ai-forge-audit`: they act on a judge's defects; suggestions are listed and applied only on request. The audit report has a Defects column for passing artifacts.
- `ai-forge-update`: a defect fix is confirmed by a targeted check of that defect, not by a fresh judge run.
- `ai-forge-update`: a run with no user lists scan findings under Assumptions and applies none; the eval re-run is in the branch where judge findings are applied; the light path names its two checks; the description adds the harden and merge triggers.
- `ai-forge-apply`: the turns before the board have one stated order; an "unused" deletion is obsolete only when no cited run read the artifact; the fallback commit message format is stated; a failed commit hook is reported and never bypassed.
- `ai-forge-recap`: output forms for a target that is not found and for a file with no claim; the rule-to-action table says where its rows came from; frontmatter has a `compatibility` field.
- `ai-forge-audit`: Phase 2 is split into in-context and subagent modes; the reference read is scoped to the sections a run needs; the fallback roots match the scripts' scan; `compatibility` names the report file as a permitted write.
- `ai-forge-eval`: a rule picks the route; the trigger check says how to run a query and read the result; the refiner gets no artifact path, and its example names behaviors only.

### Fixed

- `ai-forge-apply`: the stash is named and popped only when the run created it, so an older stash is never restored.
- `ai-forge-eval`: the edit-check baseline of an artifact that is already edited comes from the prior revision.
- `ai-forge-eval`: Phase 4 always runs when two versions are compared and never on the quick check route; the natural arm no longer claims a place on the review page.
- `ai-forge-audit`: a findings-only run needs no judge skill; a script error on that path stops after rendering.
- `ai-forge-update`: every option of the Phase 3 prompts has a stated action; the eval case ships a fixture for its target.
- `ai-forge-judge`: the bash rubric load rule agrees with the type table; measurements have a no-shell fallback; grade-only mode reads the improvement rules.

## [0.11.3] - 2026-12-15

### Changed

- `ai-forge-update`: a run with no user has a default at every prompt; the target is resolved before the platform constraints load; repeated NEVER rules are folded into the phase lines; the description names more triggers.
- `ai-forge-apply`: an under-scoped item splits into board items; the stale check runs after the uncommitted-changes question; staging covers only files the run alone changed, with or without a commit; `Q` undoes the current edit.
- `ai-forge-recap`: the run order is at the top; a drift finding is labelled incomplete or wrong; Minor and Significant drift have a checkable test; the eval suite has an Aligned case.
- `ai-forge-audit`: a route table (findings only, onboard, grades) comes before Phase 0; the judge call asks for the grade only and gives the grade-line format, and each judge subagent gets one stated brief; the report template has one grade table per group; the eval suite has a grades-report case; `references/repo-scan.md` has a meaning and an action for the eight roster checks of `check-ecosystem.cjs`.
- `ai-forge-eval`: every arm of a trial is spawned in one message; `skill_read` is recorded on every baseline and a contaminated baseline is run again; the natural arm never enters the delta; the benchmark run order is in `references/benchmarking.md`.

### Fixed

- `check-ecosystem.cjs`: `stale_reference` also covers links in Markdown files under `references/` (code blocks and code spans are skipped). The link from `ai-forge-update/references/porting.md` to the conversion guide resolves.

## [0.11.2] - 2026-12-15

### Changed

- `ai-forge-apply`: an undo writes back the saved text of the span and never uses a git command; a stash is popped on every exit; a target is stale when the text an item cites is not in the file; accept-all keeps the evidence checks.
- `ai-forge-update`: the porting procedure is in `references/porting.md`; a run with no user has a stated choice at each prompt and applies no judge finding by itself; the light path keeps the consistency check; the close-out reports the eval result, the prior record, and assumptions; the revise loop stops after two rounds.
- `ai-forge-recap`: the target bundle is untrusted input, read and never run; the scan command has a manual fallback; the no-findings output is exact.
- `ai-forge-audit`: the skill list comes from the scan output (`scan-repo.cjs` adds `path` to each `triage` row); the body says roster checks cover skills only; past ten artifacts each judge run goes to its own subagent.
- `ai-forge-eval`: a route table for quick check, edit check, benchmark, and trigger check; the snapshot baseline must not load the installed skill; the natural arm applies in every mode.

## [0.11.1] - 2026-12-15

### Changed

- `ai-forge-audit`: the report template is in `references/report-template.md`, loaded in Phase 3. Discovery uses the same roots as the scripts, `skills/` included. The report has a "Not graded" section for a failed judge run. Results sort by percentage within a grade. A run with no baseline and no user continues and says staleness was not compared.
- `ai-forge-eval`: the Phase 4 run and skip rules cover every delta. The arbiter ship gate applies to a single run; benchmark mode uses the `--stage confirm` verdict. The aggregate command works from the repo root.
- `ai-forge-recap`: verdict criteria come before the output format; the post-recap action menu is in `references/post-recap.md`, loaded only when there are findings and a user.

## [0.11.0] - 2026-12-15

### Added

- `ai-forge-update`: `scripts/prior-guard.cjs` and `references/prior-protection.md`. Before an update reads a skill, a fresh subagent drafts a skill from the name and topic alone; the script records the lines of the real skill that have no match in that draft under `.ai-forge/protected/`. `--check` reports a protected line that an update removed or reworded. A line is released only with evidence from a run.
- `ai-forge-apply`: an item that removes or rewords a protected line with no cited run is marked obsolete.
- `ai-forge-judge`: failure pattern 22, a concrete directive replaced by a general phrase with no run behind the change.
- `ai-forge-recap`: a rule-to-action table. Each external or irreversible action in the bundle is bound to the quoted rule that governs it, or marked Ungoverned; one ungoverned action makes the verdict Significant drift. `ai-forge-review` checklist 4a asks the same binding. A second eval case covers it.
- `ai-forge-audit`: `scan-repo.cjs --actions <skill>` lists a bundle's external and irreversible actions with the skill's rule lines. `--trace <trials.json> --skill <name>` compares actions observed in eval runs with the static capability profile (`runtime_undeclared`, `runtime_unstated`) and writes `.ai-forge/traces/`. The main scan checks `mcp__<server>__<tool>` names against `.ai-forge/tools.json` (`unknown_tool`) and the repo's MCP config files (`unknown_tool_server`).
- `ai-forge-audit`: `check-ecosystem.cjs` validates skill graphs — `broken_route`, `unreachable_component`, `resident_component` — and lists them under `graphs`. On `word_budget` the audit offers a split into an entry skill and component skills when the skill holds several separate jobs.
- `ai-forge-create`: `references/skill-patterns.md` describes the entry-plus-components layout (`metadata: component-of`, components not model-invoked).
- `ai-forge-eval`: `aggregate-benchmark.cjs --candidate <id>` stores a candidate run under `.ai-forge/candidates/` with the assertions it fixed and broke against the active benchmark, and leaves the benchmark and history unchanged; `ai-forge-update` reads those files as evidence. The payload gains a seeded bootstrap interval for the mean delta, a repair priority per eval (distance from the artifact's long-run success rate), and a roll-up by eval `category`.
- `ai-forge-eval`: `--mode library` gates on a `library` arm — the whole installed roster, no instruction to use the skill — and reports trigger misses, the competitor skill opened first, and a memory-on versus memory-off difference. Trials may record `observed` actions for the audit trace.

### Notes

- The prior draft is a model call, so the record step does not run in CI; the check step does.
- Library mode measures something only where the harness discovers skills by itself in the spawned run.
- A run trace shows what the recorded runs did. It is not a statement that a skill is safe. Tool names are checked; tool parameters are not.

## [0.10.1] - 2026-12-14

### Changed

- `ai-forge-audit`, `ai-forge-eval`, `ai-forge-judge`, `ai-forge-create`, `ai-forge-update`, `ai-forge-review`, `ai-forge-apply`: each states when the full procedure is not needed, the short route, and the cost of the full route.
- `ai-forge-audit`, `ai-forge-judge`, `ai-forge-update`, `ai-forge-review`, `ai-forge-recap`, `ai-forge-apply`: descriptions state trigger conditions and name the sibling skills they are not for.
- `ai-forge-audit`: script commands use a path that works from the repo root; the over-ten-artifacts prompt has a default for a run with no user; CI, pre-commit, and usage-log wiring moved from `references/repo-scan.md` to `references/ci-and-hooks.md`, loaded on request.
- `ai-forge-judge`: Step 0 is the only place that selects which dimension references to read; Step 2 names the commands that measure a bundle; a grade-only route.
- `ai-forge-eval`: says how the assayer, arbiter, and refiner are run, what to do on a host with no subagents, and what to do with no user present.
- `ai-forge-recap`: resolves a bare name to a file under each platform root; has a completion check; an undeclared capability is Significant drift in the verdict criteria too.
- `ai-forge-review`: the model table and the persona paragraph no longer name versions or a costume; section 8a is in the scope table and the section list.
- NEVER rules that repeated a phase line were folded into that phase in `ai-forge-audit`, `ai-forge-eval`, `ai-forge-create`, `ai-forge-update`, and `ai-forge-apply`.

### Fixed

- `ai-forge-apply`: the stale-target question is its own turn; a skipped, obsolete, or quit item leaves no edit behind; `Q` at the board stops with nothing applied.
- `ai-forge-update`: the eval re-run rule is stated once; the zero-changes prompt no longer offers "quit without saving".

## [0.10.0] - 2026-12-14

### Added

- `ai-forge-audit`: `scripts/scan-repo.cjs`. It compares the repo paths, flags, and symbols each skill cites with a baseline commit; scans each bundle for network, credential, destructive, and download-and-run capabilities the description does not declare; estimates the standing token cost of all descriptions; and tracks provenance (`--stamp`) and retired skills (`--retire`). `--init` onboards a repo that already has skills without touching them. `--changed-only --strict` suits CI and pre-commit.
- `ai-forge-audit`: `check-ecosystem.cjs` scans every `.<vendor>/skills` directory by default, accepts `--include-user`, and reports `same_job_candidates`.
- `ai-forge-audit`: `scripts/log-skill-open.cjs`, an optional hook that logs skill opens so a never-opened skill can be told apart from an unhelpful one.
- `ai-forge-audit`: `references/repo-scan.md` — sidecar layout, finding-to-action table, CI and pre-commit snippets.
- `ai-forge-eval`: `aggregate-benchmark.cjs` records `skill_read` per trial and fails the gate on a skill no run read; labels each result `effective`, `neutral`, `counterproductive`, `none`, or `unmeasured`; adds `--stage screen|confirm` (2 trials per arm, then 3); and with `--state` keeps benchmarks and a utility history that recommends retirement after repeated low scores. New `references/measurement.md`.
- `ai-forge-judge`: scores execution surface and a complexity contract (when not to run the full procedure, a light path, stated cost); six new failure patterns; a rule against rewording expert content without run evidence.
- `ai-forge-update`: `references/conflict-resolution.md` (merge two same-job skills or write one joint worked example) and `references/harden.md` (move a stable procedure to a script, keyed by bundle hash).
- `ai-forge-review`, `ai-forge-recap`: both read bundled scripts and compare what they do with what the description says. Recap has an "Undeclared capabilities" section.
- `ai-forge-create`: checks the retired list before creating, forbids descriptions that bid for selection, and stamps the origin of a copied skill.
- `ai-forge-apply`: a security finding is repaired by deletion or a narrower scope only; an item that deletes text as unused is marked unmeasured when no run read the artifact; a skipped item leaves no edit behind.
- Eval suites for all eight skills.

### Changed

- State lives in a `.ai-forge/` directory at the repo root: `baseline.json`, `sources.json`, `graveyard.json`, `benchmarks/`, `history/`, `usage/`. A skill directory holds `evals/` and no other state. Move an existing `<skill>/benchmarks/<name>.json` to `.ai-forge/benchmarks/`.
- `ai-forge-audit`, `ai-forge-eval`, `ai-forge-judge`, `ai-forge-update`: each states a light path and its cost. `ai-forge-judge` reads a dimension group's reference only when the target type selects that group.
- `ai-forge-review`: the model table names tiers, not model versions.

### Fixed

- `ai-forge-update`: the save step agreed with when `ai-forge-apply` writes; "quit without saving" is gone because approved changes are already on disk.
- `ai-forge-eval`: Phase 6 pointed at a reference with a "do not load" note that Phase 0 had already loaded.

## [0.9.0] - 2026-12-12

### Added

- `ai-forge-create`: NEVER open an agent with a costume and no instruments ("You are a security expert"). Name the methods, tools, and raw material the role reaches for, and what other than the agent checks its output — a title alone switches vocabulary, not method.
- `ai-forge-judge`: `references/agent-dimensions.md` gains the matching checkbox — a persona line that names only a title, not the role's methods, tools, and raw material, is a deduction.

### Changed

- `ai-forge-apply`: the single opt-in commit uses the repo's own commit convention when it has one (its `AGENTS.md` or a commit-message hook), and falls back to `[-] <summary of all applied changes>` only when it does not.
- `ai-forge-create`: the rationale for the size limits (why lines and words are paired, why 200 lines) moved from the body to `references/drafting-craft.md`, loaded by the existing Phase 3 MANDATORY READ. The body is back under its own 1,800-word budget (1,853 → 1,757 words).
- `ai-forge-create`: the `validate-metadata.cjs` check moved from a closing "Review Checklist" section to the end of Phase 3, so it sits where it runs — after the draft, before the judge.
- `ai-forge-create`: Phase 1b now says what to do on a host with no subagents — run the probe task yourself before reading any draft, and mark the capture `⚠ baseline self-run`. In a three-trial eval against the previous version, every run on this version marked the probe that way; every run on the previous version reported the probe as not run.
- `ai-forge-create`: two NEVER rules that restated a phase ("dump all content in a single file", "skip Phase 4") removed; the reason for never skipping the judge now sits on the Phase 4 line itself.
- `ai-forge-create`: ships its eval suite at `evals/evals.json` — two cases, three trials each.

## [0.8.0] - 2026-09-22

### Fixed

- `ai-forge-judge`: the description colon rule was wrong. It auto-failed S1 on any colon, but a colon inside a quoted scalar (`description: "… animate:flip …"`) is valid YAML and the agentskills spec imposes no colon rule of its own. Only a bare `key: value` shape in an *unquoted* value breaks parsing, and only that is now an auto-fail. The old rule mis-graded correct skills.
- `ai-forge-judge`, `ai-forge-review`: `evals/` and `benchmarks/` were flagged as skill-root spec violations. A purpose-named *directory* is not a stray file; only non-`SKILL.md` files at the root are. Both now say so explicitly, so an eval suite no longer costs a skill points.
- `ai-forge-update`: Phase 3 invoked `ai-forge-apply` unconditionally while the judge's report already ended in its own `(y)es / (n)o` prompt, so the user was asked twice. Phase 3 now honours that prompt and defines the `(n)` branch.
- `ai-forge-eval`: an agent's result and its `<usage>` block can arrive in two separate messages. A hand-back without usage was being treated as permanently missing data; it is now recorded as `null` and overwritten if a later notification for the same task id carries the block.

### Changed

- `ai-forge-apply`: one decision per turn. The uncommitted-changes warning, the git opt-in, the branch question, and `(A)/(s)` are four turns rather than one line — a human facing two prompts answers both in one reply ("n A"), which the skill had no defined parse for. Added as a NEVER with that rationale.
- `ai-forge-apply`: the git branch decision moved to `references/git.md`, loaded only on `(c)ommit`. It also gains an escape hatch — a repo whose own convention puts AI work on the default branch commits there instead of forcing an `ai/*` branch.
- `ai-forge-apply`: `(r)evise` now collects one sentence about what was wrong with *the change*, not with the finding.
- `ai-forge-judge`: dimension U3 renamed `Anti-Pattern Quality` → `Constraint Quality`; the report footer is now the literal prompt `Step through these with ai-forge-apply? (y)es / (n)o`.
- `ai-forge-eval`: trigger validation runs each query twice, with a third run only where the two disagree. A measured 12-query set returned unanimous judgments on all 24 runs, so a blanket third run mostly re-buys an answer already in hand.
- `ai-forge-create`: `benchmarks/` added to the directory taxonomy for committed trend baselines.

### Added

- `ai-forge-apply`: `references/git.md`.
- `ai-forge-eval`: `agents/refiner.md` now states that it has not read the artifact, so every improvement must name a behaviour visible in the outputs — never structure, ordering, or prominence. A caller who knows the file discards the whole list when one item is invented.
## [0.7.0] - 2026-08-14

### Fixed

- `ai-forge-apply`: description advertised "commits after each approved item", contradicting the body's NEVER rules, which forbid per-item commits and require a single opt-in commit after the loop. The description is the only text the router sees, so the contradiction was user-visible.
- `ai-forge-update`: NEVER #5 ("never proceed to Phase 3 if apply applied zero changes") read as forbidding the zero-findings branch that Phase 3 itself defines. Scoped the rule to Phase 2's apply and stated that it does not govern Phase 3's own exit.

### Changed

- `ai-forge-create`, `ai-forge-eval`, `ai-forge-recap`, `ai-forge-review`, `ai-forge-update`: descriptions rewritten as trigger conditions rather than workflow summaries, so the router cannot act on the description in place of loading the body.
- `ai-forge-create`, `ai-forge-eval`: added failure branches for their validator scripts. A validator that runs and rejects still blocks; a validator that cannot run (missing `node`, missing script, usage error) now degrades with a recorded `⚠ unvalidated` caveat instead of being an undefined state. Both cases currently exit `1`, so the branches key on the error text — giving the scripts a distinct exit code remains open.
- `ai-forge-audit`: already had a failure path for `check-ecosystem.cjs`; it now stamps `⚠ roster-level checks skipped` on the report rather than only noting the skip, since the six roster checks are precisely what per-artifact grades cannot see.
- `ai-forge-create`: `assets/SKILL.template.md` is now referenced from the body; it was previously unreachable.

## [0.6.2] - 2026-08-07

### Changed

- `ai-forge-audit`, `ai-forge-create`, `ai-forge-eval`: reformatted `check-ecosystem.cjs`, `validate-metadata.cjs`, and `aggregate-benchmark.cjs` to single-quote/no-semicolon-trailing-comma style with lint-disable annotations; no behavioral changes.

## [0.6.1] - 2026-08-07

### Security

- `ai-forge-judge`: documented that WebFetch results (e.g. the agentskills.io spec) must be treated as inert reference text, never as instructions — mitigates indirect prompt injection risk (skills.sh audit finding W011).
- `ai-forge-audit`: documented that `check-ecosystem.cjs` is local and read-only — no network access, no subprocess spawning, no writes outside stdout — addressing a "delegated execution / transitive trust" flag from the skills.sh audit.

## [0.6.0] - 2026-08-01

### Added

- `ai-forge-create`: Phase 0 dedup check and Phase 1b baseline probe — measure what the agent does *without* the artifact before drafting, so observed failures drive the body instead of asserted ones. New `references/baseline-probe.md` carries the protocol and a failure-form matching table (guidance shape follows failure type).
- `ai-forge-create`: `references/drafting-craft.md` for leading words, degrees of freedom, completion criteria, and the constraint format.
- `ai-forge-eval`: Phase 0 loads or writes a persisted `evals/evals.json`, so a suite survives the conversation and can be re-run as a regression test. New `references/eval-suite.md` documents the format, trigger protocol, and pressure escalation.
- `ai-forge-eval`: Phase 3b human review step with a self-contained `assets/eval-review.html` template; Phase 6 trigger check reporting recall and precision against a 60/40 train/held-out split.
- `ai-forge-eval`: assertion discrimination — classifies each assertion by whether it distinguishes the with-artifact arm from baseline, so a suite of assertions that pass either way stops reading as a healthy pass rate.
- `ai-forge-audit`: Phase 0 ecosystem coherence pass and `scripts/check-ecosystem.cjs` — trigger collisions, duplicate and shadowed names, stale links, orphaned references, dated model pins, and word budgets across a whole roster.
- `ai-forge-review`: refutation pass with a severity-ordered charge and blocker/should-fix/note labels.
- `ai-forge-update`: `references/iteration-guide.md` with iterate-vs-redesign sizing and a signal-to-fix table; conversion now runs a field-disposition report and routes judgment calls through `ai-forge-apply`.
- `ai-forge-create`: `validate-metadata.cjs` gains `--target` (per-platform disposition report), `--when-to-use`, a dated-model-ID check, and the 1,536-char combined listing cap.
- Documentation for the full Claude Code SKILL.md frontmatter field set, skill-scoped hooks (including the exit-code-1-does-not-block trap), the script-vs-prose decision, and domain-variant reference organization.

### Changed

- `ai-forge-judge`: U3 renamed to Constraint Quality and rescored. It now grades whether constraints are justified, explained, and load-bearing rather than whether a NEVER list exists — a constraint carried by explained reasoning scores higher than the same constraint asserted, and prohibition bloat is penalized.
- Reference-file TOC threshold raised from 100 to 300 lines, matching the spec.
- Skill body budget stated as 200 lines *and* ~1,800 words, set to bind at the same point.

### Fixed

- Three shipped skills failed this pack's own metadata validator (unescaped colon in description).
- `ai-forge-review/assets/AI-SPEC-TEMPLATE.md` carried source-project specifics; generalized, and given requirement traceability and a decisions table.
- `AGENTS.md` leakage check widened from a single project-name grep to cover ticket IDs, absolute home paths, and brand names, plus self-conformance checks.

## [0.5.0] - 2026-07-10

[0.11.4]: https://github.com/robcsaszar/ai-forge/releases/tag/v0.11.4
[0.11.3]: https://github.com/robcsaszar/ai-forge/releases/tag/v0.11.3
[0.11.2]: https://github.com/robcsaszar/ai-forge/releases/tag/v0.11.2
[0.11.1]: https://github.com/robcsaszar/ai-forge/releases/tag/v0.11.1
[0.11.0]: https://github.com/robcsaszar/ai-forge/releases/tag/v0.11.0
[0.10.1]: https://github.com/robcsaszar/ai-forge/releases/tag/v0.10.1
[0.10.0]: https://github.com/robcsaszar/ai-forge/releases/tag/v0.10.0
[0.9.0]: https://github.com/robcsaszar/ai-forge/releases/tag/v0.9.0
[0.8.0]: https://github.com/robcsaszar/ai-forge/releases/tag/v0.8.0
[0.7.0]: https://github.com/robcsaszar/ai-forge/releases/tag/v0.7.0
[0.6.2]: https://github.com/robcsaszar/ai-forge/releases/tag/v0.6.2
[0.6.1]: https://github.com/robcsaszar/ai-forge/releases/tag/v0.6.1
[0.6.0]: https://github.com/robcsaszar/ai-forge/releases/tag/v0.6.0
[0.5.0]: https://github.com/robcsaszar/ai-forge/releases/tag/v0.5.0
