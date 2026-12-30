import { expect, test } from '@playwright/test';

const liveResult = {
  head: { vars: ['kind', 'class', 'property', 'entities'] },
  results: {
    bindings: [
      {
        kind: { type: 'literal', value: 'class' },
        class: { type: 'uri', value: 'https://schema.org/Person' },
        entities: { type: 'literal', value: '10' },
      },
      {
        kind: { type: 'literal', value: 'property' },
        property: { type: 'uri', value: 'https://schema.org/name' },
        entities: { type: 'literal', value: '100' },
      },
      {
        kind: { type: 'literal', value: 'class-property' },
        class: { type: 'uri', value: 'https://schema.org/Person' },
        property: { type: 'uri', value: 'https://schema.org/birthDate' },
        entities: { type: 'literal', value: '5' },
      },
    ],
  },
};

test('dataset vocabulary demo switches classes and property frequencies without changing the query', async ({
  page,
}) => {
  const external: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith('http://127.0.0.1:4173/'))
      external.push(request.url());
  });
  await page.goto('/vocabulary.html');
  const query = page.locator('#editor .cm-content');
  const options = page.locator('.cm-tooltip-autocomplete [role="option"]');
  await page.getByLabel('Dataset vocabulary').selectOption('museum');
  await page.getByRole('button', { name: 'Class completion example' }).click();
  await query.press('Control+Space');
  await expect(options.first()).toContainText('crm:E22_Human-Made_Object');
  // Close before moving focus: CodeMirror defers closing on blur, which could
  // otherwise dismiss the next example's freshly opened completion list.
  await query.press('Escape');
  await expect(options).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Class-specific properties example' })
    .click();
  await query.press('Control+Space');
  await expect(options.nth(0)).toContainText('crm:P43_has_dimension');
  await expect(options.nth(1)).toContainText('crm:P108i_was_produced_by');
  await expect(options.nth(2)).toContainText('crm:P1_is_identified_by');
  await query.press('Escape');
  await expect(options).toHaveCount(0);
  const current = await query.innerText();
  await page.getByLabel('Dataset vocabulary').selectOption('people');
  await expect(query).toHaveText(current, { useInnerText: true });
  await page.getByRole('button', { name: 'Class completion example' }).click();
  await query.press('Control+Space');
  await expect(options.first()).toContainText('schema:Person');
  await page.getByLabel('Dataset vocabulary').selectOption('none');
  await expect(options).toHaveCount(0);
  expect(external).toEqual([]);
});

for (const [dataset, endpoint] of [
  ['Limburgs Museum', 'Q2798268'],
  ['IISG', 'iisg'],
] as const) {
  test(`loads ${dataset} on demand with a modal and uses the returned vocabulary`, async ({
    page,
  }) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const requests: string[] = [];
    await page.route(`https://sparql.ldmax.nl/${endpoint}`, async (route) => {
      requests.push(route.request().postData() ?? '');
      await gate;
      await route.fulfill({ json: liveResult });
    });
    await page.goto('/vocabulary.html');
    expect(requests).toEqual([]);
    const query = page.locator('#editor .cm-content');
    const original = await query.innerText();
    const request = page.waitForRequest(`https://sparql.ldmax.nl/${endpoint}`);
    await page.getByRole('button', { name: `Load ${dataset}` }).click();
    await request;
    const dialog = page.getByRole('dialog', { name: 'Loading vocabulary' });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.vocabulary-spinner')).toBeVisible();
    await expect(dialog.locator('[aria-busy="true"]')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain('COUNT(DISTINCT ?subject)');
    release();
    await expect(dialog).toBeHidden();
    await expect(page.locator('#vocabulary-status')).toContainText(
      `${dataset}`,
    );
    await expect(page.locator('#vocabulary-status')).toContainText(
      '1 properties · 1 classes loaded',
    );
    await expect(query).toHaveText(original, { useInnerText: true });
    await page
      .getByRole('button', { name: 'Class completion example', exact: true })
      .click();
    await query.press('Control+Space');
    const options = page.locator('.cm-tooltip-autocomplete [role="option"]');
    await expect(options.first()).toContainText('Person');
    await query.press('Escape');
    await expect(options).toHaveCount(0);
    await page
      .getByRole('button', { name: 'Class-specific properties example' })
      .click();
    await query.press('Control+Space');
    await expect(options.first()).toContainText('birthDate');
  });
}

test('endpoint failures keep the existing vocabulary and show a useful error', async ({
  page,
}) => {
  await page.route('https://sparql.ldmax.nl/iisg', (route) =>
    route.fulfill({ status: 504, body: 'Gateway timeout' }),
  );
  await page.goto('/vocabulary.html');
  await page.getByLabel('Dataset vocabulary').selectOption('museum');
  await page.getByRole('button', { name: 'Load IISG' }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Vocabulary could not be loaded',
  });
  await expect(dialog).toContainText('HTTP 504');
  await expect(dialog).toContainText('previous vocabulary is unchanged');
  await expect(dialog.locator('.vocabulary-spinner')).toBeHidden();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel('Dataset vocabulary')).toHaveValue('museum');
  await page
    .getByRole('button', { name: 'Class completion example', exact: true })
    .click();
  await page.locator('.cm-content').press('Control+Space');
  await expect(page.locator('.cm-tooltip-autocomplete')).toContainText(
    'crm:E22_Human-Made_Object',
  );
});

test('cancelling live loading aborts the request and ignores its late response', async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('https://sparql.ldmax.nl/iisg', async (route) => {
    await gate;
    await route.fulfill({ json: liveResult });
  });
  await page.goto('/vocabulary.html');
  await page.getByLabel('Dataset vocabulary').selectOption('museum');
  const request = page.waitForRequest('https://sparql.ldmax.nl/iisg');
  await page.getByRole('button', { name: 'Load IISG' }).click();
  await request;
  const failed = page.waitForEvent('requestfailed', {
    predicate: (request) => request.url() === 'https://sparql.ldmax.nl/iisg',
  });
  await page.getByRole('dialog').press('Escape');
  await failed;
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.locator('#vocabulary-status')).toContainText('cancelled');
  await expect(page.getByLabel('Dataset vocabulary')).toHaveValue('museum');
  await page.getByLabel('Dataset vocabulary').selectOption('people');
  release();
  await expect(page.getByLabel('Dataset vocabulary')).toHaveValue('people');
  await expect(page.locator('#vocabulary-status')).toContainText(
    '3 properties · 2 classes loaded',
  );
});

test('the demo reports its 60-second deadline without replacing the vocabulary', async ({
  page,
}) => {
  await page.clock.install();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('https://sparql.ldmax.nl/iisg', async (route) => {
    await gate;
    await route.fulfill({ json: liveResult });
  });
  await page.goto('/vocabulary.html');
  await page.getByRole('button', { name: 'Load IISG' }).click();
  await expect(
    page.getByRole('dialog', { name: 'Loading vocabulary' }),
  ).toBeVisible();
  await page.clock.runFor(60_001);
  const dialog = page.getByRole('dialog', {
    name: 'Vocabulary could not be loaded',
  });
  await expect(dialog).toContainText('No answer within 60 seconds');
  await expect(dialog.locator('.vocabulary-spinner')).toBeHidden();
  await expect(page.getByLabel('Dataset vocabulary')).toHaveValue('none');
  release();
});
