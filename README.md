# datafordeler-værktøjskasse

A public toolbox for people who work with Denmark’s Datafordeler services. It brings practical tasks into a browser, from finding the right endpoint or schema to building and sharing requests. Each utility has a specific job and uses official documentation as its source.

**First milestone** builds an Altair-style GraphQL hyperlink builder. Later tools can cover other common tasks, such as finding service endpoints or comparing schema versions. [Project plan](PLAN.md) · [Qwen handoff](QWEN-PROMPT.md)

## Local checks

Use Node.js 22.18 or newer.

```sh
npm ci
npx playwright install chromium
npm run check
npm test
```

`npm test` runs the Vitest unit suite and starts a short-lived production preview at the GitHub Pages project path for Chromium. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to use an existing compatible Chromium binary. Run `npm run dev` for interactive development.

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

## Starter on GitHub Pages

In the repo's Pages settings, choose GitHub Actions as the publishing source. Run **Starter checks and Pages** on `main` to deploy the initial shell. The same workflow verifies pull requests and pushes to `main`. The versioned release workflow in [the plan](PLAN.md#release-workflow) is the application's publication path.
