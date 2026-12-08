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

Run `npm run schemas:refresh` to populate `public/schemas/` from the official DAR and BBR downloads. The inputs are listed in [schemas/sources.json](schemas/sources.json). The generated `index.json` lists each schema's filename, official service endpoint, documented version, and SHA-256 digest. Generated snapshots belong with the build or release artifact.

On GitHub, [Refresh Datafordeler schemas](.github/workflows/refresh-schemas.yml) supports a manual run and calls from a release workflow. The calling build job should wait for refresh and download the `datafordeler-schemas` artifact into `public/schemas/`. The schema downloads require no Datafordeler credentials. [DAR schema documentation](https://datafordeler.dk/dataoversigt/danmarks-adresseregister-dar/dar-graphql-skema/) · [BBR schema documentation](https://datafordeler.dk/dataoversigt/bygnings-og-boligregistret-bbr/bbr-graphql-skema/)

## Superpowers

Use the Pi coding agent with the official Superpowers package available. Install the pinned upstream release for this project.

```sh
pi install --local git:github.com/obra/superpowers@v7.0.2
```

Open the repo in a fresh Qwen session and send the contents of [QWEN-PROMPT.md](QWEN-PROMPT.md). The project roles are available as /toolbox-plan, /toolbox-build, and /toolbox-review. For visible changes, use /skill:toolbox-ui.

Pi Desktop loads the pinned package once the project is trusted. Pi Pocket reads the same pinned Superpowers skills from its toolbox checkout through its own skill loader. In Pocket, begin with /skill:using-superpowers, or ask Qwen to load that skill before planning. [Superpowers for Pi](https://github.com/obra/superpowers/blob/v7.0.2/README.md#pi)

## Starter on GitHub Pages

In the repo's Pages settings, choose GitHub Actions as the publishing source. Run **Starter checks and Pages** on `main` to deploy the initial shell. The same workflow verifies pull requests and pushes to `main`. The versioned release workflow in [the plan](PLAN.md#release-workflow) is the application's publication path.
