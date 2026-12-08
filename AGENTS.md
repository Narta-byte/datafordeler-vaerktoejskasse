# Project instructions

- Read [PLAN.md](PLAN.md) and [QWEN-PROMPT.md](QWEN-PROMPT.md) before changing the project.
- Treat this repository as a fresh starting point. Use the official Datafordeler documentation and the project's generated schema catalog.
- Ship one testable change at a time through the Superpowers workflow. Keep requirements, code, and test evidence together.
- Use the GitHub Pages project path in production builds. Keep normal tests independent of credentials and the live Datafordeler service.
- Keep any visitor API key out of share links, committed files, fixtures, and logs. A key can be sent only to the selected official Datafordeler endpoint on the visitor's explicit action.
- Run `npm run check` and `npm test`. Record the behavior that was actually exercised and the remaining acceptance checks.
