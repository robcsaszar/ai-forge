# CI, pre-commit, and the usage log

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
