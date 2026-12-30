import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CompletionContext,
  currentCompletions,
  startCompletion,
} from '@codemirror/autocomplete';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { undo, history } from '@codemirror/commands';
import {
  createEditor,
  createSparqlCompletion,
  sparqlSupport,
} from '@ldforge/editor';
import type {
  ForgeEditor,
  SparqlCompletionSource,
  Vocabulary,
} from '@ldforge/editor';
import { prefixes } from '@ldforge/prefixes/extended';

const crm = 'http://www.cidoc-crm.org/cidoc-crm/';
const property = (name: string, entities?: number) => ({
  iri: crm + name,
  ...(entities === undefined ? {} : { entities }),
});
const vocabulary: Vocabulary = {
  properties: [
    property('P_low', 1),
    property('P_global', 999),
    property('P_local', 60),
    property('P_other'),
    { iri: 'urn:unknown:property', entities: 3 },
  ],
  classes: [
    {
      ...property('E_Person', 4),
      properties: [property('P_low', 12), property('P_other', 30)],
    },
    {
      ...property('E_Object', 100),
      properties: [
        property('P_low', 0),
        property('P_local', 25),
        property('P_only', 5),
      ],
    },
  ],
  namespaces: [crm, 'urn:unknown:'],
};
function complete(source: SparqlCompletionSource, marked: string) {
  const pos = marked.indexOf('¦');
  const state = EditorState.create({
    doc: marked.replace('¦', ''),
    extensions: [sparqlSupport(), history()],
  });
  return {
    state,
    pos,
    result: source(new CompletionContext(state, pos, true)),
  };
}
function labels(
  source: SparqlCompletionSource,
  marked: string,
  type = 'property',
) {
  return (
    complete(source, marked)
      .result?.options.filter((item) => item.type === type)
      .map((item) => item.label) ?? []
  );
}
const source = () => createSparqlCompletion({ prefixes, vocabulary });
const editors: ForgeEditor[] = [];
const views: EditorView[] = [];
afterEach(() => {
  for (const editor of editors.splice(0)) editor.destroy();
  for (const view of views.splice(0)) view.destroy();
  document.body.replaceChildren();
});

