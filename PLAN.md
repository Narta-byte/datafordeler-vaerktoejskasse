# datafordeler-værktøjskasse

## Project goal

Provide several focused tools that help people use Denmark’s Datafordeler. Prioritize recurring tasks that are awkward today, such as finding the correct endpoint and schema, understanding required inputs, and producing reusable requests. Give each tool its own entry in the toolbox and reuse the service catalog, documentation links, and verification where those are genuinely shared. Treat additional tools as candidates for the backlog once this first milestone is defined.

## First milestone

The toolbox is a static GitHub Pages site. Its first tool is an Altair-style GraphQL link builder. A visitor can browse a Datafordeler schema, add fields to a query, adjust its arguments and variables, and copy a GET link. A second link restores the builder state on another browser. Use Altair's schema-documentation and field insertion workflow as inspiration and give this toolbox its own visual design.

| Area | Acceptance criteria |
|---|---|
| Schema explorer | Start with the generated DAR v3 and BBR v3 schemas. Search query roots, browse nested fields, and show each field's arguments, types, and available descriptions. Adding a field updates the GraphQL editor. |
| Editor | Show editable GraphQL and JSON variables. Validate against the selected SDL and surface syntax or validation failures. Support a single query in the initial release. When it has a name, carry that name through to the URL. |
| GET link | Use the official register and version endpoint. Encode `query`, `variables`, and `operationName` as applicable. Preserve Danish letters and reserved characters through a round trip. Make any service-specific filter requirements visible when the schema declares them. |
| Share link | Restore the schema ID, query text, and variables after opening the link at the Pages project path. Keep the optional API key out of both copied links. Make the contents of the share link clear in the interface. |
| Live opening | Let a visitor supply a key for an explicit action that opens the GET URL at the official endpoint. The key stays in the active page until that action. Exercise the normal editor and sharing flows with synthetic inputs in CI. |

[Datafordeler GraphQL documentation](https://confluence.kds.dk/spaces/DML/pages/187105434/GraphQL%2Bp%C3%A5%2BDatafordeleren) · [Altair](https://github.com/altair-graphql/altair)

## Architecture

- Keep the toolbox around the Vite and TypeScript starter. Separate schema browsing and query editing from the functions that validate operations, encode GET URLs, and restore share links. Keep register-specific information in the catalog.
- Load SDL through a relative URL under `import.meta.env.BASE_URL`. Deploy the GitHub Pages project at `/datafordeler-vaerktoejskasse/`.
- The reusable refresh workflow discovers the public GraphQL exports from Datafordeler's catalogue and validates each source. The resulting catalog records each download URL, documented schema version, service endpoint and version, and SHA-256 digest.

## Release workflow

Use a maintainer-triggered release from `main` with a validated semantic version. The release workflow should call [the schema refresh workflow](.github/workflows/refresh-schemas.yml) as its first job and download its `datafordeler-schemas` artifact into `public/schemas` in the build job. Build and verify with those exact files. A schema download, version, or validation failure should stop the release.

Deploy the verified static build to GitHub Pages. Publish a GitHub Release with the version tag, generated release notes, and the schema artifact or a snapshot of the site that includes it. Tie the published metadata to the source commit. Verify the deployed project URL and an asset before recording the release as complete. Keep schema refresh, checks, and publication in the same workflow run so the release consumes its own artifact.

[GitHub Pages workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [GitHub reusable workflows](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows)

## Verification

- The starter runs Vitest unit tests and a Playwright smoke test against the production build at the Pages project path.
- Add unit tests for nested selections, schema validation, GET encoding, invalid JSON, and restoring a shared draft. Cover a key entered for live use and verify that neither copied link includes it.
- Add browser tests that select a register, insert a nested field, generate a URL, and reopen a shared draft. Catch failed local asset requests and browser errors. Use the downloaded public schema snapshots or small test fixtures instead of issuing live queries in CI.
- During first-release verification, exercise one authenticated GET from the deployed site once an authorized test key is available. Record the result without the key.

## Development workflow

Use Superpowers for requirements review, planning, test-driven implementation, systematic debugging, and verification. Start each approved piece of work from a clean branch or worktree. A fresh review pass should check the original requirement, the diff, and the tests before the work is merged. Prepare the GitHub issue backlog after the scope and release flow have been approved.

## Gates for agent work

| Pass | Evidence required to advance |
|---|---|
| Plan | The issue names one observable behavior, the files or area in scope, and how to verify it. Resolve decisions that change the product before opening a worktree. |
| Implement | A behavioral change has a test that fails before the fix and passes after it. The diff stays within the approved issue. |
| Verify | All type checks, unit tests, and Chromium tests pass on the final proposed commit. GitHub requires the **Typecheck and browser tests** check before merging to `main`. A changed UI flow is exercised at the built Pages path. A changed link flow must prove that a share link restores state and omits the visitor's key. |
| Review | A fresh reviewer compares the issue, diff, and test evidence. Resolve blocking findings and rerun checks on the final commit. |
| Release | The release consumes its own validated public schema catalog and snapshots. After deployment, the Pages URL returns HTTP 200 with the expected title and a loadable asset. The agent-access smoke test records what Qwen's own tools can retrieve. |

If two repair attempts fail or the same failure recurs with the same diff, report the exact failing check and leave the issue blocked. Record the test result in the PR and continue with the next ready issue.
