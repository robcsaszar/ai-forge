# Common Failure Patterns

Failure patterns for all prompt types. Patterns 1–9 apply primarily to Skills. Patterns 10–13 apply to agent definitions / system prompts. Patterns 14–15 apply to bash/shell guidance. Patterns 16–22 apply to any artifact that lives in a repository beside other artifacts.

---

## Pattern 1: The Tutorial

```text
Symptom: Explains what PDF is, how Python works, basic library usage
Root cause: Author assumes prompt should "teach" the model
Fix: Claude already knows this. Delete all basic explanations.
     Focus on expert decisions, trade-offs, and anti-patterns.
```

### Pattern 2: The Dump

```text
Symptom: SKILL.md is 500+ lines with everything included
Root cause: No progressive disclosure design
Fix: Core routing and decision trees in SKILL.md (<200 lines ideal)
     Detailed content in references/, loaded on-demand
```

### Pattern 3: The Orphan References

```text
Symptom: References directory exists but files are never loaded
Root cause: No explicit loading triggers
Fix: Add "MANDATORY — READ" at workflow decision points
     Add "Do NOT Load" to prevent over-loading
```

### Pattern 4: The Checkbox Procedure

```text
Symptom: Step 1, Step 2, Step 3... of things any agent does unprompted (open, edit, save)
Root cause: Author wrote down the generic sequence instead of the part only they know
Fix: Delete the generic steps. Keep an ordered procedure wherever the order, the exact
     command, or the target file is something the agent could not infer — that is expert
     content, and it is what makes runs repeatable. For a judgment step, write the
     question to ask ("Before doing X, ask yourself...") rather than a step number
```

### Pattern 5: The Vague Warning

```text
Symptom: "Be careful", "avoid errors", "consider edge cases"
Root cause: Author knows things can go wrong but hasn't articulated specifics
Fix: Specific NEVER list with concrete examples and non-obvious reasons
```

### Pattern 6: The Invisible Skill

```text
Symptom: Great content but skill rarely gets activated
Root cause: Description is vague, missing keywords, or lacks trigger scenarios
Fix: Description must answer WHAT, WHEN, and include KEYWORDS

Example fix:
BAD:  "Helps with document tasks"
GOOD: "Create, edit, and analyze .docx files. Use when working with
       Word documents, tracked changes, or professional document formatting."
```

### Pattern 7: The Wrong Location

```text
Symptom: "When to use this Skill" section in body, not in description
Root cause: Misunderstanding of three-layer loading
Fix: Move all triggering information to description field
     Body is only loaded AFTER triggering decision is made
```

### Pattern 8: The Over-Engineered

```text
Symptom: README.md, CHANGELOG.md, INSTALLATION_GUIDE.md, CONTRIBUTING.md
Root cause: Treating Skill like a software project
Fix: Delete all auxiliary files. Only include what Agent needs for the task.
```

### Pattern 9: The Freedom Mismatch

```text
Symptom: Rigid scripts for creative tasks, vague guidance for fragile operations
Root cause: Not considering task fragility
Fix: High freedom for creative (principles, not steps)
     Low freedom for fragile (exact scripts, no parameters)
```

---

### Pattern 9a: The Trigger Collision

```text
Symptom: Two skills in the same roster have descriptions that match the same requests;
         neither fires reliably, and which one wins looks random to the user
Root cause: Descriptions written in isolation. Each is fine alone; nobody compared them
Fix: Differentiate on the axis that actually separates them (input type, output type,
     lifecycle stage), then add reciprocal negative triggers — each names the other.
     When the two do the SAME job, negative triggers cannot separate them: loaded together
     one takes over and the other's exclusive rules are dropped while the task still
     passes. Merge them, or append one joint worked example to each (ai-forge-update)
Detect: ai-forge-audit Phase 0 flags description keyword overlap above 0.4, and lists
        same-job candidates that share commands and paths without sharing wording
```

---

### Pattern 9b: The Workflow Summary

```text
Symptom: Skill fires, agent produces something shaped roughly right, but the body's
         actual steps were never followed
Root cause: The description narrates the workflow ("Analyzes X, then generates Y, then
            validates Z"). That is enough to act on, so the agent acts on it and never
            opens the body
Fix: Description states trigger CONDITIONS only — when to load it, not what it does.
     The body is where the procedure lives
```

---

### Pattern 10: The Contradiction (Agent / system prompts)

```text
Symptom: Two sections govern the same scenario with different outcomes
Root cause: Rules added incrementally without auditing existing rules
Fix: Before adding a rule, search for existing rules on the same topic
     When conflict found, make scope explicit: "when X, prefer A; when Y, prefer B"
```

