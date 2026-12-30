import { createHttpExecutor } from '@ldforge/core';
import type { HttpExecutorOptions, QueryExecutor } from '@ldforge/core';
import { isAbsoluteIri } from './vocabulary.js';
import type { Vocabulary, VocabularyProperty } from './vocabulary.js';

/** Execute an explicit, host-selected SELECT query; no automatic discovery. */
export type LoadVocabularyFromSparqlOptions = {
  readonly query: string;
  readonly signal?: AbortSignal;
} & (
  | (HttpExecutorOptions & { readonly executor?: never })
  | {
      readonly executor: QueryExecutor;
      readonly endpoint?: never;
      readonly method?: never;
      readonly headers?: never;
      readonly fetch?: never;
    }
);

/**
 * Load kind/class/property/namespace/entities bindings as a dataset vocabulary.
 * Aggregating the actual data can time out on large datasets. Prefer cached or
 * precomputed metadata there; this helper does not retry, sample or edit queries.
 */
export async function loadVocabularyFromSparql(
  options: LoadVocabularyFromSparqlOptions,
): Promise<Vocabulary> {
  const signal = options.signal ?? new AbortController().signal;
  signal.throwIfAborted();
  if (!options.query.trim())
    throw new Error('Vocabulary query must not be empty.');
  if ((options.endpoint !== undefined) === (options.executor !== undefined))
    throw new Error('Provide either a vocabulary endpoint or an executor.');
  const executor =
    options.endpoint !== undefined
      ? createHttpExecutor(options)
      : options.executor;
  const result = await executor.execute({ query: options.query, signal });
  signal.throwIfAborted();
  if (result.kind !== 'bindings' || !result.variables.includes('kind'))
    throw new Error(
      'Vocabulary query must return SELECT bindings with a ?kind column.',
    );

  const properties = new Map<string, VocabularyProperty>();
  const classes = new Map<string, VocabularyProperty>();
  const byClass = new Map<string, Map<string, VocabularyProperty>>();
  const namespaces = new Set<string>();

  function merge(
    terms: Map<string, VocabularyProperty>,
    term: VocabularyProperty,
  ) {
    const previous = terms.get(term.iri);
    const entities = Math.max(previous?.entities ?? -1, term.entities ?? -1);
    const description = previous?.description ?? term.description;
    terms.set(term.iri, {
      iri: term.iri,
      ...(entities >= 0 ? { entities } : {}),
      ...(description !== undefined ? { description } : {}),
    });
  }
  for (const [index, row] of result.bindings.entries()) {
    function invalid(message: string): never {
      throw new Error(`Invalid vocabulary row ${index + 1}: ${message}`);
    }
    function iri(name: string): string {
      const term = row[name];
      if (!term || term.type !== 'uri' || !isAbsoluteIri(term.value))
        invalid(`?${name} must be an absolute IRI.`);
      return term.value;
    }
    function literal(name: string): string | undefined {
      const term = row[name];
      if (!term) return;
      if (term.type !== 'literal' && term.type !== 'typed-literal')
        invalid(`?${name} must be a literal.`);
      return term.value;
    }
    function property(name: string): VocabularyProperty {
      const value = literal('entities');
      let entities: number | undefined;
      if (value !== undefined) {
        entities = Number(value);
        if (
          !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value) ||
          !Number.isFinite(entities) ||
          entities < 0 ||
          row.entities?.['xml:lang']
        )
          invalid('?entities must be a non-negative finite numeric literal.');
      }
      const description = literal('description');
      return {
        iri: iri(name),
        ...(entities !== undefined ? { entities } : {}),
        ...(description !== undefined ? { description } : {}),
      };
    }
    const kind = literal('kind');
    if (kind === 'property') merge(properties, property('property'));
    else if (kind === 'class') merge(classes, property('class'));
    else if (kind === 'class-property') {
      const classIri = iri('class');
      if (!classes.has(classIri)) classes.set(classIri, { iri: classIri });
      let partition = byClass.get(classIri);
      if (!partition) byClass.set(classIri, (partition = new Map()));
      merge(partition, property('property'));
    } else if (kind === 'namespace') namespaces.add(iri('namespace'));
    else invalid('?kind must be property, class, class-property or namespace.');
  }
  const ranked = (terms: Map<string, VocabularyProperty>) =>
    [...terms.values()].sort((a, b) => (b.entities ?? -1) - (a.entities ?? -1));
  return {
    properties: ranked(properties),
    classes: ranked(classes).map((term) => {
      const partition = byClass.get(term.iri);
      return {
        ...term,
        ...(partition ? { properties: ranked(partition) } : {}),
      };
    }),
    namespaces: [...namespaces],
  };
}
