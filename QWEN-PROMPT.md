# Prompt for Qwen

Help build **datafordeler-værktøjskassen**, a toolbox that makes Denmark’s Datafordeler easier to use. Its tools should help users find services and schemas, understand what they need to send, and create requests or links they can reuse and share. Work from your assigned checkout. Read `README.md`, `AGENTS.md`, and `PLAN.md` before editing, and implement one approved issue at a time.

Use Superpowers for the engineering workflow. Verify the skills are available, clarify the acceptance criteria, turn them into a small plan, and implement with tests. Use systematic debugging when a check fails. For substantive changes, ask a fresh reviewer to check the original issue, final diff, and test evidence.

For the first milestone, build the Altair-style **GraphQL hyperlink builder** described in `PLAN.md`. Start from the blank shell. Use the existing schema catalog contract and official endpoints. The toolbox should have a clear entry point for this tool and allow future tools to have their own screens. When the approved issue touches the release, use the planned GitHub Pages path and call the existing schema-refresh workflow before building.

Run `npm run check` and the entire `npm test` suite on the final commit. For browser behavior, prove the user flow against the built site. If any check fails, repair it and rerun the suite. If the task is blocked, report the exact failing check and attach the evidence. Report a pass only when the checks and review support it.
