import { expect, test, vi } from 'vitest';
import config from '../../vite.config.ts';

test('the build accepts the GitHub Pages project path and defaults to the root', () => {
  const context = { mode: 'production', command: 'build' } as const;
  try {
    vi.stubEnv('PAGES_BASE_PATH', undefined);
    expect(config(context).base).toBe('/');
    vi.stubEnv('PAGES_BASE_PATH', '/datafordeler-vaerktoejskassen/');
    expect(config(context).base).toBe('/datafordeler-vaerktoejskassen/');
  } finally {
    vi.unstubAllEnvs();
  }
});
