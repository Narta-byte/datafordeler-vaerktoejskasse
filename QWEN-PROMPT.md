# Prompt for Qwen

Work in `/mnt/helosan/ai/strata/workspace/datafordeler-vaerktoejskassen`. Build **datafordeler-værktøjskassen** from the clean starter here. Read `AGENTS.md`, `PLAN.md`, and `README.md`. This repo's blank application shell, verification harness, and schema refresh workflow are the foundation for your work.

Use Superpowers. Check that its skills are available in your Pi session. Start with brainstorming to confirm the short design and acceptance criteria with me, then use writing-plans for small, independently testable changes. Execute the approved plan, use test-driven development for link generation and restoration, and request a fresh review of the diff. Follow verification-before-completion and report the evidence with the result.

Build an Altair-style **GraphQL hyperlink builder** as the first tool. The main interaction is to browse a real schema, select an operation and nested fields, edit the GraphQL and its JSON variables, and get a clickable and copyable Datafordeler GET URL. Provide a share link that restores the editor and its schema. Use the existing schema catalog contract, the official Datafordeler endpoints, and the requirements in `PLAN.md`. If you provide a way to open a live link with a visitor's API key, keep that key exclusive to the visitor's explicit live action. Write the UI and all domain code from scratch.

Build for GitHub Pages under `/datafordeler-vaerktoejskassen/`. Add the release workflow that calls `.github/workflows/refresh-schemas.yml` before building. Consume the `datafordeler-schemas` artifact from that run, verify the site with fresh schemas, and connect the validated build to a tagged GitHub Release and Pages deployment. Use the approved repository and publication scope when those are provided.

Keep scope to the first tool and its release path. Add deterministic tests that exercise the important behavior. Run `npm run check` and `npm test`, and use a real browser to verify the built project path. Save test results and actionable review findings with the work. If release or live verification depends on an unavailable account or credential, state the precise open check so I can supply it later.
