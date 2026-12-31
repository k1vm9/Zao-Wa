---
name: WhatsApp pairing readiness
description: Pairing startup behavior for this Baileys-based bot.
---

In this runtime, checking `sock.ws.readyState` prevented the pairing request from running even though requesting a code after a short startup delay worked. Do not gate the request on that property; prefer an actual connection event when reliable, or use the short delay and handle request errors.

**Why:** The socket readiness flag remained unset for 30 seconds, so the user saw no pairing code. The library pairing request succeeded when called after a brief startup delay.

**How to apply:** When changing WhatsApp pairing startup, preserve a path that reaches the library pairing request and logs a clear error if the request itself fails.
