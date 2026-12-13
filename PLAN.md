# datafordeler-værktøjskasse

## Project goal

Provide several focused tools that help people use Denmark’s Datafordeler. Prioritize recurring tasks that are awkward today, such as finding the correct endpoint and schema, understanding required inputs, and producing reusable requests. Give each tool its own entry in the toolbox and reuse the service catalog, documentation links, and verification where those are genuinely shared. Treat additional tools as candidates for the backlog once this first milestone is defined.

## First milestone

The toolbox is a static GitHub Pages site. Its first tool is an Altair-style GraphQL link builder. A visitor can browse a Datafordeler schema, add fields to a query, adjust its arguments and variables, and copy a GET link. A second link restores the builder state on another browser. Use Altair's schema-documentation and field insertion workflow as inspiration and give this toolbox its own visual design.

| Area | Acceptance criteria |
|---|---|
| Tool entry | The toolbox home lists the GraphQL link builder as its first tool and leaves room for later tools. |
| Register picker | Every register in `public/schemas/index.json` is listed with its service version, its endpoint, and an access badge that separates registers open with an API key from those that need a request. |
| Query builder | A visitor can pick a root, search and tick fields, and set `first`, `after`, `registreringstid`, `virkningstid` and the `where` or `input` argument. Roots that return a plain list and roots with no arguments render correctly. Subscriptions are not offered. |
| Validation | The editor reports syntax and schema errors with a line number, and reports a `@filterRequirement` or `@filterBounds` violation as a warning that names the rule. `@requiredField` stays a hint. |
| GET link | Copying produces the official endpoint URL with the query, variables and operation name encoded, and preserves Danish letters and reserved characters through a round trip. |
| Share link | A share link restores the register, query and variables at the Pages project path. Neither copied link contains a key. The interface shows what the link contains. |
| Live open | A key entered for an explicit action is sent only to the selected official endpoint, stays in the page until that action, and is hidden with a reason for the registers that reject API keys. |
| Coverage | An offline test parses every catalogue entry, validates a minimal query for every root, and checks the endpoint version and the absence of credentials. Browser tests cover five register shapes. |

[Datafordeler GraphQL documentation](https://confluence.kds.dk/spaces/DML/pages/187105434/GraphQL%2Bp%C3%A5%2BDatafordeleren) · [Altair](https://github.com/altair-graphql/altair)

### Supported services

The 17 registers in the public catalogue, with their access level, are listed in the builder and tabulated in [README.md](README.md). `CVR/custom` (`CVRPersonBegraenset`), the standard CPR entity service, and Flexible and FlexibleCurrent are not supported: they have no public SDL snapshot. Verify the MAT, EBR, EJF and both CPR custom endpoints before each release, because the version feed does not cover all of them.

## Architecture

- Keep the toolbox around the Vite and TypeScript starter. Separate schema browsing and query editing from the functions that validate operations, encode GET URLs, and restore share links. Keep register-specific information in the catalog.
- Load SDL through a relative URL under `import.meta.env.BASE_URL`. Deploy the GitHub Pages project at `/datafordeler-vaerktoejskasse/`.
- The reusable refresh workflow discovers the public GraphQL exports from Datafordeler's catalogue and validates each source. The resulting catalog records each download URL, documented schema version, service endpoint and version, and SHA-256 digest.

## Release workflow

Use a maintainer-triggered release from `main` with a validated semantic version. The release workflow should call [the schema refresh workflow](.github/workflows/refresh-schemas.yml) as its first job and download its `datafordeler-schemas` artifact into `public/schemas` in the build job. Build and verify with those exact files. A schema download, version, or validation failure should stop the release.

Deploy the verified static build to GitHub Pages. Publish a GitHub Release with the version tag, generated release notes, and the schema artifact or a snapshot of the site that includes it. Tie the published metadata to the source commit. Verify the deployed project URL and an asset before recording the release as complete. Keep schema refresh, checks, and publication in the same workflow run so the release consumes its own artifact.

[GitHub Pages workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [GitHub reusable workflows](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows)

## Verification

- The site runs Vitest unit tests and Playwright tests against the production build at the Pages project path.
- Unit tests cover nested selections, schema validation, GET encoding, invalid JSON, and restoring a shared draft. A key entered for live use is covered, and neither copied link includes it.
- An offline smoke test parses every catalogue entry, validates a minimal query for every root, checks that each `serviceVersion` matches the last path segment of its endpoint, and proves no committed file carries a credential. It skips with a message when the snapshots are absent, and `REQUIRE_SCHEMA_SNAPSHOTS=1` turns that skip into a failure so CI cannot pass without them.
- Browser tests select a register, insert a nested field, generate a URL, and reopen a shared draft, across five register shapes: a connection with `where` and bitemporal arguments (DAR), a connection with no `registreringstid` (CVR), a single root taking `input` and returning a plain list (CPRPrivateSector), an argument-less shared root (EBR), and a 1.1 MB schema with 72 roots (GEODKV). They catch failed local asset requests and browser errors, and use the downloaded public snapshots instead of issuing live queries in CI.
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
