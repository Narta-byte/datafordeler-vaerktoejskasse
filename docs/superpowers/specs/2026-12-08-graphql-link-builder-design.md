# GraphQL Link Builder — First Release Design

## Intent

Visitors to the Datafordeler toolbox want a valid, easy-to-copy GraphQL GET link for any
entity-based register in the public schema catalogue. The first tool is an Altair-style
link builder: pick a register and version, browse query roots and nested fields, edit the
query and variables, validate against the selected SDL, copy the GET URL, and share a
draft without credentials.

## Why

- Datafordeler's GraphQL services are awkward to use today: visitors must find the
  correct endpoint and schema, understand required inputs, and produce reusable requests.
- The toolbox brings these tasks into a browser and produces a shareable link.

## Goals

- A visitor can build a valid GET link for any of the 17 cached public schemas.
- The link builder covers register/version selection, nested field browsing, query
  editing, validation, GET URL encoding, and share-link restoration.
- Visitor keys never appear in copied links or committed files.
- The toolbox entry point is clear, and future tools get their own screens.

## Non-goals

- No authenticated GET execution in CI (synthetic inputs only).
- No Flexible/FlexibleCurrent schema support in the first release (they require
  authentication and are not in the public catalogue).
- No live queries against Datafordeler endpoints in tests.

## Constraints

- Static GitHub Pages site at `/datafordeler-vaerktoejskasse/`.
- SDL loaded via `import.meta.env.BASE_URL` relative URLs.
- 17 public entity-based GraphQL schemas cached in `public/schemas/`.
- Node.js 22.18+, TypeScript, Vite, Vitest, Playwright.
- `npm run check` and full `npm test` are merge gates.

## Approaches

### Approach 1: Schema-first builder (recommended)

Start from the cached schema catalogue. The visitor picks a register and version from
`index.json`, browses query roots and nested fields from the parsed SDL, edits the query
and JSON variables, validates against the selected SDL, and copies the GET URL. Share
links restore schema ID, query text, and variables.

Trade-off: uses the existing refresh workflow's validated catalogue, so the tool is
grounded in official endpoints and versions. The 17 schemas cover all entity-based
registers in the public catalogue.

### Approach 2: Endpoint-first builder

Start from endpoint URLs. The visitor pastes an endpoint URL, the tool parses the SDL
from that endpoint, and builds the query. Trade-off: requires live downloads from
Datafordeler endpoints, which the refresh workflow already handles but the tool would
need to re-implement. More fragile, less grounded.

### Approach 3: Template-based builder

Provide pre-built query templates for common registers (DAR, BBR, CVR). The visitor
picks a template, adjusts arguments, and copies the link. Trade-off: fast for common
cases, but does not cover the full catalogue and does not teach field browsing.

**Recommendation: Approach 1.** It uses the validated catalogue, covers all 17 schemas,
and matches the Altair schema-documentation workflow. Approach 2 is more fragile and
re-implements what the refresh workflow already does. Approach 3 is too narrow for the
first release.

## Parts of the how

- **Register/version selection**: read `public/schemas/index.json` via relative URL under
  `import.meta.env.BASE_URL`. Each entry carries `register`, `id`, `documentedVersion`,
  `serviceVersion`, `endpoint`, `file`, `sha256`. The visitor picks one entry.
- **Field browsing**: parse the selected SDL with `graphql`'s `buildSchema`. Show query
  roots (`type Query` fields), their arguments (`first`, `after`, `where`/`input`,
  `registreringstid`, `virkningstid`), and nested fields. Adding a field updates the
  GraphQL editor.
- **Editor**: editable GraphQL query text and JSON variables. Validate against the
  selected SDL with `graphql`'s `validate` (syntax and schema validation). Surface
  failures. Single query in the initial release; carry `operationName` through to the URL.
- **GET link**: encode `query`, `variables`, `operationName` as query parameters on the
  official endpoint URL. Preserve Danish letters and reserved characters through a round
  trip. Make service-specific filter requirements visible when the schema declares them
  (the `@filterRequirement` directive and `@listSize` directives).
- **Share link**: restore schema ID, query text, and variables after opening the link at
  the Pages project path. Keep the optional API key out of both copied links. Make the
  contents of the share link clear in the interface.
- **Live opening**: let a visitor supply a key for an explicit action that opens the GET
  URL at the official endpoint. The key stays in the active page until that action.

## What's left to the builder

- exact file structure and module boundaries
- exact function signatures and test names
- exact UI layout and states (loading, empty, error, success, copy)
- exact browser test fixtures (synthetic inputs, no live queries)

## Verification

- Unit tests: nested selections, schema validation, GET encoding, invalid JSON,
  restoring a shared draft. Cover a key entered for live use and verify that neither
  copied link includes it.
- Browser tests: select a register, insert a nested field, generate a URL, and reopen a
  shared draft. Catch failed local asset requests and browser errors. Use downloaded
  public schema snapshots or small test fixtures instead of issuing live queries in CI.
- First-release verification: exercise one authenticated GET from the deployed site once
  an authorized test key is available. Record the result without the key.