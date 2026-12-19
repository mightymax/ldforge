import { addEndpoint, saveAndSelectEndpoint } from './endpoint-helpers.js';
import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

async function chooseExample(page: Page, name: string): Promise<void> {
  const group = 'Examples';
  await page.getByRole('button', { name: group, exact: true }).click();
  await page.getByRole('menuitem', { name, exact: true }).click();
}

test('runs fixture queries, switches result plugins and uses example button plugins', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'SPARQL query',
  );
  await page.getByRole('button', { name: 'Run query' }).click();
  await expect(page.getByRole('table')).toContainText('Amsterdam');
  await expect(page.locator('.ldforge-status')).toHaveText(
    /^3 results in \d+ ms$/,
  );
  if (!(await page.getByRole('tab', { name: 'JSON', exact: true }).isVisible()))
    await page.locator('.ldforge-renderer-picker > summary').click();
  await page.getByRole('tab', { name: 'JSON', exact: true }).click();
  await expect(page.locator('.ldforge-results .cm-content')).toContainText(
    'bindings',
  );
  await chooseExample(page, 'ASK example');
  await page
    .getByRole('textbox', { name: 'SPARQL query' })
    .press('ControlOrMeta+Enter');
  if (
    !(await page.getByRole('tab', { name: 'Boolean', exact: true }).isVisible())
  )
    await page.locator('.ldforge-renderer-picker > summary').click();
  await page.getByRole('tab', { name: 'Boolean', exact: true }).click();
  await expect(page.locator('.ldforge-results')).toHaveText('True');
  expect(errors).toEqual([]);
});

test('loads a remote example when an extension intercepts DOM insertion', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const append = Element.prototype.append;
    Element.prototype.append = function (...items: (Node | string)[]) {
      if (items.some((item) => typeof item === 'string')) {
        throw new TypeError('Expected a DOM node');
      }
      append.apply(this, items);
    };
  });
  await page.goto('/');
  await chooseExample(page, 'Dataset publishers (table)');
  await expect(
    page.getByRole('textbox', { name: 'SPARQL query' }),
  ).toContainText('select ?publisher');
  await expect(
    page.getByRole('button', { name: 'Copy endpoint URL' }),
  ).toBeVisible();
});

test('connects an HTTP endpoint and reports transport errors', async ({
  page,
}) => {
  await page.route('https://example.org/sparql', async (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postData()).toContain('SELECT');
    await route.fulfill({
      status: 503,
      body: 'Unavailable',
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'IDE settings', exact: true }).click();
  await addEndpoint(page);
  await page
    .getByLabel('SPARQL endpoint', { exact: true })
    .fill('https://example.org/sparql');
  await saveAndSelectEndpoint(page);
  await page.getByRole('button', { name: 'Run query' }).click();
  await expect(page.locator('.ldforge-status')).toHaveText(
    'SPARQL endpoint returned HTTP 503.',
  );
});

test('fits a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Run query' }).click();
  await expect(page.getByRole('table')).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test('remembers explicitly added endpoints and selects saved connections', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'IDE settings', exact: true }).click();
  for (const value of [
    'https://one.example/sparql',
    'https://two.example/sparql',
  ]) {
    await addEndpoint(page);
    await page.getByLabel('SPARQL endpoint', { exact: true }).fill(value);
    await saveAndSelectEndpoint(page);
  }
  await page.reload();
  await page.getByRole('button', { name: 'IDE settings', exact: true }).click();
  const choices = page.getByRole('radiogroup', { name: 'Saved endpoints' });
  await expect(choices.getByRole('radio')).toHaveCount(3);
  await choices
    .getByRole('radio', { name: 'https://two.example/sparql', exact: true })
    .check();
  await expect(page.locator('#connection')).toBeHidden();
  await expect(page.locator('#connection-status')).toContainText(
    'Live endpoint: https://two.example/sparql',
  );
  await choices
    .getByRole('radio', { name: 'Local fixture (no endpoint)', exact: true })
    .check();
  await page.getByRole('button', { name: 'Run query' }).click();
  await expect(page.getByRole('table')).toContainText('Amsterdam');
  await expect(page.locator('.ldforge-status')).toHaveText(
    /^3 results in \d+ ms$/,
  );
});

for (const method of ['GET', 'POST']) {
  test(`configures ${method} and authentication headers inside IDE settings`, async ({
    page,
  }) => {
    let requests = 0;
    await page.route('https://secure.example/sparql**', async (route) => {
      const request = route.request();
      expect(request.method()).toBe(method);
      expect(request.headers().authorization).toBe('Bearer demo-secret');
      if (method === 'GET') {
        expect(new URL(request.url()).searchParams.get('query')).toContain(
          'SELECT',
        );
        expect(request.postData()).toBeNull();
      } else {
        expect(request.postData()).toContain('SELECT');
        expect(request.headers()['content-type']).toBe(
          'application/sparql-query',
        );
      }
      requests++;
      await route.fulfill({ json: { boolean: true } });
    });
    await page.goto('/');
    const ide = page.getByRole('region', {
      name: 'SPARQL editor',
      exact: true,
    });
    const settings = page.getByRole('region', {
      name: 'IDE settings',
      exact: true,
    });
    await expect(settings).toBeHidden();
    await ide
      .getByRole('button', { name: 'IDE settings', exact: true })
      .click();
    await addEndpoint(page);
    await settings
      .getByLabel('SPARQL endpoint', { exact: true })
      .fill('https://secure.example/sparql');
    await settings.getByLabel('Request method').selectOption(method);
    await settings.getByRole('button', { name: 'Add header' }).click();
    await settings
      .getByLabel('Header name', { exact: true })
      .fill('Authorization');
    await settings
      .getByLabel('Header value', { exact: true })
      .fill('Bearer demo-secret');
    await saveAndSelectEndpoint(page);
    await ide
      .getByRole('button', { name: 'IDE settings', exact: true })
      .click();
    await page.getByRole('button', { name: 'Run query' }).click();
    await expect(page.locator('.ldforge-status')).toHaveText(
      /^True in \d+ ms$/,
    );
    expect(requests).toBe(1);
    expect(
      await page.evaluate(() => JSON.stringify(localStorage)),
    ).not.toContain('demo-secret');
    await page.reload();
    await page
      .getByRole('button', { name: 'IDE settings', exact: true })
      .click();
    await page
      .getByRole('button', {
        name: 'Edit endpoint: https://secure.example/sparql',
        exact: true,
      })
      .click();
    await expect(page.getByLabel('Request method')).toHaveValue(method);
    await expect(page.getByLabel('Header value', { exact: true })).toHaveCount(
      0,
    );
  });
}

