import { expect, test, type Page } from '@playwright/test';

const PATH = '/datafordeler-vaerktoejskasse/';

/** Open the builder and wait for the catalogue to arrive. */
async function open(page: Page): Promise<void> {
  await page.goto(`${PATH}#/bygger`);
  // Options have no layout box, so wait for them to be attached, not visible.
  await page.waitForSelector('#register-select option', { state: 'attached', timeout: 20_000 });
}

/** Pick a register and wait for its schema and the workbench. */
async function pick(page: Page, id: string): Promise<void> {
  await page.selectOption('#register-select', id);
  await page.waitForSelector('#query-text', { timeout: 30_000 });
}

async function query(page: Page): Promise<string> {
  return page.locator('#query-text').inputValue();
}

/** Every console message and failed response, so a test can prove the page is clean. */
function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', message => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', error => problems.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400 && new URL(response.url()).hostname === '127.0.0.1') {
      problems.push(`${response.status()} ${response.url()}`);
    }
  });
  return problems;
}

test('the toolbox home leads to the builder', async ({ page }) => {
  const problems = watch(page);
  await page.goto(PATH);
  await expect(page.getByRole('heading', { level: 2, name: 'GraphQL-link builder' })).toBeVisible();
  await page.getByRole('link', { name: 'Åbn link builder' }).click();
  await expect(page).toHaveURL(/#\/bygger$/);
  await expect(page.locator('#register-select')).toBeVisible();
  expect(problems).toEqual([]);
});

test('DAR builds a connection query with a bitemporal argument and a filter', async ({ page }) => {
  const problems = watch(page);
  await open(page);
  await pick(page, 'dar-v3');

  // Eleven roots, and the first one is a connection with bitemporal arguments.
  await expect(page.locator('#root-select option')).toHaveCount(11);
  await expect(page.locator('#arg-registreringstid')).toBeVisible();
  await expect(page.locator('#arg-virkningstid')).toBeVisible();

  await page.locator('#arg-first').fill('2');
  // The query textarea holds its text in `value`, not in text content.
  await expect.poll(() => query(page)).toContain('first: 2');

  // The service rule wants one of the row ids, so an unrelated field is a warning.
  await page.locator('.tree__toggle', { hasText: 'nodes' }).first().click();
  await page.getByRole('checkbox', { name: /status/ }).first().check();
  await expect(page.locator('.issues--warn li')).toHaveCount(1);
  await expect(page.locator('.issues--warn li')).toContainText('datafordelerRowId');

  // Selecting a row id satisfies the rule.
  await page.getByRole('checkbox', { name: /id_lokalId/ }).first().check();
  await expect(page.locator('.issues--warn li')).toHaveCount(0);
  // Field order varies, so check the argument and the field independently.
  await expect.poll(() => query(page)).toContain('id_lokalId');

  // The filter travels as a variable, never inline.
  await page.locator('#filter-toggle').check();
  await expect.poll(() => query(page)).toContain('query($where: DAR_AdressepunktFilterInput)');
  await expect.poll(() => query(page)).toContain('DAR_Adressepunkt(first: 2, where: $where)');
  await expect(page.locator('#variables-text')).toHaveValue('{\n  "where": {}\n}');
  expect(problems).toEqual([]);
});

test('CVR has virkningstid but no registreringstid', async ({ page }) => {
  await open(page);
  await pick(page, 'cvr-v2');
  await expect(page.locator('#root-select option')).toHaveCount(19);
  await expect(page.locator('#arg-virkningstid')).toBeVisible();
  await expect(page.locator('#arg-registreringstid')).toHaveCount(0);
  await expect(page.locator('#filter-toggle')).toBeVisible();
});

test('CPRPrivateSector returns a plain list and takes an input filter', async ({ page }) => {
  await open(page);
  await pick(page, 'cprprivatesector-v4');

  await expect(page.locator('#root-select option')).toHaveCount(1);
  await expect(page.locator('#root-select')).toHaveValue('CPRCustom_PrivateSectorPerson');
  // A plain list has no `nodes` wrapper to open.
  await expect(page.locator('.tree__toggle', { hasText: 'nodes' })).toHaveCount(0);
  // The filter argument is called `input`, and `@requiredField` stays a hint.
  await expect(page.locator('#filter-toggle')).toBeVisible();
  await expect(page.locator('.tree__flag', { hasText: 'påkrævet' }).first()).toBeVisible();
  await page.getByRole('checkbox').first().check();
  await expect.poll(() => query(page)).toContain('CPRCustom_PrivateSectorPerson');
  await expect.poll(() => query(page)).not.toContain('nodes');
  await expect(page.locator('.issues--error li')).toHaveCount(0);
});

test('EBR offers the argument-less shared root', async ({ page }) => {
  await open(page);
  await pick(page, 'ebr-v1');
  await page.selectOption('#root-select', 'DAF_RegisterImportStatus');
  await expect(page.locator('.lede', { hasText: 'ingen argumenter' })).toBeVisible();
  await expect(page.locator('#arg-first')).toHaveCount(0);
  await expect(page.locator('#filter-toggle')).toHaveCount(0);
  // The shared root is a plain object: direct leaf checkboxes, no toggle.
  await page.getByRole('checkbox', { name: /lastEventId/ }).first().check();
  await expect.poll(() => query(page)).toContain('DAF_RegisterImportStatus {');
  await expect.poll(() => query(page)).not.toContain('(');
});

test('GEODKV lists 72 roots and keeps the tree closed until it is opened', async ({ page }) => {
  await open(page);
  await pick(page, 'geodkv-v2');
  await expect(page.locator('#root-select option')).toHaveCount(72);

  // Only the first level is rendered, so a 1.1 MB schema stays responsive.
  // The first GEODKV root is a Connection, so the tree shows exactly three
  // top-level fields (pageInfo, nodes and edges) before anything is expanded.
  const top = page.locator('.tree > li');
  await expect(top.first()).toBeVisible();
  await expect(top).toHaveCount(3);
  expect(await page.locator('.tree li > ul').count()).toBe(0);

  const toggle = page.locator('.tree__toggle').first();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(await page.locator('.tree li > ul').count()).toBe(1);
});

test('a share link restores the register, the query and the variables', async ({ page }) => {
  await open(page);
  await pick(page, 'dar-v3');
  await page.locator('.tree__toggle', { hasText: 'nodes' }).first().click();
  await page.getByRole('checkbox', { name: /id_lokalId/ }).first().check();
  await page.locator('#filter-toggle').check();
  await page.locator('#variables-text').fill('{\n  "where": {\n    "id_lokalId": "abc"\n  }\n}');
  await page.locator('#operation-name').fill('MinForesporgsel');

  const share = await page.locator('#share-url').inputValue();
  expect(share).toContain('register=DAR');
  expect(share).toContain('operationName=MinForesporgsel');

  await page.goto('about:blank');
  await page.goto(share);
  await page.waitForSelector('#query-text', { timeout: 30_000 });
  await expect(page.locator('#register-select')).toHaveValue('dar-v3');
  await expect.poll(() => query(page)).toContain('query MinForesporgsel($where: DAR_AdressepunktFilterInput)');
  await expect.poll(() => query(page)).toContain('id_lokalId');
  await expect(page.locator('#variables-text')).toHaveValue('{\n  "where": {\n    "id_lokalId": "abc"\n  }\n}');
});

test('a copied link never carries the API key', async ({ page, context }) => {
  await open(page);
  await pick(page, 'dar-v3');
  await page.locator('.tree__toggle', { hasText: 'nodes' }).first().click();
  await page.getByRole('checkbox', { name: /id_lokalId/ }).first().check();
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
    origin: new URL(page.url()).origin,
  });

  await expect(page.locator('#live-open')).toBeDisabled();
  // A clearly synthetic fixture key; the credential guard only sees long values.
  await page.locator('#api-key').fill('fixture-key');

  await page.getByRole('button', { name: 'Kopier GET-link' }).click();
  await expect(page.getByRole('button', { name: 'Kopieret' })).toBeVisible();
  const get = await page.evaluate(() => navigator.clipboard.readText());
  expect(get).toContain('https://graphql.datafordeler.dk/DAR/v3?query=');
  expect(get).not.toContain('apiKey');
  expect(get).not.toContain('fixture-key');

  await page.getByRole('button', { name: 'Kopier delingslink' }).click();
  await expect(page.getByRole('button', { name: 'Kopieret' })).toBeVisible();
  const share = await page.evaluate(() => navigator.clipboard.readText());
  expect(share).toContain('/datafordeler-vaerktoejskasse/#/bygger?register=DAR');
  expect(share).not.toContain('apiKey');
  expect(share).not.toContain('fixture-key');
});

