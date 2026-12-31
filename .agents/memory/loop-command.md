---
name: Loop command behavior
description: User-defined timing and output rules for the WhatsApp repeat command.
---

For the WhatsApp repeat command, a duration with `s` is seconds (including `1s`); a bare number means minutes. While repeating, send only the configured full payload, suppress other bot replies, and allow the owner’s stop command. Cap each run at 10 messages.

**Why:** The user explicitly clarified these command semantics, does not want confirmation or unrelated bot messages mixed into the repeated output, and selected a 10-message cap when restoring the command.

**How to apply:** Preserve these behaviors when editing the repeat plugin or central message handler; never raise the per-run cap above 10 without asking.
