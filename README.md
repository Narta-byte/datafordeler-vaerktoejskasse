# datafordeler-værktøjskassen

This is the clean starter for the toolbox. [PLAN.md](PLAN.md) defines the first tool and release. [QWEN-PROMPT.md](QWEN-PROMPT.md) is the implementation handoff.

## Local checks

Use Node.js 22.18 or newer.

```sh
npm ci
npx playwright install chromium
npm run check
npm test
```

`npm test` runs the Vitest unit suite and starts a short-lived production preview at the GitHub Pages project path for Chromium. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to use an existing compatible Chromium binary. Run `npm run dev` for interactive development.

## Superpowers

Use the Pi coding agent with the official Superpowers package available. Install the pinned upstream release for this project.

```sh
pi install --local git:github.com/obra/superpowers@v7.0.2
```

Open the repo in a fresh Qwen session and send the contents of [QWEN-PROMPT.md](QWEN-PROMPT.md). For Pi Pocket, supply the relevant Superpowers skills through its supported skill mechanism. Its extension loader is separate from the Pi CLI package loader. [Superpowers for Pi](https://github.com/obra/superpowers/tree/v7.0.2#pi)
