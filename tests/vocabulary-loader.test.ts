import { describe, expect, it, vi } from 'vitest';
import {
  loadVocabularyFromSparql,
  createSparqlCompletion,
} from '@ldforge/editor';
import type {
  Binding,
  BindingTerm,
  QueryExecutor,
  QueryResult,
} from '@ldforge/core';

const query =
  'SELECT ?kind ?class ?property ?namespace ?entities WHERE { ?s ?p ?o }';
const iri = (value: string): BindingTerm => ({ type: 'uri', value });
const literal = (value: string): BindingTerm => ({ type: 'literal', value });
const row = (kind: string, values: Binding = {}): Binding => ({
  kind: literal(kind),
  ...values,
});
function result(bindings: readonly Binding[]): QueryResult {
  return {
    kind: 'bindings',
    variables: ['kind', 'class', 'property', 'namespace', 'entities'],
    bindings,
  };
}
function executor(bindings: readonly Binding[]): QueryExecutor {
  return { execute: vi.fn(async () => result(bindings)) };
}

describe('loadVocabularyFromSparql', () => {
  it('builds a complete snapshot, deduplicates by highest count and preserves missing counts', async () => {
    const source = executor([
      row('class-property', {
        class: iri('urn:Class'),
        property: iri('urn:local'),
        entities: literal('30'),
      }),
      row('class-property', {
        class: iri('urn:Class'),
        property: iri('urn:local'),
        entities: literal('20'),
      }),
      row('class', { class: iri('urn:Class'), entities: literal('100') }),
      row('class', { class: iri('urn:Class'), entities: literal('100') }),
      row('property', { property: iri('urn:local'), entities: literal('300') }),
      row('property', { property: iri('urn:local'), entities: literal('200') }),
      row('property', { property: iri('urn:unknown') }),
      row('property', {
        property: iri('urn:zero'),
        entities: literal('0'),
        description: literal('No instances'),
      }),
      row('class-property', {
        class: iri('urn:OnlyLocal'),
        property: iri('urn:onlyLocal'),
      }),
      row('namespace', { namespace: iri('urn:') }),
      row('namespace', { namespace: iri('urn:') }),
    ]);
    const vocabulary = await loadVocabularyFromSparql({
      query,
      executor: source,
    });
    expect(vocabulary).toEqual({
      properties: [
        { iri: 'urn:local', entities: 300 },
        { iri: 'urn:zero', entities: 0, description: 'No instances' },
        { iri: 'urn:unknown' },
      ],
      classes: [
        {
          iri: 'urn:Class',
          entities: 100,
          properties: [{ iri: 'urn:local', entities: 30 }],
        },
        { iri: 'urn:OnlyLocal', properties: [{ iri: 'urn:onlyLocal' }] },
      ],
      namespaces: ['urn:'],
    });
    expect(source.execute).toHaveBeenCalledExactlyOnceWith({
      query,
      signal: expect.any(AbortSignal),
    });
    expect(() => createSparqlCompletion({ vocabulary })).not.toThrow();
  });

  it('supports direct HTTP options and sends exactly the host query', async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({
        head: { vars: ['kind', 'property', 'entities'] },
        results: {
          bindings: [
            row('property', {
              property: iri('urn:p'),
              entities: literal('1e3'),
            }),
          ],
        },
      }),
    );
    const controller = new AbortController();
    const vocabulary = await loadVocabularyFromSparql({
      query,
      endpoint: 'https://example.org/sparql',
      method: 'GET',
      headers: { Authorization: 'Bearer test-token' },
      fetch: fetcher,
      signal: controller.signal,
    });
    const [url, options] = fetcher.mock.calls[0] ?? [];
    expect(new URL(String(url)).searchParams.get('query')).toBe(query);
    expect(options?.method).toBe('GET');
    expect(new Headers(options?.headers).get('Authorization')).toBe(
      'Bearer test-token',
    );
    expect(options?.signal).toBe(controller.signal);
    expect(vocabulary.properties).toEqual([{ iri: 'urn:p', entities: 1000 }]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('returns an empty snapshot for a valid SELECT with no rows', async () => {
    expect(
      await loadVocabularyFromSparql({ query, executor: executor([]) }),
    ).toEqual({ properties: [], classes: [], namespaces: [] });
  });

  it.each([
    row('unknown'),
    {},
    row('property'),
    row('class-property', { property: iri('urn:p') }),
    row('namespace', { namespace: literal('urn:') }),
    row('class', { class: iri('relative') }),
    row('property', { property: { type: 'bnode', value: 'p' } }),
    row('property', {
      property: iri('urn:p'),
      description: iri('urn:description'),
    }),
    ...['-1', 'NaN', 'Infinity', '1e9999', '', ' ', '0x10', 'lots'].map(
      (value) =>
        row('property', { property: iri('urn:p'), entities: literal(value) }),
    ),
    row('property', { property: iri('urn:p'), entities: iri('urn:3') }),
    row('property', {
      property: iri('urn:p'),
      entities: { type: 'literal', value: '3', 'xml:lang': 'en' },
    }),
  ])('rejects invalid rows with a row-specific error: %j', async (invalid) => {
    await expect(
      loadVocabularyFromSparql({
        query,
        executor: executor([
          row('property', { property: iri('urn:valid') }),
          invalid,
        ]),
      }),
    ).rejects.toThrow('Invalid vocabulary row 2:');
  });

  it.each<QueryResult>([
    { kind: 'boolean', value: true },
    { kind: 'graph', triples: [] },
    { kind: 'bindings', variables: ['property'], bindings: [] },
  ])('rejects results without the SELECT contract: %j', async (output) => {
    await expect(
      loadVocabularyFromSparql({
        query,
        executor: { execute: async () => output },
      }),
    ).rejects.toThrow('SELECT bindings with a ?kind column');
  });

  it('propagates HTTP errors without retrying', async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () => new Response('Timed out', { status: 504 }),
    );
    await expect(
      loadVocabularyFromSparql({
        query,
        endpoint: 'https://example.org/sparql',
        fetch: fetcher,
      }),
    ).rejects.toThrow('HTTP 504');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('does not execute an already aborted request and rejects a late response after abort', async () => {
    const controller = new AbortController();
    const source = executor([]);
    controller.abort();
    await expect(
      loadVocabularyFromSparql({
        query,
        executor: source,
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(source.execute).not.toHaveBeenCalled();

    const second = new AbortController();
    let resolve!: (value: QueryResult) => void;
    const pending = loadVocabularyFromSparql({
      query,
      signal: second.signal,
      executor: {
        execute: () =>
          new Promise((done) => {
            resolve = done;
          }),
      },
    });
    second.abort();
    resolve(result([]));
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('rejects ambiguous transport options and empty queries before making requests', async () => {
    const source = executor([]);
    await expect(
      // @ts-expect-error Endpoint and executor are mutually exclusive.
      loadVocabularyFromSparql({
        query,
        endpoint: 'https://example.org',
        executor: source,
      }),
    ).rejects.toThrow('either');
    // @ts-expect-error A transport is required.
    await expect(loadVocabularyFromSparql({ query })).rejects.toThrow('either');
    await expect(
      loadVocabularyFromSparql({ query: '  ', executor: source }),
    ).rejects.toThrow('empty');
    expect(source.execute).not.toHaveBeenCalled();
  });
});
