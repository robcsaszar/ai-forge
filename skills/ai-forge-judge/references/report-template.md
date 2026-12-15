# Report Template

Use this exact structure for all evaluation reports.

```markdown
# Prompt Evaluation Report: [Name]

## Executive Summary
[1–2 sentences max. Overall verdict + one top strength or weakness. No scores, no tables, no lists — prose only.]

## Summary
- **Type**: [Skill / Agent / System Prompt / Other] + applicable groups
- **Score**: X / Y (Z%)
- **Grade**: [A/B/C/D/F]
- **Knowledge Ratio**: Expert:Activation:Redundant = X:Y:Z
- **Verdict**: [One sentence assessment]

## Group Scores

| Group | Score | Max | % |
|-------|-------|-----|---|
| U: Universal | | 80 | |
| S: Skill | | 40 | | ← if applicable
| C: Agent/Prompt | | 40 | | ← if applicable
| B: Bash/Shell | | 30 | | ← if applicable
| **Total** | | | |

## Dimension Scores

Include only rows for groups detected in Step 0. Omit rows for groups that don't apply.

| ID | Dimension | Score | Max | Notes |
|----|-----------|-------|-----|-------|
| U1 | Knowledge/Instruction Delta | | 20 | One-line justification + primary gap if score < max |
| U2 | Mindset + Procedures | | 15 | |
| U3 | Constraint Quality | | 15 | |
| U4 | Freedom Calibration | | 15 | |
| U5 | Practical Usability | | 15 | |
| S1 | Specification Compliance | | 15 | |
| S2 | Progressive Disclosure | | 15 | |
| S3 | Pattern Recognition | | 10 | |
| C1 | Behavioral Clarity | | 15 | |
| C2 | Scope Definition | | 15 | |
| C3 | Structural Organization | | 10 | |
| B1 | Rule Specificity & WHY | | 10 | |
| B2 | Anti-Pattern Coverage | | 10 | |
| B3 | Scope & Exceptions | | 10 | |

## Critical Issues
[Must-fix problems that significantly impact effectiveness]

## Detailed Analysis
[For each dimension scoring below 80%, provide:
- What's missing or problematic
- Specific evidence with line numbers
- Concrete suggestions for improvement]

## Numbered Improvements
1. [defect] [what fails, with the line, and the fix]
2. [suggestion] [what would raise a score, with specific guidance]
(or "No defects." and/or "No suggestions.")

**Status:** done / not done — [which of: grade below B, N defects]

Step through the defects with ai-forge-apply? (y)es / (n)o
```

## Improvement rules

- **Defect** — the artifact fails or misleads as written: two lines contradict each other, a command, path, or link does not resolve, a statement about the bundle is false, or a branch the workflow can reach has no stated action. Cite both lines of a contradiction. Anything else is a **suggestion**: a cut, a rewording, a missing reason, an extra trigger, a missing eval.
- Number defects first, then suggestions, in one sequence. Label every item.
- No quota. Report what the text shows: zero items is a valid list. Never add an item to reach a count, and never report a suggestion you would not report again on a second read of the same text.
- A suggestion that reverses a line the artifact holds on purpose (a stated reason, a `compatibility` fact) is not a suggestion; drop it.
- **Status** is `done` when the grade is B or above and there are no defects. Suggestions never block `done`; behavior is the eval's job, not the rubric's.
- The closing question appears only when there is at least one defect. With none, the report ends at the Status line.