test('the live open sends the key only to the official endpoint', async ({ page, context }) => {
  await open(page);
  await pick(page, 'dar-v3');
  await page.locator('#api-key').fill('fixture-key');

  let requested = '';
  await context.route('https://graphql.datafordeler.dk/**', route => {
    requested = route.request().url();
    return route.abort();
  });
  const popup = page.waitForEvent('popup');
  await page.locator('#live-open').click();
  await popup;
  expect(requested).toContain('https://graphql.datafordeler.dk/DAR/v3?');
  expect(requested).toContain('apiKey=fixture-key');
});

test('a broken query is reported and the page stays clean', async ({ page }) => {
  const problems = watch(page);
  await open(page);
  await pick(page, 'dar-v3');
  await page.locator('#query-text').fill('{ Ukendt_root }');
  // The typed text is held in `override`, so poll the textarea value.
  await expect.poll(() => query(page)).toContain('Ukendt_root');
  await expect(page.locator('.issues--error li').first()).toBeVisible();
  await expect(page.locator('.issues--error li')).toContainText('Ukendt_root');
  await expect(page.locator('.callout--error')).toBeVisible();
  expect(problems).toEqual([]);
});

test('the builder fits a phone and a desktop width without scrolling sideways', async ({ page }) => {
  const problems = watch(page);
  await open(page);
  await pick(page, 'dar-v3');
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `overflow at ${width} px`).toBeLessThanOrEqual(0);
    await expect(page.locator('#query-text')).toBeVisible();
    await expect(page.locator('#get-url')).toBeVisible();
  }
  expect(problems).toEqual([]);
});