test('validates header settings and keeps credentials separate between endpoints', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'IDE settings', exact: true }).click();
  const endpoint = page.getByLabel('SPARQL endpoint', { exact: true });
  await addEndpoint(page);
  await endpoint.fill('https://one.example/sparql');
  await page.getByRole('button', { name: 'Add header' }).click();
  const name = page.getByLabel('Header name', { exact: true });
  await name.fill('Content-Type');
  await saveAndSelectEndpoint(page);
  await expect(page.locator('#connection-status')).toHaveText(
    'Accept and Content-Type are managed by LDForge.',
  );
  await name.fill('Authorization');
  await page.getByLabel('Header value', { exact: true }).fill('Bearer one');
  await saveAndSelectEndpoint(page);
  await addEndpoint(page);
  await endpoint.fill('https://two.example/sparql');
  await expect(page.getByLabel('Header value', { exact: true })).toHaveCount(0);
  await saveAndSelectEndpoint(page);
  await page
    .getByRole('button', {
      name: 'Edit endpoint: https://one.example/sparql',
      exact: true,
    })
    .click();
  await expect(page.getByLabel('Header value', { exact: true })).toHaveValue(
    'Bearer one',
  );
  await page.getByRole('button', { name: 'Remove header' }).click();
  await expect(page.getByLabel('Header value', { exact: true })).toHaveCount(0);
});

