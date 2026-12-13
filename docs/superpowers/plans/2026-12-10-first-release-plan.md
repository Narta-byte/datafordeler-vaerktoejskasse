# GraphQL link builder — first release plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a static GitHub Pages toolbox whose first tool turns a Datafordeler entity-based GraphQL service into a copyable, shareable GET link, for all 17 registers in the public schema catalogue.

**Architecture:** A thin `src/lib` layer holds pure, testable logic (catalogue loading, SDL parsing, query text building, validation, link encoding, credential isolation). A small `src/ui` layer renders it. SDL comes from `public/schemas/` through `import.meta.env.BASE_URL`, so the same code runs from the Pages path and from the Playwright preview.

**Tech Stack:** TypeScript 5.9, Vite 7, `graphql` 16.13 (already a dependency), Vitest, Playwright. Node.js 22.18+.

**Spec:** `docs/superpowers/specs/2026-12-08-graphql-link-builder-design.md`

## Global constraints

- Production build must work at the GitHub Pages project path `/datafordeler-vaerktoejskasse/` (`vite.config.ts` already reads `PAGES_BASE_PATH`).
- Visitor credentials never appear in a copied link, a share link, a committed file, a fixture, or a log. A key is sent only to the selected official endpoint, only on the visitor's explicit action.
- Service URLs, versions and schema facts come from the official Datafordeler catalogue and documentation, not from invention.
- `npm run check` and the full `npm test` suite are the merge gate.
- `public/schemas/` is gitignored. Tests must not assume it exists unless the task says otherwise.
- No live Datafordeler requests in tests. Use the local snapshot or small committed fixtures.

## Review focus

Input classes the spec implies but does not pin down. Each one gets a test in the task that owns the code.

1. **A register whose root takes `input:` instead of `where:`** (CPRPrivateSector). The argument panel must not assume a `where` filter. Test: `tests/unit/query.test.ts`.
2. **A root that returns a plain list, not a Connection** (CPRPrivateSector). No `first`/`after`, no `nodes`. Test: `tests/unit/query.test.ts`.
3. **A root with no paging arguments at all** (`DAF_RegisterImportStatus`, present in 12 registers). Test: `tests/unit/query.test.ts`.
4. **A register with no `registreringstid` argument** (CVR). The bitemporal help text must not promise it. Test: `tests/unit/validate.test.ts`.
5. **Danish letters and reserved characters in a query** (`ø`, `å`, `æ`, `&`, `#`, `+`, space). They must survive a GET and share round trip unchanged. Test: `tests/unit/links.test.ts`.
6. **An SDL that fails to parse or a snapshot that is missing.** The page must show a recoverable error, not a blank screen. Test: `tests/browser/builder.spec.ts`.

---

## Visitor outcome

A person who knows which register they need, and nothing else, lands on the toolbox, picks that register, ticks the fields they want, and leaves with two URLs:

- a **GET link** they can paste into a browser or a client, pointed at the official endpoint;
- a **share link** that rebuilds the same builder state for a colleague, with no credentials in it.

Along the way the page tells them the service version, the endpoint, whether an API key is enough for that register, and whether their query breaks a rule the service enforces.

## Smallest useful scope

**In**

- All 17 registers in `public/schemas/index.json`.
- One query per session. No query history, no saved drafts, no multiple operations.
- Query roots from `type Query` only. Subscriptions are hidden (12 registers declare them; a GET link cannot run one).
- Argument editing for scalars and for `where`/`input` object arguments, as JSON in the variables pane.
- Field tree that is lazy and searchable, because GEODKV is 1.1 MB of SDL with 72 roots.
- GET link, share link, live open with an API key.
- An offline smoke test that walks every register and every root.

**Out (documented, not deferred silently)**

- `CVR/custom` (CVRPersonBegraenset) and the standard CPR entity service: no public SDL snapshot exists.
- Flexible and FlexibleCurrent: authenticated, not in the public catalogue.
- Query execution inside the toolbox beyond the single explicit live open.
- Multiple named operations, fragments, variables declared inside the document.

## Verified service facts

Recorded 2026-12-10 from the official catalogue, the version feed, and the register pages. Cite these in the PR.

Sources: <https://datafordeler.dk/api/dataoverview/get?id=1101> · <https://datafordeler.dk/api/graphqlversion/get> · <https://confluence.kds.dk/spaces/DML/pages/187105434/GraphQL+p%C3%A5+Datafordeleren> · <https://confluence.kds.dk/spaces/DML/pages/233013353/Versioner+af+tjenester>

