# datafordeler-værktøjskasse

A public toolbox for people who work with Denmark’s Datafordeler services. It brings practical tasks into a browser, from finding the right endpoint or schema to building and sharing requests. Each utility has a specific job and uses official documentation as its source.

**First milestone** builds an Altair-style GraphQL hyperlink builder. Later tools can cover other common tasks, such as finding service endpoints or comparing schema versions. [Project plan](PLAN.md) · [Qwen handoff](QWEN-PROMPT.md)

## The GraphQL link builder

The toolbox home leads to the builder at `#/bygger`. It covers every register in the public catalogue: pick a register, choose a query root, tick fields, set the paging and filter arguments, then copy a GET link or a share link.

| Step | What it does |
|---|---|
| Register picker | Lists every catalogue register with its service version, the endpoint, and an access badge. |
| Query roots | The `type Query` fields of the selected schema. Subscriptions are not offered, since a GET link cannot run one. |
| Field tree | Searchable and lazy, so a 1.1 MB schema such as GEODKV stays responsive. Ticking a field updates the editor. |
| Arguments | `first`, `after`, `registreringstid`, `virkningstid`, and the `where` or `input` filter as JSON variables. |
| Editor | The query text and the variables, validated against the selected SDL, with syntax and schema errors at their line. |
| Service rules | `@filterRequirement` and `@filterBounds` violations appear as warnings that name the rule. |
| Links | The GET link for the official endpoint and a share link that restores the builder without credentials. |
| Live open | An API key entered here is sent only to the selected endpoint, on your explicit action. |

Danish letters and reserved characters survive a copy and a share round trip. `@requiredField` is shown as a hint, never as a blocker.

## Access levels

The catalogue does not record who may call a service, so the level is committed in [src/lib/access.ts](src/lib/access.ts), with the official page that states each value. A register missing from the table fails `tests/unit/access.test.ts`.

| Level | Registers | A key is enough? |
|---|---|---|
| `apiKey` | BBR, CVR, DAGI, DAR, DHMHoejdekurver, DHMOprindelse, DS, EBR, FIKSPUNKT, GEODKV, HISTKORT, MAT, VUR | Yes: API key or OAuth. |
| `request` | EJF, SVR, CPRPrivateSector | No. An application and an IP allowlist. The key field is hidden. |
| `authority` | CPRPublicSector | No. Public authority only. The key field is hidden. |

SVR and EJF state plainly that an API key does not work: [SVR](https://datafordeler.dk/dataoversigt/skatteforvaltningens-virksomhedsregister-svr/svr-fortrolig-graphql-skema/), [EJF](https://datafordeler.dk/dataoversigt/ejerfortegnelsen-ejf/ejerfortegnelsen-graphql-skema/).

## Local checks

Use Node.js 22.18 or newer.

```sh
npm ci
npx playwright install chromium
npm run check
npm test
```

`npm test` runs the Vitest unit suite and starts a short-lived production preview at the GitHub Pages project path for Chromium. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to use an existing compatible Chromium binary. Run `npm run dev` for interactive development.

Run `npm run schemas:refresh` first, or the schema checks skip and say why. To make a skipped run a failure, as CI does:

```sh
REQUIRE_SCHEMA_SNAPSHOTS=1 npm test
```

## Public schemas

Run `npm run schemas:refresh` to populate `public/schemas/` from all GraphQL Schema entries in Datafordeler's Dataoversigt catalogue. New catalogue entries are included automatically. [schemas/sources.json](schemas/sources.json) defines the documentation feeds, expected core registers, and the two CPR custom routes. The generated index records each SDL file, its documentation and source URLs, its documented schema version, its service endpoint and version, and its SHA-256 digest. The version feed is used for the service endpoint when available, since its version can differ from the schema page. Generated snapshots belong with the build or release artifact. [Dataoversigt](https://datafordeler.dk/dataoversigt/)

On GitHub, [Refresh Datafordeler schemas](.github/workflows/refresh-schemas.yml) supports a manual run and calls from a release workflow. The calling build job should wait for refresh and download the `datafordeler-schemas` artifact into `public/schemas/`. The job downloads the catalogue's public SDL exports without Datafordeler credentials. The separate Flexible and FlexibleCurrent schema endpoints require authentication. [Fleksibel opslagslogik](https://confluence.kds.dk/spaces/DML/pages/219514192/Fleksibel%2Bopslagslogik)

## Superpowers

Use the Pi coding agent with the official Superpowers package available. Install the pinned upstream release for this project.

```sh
pi install --local git:github.com/obra/superpowers@v7.0.2
```

Open the repo in a fresh Qwen session and send the contents of [QWEN-PROMPT.md](QWEN-PROMPT.md). The project roles are available as /toolbox-plan, /toolbox-build, and /toolbox-review. For visible changes, use /skill:toolbox-ui.

Pi Desktop loads the pinned package once the project is trusted. Pi Pocket reads the same pinned Superpowers skills from its toolbox checkout through its own skill loader. In Pocket, begin with /skill:using-superpowers, or ask Qwen to load that skill before planning. [Superpowers for Pi](https://github.com/obra/superpowers/blob/v7.0.2/README.md#pi)

## Continuous integration and GitHub Pages

Pull requests run checks only. When a PR merges into protected `main`, **Checks and Pages** verifies the merged commit and automatically publishes the [toolbox](https://narta-byte.github.io/datafordeler-vaerktoejskasse/) after the checks and build succeed. If a check fails, the current site stays live. To retry a deployment, run **Checks and Pages** manually on `main`.

[Checks and Pages](.github/workflows/checks-and-pages.yml) calls [Refresh Datafordeler schemas](.github/workflows/refresh-schemas.yml) first, downloads the `datafordeler-schemas` artifact into `public/schemas/`, prints the catalogue it received, and then runs the type check and the full test suite with `REQUIRE_SCHEMA_SNAPSHOTS=1`. A schema download, a version mismatch, or a missing snapshot stops the run, so a green suite always means the snapshots were checked. A schema or SDL validation failure in Datafordeler's own catalogue also stops the run.

Publishing to Pages does not create a tag or a [versioned release](PLAN.md#release-workflow).

## Not supported in this release

- `CVR/custom` (`CVRPersonBegraenset`): documented, but no public SDL snapshot exists.
- The standard CPR entity service: not in the public catalogue.
- Flexible and FlexibleCurrent: the schema endpoints require authentication.

Verify the MAT, EBR, EJF and both CPR custom endpoints before each release: the version feed does not list all of them, so their version comes from the documentation page.
