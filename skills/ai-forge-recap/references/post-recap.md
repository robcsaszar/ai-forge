# Post-recap actions

What to offer after a recap that found something. Loaded only when the recap has findings and a user is present.

After writing the recap block, classify the findings into two buckets:

- **Frontmatter drift**: discrepancies in the `name` or `description` fields
- **Body drift**: behavioral discrepancies, undeclared behaviors or capabilities, Ungoverned actions, and notes such as Orphan References

If neither bucket has findings, output "No drift found." and stop — do not show the action menu. With no user present, print the recap and stop.

Otherwise, show only the options relevant to what was found:

```text
(f)ix frontmatter — apply corrected name/description fields via ai-forge-apply  [only if frontmatter drift]
(u)pdate body     — hand off to ai-forge-update with drift loaded               [only if body drift]
(j)udge           — run ai-forge-judge for quality scoring                       [always]
(r)eview          — run ai-forge-review for interactive design check             [agents only]
```

### (f) Fix frontmatter

Produce a numbered findings list covering only the drifted fields. Each item must include the current value and the corrected value:

```text
1. name: "<current>" → "<corrected>"
2. description: "<current>" → "<corrected>"
```

Then invoke `ai-forge-apply` on that list.

### (u) Update body

Invoke `ai-forge-update` and pass the recap output as pre-loaded context. State explicitly that Phase 0 is already complete so ai-forge-update skips directly to Phase 1 change elicitation.

### (j) Judge

Invoke `ai-forge-judge` on the recapped artifact.

### (r) Review

Invoke `ai-forge-review` on the recapped agent. Only available for agent definitions.
