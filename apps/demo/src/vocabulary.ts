import { createEditor } from '@ldforge/editor';
import type { Vocabulary } from '@ldforge/editor';
import { prefixes } from '@ldforge/prefixes/extended';
import { EditorView } from '@codemirror/view';
import { mountSiteChrome } from './site-chrome.js';
import '@ldforge/editor/styles.css';
import './style.css';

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
const editor = createEditor(host, {
  executor: { execute: async () => ({ kind: 'boolean', value: true }) },
  query: 'SELECT * WHERE { ?object ',
  sparql: { prefixes: { ...prefixes, schema } },
  editorRows: 7,
  controls: { run: false, share: false },
});
function updateVocabulary() {
  const vocabulary =
    select.value === 'museum'
      ? museum
      : select.value === 'people'
        ? people
        : undefined;
  editor.setVocabulary(vocabulary);
  status.textContent = vocabulary
    ? `${vocabulary.properties.length} properties · ${vocabulary.classes.length} classes loaded. The current query is unchanged.`
    : 'Using the built-in predicates. Choose a dataset to enable class completion.';
}
select.addEventListener('change', updateVocabulary);
function example(kind: 'class' | 'property') {
  if (select.value === 'none') {
    select.value = 'museum';
    updateVocabulary();
  }
  const prefix = select.value === 'people' ? 'schema' : 'crm';
  const type = select.value === 'people' ? 'Person' : 'E22_Human-Made_Object';
  const query =
    kind === 'class'
      ? `SELECT * WHERE { ?object a ${prefix}:`
      : `PREFIX ${prefix}: <${prefix === 'schema' ? schema : crm}>\nSELECT * WHERE { ?object a ${prefix}:${type} ; ${prefix}:`;
  editor.setQuery(query);
  const view = EditorView.findFromDOM(
    required<HTMLElement>('#editor .cm-editor'),
  );
  if (view) {
    view.dispatch({ selection: { anchor: view.state.doc.length } });
    view.focus();
  }
}
required('#class-example').addEventListener('click', () => example('class'));
required('#property-example').addEventListener('click', () =>
  example('property'),
);
updateVocabulary();
mountSiteChrome();
if (import.meta.hot) import.meta.hot.dispose(() => editor.destroy());