describe('dataset vocabulary completion', () => {
  it('replaces, clears and restores legacy predicates, without sharing state or retaining host data', () => {
    const first = createSparqlCompletion({
      prefixes,
      predicates: [property('legacy')],
    });
    const second = createSparqlCompletion({ prefixes });
    const query = 'SELECT * WHERE { ?s ¦ }';
    expect(labels(first, query)).toEqual(['crm:legacy']);
    const properties = [property('one', 5)];
    first.setVocabulary({ properties, classes: [] });
    properties.push(property('notIndexed', 100));
    expect(labels(first, query)).toEqual(['crm:one']);
    expect(labels(second, query)).toContain('rdfs:label');
    first.setVocabulary({ properties: [], classes: [] });
    expect(labels(first, query)).toEqual([]);
    first.setVocabulary();
    expect(labels(first, query)).toEqual(['crm:legacy']);
    second.setVocabulary(vocabulary);
    second.setVocabulary();
    expect(labels(second, query)).toContain('rdfs:label');
  });

  it('ranks dataset counts, includes class-only properties, and leaves unknown namespaces as IRIs', () => {
    expect(labels(source(), 'SELECT * WHERE { ?s ¦ }')).toEqual([
      'crm:P_global',
      'crm:P_local',
      '<urn:unknown:property>',
      'crm:P_low',
      'crm:P_other',
      'crm:P_only',
    ]);
    expect(labels(source(), 'SELECT * WHERE { ?s crm:P_l¦ }')).toEqual([
      'crm:P_local',
      'crm:P_low',
    ]);
  });

  it.each([
    'SELECT * WHERE { ?s a ¦ }',
    'SELECT * WHERE { ?s rdf:type ¦ }',
    'PREFIX t: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> SELECT * WHERE { ?s t:type ¦ }',
    'SELECT * WHERE { ?s <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> ¦ }',
    'SELECT * WHERE { ?s a crm:E_Person, crm:¦ }',
  ])('suggests classes only after rdf:type: %s', (query) => {
    expect(labels(source(), query, 'class')).toEqual([
      'crm:E_Object',
      'crm:E_Person',
    ]);
    expect(labels(source(), query)).toEqual([]);
  });

  it.each([
    'SELECT * WHERE { ?s crm:P_local ¦ }',
    'PREFIX rdf: <urn:other:> SELECT * WHERE { ?s rdf:type ¦ }',
    'SELECT * WHERE { ?s ^rdf:type ¦ }',
    'SELECT * WHERE { ?s rdf:type/crm:P_local ¦ }',
    'SELECT * WHERE { FILTER(¦) }',
    'SELECT * WHERE { ?s ?p "a crm:¦" }',
    'SELECT * WHERE { # ?s a crm:¦\n }',
  ])('does not suggest classes in unrelated positions: %s', (query) => {
    expect(labels(source(), query, 'class')).toEqual([]);
  });

  it.each([
    'SELECT * WHERE { ?s a crm:E_Object ; crm:¦',
    'SELECT * WHERE { ?s rdf:type crm:E_Object ; crm:¦ ?o }',
    'SELECT * WHERE { ?s a <' + crm + 'E_Object> . $s crm:¦ ?o }',
    'SELECT * WHERE { ?s crm:¦ ?o . ?s a crm:E_Object }',
    'SELECT * WHERE { [ a crm:E_Object ; crm:¦ ?o ] ?p ?o }',
  ])(
    'ranks known class partitions first without duplicate global properties: %s',
    (query) => {
      expect(labels(source(), query)).toEqual([
        'crm:P_local',
        'crm:P_only',
        'crm:P_low',
        'crm:P_global',
        'crm:P_other',
      ]);
    },
  );

  it('uses the maximum local count across several classes', () => {
    expect(
      labels(
        source(),
        'SELECT * WHERE { ?s a crm:E_Object, crm:E_Person ; crm:¦ }',
      ),
    ).toEqual([
      'crm:P_other',
      'crm:P_local',
      'crm:P_low',
      'crm:P_only',
      'crm:P_global',
    ]);
  });

  it.each([
    'SELECT * WHERE { ?other a crm:E_Object . ?s crm:¦ ?o }',
    'SELECT * WHERE { OPTIONAL { ?s a crm:E_Object } ?s crm:¦ ?o }',
    'SELECT * WHERE { { ?s a crm:E_Object } UNION { ?s crm:¦ ?o } }',
    'SELECT * WHERE { { SELECT ?s WHERE { ?s a crm:E_Object } } ?s crm:¦ ?o }',
    'SELECT * WHERE { ?s a crm:E_Object ; ^crm:¦ ?o }',
    'SELECT * WHERE { ?s a crm:E_Object ; crm:P_local/crm:¦ ?o }',
  ])(
    'falls back to dataset-wide order for unrelated subjects/scopes/paths: %s',
    (query) => {
      expect(labels(source(), query)[0]).toBe('crm:P_global');
    },
  );

  it('recognizes declared class aliases and inserts safe class prefixes in one undoable edit', () => {
    const completionSource = source();
    expect(
      labels(
        completionSource,
        'PREFIX custom: <' +
          crm +
          '> SELECT * WHERE { ?s a custom:E_Object ; custom:¦ }',
      )[0],
    ).toBe('custom:P_local');
    const { state, pos, result } = complete(
      completionSource,
      'PREFIX crm: <urn:other:>\nSELECT * WHERE { ?s a crm2:E_¦Object }',
    );
    const view = new EditorView({ state, parent: document.body });
    views.push(view);
    const item = result?.options.find(
      (entry) => entry.label === 'crm2:E_Object',
    );
    if (!result || !item || typeof item.apply !== 'function')
      throw new Error('Missing class completion');
    item.apply(view, item, result.from, result.to ?? pos);
    expect(view.state.doc.toString()).toContain('PREFIX crm2: <' + crm + '>');
    expect(view.state.doc.toString()).toContain('?s a crm2:E_Object }');
    undo(view);
    expect(view.state.doc.toString()).toBe(state.doc.toString());
  });

  it('honors disabled catalog while keeping explicitly declared namespaces', () => {
    const disabled = createSparqlCompletion({ prefixes: false, vocabulary });
    expect(labels(disabled, 'SELECT * WHERE { ?s a ¦ }', 'class')[0]).toBe(
      '<' + crm + 'E_Object>',
    );
    expect(
      labels(
        disabled,
        'PREFIX custom: <' + crm + '> SELECT * WHERE { ?s a custom:¦ }',
        'class',
      )[0],
    ).toBe('custom:E_Object');
  });

  it('handles RKD-sized vocabulary partitions and preserves exact a keyword completion', () => {
    const properties = Array.from({ length: 440 }, (_, i) =>
      property('P_' + i, 440 - i),
    );
    const local = properties
      .slice(413)
      .map((term, i) => ({ ...term, entities: i }));
    const classes = Array.from({ length: 86 }, (_, i) => ({
      ...property('E_' + i, i),
      properties: i === 85 ? local : [],
    }));
    const completionSource = createSparqlCompletion({
      prefixes,
      vocabulary: { properties, classes },
    });
    const suggestions = labels(
      completionSource,
      'SELECT * WHERE { ?s a crm:E_85 ; crm:¦',
    );
    expect(suggestions).toHaveLength(440);
    expect(suggestions.slice(0, 27)).toEqual(
      local.map((term) => 'crm:' + term.iri.slice(crm.length)).reverse(),
    );
    expect(
      labels(completionSource, 'SELECT * WHERE { ?s a crm:¦', 'class'),
    ).toHaveLength(86);
    expect(
      complete(completionSource, 'SELECT * WHERE { ?s a¦').result?.options[0]
        ?.label,
    ).toBe('a');
  });

  it('validates updates atomically and reads input terms only during indexing', () => {
    let reads = 0;
    const completionSource = createSparqlCompletion({ prefixes });
    const properties = Array.from({ length: 440 }, (_, i) => ({
      get iri() {
        reads++;
        return crm + 'P_' + i;
      },
      entities: i,
    }));
    completionSource.setVocabulary({ properties, classes: [] });
    for (let i = 0; i < 10; i++)
      expect(labels(completionSource, 'SELECT * WHERE { ?s crm:¦ }')[0]).toBe(
        'crm:P_439',
      );
    expect(reads).toBe(440);
    for (const invalid of [
      { properties: [{ iri: 'bad' }], classes: [] },
      {
        properties: [],
        classes: [{ iri: crm + 'C', properties: [{ iri: 'bad' }] }],
      },
      { properties: [{ iri: crm + 'P', entities: -1 }], classes: [] },
      { properties: [], classes: [], namespaces: ['invalid'] },
    ])
      expect(() => completionSource.setVocabulary(invalid)).toThrow(
        'Invalid vocabulary',
      );
    expect(labels(completionSource, 'SELECT * WHERE { ?s crm:¦ }')[0]).toBe(
      'crm:P_439',
    );
  });
});