test('a register that rejects an API key hides the key field and says why', async ({ page }) => {
  const problems = watch(page);
  await open(page);
  await pick(page, 'svr-v2');

  // SVR and EJF state that an API key does not work, so the field is not offered.
  const links = page.locator('section[aria-labelledby="links-heading"]');
  await expect(page.locator('#api-key')).toHaveCount(0);
  await expect(page.locator('#live-open')).toHaveCount(0);
  await expect(links.locator('.callout__title')).toHaveText('Kræver anmodning og IP');
  await expect(links.getByRole('link', { name: 'Anmod om adgang' })).toBeVisible();

  // A register that does accept a key keeps the field.
  await page.selectOption('#register-select', 'dar-v3');
  await page.waitForSelector('#api-key', { timeout: 30_000 });
  await expect(page.locator('#api-key')).toBeVisible();
  expect(problems).toEqual([]);
});

test('the copy buttons wait for the first selected field', async ({ page }) => {
  await open(page);
  await pick(page, 'dar-v3');

  // No fields yet: no link to copy, and the builder says what to do.
  await expect(page.locator('#get-url-copy')).toHaveCount(0);
  await expect(page.locator('#share-url-copy')).toHaveCount(0);
  await expect(
    page.locator('.field__hint', { hasText: 'Vælg mindst ét felt' }).first(),
  ).toBeVisible();

  await page.locator('.tree__toggle', { hasText: 'nodes' }).first().click();
  await page.getByRole('checkbox', { name: /id_lokalId/ }).first().check();
  await expect(page.locator('#get-url-copy')).toBeVisible();
});

test('the tree can be driven from the keyboard with a visible focus ring', async ({ page }) => {
  await open(page);
  await pick(page, 'dar-v3');
  const toggle = page.locator('.tree__toggle', { hasText: 'nodes' }).first();
  await toggle.focus();
  await page.keyboard.press('Enter');
  // The rerender must put the focus back on the toggle, by its stable id.
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const outline = await toggle.evaluate(node => getComputedStyle(node).outlineWidth);
  expect(outline).not.toBe('0px');

  const leaf = page.locator('#field-nodes-id_lokalId');
  await leaf.focus();
  await page.keyboard.press('Space');
  // The rerender must keep the checkbox focused, so assert focus and checked state.
  await expect(leaf).toBeFocused();
  await expect(leaf).toBeChecked();
  await expect.poll(() => query(page)).toContain('id_lokalId');
});