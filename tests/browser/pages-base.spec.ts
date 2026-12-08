import { expect, test } from '@playwright/test';

test('the production build loads at its GitHub Pages path', async ({ page }) => {
  const failures: string[] = [];
  page.on('pageerror', error => failures.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') failures.push(message.text());
  });
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.hostname === '127.0.0.1' && response.status() >= 400) {
      failures.push(`${response.status()} ${url.pathname}`);
    }
  });

  const response = await page.goto('./');
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(/\/datafordeler-vaerktoejskassen\/$/);
  await expect(page).toHaveTitle(/datafordeler-værktøjskassen/i);
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute(
    'href', /^\/datafordeler-vaerktoejskassen\/assets\//,
  );
  expect(failures).toEqual([]);
});
