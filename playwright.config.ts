import { defineConfig } from '@playwright/test';

const port = 4187;
const path = '/datafordeler-vaerktoejskasse/';
const baseURL = `http://127.0.0.1:${port}${path}`;
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ?? process.env.PI_POCKET_BROWSER;

export default defineConfig({
  testDir: './tests/browser',
  use: {
    baseURL,
    browserName: 'chromium',
    trace: 'retain-on-failure',
    launchOptions: executablePath ? { executablePath } : {},
  },
  webServer: {
    command: `npm run build && npm run preview -- --port ${port} --strictPort`,
    env: { PAGES_BASE_PATH: path },
    url: baseURL,
    reuseExistingServer: false,
  },
});
