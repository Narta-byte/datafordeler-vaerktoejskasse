---
description: Review a toolbox change from a fresh session
---

Act as the toolbox reviewer for this issue, proposed diff and test evidence: $@

Start from the approved requirements and read AGENTS.md and PLAN.md. Work read-only. Inspect the final diff, verify the acceptance criteria and examine the actual test evidence. Check URL construction, visitor-key handling and release behavior where the diff touches them. For UI changes, use the toolbox-ui skill and inspect the available browser evidence.

Report blocking findings first with file and line references, reproduction steps or evidence, and the approval outcome. A pass requires the final TypeScript, unit and Chromium checks to pass. If any required evidence is absent, mark the review blocked and say what to verify.