describe('editor vocabulary lifecycle', () => {
  it('updates live CodeMirror completion and prefix picker, preserves query/history and works across tabs', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const onQueryChange = vi.fn();
    const editor = createEditor(host, {
      executor: { execute: async () => ({ kind: 'boolean', value: true }) },
      query: 'SELECT * WHERE { ?s a crm:E_Object ; crm:',
      sparql: { prefixes },
      onQueryChange,
    });
    editors.push(editor);
    const dom = host.querySelector<HTMLElement>('.cm-editor');
    const view = dom && EditorView.findFromDOM(dom);
    if (!view) throw new Error('Missing CodeMirror view');
    const completed = async () => {
      view.dispatch({ selection: { anchor: view.state.doc.length } });
      startCompletion(view);
      await vi.waitFor(() =>
        expect(currentCompletions(view.state).length).toBeGreaterThan(0),
      );
      return currentCompletions(view.state)
        .filter((entry) => entry.type === 'property')
        .map((entry) => entry.label);
    };
    const initialQuery = editor.getQuery();
    editor.setVocabulary(vocabulary);
    expect((await completed()).slice(0, 3)).toEqual([
      'crm:P_local',
      'crm:P_only',
      'crm:P_low',
    ]);
    expect(editor.getQuery()).toBe(initialQuery);
    expect(onQueryChange).not.toHaveBeenCalled();
    // Open the actual Prefixes control by accessible name.
    const button = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Prefixes"]',
    );
    if (!button) throw new Error('Missing prefix picker');
    button.click();
    expect(
      host.querySelector('.ldforge-prefix-picker li strong')?.textContent,
    ).toBe('crm:');
    editor.setVocabulary({
      properties: [property('replacement', 1)],
      classes: [],
      namespaces: ['http://xmlns.com/foaf/0.1/'],
    });
    expect(currentCompletions(view.state)).toEqual([]);
    expect(
      host.querySelector('.ldforge-prefix-picker li strong')?.textContent,
    ).toBe('foaf:');
    expect(await completed()).toEqual(['crm:replacement']);
    view.dispatch({
      changes: { from: view.state.doc.length, insert: 'test' },
      userEvent: 'input.type',
    });
    editor.setVocabulary(vocabulary);
    expect(undo(view)).toBe(true);
    expect(editor.getQuery()).toBe(initialQuery);
    editor.setVocabulary({
      properties: [property('replacement', 1)],
      classes: [],
    });
    editor.getTabs().addTab({ query: 'SELECT * WHERE { ?s crm:' });
    expect(await completed()).toEqual(['crm:replacement']);
    onQueryChange.mockClear();
    editor.setVocabulary();
    expect(onQueryChange).not.toHaveBeenCalled();
    editor.getTabs()[0]?.activate();
    expect(editor.getQuery()).toBe(initialQuery);
  });
});
