import { marked } from 'marked';
import { expect, it } from 'vitest';
import { serializeResultsMarkdown } from '../packages/editor/src/result-export.js';

it('renders tricky result values as data in the correct Markdown table cells', () => {
  const markdown = serializeResultsMarkdown({
    kind: 'bindings',
    variables: ['label', 'resource'],
    bindings: [
      {
        label: {
          type: 'literal',
          value: 'Pipe | slash \\ `code`\r\n<b> &amp; _text_',
        },
      },
      { resource: { type: 'bnode', value: 'node' } },
    ],
  });
  const doc = document.createElement('div');
  doc.innerHTML = marked.parse(markdown, { gfm: true, async: false });
  expect(
    [...doc.querySelectorAll('th')].map((cell) => cell.textContent),
  ).toEqual(['label', 'resource']);
  expect(
    [...doc.querySelectorAll('td')].map((cell) => cell.textContent),
  ).toEqual(['Pipe | slash \\ `code`<b> &amp; _text_', '', '', '_:node']);
  expect(doc.querySelectorAll('br')).toHaveLength(1);
  expect(doc.querySelector('b, code, em')).toBeNull();
});

it('exports ASK and empty SELECT results as tables', () => {
  expect(serializeResultsMarkdown({ kind: 'boolean', value: false })).toBe(
    '| boolean |\n| ------- |\n| false   |\n',
  );
  expect(
    serializeResultsMarkdown({
      kind: 'bindings',
      variables: ['value'],
      bindings: [],
    }),
  ).toBe('| value |\n| ----- |\n');
});