| Register | id | Service | Roots | Endpoints with `where` | Bitemporal args | Directives | Access |
|---|---|---|---|---|---|---|---|
| BBR | `bbr-v3` | v3 | 16 | 15 | reg + virk | filterRequirement, filterBounds | API-key~OAuth |
| CVR | `cvr-v2` | v2 | 19 | 18 | virk only | filterRequirement | API-key~OAuth |
| DAGI | `dagi-v2` | v2 | 54 | 53 | reg + virk | filterRequirement | API-key~OAuth |
| DAR | `dar-v3` | v3 | 11 | 10 | reg + virk | filterRequirement | API-key~OAuth |
| DHMHoejdekurver | `dhmhoejdekurver-v2` | v2 | 5 | 5 | reg + virk | filterRequirement | API-key~OAuth |
| DHMOprindelse | `dhmoprindelse-v2` | v2 | 5 | 5 | reg + virk | filterRequirement | API-key~OAuth |
| DS | `ds-v1` | v1 | 34 | 33 | reg + virk | filterRequirement | API-key~OAuth |
| EBR | `ebr-v1` | v1 | 3 | 2 | reg + virk | filterRequirement | API-key~OAuth |
| FIKSPUNKT | `fikspunkt-v2` | v2 | 41 | 40 | reg + virk | filterRequirement | API-key~OAuth |
| GEODKV | `geodkv-v2` | v2 | 72 | 71 | reg + virk | filterRequirement | API-key~OAuth |
| HISTKORT | `histkort-v2` | v2 | 1 | 1 | reg + virk | filterRequirement | API-key~OAuth |
| MAT | `mat-v3` | v3 | 38 | 37 | reg + virk | filterRequirement | API-key~OAuth |
| SVR | `svr-v2` | v2 | 14 | 13 | reg + virk | filterRequirement | **Anmodning og IP** |
| VUR | `vur-v2` | v2 | 14 | 13 | none | none | API-key~OAuth |
| CPRPrivateSector | `cprprivatesector-v4` | v4 | 1 | 0 (`input`) | none | **requiredField**, filterBounds | **Anmodning og IP** |
| CPRPublicSector | `cprpublicsector-v4` | v4 | 1 | 0 (`input`) | none | **requiredField**, filterBounds | **Offentlig myndighed** |
| EJF | `ejf-v1` | v1 | 11 | 10 | reg + virk | filterRequirement | **Anmodning og IP** |

Cross-cutting facts:

- 12 registers also expose `DAF_RegisterImportStatus` on `Query` with no arguments. It does not start with the register code.
- 12 registers declare a `Subscription` type. Hide it from the builder.
- Custom scalars in use: `Char`, `DafDateTime`, `LocalDate`, `Long`, `Short`, `TimeSpan`, `UUID`.
- `@filterRequirement(requiresOneOfFields, requiresOneOfArguments)` is a server rule that SDL validation cannot express. The builder must check it itself.
- `@requiredField` ("This field must be included in the query") appears only in the two CPR custom schemas, 71 and 7 times, on deeply nested entity fields such as `CPRCustom_PrivateSectorAdministrativEnhed.kode`. Reading it as a client obligation would make those queries impossible. **Treat it as a hint, never as a blocker.**
- Spatial filter inputs (`SpatialFilterInput` and its operators) exist in 9 registers. They take a WKT string and a CRS integer.
- Page size: `first` defaults to 100 and the maximum is 1000 (<https://confluence.kds.dk/spaces/DML/pages/187105434/GraphQL+p%C3%A5+Datafordeleren>).

## Gaps and items that need verification

Flag these in the PR. Do not paper over them.

**Missing SDL**

1. `CVR/custom` (CVRPersonBegraenset) v1 is documented at `https://graphql.datafordeler.dk/CVR/custom/v1` but has no "GraphQL skema" entry in the catalogue, so there is no public SDL and no catalogue record. Leave out of the first release; document it on the register list.
2. The standard CPR entity service (v2, and v1) appears on the version page but not in the catalogue. Leave out.
3. Flexible and FlexibleCurrent are authenticated and absent from the catalogue. Already a non-goal.
4. DAGI is in the catalogue and on the version page (v2) but is missing from the register tables on the GraphQL page. Support it; note the documentation gap.

**Endpoint and version details**

5. **MAT**: the catalogue id is `mat-v3` and the endpoint is `/MAT/v3`, but the dataoversigt schema page shows Version 2.0.0. The version feed says 3. Show both ("skema 2.0.0 · tjeneste v3") and verify v3 is the served version.
6. **CPRPrivateSector**: the catalogue says v4 (schema page 4.0.0). The version page says the newest is v5, with v4, v3, v2, v1 still exposed. v4 is therefore a valid endpoint, but verify it is still served and whether v5 changes the SDL. Do not build a v5 link from a v4 schema.
7. **EBR, EJF, CPRPrivateSector and CPRPublicSector are absent from the version feed.** Their `serviceVersion` comes from the documented major version, not from the feed. Verify each endpoint by hand before the release.
8. The documentation's schema URL (`https://graphql.datafordeler.dk/<register>/<version>/schema`) is authenticated. The toolbox uses the public mirror `https://datafordeler.dk/GraphQLSchema/<register>.graphql`. Once a key is available, compare the mirror against the authenticated schema for one register.

**Access requirements**

9. Four registers do not accept an API key: EJF, SVR and CPRPrivateSector ("Anmodning og IP") and CPRPublicSector ("Offentlig myndighed"). The GraphQL page says access-restricted data needs OAuth Shared Secret or OAuth Certifikat, an IP allowlist, and explicit register approval. The SVR page says plainly: "Du kan ikke få adgang med API key."
10. The catalogue does not record the access level, and the maintainer chose not to add it to the refresh workflow. Each register's service page (`<register>-graphql/`) carries an `Adgang` field. The builder reads a committed table instead, so a new register fails a test until someone adds it.
11. Service rules that SDL cannot express and the builder can only surface as help text: CPR private `pnr` cannot be combined with `navn`, `adresse` or `foedselsdato`; `haendelse` is limited to the last 7 days; CVR has no `registreringstid` argument because the service always uses now.

## Decisions for the maintainer

| # | Decision | My recommendation |
|---|---|---|
| D1 | Record the access level per register in the catalogue? | **Decided: hardcode the table.** No refresh-workflow change. A committed map in the builder, with a test that every catalogue entry has a value. |
| D2 | Include `CVR/custom` as an endpoint-only entry? | **Decided: leave out and document.** An entry with no SDL cannot drive the field tree. |
| D3 | What should the live-open control do for the four registers that reject API keys? | **Decided: hide the key field and show why**, with a link to the access request page. |
| D4 | Encode the share link as explicit parameters or one blob? | **My call: explicit parameters** (`register`, `query`, `variables`, `operationName`), with a visible "Indhold i linket" panel. Matches the spec's "keep the contents clear". |
| D5 | Enforce `@requiredField`? | **My call: no.** Hint only. See the directive note above. |

D4, D5 and the MAT version display are my calls unless you say otherwise.

## UI specification (toolbox-ui)

**Primary flow, five stops**

1. **Toolbox home.** One card: "GraphQL link builder". Future tools get their own card. Heading plus a one-line description.
2. **Register picker.** A select or list grouped into "Åben med API-key" and "Kræver anmodning". Each row shows the register name, the service version, and an access badge. Selecting a register loads its SDL.
3. **Query builder.** Left: the root list, then the field tree for the chosen root, with a search box. Middle: the selected fields as a removable list. Right: the argument controls for the root (`first`, `after`, `registreringstid`, `virkningstid`, `where`, `input`).
4. **Editor.** The GraphQL text and the JSON variables, both editable, with validation results underneath.
5. **Links.** The GET link and the share link, each with a copy button and a "Kopieret" confirmation. The "Indhold i linket" disclosure. The live-open control.

**Key states**

- Loading the SDL (GEODKV is 1.1 MB): a visible progress line, not a spinner alone.
- SDL parse or validation failure: the register name, the message, and a "Vælg et andet register" action.
- Empty selection: "Vælg mindst ét felt" next to the disabled copy button.
- Validation error: the message, the line it points at, and a non-colour cue (an icon plus text).
- Service-rule warning: the rule, which field or argument satisfies it, and a link to the bitemporal documentation.
- Restricted register: the access badge and the reason the key field is hidden, with a link to the access request page.
- Copied: "Kopieret" for a few seconds, announced to screen readers.
- Share link that cannot be decoded: the raw value and a "Start forfra" action.

**Desktop and mobile checks (record the evidence)**

- 1440 px: the three columns hold, the editor is not clipped, focus rings are visible.
- 390 px: the columns stack, the picker is reachable by touch, the copy buttons are at least 44 px, nothing scrolls horizontally.
- Keyboard only: reach every control, operate the tree, copy both links, with a visible focus ring throughout.
- Contrast: text and badges against WCAG 2.2 AA.
- Console: no errors on the happy path at either viewport.

## Implementation order

Each task is one reviewable diff. Tasks 1 to 5 are the logic and the proof; tasks 6 to 8 are the page; task 9 wires the release.

1. **Catalogue and schema loading** — `src/lib/catalog.ts`, `src/lib/schema.ts`
2. **Query text building** — `src/lib/query.ts`
3. **Validation and service-rule lint** — `src/lib/validate.ts`
4. **GET link, share link, credential isolation** — `src/lib/links.ts`, `src/lib/credential.ts`
5. **Offline smoke test over all 17 registers** — `tests/unit/schemas.smoke.test.ts`
6. **Access table** — `src/lib/access.ts`
7. **App shell, register picker, field tree, editor** — `src/ui/*`, `index.html`, `src/styles.css`
8. **Link panel, share, live open** — `src/ui/links.ts`
9. **Browser tests for the five query shapes** — `tests/browser/builder.spec.ts`
10. **Release wiring and documentation** — `.github/workflows/*`, `PLAN.md`, `README.md`

### Task 1: Catalogue and schema loading

**Files:** `src/lib/catalog.ts`, `src/lib/schema.ts`, `tests/unit/catalog.test.ts`

- `loadCatalogue(): Promise<CatalogueEntry>` reads `import.meta.env.BASE_URL + 'schemas/index.json'` and returns `{ register, id, serviceVersion, documentedVersion, endpoint, documentationUrl, access? }`.
- `parseSchema(entry): Promise<GraphQLSchema>` fetches the SDL relative to the same base, runs `buildSchema`, and caches by `id`.
- Acceptance: a missing or malformed catalogue throws one error type the UI can render; two calls for the same id parse once.

### Task 2: Query text building

**Files:** `src/lib/query.ts`, `tests/unit/query.test.ts`

- `buildQueryText(state): string` from `{ root, selectedFields, arguments }`.
- `addField`, `removeField`, `setArgument` are pure reducers.
- Acceptance: a Connection root renders `nodes { … }` plus `pageInfo`; a plain-list root (`CPRCustom_PrivateSectorPerson`) renders no `nodes`; an argument-less root (`DAF_RegisterImportStatus`) renders `DAF_RegisterImportStatus` with no braces; `where` and `input` values come from the variables pane.

### Task 3: Validation and service-rule lint

**Files:** `src/lib/validate.ts`, `tests/unit/validate.test.ts`

- `validateQuery(schema, text)` returns syntax and schema errors with line numbers.
- `lintServiceRules(schema, text)` reads `@filterRequirement` on the selected root and reports when neither `requiresOneOfFields` nor `requiresOneOfArguments` is satisfied. It also reports `@filterBounds` violations such as `pnrIn` above `MaxListSize: 100`.
- Acceptance: CVR produces no `registreringstid` promise; CPRPrivateSector produces no `@requiredField` blocker; a DAR bitemporal root with no time filter and no `id_lokalId` produces exactly one warning.

### Task 4: Links and credentials

**Files:** `src/lib/links.ts`, `src/lib/credential.ts`, `tests/unit/links.test.ts`

- `buildGetUrl(entry, state, key?)` produces `<endpoint>?query=…&variables=…&operationName=…`, and appends `apiKey` only when a key is supplied for the explicit live open.
- `buildShareUrl(state)` and `parseShareUrl(url)` round-trip register, query, variables and operation name.
- `stripCredential(url)` removes any `apiKey` parameter.
- Acceptance: `ø`, `å`, `æ`, `&`, `#`, `+`, spaces and quotes survive a round trip; a share link never contains a key; the live-open URL is the only place a key appears.

### Task 5: Offline smoke test

**Files:** `tests/unit/schemas.smoke.test.ts`, `tests/fixtures/` (small committed fixtures)

For every entry in `public/schemas/index.json`:

1. parse the SDL and assert `validateSchema` returns no errors;
2. assert `type Query` exists and has at least one field;
3. for every root, build a minimal query (one scalar leaf, `first: 1` when the root declares `first`) and assert `validate` returns no errors;
4. assert the built GET link parses back to the same endpoint and query;
5. assert the register's `serviceVersion` matches the last path segment of `endpoint`;
6. assert no committed fixture or catalogue file contains `apiKey`, `token`, `secret`, `password` or `client_id`.

Because `public/schemas/` is gitignored, the test reads the snapshot when present and **skips with a loud message when absent**. Task 10 makes CI download the snapshot so the smoke test actually runs.

### Task 6: Access table

**Files:** `src/lib/access.ts`, `tests/unit/access.test.ts`

A committed map from register id to access level, with the source URL for each value in a comment. Three levels: `apiKey` (API-key~OAuth), `request` (Anmodning og IP) and `authority` (Offentlig myndighed). Acceptance: every entry in `public/schemas/index.json` has a value, so a new register fails the test until someone adds it; the four restricted registers are `request` or `authority`; no value is invented for a register that is not in the catalogue.

### Task 7: App shell, register picker, field tree, editor

**Files:** `src/ui/app.ts`, `src/ui/register-picker.ts`, `src/ui/field-tree.ts`, `src/ui/editor.ts`, `src/styles.css`, `index.html`

Hash routing (`#/bygger`) so GitHub Pages needs no server rewrite. Acceptance: the three layout stops above render at 1440 px and 390 px; the tree is searchable and lazy for GEODKV; every state in the UI section is reachable.

### Task 8: Link panel, share, live open

**Files:** `src/ui/links.ts`

Acceptance: both copy buttons work and announce "Kopieret"; the "Indhold i linket" panel shows exactly what is encoded; the key field is hidden with a reason for the four restricted registers; opening a share link restores the builder.

### Task 9: Browser tests for the five query shapes

**Files:** `tests/browser/builder.spec.ts`

Cover one register per shape, all against the built site at the Pages path:

| Shape | Register | Why |
|---|---|---|
| Connection with `where` + bitemporal args | `DAR` | the common case |
| Connection with `where`, no `registreringstid` | `CVR` | bitemporal filtering differs |
| Single root, `input:` argument, plain list return | `CPRPrivateSector` | the outlier |
| Argument-less shared root | `EBR` (`DAF_RegisterImportStatus`) | no paging, no filter |
| 72 roots, 1.1 MB SDL | `GEODKV` | scale and laziness |

Plus: a share link restores state; a copied link contains no key; 390 px and 1440 px; keyboard-only walk; console clean.

### Task 10: Release wiring and documentation

**Files:** `.github/workflows/starter-pages.yml`, `PLAN.md`, `README.md`

- Make the verify job call `refresh-schemas.yml` and download `datafordeler-schemas` into `public/schemas/` before `npm test`, so the smoke test runs for real.
- Propose the `PLAN.md` update below and the `README.md` access table.

## Proposed PLAN.md update

Replace the first-milestone table with this, and add the service list.

> ### First milestone
>
> | Area | Acceptance criteria |
> |---|---|
> | Tool entry | The toolbox home lists the GraphQL link builder as its first tool and leaves room for later tools. |
> | Register picker | Every register in `public/schemas/index.json` is listed with its service version and an access badge that separates registers open with an API key from those that need a request. |
> | Query builder | A visitor can pick a root, search and tick fields, and set `first`, `after`, `registreringstid`, `virkningstid` and the `where` or `input` argument. Roots that return a plain list and roots with no arguments render correctly. |
> | Validation | The editor reports syntax and schema errors with a line number, and reports a `@filterRequirement` or `@filterBounds` violation as a warning that names the rule. |
> | GET link | Copying produces the official endpoint URL with the query, variables and operation name encoded, and preserves Danish letters and reserved characters through a round trip. |
> | Share link | A share link restores the register, query and variables at the Pages project path. Neither copied link contains a key. The interface shows what the link contains. |
> | Live open | A key entered for an explicit action is sent only to the selected official endpoint, stays in the page until that action, and is hidden with a reason for the registers that reject API keys. |
> | Coverage | An offline test parses every catalogue entry, validates a minimal query for every root, and checks the endpoint version and the absence of credentials. |

Add under it:

> ### Supported services
>
> The 17 registers in the public catalogue, with their access level, are listed in the builder. `CVR/custom` (CVRPersonBegraenset), the standard CPR entity service, and Flexible and FlexibleCurrent are not supported: they have no public SDL snapshot. Verify the MAT, EBR, EJF and CPR custom endpoints before each release, because the version feed does not cover all of them.

## Verification before this plan is called done

- `npm run check` passes.
- `npm test` passes, with the smoke test either passing against a real snapshot or skipping with a message that names the missing snapshot.
- The browser suite passes at the Pages path for all five shapes.
- Screenshots at 1440 px and 390 px, and a keyboard-only walk, are recorded.
- The four flagged verification items (MAT version, CPRPrivateSector version, the four endpoints missing from the version feed, and the authenticated schema comparison) are either resolved or listed as open in the PR.
- The access table test fails when a catalogue register has no entry, proving the hardcode cannot drift silently.