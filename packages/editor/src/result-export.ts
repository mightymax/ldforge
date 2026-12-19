import {
  createSvgIcon,
  graphToBindings,
  serializeResultsCsv,
  translate,
} from '@ldforge/core';
import type { EditorContext, Locale, QueryResult } from '@ldforge/core';
import { createToolbar } from './toolbar.js';

function markdownCell(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/[\\`*_[\]~|]/g, '\\$&')
    .replace(/\r\n|\r|\n/g, '<br>');
}

/** A pipe table with aligned source columns and escaped RDF lexical values. */
export function serializeResultsMarkdown(result: QueryResult): string {
  if (result.kind === 'graph')
    return serializeResultsMarkdown(graphToBindings(result));
  if (result.kind === 'boolean')
    return (
      '| boolean |\n| ------- |\n| ' + String(result.value).padEnd(7) + ' |\n'
    );
  if (!result.variables.length)
    return '| rows |\n| --- |\n| ' + result.bindings.length + ' |\n';

  const headers = result.variables.map(markdownCell);
  const widths = headers.map((header) => Math.max(3, header.length));
  const rows = result.bindings.map((binding) =>
    result.variables.map((name, column) => {
      const term = binding[name];
      const cell = markdownCell(
        term?.type === 'bnode' ? `_:${term.value}` : (term?.value ?? ''),
      );
      // Avoid padding every row to the width of a single very long result value.
      widths[column] = Math.max(widths[column] ?? 3, Math.min(cell.length, 60));
      return cell;
    }),
  );
  const line = (cells: readonly string[]) =>
    '| ' +
    cells.map((cell, index) => cell.padEnd(widths[index] ?? 3)).join(' | ') +
    ' |';
  return [
    line(headers),
    line(widths.map((width) => '-'.repeat(width))),
    ...rows.map(line),
    '',
  ].join('\n');
}

function downloadText(
  doc: Document,
  filename: string,
  type: string,
  text: string,
): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = doc.createElement('a');
  link.href = url;
  link.download = filename;
  link.hidden = true;
  doc.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Give the browser time to start reading the Blob before releasing its URL.
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }
}

const formats = [
  {
    label: 'CSV',
    extension: 'csv',
    type: 'text/csv',
    serialize: serializeResultsCsv,
  },
  {
    label: 'Markdown',
    extension: 'md',
    type: 'text/markdown',
    serialize: serializeResultsMarkdown,
  },
] as const;

export function createResultExport(
  container: HTMLElement,
  status: HTMLElement,
  context: EditorContext,
  enabled: boolean,
  getLocale: () => Locale,
) {
  const doc = container.ownerDocument;
  let disposed = false;
  let operation = 0;
  const toolbar = createToolbar(
    {
      core: doc.createElement('div'),
      custom: container,
      context,
      getLocale,
      isVisible: () => enabled && context.getState().status === 'success',
      assertAlive() {
        if (disposed) throw new Error('Result export has been destroyed.');
      },
      onError(error) {
        status.textContent = translate(getLocale(), 'actionFailed', {
          message: error instanceof Error ? error.message : String(error),
        });
      },
    },
    [],
  );

  const group = toolbar.api.addButtonGroup({
    id: 'result-export',
    type: 'dropdown',
    dropdownWidth: 212,
    label: { en: 'Export results', nl: 'Resultaten exporteren' },
    icon: createSvgIcon(['M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5']),
  });
  for (const format of formats) {
    for (const action of ['copy', 'download'] as const) {
      const copy = action === 'copy';
      group.addButton({
        id: `${action}-${format.extension}`,
        label: {
          en: `${copy ? 'Copy' : 'Download'} ${format.label}`,
          nl: `${format.label} ${copy ? 'kopiëren' : 'downloaden'}`,
        },
        icon: createSvgIcon(
          copy
            ? ['M8 8h12v12H8zM16 8V4H4v12h4']
            : ['M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'],
        ),
        async execute() {
          const state = context.getState();
          if (state.status !== 'success') return;
          const current = ++operation;
          try {
            const text = format.serialize(state.result);
            if (!copy) {
              downloadText(
                doc,
                `results.${format.extension}`,
                `${format.type};charset=utf-8`,
                text,
              );
              return;
            }
            const clipboard = doc.defaultView?.navigator.clipboard;
            if (!clipboard) throw new Error('Clipboard unavailable');
            await clipboard.writeText(text);
            if (
              !disposed &&
              current === operation &&
              context.getState() === state
            )
              status.textContent =
                getLocale() === 'nl'
                  ? `${format.label} gekopieerd.`
                  : `${format.label} copied.`;
          } catch (error) {
            if (
              disposed ||
              current !== operation ||
              context.getState() !== state
            )
              return;
            const message =
              error instanceof Error ? error.message : String(error);
            const locale = getLocale();
            status.textContent = copy
              ? locale === 'nl'
                ? `Kopiëren mislukt: ${message}`
                : `Copy failed: ${message}`
              : translate(locale, 'downloadFailed', { message });
          }
        },
      });
    }
  }
  group.addSeparator('copy-md');
  return {
    refresh() {
      container.hidden = !enabled || context.getState().status !== 'success';
      toolbar.refresh();
    },
    destroy() {
      disposed = true;
      toolbar.destroy();
    },
  };
}