test('persists virtual query tabs, renamed titles and edits without replacing the editor', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() => {
    Object.assign(window, {
      originalEditor: document.querySelector('.cm-editor'),
    });
  });
  await page.getByRole('tab', { name: 'Query 1', exact: true }).dblclick();
  await page
    .getByRole('textbox', { name: 'Query name', exact: true })
    .fill('Cities');
  await page
    .getByRole('textbox', { name: 'Query name', exact: true })
    .press('Enter');
  await page.getByRole('button', { name: 'New query', exact: true }).click();
  const query = page.getByRole('textbox', {
    name: 'SPARQL query',
    exact: true,
  });
  await query.fill('ASK { ?s ?p ?o }');
  await page
    .getByRole('button', { name: 'Rename Query 2', exact: true })
    .click();
  await page
    .getByRole('textbox', { name: 'Query name', exact: true })
    .fill('Exists?');
  await page
    .getByRole('textbox', { name: 'Query name', exact: true })
    .press('Enter');
  await page.getByRole('tab', { name: 'Cities', exact: true }).click();
  await expect(query).toContainText('SELECT');
  await page.getByRole('tab', { name: 'Exists?', exact: true }).click();
  await expect(query).toHaveText('ASK { ?s ?p ?o }');
  expect(
    await page.evaluate(
      () =>
        Reflect.get(window, 'originalEditor') ===
        document.querySelector('.cm-editor'),
    ),
  ).toBe(true);
  await page.reload();
  await expect(
    page.getByRole('tab', { name: 'Exists?', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(query).toHaveText('ASK { ?s ?p ?o }');
  await page
    .getByRole('button', { name: 'Rename Exists?', exact: true })
    .click();
  await page
    .getByRole('textbox', { name: 'Query name', exact: true })
    .fill('Discard');
  await page
    .getByRole('textbox', { name: 'Query name', exact: true })
    .press('Escape');
  await expect(
    page.getByRole('tab', { name: 'Exists?', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Close Exists?', exact: true })
    .click();
  await expect(
    page.getByRole('tab', { name: 'Cities', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await page.reload();
  await expect(page.getByRole('tab')).toHaveCount(1);
});

test.describe('Dutch browser language', () => {
  test.use({ locale: 'nl-NL' });
  test('follows the browser and remembers the user override without losing query or header drafts', async ({
    page,
  }) => {
    await page.goto('/');
    await page
      .getByRole('button', { name: 'Query uitvoeren', exact: true })
      .click();
    await expect(page.locator('.ldforge-status')).toHaveText(
      /^3 resultaten in \d+ ms$/,
    );
    await page
      .getByRole('button', { name: 'IDE-instellingen', exact: true })
      .click();
    await page
      .getByRole('button', { name: 'Endpoint toevoegen', exact: true })
      .click();
    await page
      .getByLabel('SPARQL-endpoint', { exact: true })
      .fill('https://example.org/sparql');
    await page.getByRole('button', { name: 'Header toevoegen' }).click();
    await page.getByLabel('Headernaam', { exact: true }).fill('Authorization');
    await page.getByLabel('Headerwaarde', { exact: true }).fill('Bearer draft');
    await page.locator('.ldforge-language select').selectOption('en');
    await expect(page.getByLabel('Header value', { exact: true })).toHaveValue(
      'Bearer draft',
    );
    await expect(
      page.getByRole('button', { name: 'Run query', exact: true }),
    ).toBeVisible();
    await expect(page.locator('.ldforge-status')).toHaveText(
      /^3 results in \d+ ms$/,
    );
    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Run query', exact: true }),
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'IDE settings', exact: true })
      .click();
    await page.locator('.ldforge-language select').selectOption('auto');
    await expect(
      page.getByRole('button', { name: 'Query uitvoeren', exact: true }),
    ).toBeVisible();
  });
});

test('completes predicates with PREFIX insertion and marks syntax errors in the browser', async ({
  page,
}) => {
  await page.goto('/');
  const query = page.getByRole('textbox', {
    name: 'SPARQL query',
    exact: true,
  });
  await query.fill('SELECT * WHERE { ?s rdfs:la');
  await query.press('Control+Space');
  await expect(page.locator('.cm-tooltip-autocomplete')).toBeVisible();
  await expect(page.locator('.cm-tooltip-autocomplete')).toContainText(
    'rdfs:label',
  );
  await page
    .locator('.cm-tooltip-autocomplete [role=option]')
    .filter({ hasText: 'rdfs:label' })
    .click();
  await expect(query).toContainText(
    'PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>',
  );
  await expect(query).toContainText('?s rdfs:label');
  await query.pressSequentially(' ?label }');
  await expect(page.locator('.cm-lintRange-error')).toHaveCount(0);
  await query.fill('SELECT * WHERE { ?s ?p @ }');
  await expect(page.locator('.cm-lintRange-error').first()).toBeVisible();
  await query.fill('SELECT * WHERE { ?person ?predicate ?object . FILTER(?per');
  await query.press('Control+Space');
  await expect(page.locator('.cm-tooltip-autocomplete')).toContainText(
    '?person',
  );
});

test('finds namespaces through the integrated prefix picker and keeps tabs lightweight', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Prefixes', exact: true }).click();
  await page
    .getByRole('searchbox', { name: 'Find a prefix', exact: true })
    .fill('prov');
  await page
    .getByRole('button', { name: 'Add PREFIX prov', exact: true })
    .click();
  await expect(
    page.getByRole('textbox', { name: 'SPARQL query', exact: true }),
  ).toContainText('PREFIX prov: <http://www.w3.org/ns/prov#>');
  await page
    .getByRole('searchbox', { name: 'Find a prefix', exact: true })
    .fill('dbo');
  await expect(
    page.getByRole('button', { name: 'Add PREFIX dbo', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('searchbox', { name: 'Find a prefix', exact: true })
    .press('Escape');
  await expect(page.locator('.ldforge-prefix-picker')).toBeHidden();
  await expect(
    page
      .getByRole('group', { name: 'Query execution', exact: true })
      .getByRole('button'),
  ).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.cm-foldPlaceholder')).toHaveText('…');
  await page.getByTitle('Unfold', { exact: true }).click();
  await expect(
    page.getByRole('textbox', { name: 'SPARQL query', exact: true }),
  ).toContainText('PREFIX prov:');
});

test('groups icon-only core tools on the right and formats without loading a global formatter', async ({
  page,
}) => {
  await page.goto('/');
  const tools = page.getByRole('group', { name: 'Editor tools', exact: true });
  await expect(tools.getByRole('button')).toHaveCount(6);
  const gear = tools.getByRole('button', { name: 'IDE settings', exact: true });
  await expect(gear).toHaveCSS('border-left-width', '1px');
  await expect(gear).toHaveCSS('border-left-style', 'solid');
  await expect(gear).toHaveCSS(
    'border-left-color',
    await tools
      .getByRole('button', { name: 'Share your query', exact: true })
      .evaluate((element) => getComputedStyle(element).borderLeftColor),
  );
  expect(
    await tools
      .getByRole('button')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')),
      ),
  ).toEqual([
    'Format query',
    'Prefixes',
    'Plugin wizard',
    'Share your query',
    'Keyboard shortcuts',
    'IDE settings',
  ]);
  expect(
    await tools
      .getByRole('button')
      .evaluateAll((buttons) =>
        buttons.every((button) => button.textContent?.trim() === ''),
      ),
  ).toBe(true);
  const shortcuts = tools.getByRole('button', {
    name: 'Keyboard shortcuts',
    exact: true,
  });
  await shortcuts.click();
  const help = page.getByRole('region', {
    name: 'Keyboard shortcuts',
    exact: true,
  });
  await expect(help).toBeVisible();
  await expect(help).toContainText('Run query');
  await page.keyboard.press('Escape');
  await expect(help).not.toBeVisible();
  await expect(shortcuts).toBeFocused();
  const query = page.getByRole('textbox', {
    name: 'SPARQL query',
    exact: true,
  });
  await query.fill('select * where {?s ?p ?o}');
  await tools
    .getByRole('button', { name: 'Format query', exact: true })
    .click();
  await expect(query).toContainText('SELECT *WHERE {');
  expect(await query.innerText()).toContain('\n');
  expect(await page.evaluate(() => Reflect.has(window, 'spfmt'))).toBe(false);
  await query.fill('select {');
  await tools
    .getByRole('button', { name: 'Format query', exact: true })
    .click();
  await expect(page.locator('.ldforge-status')).toContainText(
    'Could not format query:',
  );
  await expect(query).toHaveText('select {');
});

test('restores the last applied endpoint and method without running a query', async ({
  page,
}) => {
  let requests = 0;
  await page.route('https://remember.example/sparql**', async (route) => {
    requests++;
    expect(route.request().method()).toBe('GET');
    await route.fulfill({ json: { boolean: true } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'IDE settings', exact: true }).click();
  await addEndpoint(page);
  await page
    .getByLabel('SPARQL endpoint', { exact: true })
    .fill('https://remember.example/sparql');
  await page.getByLabel('Request method', { exact: true }).selectOption('GET');
  await saveAndSelectEndpoint(page);
  await page.reload();
  expect(requests).toBe(0);
  await page.getByRole('button', { name: 'IDE settings', exact: true }).click();
  await expect(
    page.getByRole('radio', {
      name: 'https://remember.example/sparql',
      exact: true,
    }),
  ).toBeChecked();
  await page
    .getByRole('button', {
      name: 'Edit endpoint: https://remember.example/sparql',
      exact: true,
    })
    .click();
  await expect(page.getByLabel('SPARQL endpoint', { exact: true })).toHaveValue(
    'https://remember.example/sparql',
  );
  await expect(page.getByLabel('Request method', { exact: true })).toHaveValue(
    'GET',
  );
  await page.getByRole('button', { name: 'Run query', exact: true }).click();
  await expect(page.locator('.ldforge-status')).toHaveText(/^True in \d+ ms$/);
  expect(requests).toBe(1);
  await page.locator('#cancel-endpoint').click();
  await page
    .getByRole('radio', { name: 'Local fixture (no endpoint)', exact: true })
    .check();
  await page.reload();
  await page.getByRole('button', { name: 'IDE settings', exact: true }).click();
  await expect(
    page.getByRole('radio', {
      name: 'Local fixture (no endpoint)',
      exact: true,
    }),
  ).toBeChecked();
  await expect(page.locator('#connection')).toBeHidden();
});

test('navigates object-based API documentation and configuration without overflowing on mobile', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'API reference', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'LDForge API', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('navigation', { name: 'API objects' })
    .getByRole('link', { name: 'Configuration', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'EditorControls', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('navigation', { name: 'API objects' })
    .getByRole('link', { name: 'QueryTabHandle', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'QueryTabHandle', exact: true }),
  ).toBeVisible();
  await expect(page.locator('#api-content')).toContainText(
    'formatQuery(options?)',
  );
  await page.reload();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test('inserts missing known prefixes during typing and persists the updated query', async ({
  page,
}) => {
  await page.goto('/');
  const query = page.getByRole('textbox', {
    name: 'SPARQL query',
    exact: true,
  });
  await query.fill('SELECT * WHERE { ?s ');
  await query.press('End');
  await query.pressSequentially(
    'schema:name ?name . ?s schema:description ?description }',
  );
  await expect(query).toContainText('PREFIX schema: <http://schema.org/>');
  await expect(query).toContainText('schema:name ?name');
  expect((await query.innerText()).match(/PREFIX schema:/g)).toHaveLength(1);
  await page.reload();
  await expect(page.locator('.cm-foldPlaceholder')).toHaveText('…');
  await page.getByTitle('Unfold', { exact: true }).click();
  await expect(query).toContainText('PREFIX schema: <http://schema.org/>');
  await expect(query).toContainText('schema:description ?description');
});

test('uses accessible result tabs and exports CSV and Markdown independently of the active renderer', async ({
  page,
}) => {
  await page.goto('/');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const trigger = page.getByRole('button', {
    name: 'Export results',
    exact: true,
  });
  const menu = page.getByRole('menu', { name: 'Export results', exact: true });
  await expect(trigger).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'Run query', exact: true }).locator('svg'),
  ).toHaveCount(1);
  await expect(
    page.getByRole('button', { name: 'Cancel', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Run query', exact: true }).click();
  const tabs = page.getByRole('tablist', { name: 'Result view', exact: true });
  await expect(tabs.getByRole('tab')).toHaveCount(2);
  await expect(
    tabs.getByRole('tab', { name: 'Table', exact: true }).locator('svg'),
  ).toHaveCount(1);
  await tabs.getByRole('tab', { name: 'Table', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(
    tabs.getByRole('tab', { name: 'JSON', exact: true }),
  ).toBeFocused();
  await expect(
    tabs.getByRole('tab', { name: 'JSON', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await trigger.focus();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem')).toHaveText([
    'Copy CSV',
    'Download CSV',
    'Copy Markdown',
    'Download Markdown',
  ]);
  await expect(menu.getByRole('menuitem', { name: 'Copy CSV' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();

  for (const [format, filename] of [
    ['CSV', 'results.csv'],
    ['Markdown', 'results.md'],
  ] as const) {
    await trigger.click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      menu.getByRole('menuitem', { name: 'Download ' + format }).click(),
    ]);
    expect(download.suggestedFilename()).toBe(filename);
    const stream = await download.createReadStream();
    if (!stream) throw new Error('Missing ' + format + ' download');
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    const content = Buffer.concat(chunks).toString('utf8');
    expect(content).toContain('Amsterdam');
    expect(content).toContain('Rotterdam');
    if (format === 'CSV') {
      expect(content.trim().split('\r\n')).toHaveLength(4);
    } else {
      expect(content.trimEnd().split('\n')).toHaveLength(5);
      expect(content).toMatch(/^\| resource +\| label +\|\n\| -+ \| -+ \|/);
    }

    await trigger.click();
    await menu.getByRole('menuitem', { name: 'Copy ' + format }).click();
    await expect(page.locator('.ldforge-status')).toHaveText(
      format + ' copied.',
    );
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied.replaceAll('\r\n', '\n')).toBe(
      content.replaceAll('\r\n', '\n'),
    );
  }
  await chooseExample(page, 'ASK example');
  await page.getByRole('button', { name: 'Run query', exact: true }).click();
  await expect(
    tabs.getByRole('tab', { name: 'Table', exact: true }),
  ).toBeDisabled();
  await page.locator('.ldforge-renderer-picker > summary').click();
  await expect(
    tabs.getByRole('tab', { name: 'Boolean', exact: true }),
  ).toBeEnabled();
});

test('shows readable read-only TypeScript examples, plugin binding guides and shared site links', async ({
  page,
}) => {
  await page.goto('/api.html');
  const example = page
    .locator('[aria-label="TypeScript code example"]')
    .first();
  await expect(example).toBeVisible();
  await expect(example).toHaveAttribute('contenteditable', 'false');
  const before = await example.innerText();
  await example.focus();
  await page.keyboard.type('THIS_MUST_NOT_EDIT');
  expect(await example.innerText()).toBe(before);
  const contrast = await example.evaluate((element) => {
    const token = element.querySelector('span');
    if (!token) throw new Error('No highlighted TypeScript tokens');
    const rgb = getComputedStyle(token).color.match(/\d+/g)?.map(Number);
    if (!rgb || rgb.length < 3) throw new Error('No token color');
    const linear = rgb.map((channel) => {
      const value = channel / 255;
      return value <= 0.04045
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    });
    const luminance =
      0.2126 * (linear[0] ?? 0) +
      0.7152 * (linear[1] ?? 0) +
      0.0722 * (linear[2] ?? 0);
    return 1.05 / (luminance + 0.05); // The code editor uses a white background.
  });
  expect(contrast).toBeGreaterThanOrEqual(4.5);
  await expect(
    page.getByRole('link', { name: 'LDForge on GitHub' }),
  ).toHaveAttribute('href', 'https://github.com/mightymax/ldforge');
  const imprint = page.locator('.site-imprint');
  await expect(imprint).toContainText('©');
  await expect(
    imprint.getByRole('link', { name: 'LDMax', exact: true }),
  ).toHaveAttribute('href', 'https://ldmax.nl/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Plugins', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Plugins', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Table', exact: true }),
  ).toBeVisible();
  await expect(page.locator('#plugin-content')).toContainText(
    'Binding contract:',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Demo', exact: true })
    .click();
  await page.getByRole('button', { name: 'Run query', exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'Documentation for Table', exact: true }),
  ).toHaveAttribute('href', /plugins\.html#table$/);
  await expect(page.locator('.ldforge-result-toolbar')).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test('renders Cards from query headers, scopes CSS and preserves manual view switching', async ({
  page,
}) => {
  await page.route('https://query.wikidata.org/sparql?*', async (route) => {
    expect(route.request().method()).toBe('GET');
    expect(route.request().headers().authorization).toBeUndefined();
    const query = new URL(route.request().url()).searchParams.get('query');
    expect(query).toContain('card_title');
    await route.fulfill({
      contentType: 'application/sparql-results+json',
      body: JSON.stringify({
        head: {
          vars: [
            'card_title',
            'card_text',
            'card_image',
            'card_button',
            'card_button_url',
          ],
        },
        results: {
          bindings: ['Larry', 'Maru', 'Grumpy Cat'].map((name) => ({
            card_title: { type: 'literal', value: name },
            card_text: { type: 'literal', value: 'A famous cat from Wikidata' },
            card_image: {
              type: 'uri',
              value: 'http://127.0.0.1:4173/assets/logo-mark.svg',
            },
            card_button: { type: 'literal', value: 'Meet this cat' },
            card_button_url: {
              type: 'uri',
              value: 'http://www.wikidata.org/entity/Q146',
            },
          })),
        },
      }),
    });
  });
  await page.goto('/');
  // Selecting the public example clears private headers and updates the actual settings.
  await page.getByRole('button', { name: 'IDE settings', exact: true }).click();
  await addEndpoint(page);
  await page
    .getByLabel('SPARQL endpoint', { exact: true })
    .fill('https://private.example/sparql');
  await page.getByRole('button', { name: 'Add header', exact: true }).click();
  await page.getByLabel('Header name', { exact: true }).fill('Authorization');
  await page
    .getByLabel('Header value', { exact: true })
    .fill('Bearer private-token');
  await saveAndSelectEndpoint(page);
  await page.getByRole('button', { name: 'IDE settings', exact: true }).click();
  await chooseExample(page, 'Gallery');
  await expect(page.locator('#active-endpoint')).toHaveText(
    'Endpoint: https://query.wikidata.org/sparql',
  );
  await page.getByRole('button', { name: 'Run query', exact: true }).click();
  const tabs = page.getByRole('tablist', { name: 'Result view', exact: true });
  await expect(
    tabs.getByRole('tab', { name: 'Cards', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  const cards = page.locator('.ldforge-card');
  await expect(cards).toHaveCount(3);
  await expect(cards.first()).toContainText('Larry');
  await expect(cards.first().locator('img')).toHaveAttribute('loading', 'lazy');
  await expect(
    page.getByRole('textbox', { name: 'SPARQL query', exact: true }),
  ).toContainText('wd:Q146');
  await expect(
    cards.first().getByRole('link', { name: 'Meet this cat', exact: true }),
  ).toHaveAttribute('href', 'http://www.wikidata.org/entity/Q146');
  await expect(
    page.getByRole('link', { name: 'Documentation for Cards', exact: true }),
  ).toHaveAttribute('href', /plugins\.html#cards$/);
  if (
    !(await tabs.getByRole('tab', { name: 'Table', exact: true }).isVisible())
  )
    await page.locator('.ldforge-renderer-picker > summary').click();
  await tabs.getByRole('tab', { name: 'Table', exact: true }).click();
  await expect(page.getByRole('table')).toContainText('card_title');
  if (
    !(await tabs.getByRole('tab', { name: 'Cards', exact: true }).isVisible())
  )
    await page.locator('.ldforge-renderer-picker > summary').click();
  await tabs.getByRole('tab', { name: 'Cards', exact: true }).click();
  await expect(cards).toHaveCount(3);
  await page.getByRole('button', { name: 'IDE settings', exact: true }).click();
  await expect(
    page.getByRole('radio', {
      name: 'https://query.wikidata.org/sparql',
      exact: true,
    }),
  ).toBeChecked();
  await page
    .getByRole('button', {
      name: 'Edit endpoint: https://query.wikidata.org/sparql',
      exact: true,
    })
    .click();
  await expect(page.getByLabel('SPARQL endpoint', { exact: true })).toHaveValue(
    'https://query.wikidata.org/sparql',
  );
  await expect(page.getByLabel('Request method', { exact: true })).toHaveValue(
    'GET',
  );
  await expect(page.getByLabel('Header value', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'IDE settings', exact: true }).click();
  const query = page.getByRole('textbox', {
    name: 'SPARQL query',
    exact: true,
  });
  await query.fill(
    '# view=cards\n# css=max-width=100px; color: red;\nSELECT ?card_title WHERE { BIND("Test" AS ?card_title) }',
  );
  await page.getByRole('button', { name: 'Run query', exact: true }).click();
  await expect(cards.first()).toHaveCSS('max-width', '100px');
  await expect(page.locator('.ldforge-toolbar')).not.toHaveCSS(
    'color',
    'rgb(255, 0, 0)',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Plugins', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Cards', exact: true }),
  ).toBeVisible();
  await expect(page.locator('#plugin-content')).toContainText(
    'card_button_url',
  );
});

test('loads the external chart library only on activation and renders real charts without repeat downloads', async ({
  page,
}) => {
  const { readFile } = await import('node:fs/promises');
  const library = await readFile(
    new URL('../node_modules/chart.js/dist/chart.umd.js', import.meta.url),
    'utf8',
  );
  let requests = 0;
  await page.route(
    'https://cdn.jsdelivr.net/npm/chart.js@4.6.1/auto/+esm',
    async (route) => {
      requests++;
      await route.fulfill({
        contentType: 'text/javascript',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: `const module = { exports: {} }; const exports = module.exports;\n${library}\nexport const Chart = module.exports; export default Chart;`,
      });
    },
  );
  await page.route('https://query.wikidata.org/sparql?*', async (route) => {
    expect(route.request().method()).toBe('GET');
    await route.fulfill({
      contentType: 'application/sparql-results+json',
      body: JSON.stringify({
        head: { vars: ['chart_label', 'chart_value'] },
        results: {
          bindings: [
            {
              chart_label: { type: 'literal', value: 'Amsterdam' },
              chart_value: {
                type: 'literal',
                value: '934526',
                datatype: 'http://www.w3.org/2001/XMLSchema#integer',
              },
            },
          ],
        },
      }),
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Run query', exact: true }).click();
  expect(requests).toBe(0);
  await chooseExample(page, 'Top 10 largest cities (bar chart)');
  await expect(page.locator('#active-endpoint')).toHaveText(
    'Endpoint: https://query.wikidata.org/sparql',
  );
  await expect(
    page.getByRole('textbox', { name: 'SPARQL query', exact: true }),
  ).toContainText('Top 10 grootste steden van Nederland');

  const query = page.getByRole('textbox', {
    name: 'SPARQL query',
    exact: true,
  });
  await query.fill(
    '# view=table; chart=bar; chart-title=Example values\nSELECT ?chart_label ?chart_value WHERE { VALUES (?chart_label ?chart_value) { ("A" 1) } }',
  );
  await page.getByRole('button', { name: 'Run query', exact: true }).click();
  await expect(page.getByRole('table')).toBeVisible();
  expect(requests).toBe(0);
  const tabs = page.getByRole('tablist', { name: 'Result view', exact: true });
  if (
    !(await tabs.getByRole('tab', { name: 'Charts', exact: true }).isVisible())
  )
    await page.locator('.ldforge-renderer-picker > summary').click();
  await tabs.getByRole('tab', { name: 'Charts', exact: true }).click();
  const chart = page.locator('.ldforge-chart');
  await expect(chart).toHaveAttribute('aria-busy', 'false');
  await expect(chart.locator('canvas')).toBeVisible();
  await expect(
    chart.getByRole('heading', { name: 'Example values', exact: true }),
  ).toBeVisible();
  expect(requests).toBe(1);
  expect(
    await chart.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
      const pixels = canvas
        .getContext('2d')
        ?.getImageData(0, 0, canvas.width, canvas.height).data;
      return pixels?.some((value, index) => index % 4 === 3 && value > 0);
    }),
  ).toBe(true);
  await chart.getByText('Chart data', { exact: true }).click();
  await expect(chart.getByRole('table')).toContainText('Amsterdam');
  if (
    !(await tabs.getByRole('tab', { name: 'Table', exact: true }).isVisible())
  )
    await page.locator('.ldforge-renderer-picker > summary').click();
  await tabs.getByRole('tab', { name: 'Table', exact: true }).click();
  if (
    !(await tabs.getByRole('tab', { name: 'Charts', exact: true }).isVisible())
  )
    await page.locator('.ldforge-renderer-picker > summary').click();
  await tabs.getByRole('tab', { name: 'Charts', exact: true }).click();
  await expect(chart).toHaveAttribute('aria-busy', 'false');
  expect(requests).toBe(1);
  await query.fill(
    '# view=charts; chart=doughnut\nSELECT ?chart_label ?chart_value WHERE { VALUES (?chart_label ?chart_value) { ("A" 1) } }',
  );
  await page.getByRole('button', { name: 'Run query', exact: true }).click();
  await expect(chart).toHaveAttribute('aria-busy', 'false');
  await expect(chart.locator('canvas')).toBeVisible();
  expect(requests).toBe(1);
  await chooseExample(page, 'Art movements in Dutch collections (pie chart)');
  await expect(query).toContainText('chart=pie');
  await expect(query).toContainText('COUNT(?painting)');
  await expect(page.locator('#active-endpoint')).toHaveText(
    'Endpoint: https://query.wikidata.org/sparql',
  );
  await page.getByRole('button', { name: 'Run query', exact: true }).click();
  await expect(
    chart.getByRole('heading', {
      name: 'Kunststromingen in Nederlandse collecties',
      exact: true,
    }),
  ).toBeVisible();
  await expect(chart).toHaveAttribute('aria-busy', 'false');
  expect(requests).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test('executes CONSTRUCT over HTTP with RDF negotiation and displays parsed triples', async ({
  page,
}) => {
  await page.route('https://construct.example/sparql', async (route) => {
    expect(route.request().headers().accept).toContain('application/n-triples');
    expect(route.request().postData()).toContain('construct');
    await route.fulfill({
      contentType: 'text/turtle',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: '@prefix ex: <https://example.org/> . ex:s ex:p "Hello"@en; ex:number 42 .',
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'IDE settings', exact: true }).click();
  await addEndpoint(page);
  await page
    .getByLabel('SPARQL endpoint', { exact: true })
    .fill('https://construct.example/sparql');
  await saveAndSelectEndpoint(page);
  await page
    .getByRole('textbox', { name: 'SPARQL query', exact: true })
    .fill('construct {?s ?p ?o} where {?s ?p ?o} limit 10');
  await page.getByRole('button', { name: 'Run query', exact: true }).click();
  await expect(page.getByRole('table')).toContainText('subject');
  await expect(page.getByRole('table')).toContainText('Hello');
  await expect(page.getByRole('table')).toContainText('42');
  await expect(page.locator('.ldforge-status')).toHaveText(
    /^2 triples in \d+ ms$/,
  );
  if (!(await page.getByRole('tab', { name: 'JSON', exact: true }).isVisible()))
    await page.locator('.ldforge-renderer-picker > summary').click();
  await page.getByRole('tab', { name: 'JSON', exact: true }).click();
  await expect(page.locator('.ldforge-results .cm-content')).toContainText(
    '"kind": "graph"',
  );
});

test('uses configured toolbar dropdowns with keyboard navigation, dismissal and mobile positioning', async ({
  page,
}) => {
  await page.goto('/');
  const trigger = page.getByRole('button', {
    name: 'Examples',
    exact: true,
  });
  await expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(
    page.getByRole('button', { name: 'Run query', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'SELECT example', exact: true }),
  ).toHaveCount(0);
  await trigger.focus();
  await page.keyboard.press('ArrowDown');
  const menu = page.getByRole('menu', { name: 'Examples', exact: true });
  await expect(menu).toHaveCSS('width', '300px');
  await expect(menu.getByRole('separator')).toHaveCount(1);
  await expect(menu.locator('[role=separator] + button')).toHaveText(
    'Dataset publishers (table)',
  );
  await expect(menu.getByRole('menuitem')).toHaveText([
    'SELECT example',
    'CONSTRUCT example',
    'ASK example',
    'DESCRIBE example',
    'Dataset publishers (table)',
    'Gallery',
    'Castles in the Netherlands (Geo)',
    'Paleis het Loo (Geo 3D)',
    'Top 10 largest cities (bar chart)',
    'Art movements in Dutch collections (pie chart)',
    'Dutch painters and their connections (network)',
    'Lives of Dutch painters (timeline)',
    'Art movements by collection (pivot)',
    'SKOS hierarchy (local tree)',
    'Getty paintings (live tree)',
  ]);
  await expect(
    menu.getByRole('menuitem', {
      name: 'SELECT example',
      exact: true,
    }),
  ).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(
    menu.getByRole('menuitem', { name: 'CONSTRUCT example', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(
    page.getByRole('textbox', { name: 'SPARQL query', exact: true }),
  ).toContainText('CONSTRUCT');
  await page.getByRole('button', { name: 'Run query', exact: true }).click();
  await expect(page.locator('.ldforge-status')).toHaveText(
    /^3 triples in \d+ ms$/,
  );
  await trigger.click();
  await page.keyboard.press('End');
  await expect(
    menu.getByRole('menuitem', {
      name: 'Getty paintings (live tree)',
      exact: true,
    }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.getByRole('heading', { level: 1 }).click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await page.setViewportSize({ width: 390, height: 844 });
  await trigger.click();
  const box = await menu.boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.keyboard.press('Escape');
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: 'Examples', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Examples', exact: true }).click();
  await expect(
    page
      .getByRole('menu', { name: 'Examples', exact: true })
      .getByRole('menuitem'),
  ).toHaveText([
    'SELECT example',
    'CONSTRUCT example',
    'ASK example',
    'DESCRIBE example',
    'Dataset publishers (table)',
    'Gallery',
    'Castles in the Netherlands (Geo)',
    'Paleis het Loo (Geo 3D)',
    'Top 10 largest cities (bar chart)',
    'Art movements in Dutch collections (pie chart)',
    'Dutch painters and their connections (network)',
    'Lives of Dutch painters (timeline)',
    'Art movements by collection (pivot)',
    'SKOS hierarchy (local tree)',
    'Getty paintings (live tree)',
  ]);
});

test('collapses PREFIX declarations in the gutter without changing the executable query', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  const query = page.getByRole('textbox', {
    name: 'SPARQL query',
    exact: true,
  });
  await expect(page.locator('.cm-foldPlaceholder')).toHaveText('…');
  await page.getByTitle('Unfold', { exact: true }).click();
  const original = await query.textContent();
  await page.getByTitle('Fold line', { exact: true }).first().click();
  await expect(page.locator('.cm-foldPlaceholder')).toHaveText('…');
  await page.getByRole('button', { name: 'Run query', exact: true }).click();
  await expect(page.getByRole('table')).toContainText('Amsterdam');
  // Folding never replaces the full prefix declarations in the query document.
  await page.getByTitle('Unfold', { exact: true }).click();
  await expect(page.locator('.cm-foldPlaceholder')).toHaveCount(0);
  await expect(query).toHaveText(original ?? '');
  await chooseExample(page, 'SELECT example');
  await expect(page.locator('.cm-foldPlaceholder')).toHaveText('…');
  await page.reload();
  await expect(page.locator('.cm-foldPlaceholder')).toHaveText('…');
  expect(errors).toEqual([]);
});

test('uses an accessible icon-only Run action on mobile without a separate Cancel button', async ({
  page,
}) => {
  await page.goto('/');
  const run = page.getByRole('button', { name: 'Run query', exact: true });
  const cancel = page.getByRole('button', { name: 'Cancel', exact: true });
  await expect(run.locator('.ldforge-button-label')).toBeVisible();
  await expect(cancel).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(run).toBeVisible();
  await expect(run.locator('.ldforge-button-label')).toBeHidden();
  await expect(run.locator('svg')).toBeVisible();
  await expect(cancel).toHaveCount(0);
  const bounds = await run.boundingBox();
  expect(bounds?.width).toBeGreaterThanOrEqual(44);
  expect(bounds?.height).toBeGreaterThanOrEqual(44);
  await run.click();
  await expect(page.getByRole('table')).toContainText('Amsterdam');
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(run.locator('.ldforge-button-label')).toBeVisible();
  await expect(cancel).toHaveCount(0);
});

test('serves complete social sharing metadata without JavaScript', async ({
  browser,
  request,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.route('https://cdn.jsdelivr.net/**', (route) =>
    route.fulfill({ contentType: 'text/css', body: '' }),
  );
  try {
    for (const path of [
      '/',
      '/guide.html',
      '/api.html',
      '/plugins.html',
      '/wikidata-cats.html',
    ]) {
      await page.goto(`http://127.0.0.1:4173${path}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
        'content',
        `https://ldforge.nl${path}`,
      );
      await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
        'content',
        'website',
      );
      for (const property of ['og:title', 'og:description', 'og:image:alt'])
        await expect(
          page.locator(`meta[property="${property}"]`),
        ).toHaveAttribute('content', /\S+/);
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
        'content',
        'https://ldforge.nl/assets/ldforge-social-v1.png',
      );
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
        'content',
        'summary_large_image',
      );
    }
    const image = await request.get('/assets/ldforge-social-v1.png');
    expect(image.status()).toBe(200);
    expect(image.headers()['content-type']).toContain('image/png');
    const bytes = await image.body();
    expect(bytes.readUInt32BE(16)).toBe(1200);
    expect(bytes.readUInt32BE(20)).toBe(630);
    expect(bytes.length).toBeLessThan(5 * 1024 * 1024);
  } finally {
    await context.close();
  }
});

test('completes SELECT variables from a later WHERE block', async ({
  page,
}) => {
  await page.goto('/');
  const query = page.getByRole('textbox', {
    name: 'SPARQL query',
    exact: true,
  });
  await query.fill('SELECT  WHERE { ?subject ?p ?o }');
  await query.press('Home');
  for (let index = 0; index < 7; index++) await query.press('ArrowRight');
  await query.pressSequentially('?sub');
  const option = page
    .locator('.cm-tooltip-autocomplete [role=option]')
    .filter({ hasText: '?subject' });
  await expect(option).toBeVisible();
  await option.click();
  await expect(query).toHaveText('SELECT ?subject WHERE { ?subject ?p ?o }');
});

test('resizes the query editor by dragging and keyboard, retaining height after reload', async ({
  page,
}) => {
  await page.goto('/');
  const query = page.getByRole('textbox', {
    name: 'SPARQL query',
    exact: true,
  });
  await query.fill('SELECT * WHERE { ?s ?p ?o }');
  const handle = page.getByRole('separator', { name: 'Resize query editor' });
  await handle.scrollIntoViewIfNeeded();
  const before = await query.boundingBox();
  const grip = await handle.boundingBox();
  if (!before || !grip) throw new Error('Missing editor geometry');
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    grip.x + grip.width / 2,
    grip.y + grip.height / 2 + 90,
    { steps: 8 },
  );
  await page.mouse.up();
  await expect
    .poll(async () => (await query.boundingBox())?.height ?? 0)
    .toBeGreaterThan(before.height + 50);
  const rows = Number(await handle.getAttribute('aria-valuenow'));
  await handle.press('Shift+ArrowDown');
  await expect(handle).toHaveAttribute('aria-valuenow', String(rows + 5));
  await expect(query).toHaveText('SELECT * WHERE { ?s ?p ?o }');
  await page.reload();
  await expect(handle).toHaveAttribute('aria-valuenow', String(rows + 5));
});
