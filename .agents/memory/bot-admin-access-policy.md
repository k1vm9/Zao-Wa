---
name: Bot admin access policy
description: Authorization boundary for bot owners, group admins, and the primary owner.
---

Bot owners may use bot-management commands; group admins may use group-management commands only. No command may target the primary owner. Commands that execute arbitrary code or edit files remain primary-owner-only because they could bypass the protection.

**Why:** The user established this as a strict safety boundary for the bot.

**How to apply:** Enforce the primary owner's immunity for direct membership and moderation actions, and keep privileged bot-management commands unavailable to group admins.
