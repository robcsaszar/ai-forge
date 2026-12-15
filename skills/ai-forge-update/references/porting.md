# Porting to another platform

Loaded only when the request is to port an artifact to a different platform.

That's a conversion, not an update — it produces a **new** target-platform file and never writes back to the source path. Run the disposition report first:

```sh
node <skills root>/ai-forge-create/scripts/validate-metadata.cjs --name "<n>" --description "<d>" \
  --target codex --artifact agent
```

Apply the PORTABLE and DROPPED rows mechanically. Feed the **DECIDE** rows — model IDs, tool names, effort enums, anything with no bijective mapping — to `ai-forge-apply` as a numbered list so each is an explicit human choice. Never guess one silently; a wrong tool name fails loudly, but a wrong model ID just quietly costs more or reasons worse. Field-level detail is in [`ai-forge-create/references/conversion-guide.md`](../../ai-forge-create/references/conversion-guide.md); write the DROPPED and DECIDE rows to `MIGRATION-NOTES.md` beside the ported file.
