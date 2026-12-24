<p align="center"><img src=".github/ai-forge.png" width="400" alt="ai-forge banner"/></p>

# ai-forge

8 skills build & grade Claude Code skills/agents. Create, judge, eval, ship.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE) [![skills.sh](https://skills.sh/b/robcsaszar/ai-forge)](https://skills.sh/robcsaszar/ai-forge)

Eight skills covering the full lifecycle of an AI skill or agent definition: create it, judge it, review it before it ships, apply approved findings, evaluate it behaviorally, recap what it actually does versus what it claims, update it, and audit a whole repo of them at once.

These skills follow the [Agent Skills specification](https://agentskills.io/specification) so they can be used by any skills-compatible agent.

## Installation

### npx skills

```
npx skills add robcsaszar/ai-forge
```

### Marketplace

```
/plugin marketplace add robcsaszar/ai-forge
/plugin install robcsaszar-ai-forge@ai-forge
```

### Manually

Copy the `skills/` directory into your project's `.claude/skills/`.

## Installing a single skill

```
npx skills add robcsaszar/ai-forge --skill ai-forge-judge
```

Or manually, copy just that skill's directory:

```sh
cp -r skills/ai-forge-judge /path/to/project/.claude/skills/
```

## Skills

| Skill | Description |
|-------|-------------|
| [ai-forge-apply](skills/ai-forge-apply) | HITL application of a numbered list one item at a time: status board upfront, per-item approve/skip, commits after each approved item |
| [ai-forge-audit](skills/ai-forge-audit) | Checks a repo's whole roster with zero-dependency scripts (same-job conflicts, stale repo references, undeclared capabilities, standing token cost), then grades every skill and agent with ai-forge-judge in one report, worst first |
| [ai-forge-create](skills/ai-forge-create) | Creates a new skill, agent definition, or instruction file via discovery recap, pattern selection, and a judge + apply quality gate |
| [ai-forge-eval](skills/ai-forge-eval) | Behavioral eval for skills and agents: parallel with-artifact vs baseline runs, assertion grading, blind A/B comparison, skill-bypass detection, a two-stage gate, and benchmark and utility history in `.ai-forge/` |
| [ai-forge-judge](skills/ai-forge-judge) | Evaluates any LLM prompt for quality: grouped dimensional scoring, letter grade, and a step-through-ready improvements list |
| [ai-forge-recap](skills/ai-forge-recap) | Reads a skill or agent's actual body and bundled scripts and reports what it really does versus what its description claims, undeclared capabilities included |
| [ai-forge-review](skills/ai-forge-review) | Critically stress-tests an agent, skill, or AI workflow definition before it ships |
| [ai-forge-update](skills/ai-forge-update) | Updates an existing skill or agent: structured recap, drift detection, change elicitation, and a post-change quality gate |

## Safety

`ai-forge-create`, `ai-forge-audit`, `ai-forge-eval`, and `ai-forge-update` ship small helper scripts. Read [SAFETY.md](SAFETY.md) for what each does.

## State

The skills never store state inside a skill. Baselines, benchmarks, run history, candidate runs, protected-line records, run traces, provenance, the retired list, and the optional usage log live in a `.ai-forge/` directory at the repo root. To adopt the pack in a repo that already has skills, run `node skills/ai-forge-audit/scripts/scan-repo.cjs --init`: it reads the skills, writes a baseline, and prints where to start. Exclude `.ai-forge/` from code formatters, and git-ignore `.ai-forge/usage/`.

The rest of my skills and agents are listed at [nhg.design/skills](https://nhg.design/skills).

## License

[MIT](LICENSE) © Rob Csaszar
