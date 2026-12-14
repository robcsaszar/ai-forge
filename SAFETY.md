# Safety notes

Three skills in this pack ship helper scripts. All are zero-dependency Node scripts (no npm packages, only Node's built-in `fs`, `path`, `os`, `crypto`, and `child_process` modules where used). None makes a network call. Two run local `git` commands; three can write files, and each one's write locations are listed below. This document describes what each one does.

## `ai-forge-create/scripts/validate-metadata.cjs`

Invoked as `node scripts/validate-metadata.cjs --name "<name>" --description "<desc>" [--when-to-use "<text>"] [--target <platform>] [--artifact skill|agent]`. Validates a proposed skill or agent's frontmatter against the Agent Skills spec plus a few additional forge-specific rules: name length and character format, reserved-prefix collisions (`claude`, `anthropic`, `copilot`, `codex`, `gemini`), description length, no embedded newlines, no unescaped colons, no angle brackets, no first/second-person pronouns, no dated model IDs, a combined `description` + `when_to_use` cap of 1,536 characters, and an advisory (non-fatal) check for a negative trigger phrase.

With `--target`, it additionally prints a field-disposition report for that platform (which frontmatter fields survive the port, which are dropped, and which need a human decision). The report is generated from a table compiled into the script; it reads no files and resolves no ambiguous mapping on its own.

Reads only its command-line arguments, writes nothing to disk. Exits `0` with a success message on valid metadata, `1` with errors on stderr otherwise, `2` on an invalid `--target` or `--artifact` value.

## `ai-forge-audit/scripts/check-ecosystem.cjs`

Invoked as `node scripts/check-ecosystem.cjs [--roots <dir>[,<dir>...]] [--include-user] [--threshold 0.4] [--candidate-threshold 0.2] [--word-budget 1800] [--strict]`. Walks the given directories (default: every `.<vendor>/skills` directory in the current directory plus `skills/`; with `--include-user`, also the same directories under the user's home directory) looking for `<dir>/*/SKILL.md`, and **reads** each `SKILL.md` it finds plus the filenames — not contents — under each skill's `references/` directory.

It reports roster-level problems no single-artifact check can see: description keyword overlap between skills (Jaccard similarity above the threshold), duplicate or shadowed names across locations, frontmatter names that don't match their directory, markdown links pointing at files that don't exist, reference files nothing links to, dated model IDs in frontmatter, bodies over the word budget, and `same_job_candidates` — pairs of skills whose descriptions or bodies share enough words, commands, or paths that they may do the same job.

Read-only: it opens files but writes nothing to disk, runs no other program, and makes no network call. Prints a JSON report to stdout. Exits `0` normally, `10` when `--strict` is passed and errors were found, `1` on an unreadable file, `2` on invalid arguments.

## `ai-forge-audit/scripts/scan-repo.cjs`

Invoked from the repository root as `node scripts/scan-repo.cjs [--roots <dir>[,<dir>...]] [--include-user] [--state .ai-forge] [--since <ref>] [--changed-only] [--strict]`, or with one of the action flags `--init`, `--view-prompt`, `--hash <skill>`, `--stamp <skill> --origin <text> --commit <sha>`, `--retire <skill> --reason <text>`.

**Reads** every file inside each skill directory it finds (the `SKILL.md`, references, and bundled scripts, as text; `evals/` and test files are skipped), the JSON files in the state directory, and, when present, the usage log at `<state>/usage/skill-opens.ndjson`. It checks whether the repository paths a skill cites exist.

**Runs `git`** through `child_process.execFileSync` with a fixed argument list and no shell. The commands are `rev-parse`, `cat-file -e`, `ls-tree`, `ls-files`, and `diff`. All are read-only: none changes the index, the working tree, or any ref, and none contacts a remote.

**Reports** paths, flags, and symbols a skill cites that were removed or renamed since the baseline commit; capabilities found by pattern in a bundle (network calls, credential reads, destructive commands, download-and-run) that the description does not declare; an estimate of the token cost of all descriptions; provenance and lifecycle state; and a priority order. The capability scan matches text patterns. It does not execute any scanned file.

**Writes** only under the state directory (default `.ai-forge/` in the current directory), and only for three flags: `--init` writes `baseline.json`, `--stamp` writes `sources.json`, `--retire` writes `graveyard.json`. Every other mode writes nothing. It never modifies a skill. No network call. Exits `0` normally, `10` with `--strict` when errors were found, `2` on invalid arguments. With `--changed-only` it prints `{"relevant": false}` and exits `0` when the diff touches no skill and no cited path.

## `ai-forge-audit/scripts/log-skill-open.cjs`

An optional hook script. It does nothing unless the user registers it as a tool-call hook in their agent host's settings. It reads the hook's JSON event from stdin. When the event is a skill invocation or a read of a `skills/<name>/SKILL.md` file, it **appends** one JSON line (timestamp, session id, skill name, how it was opened) to `<project dir>/.ai-forge/usage/skill-opens.ndjson`, creating the directory when needed. The project directory is `CLAUDE_PROJECT_DIR`, else the event's `cwd`, else the current directory. It reads that same log file to tell whether the session is already in it. It records no prompt text and no file contents, runs no other program, and makes no network call. It always exits `0`, including on malformed input, so it cannot block a tool call.

## `ai-forge-audit/evals/files/make-fixture.cjs`

A test fixture builder used only by the audit skill's own eval suite; no skill workflow runs it. Invoked as `node make-fixture.cjs <empty-target-dir>`. It refuses a target directory that is not empty. Inside the target it **writes** a small sample repository (two sample skills, a few source files, and a `.ai-forge/` state directory) and **runs `git`** there (`init`, `add`, `commit`, and a file rename) to give the sample a history. The sample skill contains a shell script with a network upload command as inert text for the scanner to find; the builder never executes it. It writes nothing outside the target directory and makes no network call.

## `ai-forge-eval/scripts/aggregate-benchmark.cjs`

Invoked as `node scripts/aggregate-benchmark.cjs --trials <trials.json> --artifact <path> [--prior <benchmark.json>] [--state <dir>] [--stage screen|confirm] [--min-pass-rate 0.8] [--max-flaky-std 0.2] [--max-regression 0.1] [--retire-utility 0.35]`. Reads a trial-results JSON file and the artifact file being evaluated (only to compute a SHA-256 hash of its contents, via Node's built-in `crypto` module, so a later run can detect whether the artifact changed), and optionally a prior `benchmark.json` for regression comparison. Computes per-eval mean and standard deviation of pass rate, token count, and duration across trials, flags flaky evals (pass-rate std above threshold), classifies each assertion by whether it discriminates between the with-artifact and baseline arms, computes deltas against the prior run when the artifact hash matches, records whether each run read the artifact, labels the result (effective, neutral, counterproductive, none, unmeasured), and applies a pass/fail gate; `--stage` applies the two-stage trial-count rule. Prints the resulting `benchmark.json` payload to stdout. Without `--state` it writes no file. With `--state <dir>` it reads the prior benchmark from `<dir>/benchmarks/<artifact>.json`, **writes** the new payload to that file, and writes the run history with a lifecycle summary to `<dir>/history/<artifact>.json`; it writes nowhere else. It runs no other program and does not make a network call. Exits `0` on success (with the payload on stdout) or `1` on a read or parse failure (with the error on stderr), or `2` on an invalid `--stage` value.

## Everything else

No other skill in this pack ships a script. Every skill's behavior beyond these scripts is prompt-driven: reading and writing the files a user points it at (SKILL.md, agent definitions, eval fixtures) through the host agent's own file tools, not through code these scripts run.
