---
name: Ahwe message limit
description: User requirement for the WhatsApp ahwe command's send count.
---

The `احوي` command's visible `MAX_MESSAGES` setting controls sending: `0` disables delivery and `1` sends one message. Values above `1` must be rejected; do not add repeat loops.

**Why:** The user wants the setting to be the source of truth, including honoring `0`, while keeping repeated delivery disabled.

**How to apply:** Keep a one-message maximum with no send loop. When `MAX_MESSAGES` is `0`, send nothing; when it is `1`, send once; reject any higher value rather than silently capping or repeating.