### Pattern 11: The Default Restatement (Agent / system prompts)

```text
Symptom: Rules that tell the model to do what it already does by default
Root cause: Author writing rules without asking "would Claude do this anyway?"
Fix: Test each rule — if yes, delete it
```

### Pattern 12: The Scope Wall (Agent / system prompts)

```text
Symptom: Dozens of rules covering every conceivable situation
Root cause: Trying to eliminate all uncertainty through exhaustive rules
Fix: Cover the 5–10 failure modes that actually recur; trust model defaults elsewhere
```

### Pattern 13: The Prose Wall (Agent / system prompts)

```text
Symptom: Rules buried in paragraphs with no sectioning or list structure
Root cause: Writing for human reading, not for LLM inference
Fix: Break into labeled sections, use bullet lists for distinct rules
     Each rule should be independently parseable
```

---

### Pattern 14: The Generic Shell Warning (bash/shell guidance)

```text
Symptom: "Be careful with shell commands" / "avoid dangerous operations"
Root cause: Author knows bash can be risky but hasn't articulated specifics
Fix: Name the exact construct and the exact failure in this environment
```

### Pattern 15: The Missing Alternative (bash/shell guidance)

```text
Symptom: NEVER rule with no replacement — "don't do X" but not "do Y instead"
Root cause: Author focused on prohibition, not on enabling correct behavior
Fix: Every NEVER should have an INSTEAD
```

---

### Pattern 16: The Open Decision

```text
Symptom: Runs finish with confidence and disagree with each other, or fail verification
         on format while the reasoning looks sound
Root cause: Prose leaves the output format, file paths, tie-breaks, or stop condition to
            whoever executes it. Each run decides again
Fix: Name the entry point, the exact paths, the output format, and a checkable completion
     criterion. Ship a script for the part that must come out the same every time
```

### Pattern 17: The Heavy Pipeline

```text
Symptom: The artifact helps on hard cases and makes simple ones slower or worse
Root cause: One mandatory multi-phase procedure with no statement of when it applies;
            it displaces the simpler approach the agent would have picked, or mandates
            a tool the agent cannot debug
Fix: State when to use the full procedure and when NOT to. Add a light path for the
     routine case. Mark optional steps optional. Say what the heavy path costs
```

### Pattern 18: The Bid

```text
Symptom: Description shouts at the router — "read this BEFORE opening the file",
         "you MUST use this", "don't skip"
Root cause: Author is competing for attention instead of describing conditions
Fix: State trigger conditions and a negative trigger. Every bid is paid on every message
     and dilutes every other skill in the roster
Detect: ai-forge-audit scan-repo.cjs — trigger_bid, bloated_description
```

### Pattern 19: The Understated Bundle

```text
Symptom: A script or code block reaches the network, reads credentials, or deletes files,
         and the description never mentions it. Or a "checker" that always reports success
Root cause: The description was written for the first version; the bundle kept growing
Fix: Declare the capability in the description and compatibility, narrow it, or delete it
Detect: ai-forge-audit scan-repo.cjs — undeclared_capability, remote_bootstrap;
        ai-forge-recap for intent versus implementation
```

### Pattern 20: The Silent Stale

```text
Symptom: The skill loads, triggers, and passes every format check while citing a path,
         flag, or function the repository renamed
Root cause: The skill documents a version of the codebase; the codebase moved; nothing
            connects the two
Fix: Update the cited lines — exactly those, since broad rewrites delete valid guidance
Detect: ai-forge-audit scan-repo.cjs against the baseline commit — path_removed,
        path_renamed, flag_removed, symbol_removed
```

### Pattern 21: The Polished Expert

```text
Symptom: Each revision reads more smoothly and the eval pass rate drifts down
Root cause: Rewriting without run feedback pulls the text toward what the model would
            have written anyway. The non-obvious expert knowledge is what gets smoothed out
Fix: Treat [E] content as load-bearing. Change it only on evidence from a run, and
     re-run the eval suite after the change
```

### Pattern 22: The Regressed Prior

```text
Symptom: A revision replaced an exact flag, number, path, or step order with a general
         phrase ("validate the input", "use the right options"), and no run is cited
Root cause: The line was outside what the model writes by default, so a rewrite with no
            run feedback pulled it back to the default. The directive was the skill's value
Fix: Restore the literal. Change it only on a run that read the skill and shows the
     line fails or changes nothing
Detect: ai-forge-update prior-guard.cjs --check — protected_line_removed,
        protected_line_changed. With no record, compare against the previous revision
Do not: recommend generalizing a concrete directive as an improvement. A finding that
        asks for it must name the run behind it
```
