---
name: pdf-fill
description: "Fills PDF forms from a data file. Use when the user asks to fill, complete, or populate a PDF form. Don't use for creating a PDF from nothing."
---

# PDF fill

1. Read the field names with `pdftk <form>.pdf dump_data_fields`.
2. Map each field to a value from the data file; list any field with no value and ask once.
3. Write the values with `pdftk <form>.pdf fill_form <data>.fdf output <name>.pdf`.

## NEVER

- **NEVER flatten the form** — a flattened form cannot be corrected by the recipient, and they send it back.
  **Instead:** Leave the fields editable; omit `flatten` from the command.
