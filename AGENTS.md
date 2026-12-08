# Project instructions

## Project goal

Build **datafordeler-værktøjskasse**, a public toolbox of focused utilities that make Denmark’s Datafordeler easier to use. Help people find the right service, understand its data and required inputs, and produce work they can run or share. The GraphQL hyperlink builder is the first tool. Keep the toolbox navigation and shared schema catalog suitable for later tools.

## Working rules

- Read [README.md](README.md) for the goal, [PLAN.md](PLAN.md) for the current milestone, and [QWEN-PROMPT.md](QWEN-PROMPT.md) for the agent workflow.
- Start from one approved issue, use Superpowers to plan and verify the change, and keep the diff focused on that issue. Use the roles in .pi/prompts for planning, building and fresh review. For visible changes, use the toolbox-ui skill and record the browser evidence.
- Ground service URLs, versions, and schema details in official Datafordeler documentation. Use public schema snapshots or small deterministic fixtures in tests.
- Keep production builds working at the GitHub Pages project path. Keep visitor keys out of share links, committed files, fixtures, and logs. Send a key only to the selected official endpoint on the visitor’s explicit action.
- Passing `npm run check` and the full `npm test` suite is a merge gate. Add or update tests to prove changed behavior, rerun checks on the final commit, and keep failures visible. Use a fresh review for substantive changes.
