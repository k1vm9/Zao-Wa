---
name: Bun syntax checks
description: Safe syntax validation for Bun-based apps.
---

Use `bun build --no-bundle` with an explicit output path to transpile source files without executing them. Bun does not support `bun --check <file>` as a syntax-only command; that invocation can run the file as the app entrypoint.

**Why:** A syntax-check attempt unintentionally started the WhatsApp bot and created a fresh, unpaired SQLite auth database.

**How to apply:** For future checks in this project, use Bun's build/transpile command with output directed outside the workspace, and never use `bun --check`.
