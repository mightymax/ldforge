import { createEditor, loadVocabularyFromSparql } from '@ldforge/editor';
import type { Vocabulary } from '@ldforge/editor';
import { prefixes } from '@ldforge/prefixes/extended';
import { EditorView } from '@codemirror/view';
import { mountSiteChrome } from './site-chrome.js';
import { vocabularyQuery } from './vocabulary-query.js';
import '@ldforge/editor/styles.css';
import './style.css';
import './vocabulary.css';

// Synthetic data, not a live description of RKD or another dataset.
const crm = 'http://www.cidoc-crm.org/cidoc-crm/';
const schema = 'https://schema.org/';
const museum: Vocabulary = {
  properties: [
    { iri: crm + 'P1_is_identified_by', entities: 900_000 },
    { iri: crm + 'P2_has_type', entities: 400_000 },
    { iri: crm + 'P43_has_dimension', entities: 90_000 },
    { iri: crm + 'P108i_was_produced_by', entities: 70_000 },
    { iri: 'https://example.org/collectionNumber', entities: 12_000 },
  ],
  classes: [
    {
      iri: crm + 'E22_Human-Made_Object',
      entities: 200_000,
      properties: [
        { iri: crm + 'P108i_was_produced_by', entities: 70_000 },
        { iri: crm + 'P43_has_dimension', entities: 90_000 },
      ],
    },
    {
      iri: crm + 'E21_Person',
      entities: 50_000,
      properties: [{ iri: crm + 'P1_is_identified_by', entities: 40_000 }],
    },
  ],
  namespaces: [crm],
};
const people: Vocabulary = {
  properties: [
    { iri: schema + 'name', entities: 120_000 },
    { iri: schema + 'birthDate', entities: 25_000 },
    { iri: schema + 'birthPlace', entities: 10_000 },
  ],
  classes: [
    {
      iri: schema + 'Person',
      entities: 80_000,
      properties: [
        { iri: schema + 'birthDate', entities: 25_000 },
        { iri: schema + 'birthPlace', entities: 10_000 },
      ],
    },
    { iri: schema + 'Organization', entities: 40_000 },
  ],
  namespaces: [schema],
};
function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing demo element: ${selector}`);
  return element;
}
const host = required<HTMLElement>('#editor');
const select = required<HTMLSelectElement>('#vocabulary');
const status = required<HTMLElement>('#vocabulary-status');
const dialog = required<HTMLDialogElement>('#vocabulary-loading');
const message = required<HTMLElement>('#loading-message');
const loadingStatus = required<HTMLElement>('#loading-status');
const spinner = required<HTMLElement>('.vocabulary-spinner');
const cancel = required<HTMLButtonElement>('#cancel-loading');
const live = new Map<string, Vocabulary>();
let pending: AbortController | undefined;
const listeners = new AbortController();
required('#vocabulary-query').textContent = vocabularyQuery;
const editor = createEditor(host, {
  executor: { execute: async () => ({ kind: 'boolean', value: true }) },
  query: 'SELECT * WHERE { ?object ',
  sparql: { prefixes: { ...prefixes, schema } },
  editorRows: 7,
  controls: { run: false, share: false },
});
function selectedVocabulary() {
  return select.value === 'museum'
    ? museum
    : select.value === 'people'
      ? people
      : live.get(select.value);
}
function updateVocabulary() {
  const vocabulary = selectedVocabulary();
  editor.setVocabulary(vocabulary);
  status.textContent = vocabulary
    ? `${select.selectedOptions[0]?.textContent}: ${vocabulary.properties.length} properties · ${vocabulary.classes.length} classes loaded. The current query is unchanged.`
    : 'Using the built-in predicates. Choose a dataset to enable class completion.';
}
select.addEventListener('change', updateVocabulary, {
  signal: listeners.signal,
});
function example(kind: 'class' | 'property') {
  if (select.value === 'none') {
    select.value = 'museum';
    updateVocabulary();
  }
  const prefix = select.value === 'people' ? 'schema' : 'crm';
  const type = select.value === 'people' ? 'Person' : 'E22_Human-Made_Object';
  const localQuery =
    kind === 'class'
      ? `SELECT * WHERE { ?object a ${prefix}:`
      : `PREFIX ${prefix}: <${prefix === 'schema' ? schema : crm}>\nSELECT * WHERE { ?object a ${prefix}:${type} ; ${prefix}:`;
  const vocabulary = selectedVocabulary();
  const firstClass = vocabulary?.classes[0];
  const query = live.has(select.value)
    ? kind === 'class'
      ? 'SELECT * WHERE { ?object a '
      : firstClass
        ? `SELECT * WHERE { ?object a <${firstClass.iri}> ; `
        : 'SELECT * WHERE { ?object '
    : localQuery;
  editor.setQuery(query);
  const view = EditorView.findFromDOM(
    required<HTMLElement>('#editor .cm-editor'),
  );
  if (view) {
    view.dispatch({ selection: { anchor: view.state.doc.length } });
    view.focus();
  }
}
required('#class-example').addEventListener('click', () => example('class'), {
  signal: listeners.signal,
});
required('#property-example').addEventListener(
  'click',
  () => example('property'),
  { signal: listeners.signal },
);

async function loadLive(id: 'iisg' | 'limburg') {
  pending?.abort();
  const request = new AbortController();
  pending = request;
  const name =
    id === 'iisg' ? 'IISG (large dataset)' : 'Limburgs Museum (small dataset)';
  const endpoint = `https://sparql.ldmax.nl/${id === 'iisg' ? 'iisg' : 'Q2798268'}`;
  required('#loading-title').textContent = 'Loading vocabulary';
  message.textContent = `Waiting for ${name} at ${endpoint}. Large datasets may time out.`;
  spinner.hidden = false;
  loadingStatus.setAttribute('aria-busy', 'true');
  cancel.textContent = 'Cancel';
  dialog.showModal();
  const timeout = window.setTimeout(
    () =>
      request.abort(
        new DOMException('Vocabulary request timed out.', 'TimeoutError'),
      ),
    60_000,
  );
  try {
    const vocabulary = await loadVocabularyFromSparql({
      endpoint,
      query: vocabularyQuery,
      signal: request.signal,
    });
    if (pending !== request) return;
    // Namespace names come from the catalog, never from guessing IRI boundaries.
    const terms = [...vocabulary.properties, ...vocabulary.classes];
    const namespaces = [...new Set(Object.values(prefixes))].filter(
      (namespace) => terms.some((term) => term.iri.startsWith(namespace)),
    );
    live.set(id, { ...vocabulary, namespaces });
    if (![...select.options].some((option) => option.value === id))
      select.add(new Option(`${name} — live`, id));
    select.value = id;
    updateVocabulary();
    dialog.close();
  } catch (error) {
    if (pending !== request) return;
    required('#loading-title').textContent = 'Vocabulary could not be loaded';
    message.textContent =
      request.signal.reason?.name === 'TimeoutError'
        ? 'No answer within 60 seconds. Counting a large dataset can exceed endpoint time limits. Use precomputed metadata instead. The previous vocabulary is unchanged.'
        : `The endpoint could not return a vocabulary. Large datasets may exceed endpoint time limits. ${error instanceof Error ? error.message : 'Request failed.'} The previous vocabulary is unchanged.`;
    cancel.textContent = 'Close';
  } finally {
    window.clearTimeout(timeout);
    if (pending === request) {
      pending = undefined;
      spinner.hidden = true;
      loadingStatus.setAttribute('aria-busy', 'false');
    }
  }
}
function cancelLoading() {
  if (pending) {
    pending.abort();
    pending = undefined;
    status.textContent =
      'Loading cancelled. The previous vocabulary is unchanged.';
  }
  spinner.hidden = true;
  loadingStatus.setAttribute('aria-busy', 'false');
  dialog.close();
}
cancel.addEventListener('click', cancelLoading, { signal: listeners.signal });
dialog.addEventListener(
  'cancel',
  (event) => {
    event.preventDefault();
    cancelLoading();
  },
  { signal: listeners.signal },
);
for (const id of ['iisg', 'limburg'] as const)
  required(`#load-${id}`).addEventListener('click', () => void loadLive(id), {
    signal: listeners.signal,
  });
updateVocabulary();
mountSiteChrome();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    pending?.abort();
    pending = undefined;
    listeners.abort();
    dialog.close();
    editor.destroy();
  });
