import { expect, test } from '@playwright/test';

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
