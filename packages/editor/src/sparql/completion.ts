import { pickedCompletion } from '@codemirror/autocomplete';
import type {
  Completion,
  CompletionContext,
  CompletionResult,
} from '@codemirror/autocomplete';
import type { EditorState } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import {
  analyzeSparqlCursor,
  parseTree,
  prefixDeclarations,
  queryVariables,
} from './analysis.js';
import { defaultPredicates, namespaceCatalog } from './vocabulary.js';
import type { SparqlOptions, Vocabulary } from './vocabulary.js';
import { classContext } from './class-context.js';
import {
  createTermIndexer,
  indexVocabulary,
  localName,
  ranked,
} from './vocabulary-index.js';
import type { IndexedTerm } from './vocabulary-index.js';

export function prefixEdit(
  state: EditorState,
  prefix: string,
  iri: string,
): { from: number; insert: string } {
  let at = state.sliceDoc(0, 1) === '\uFEFF' ? 1 : 0;
  // Keep leading comments/directives ahead of the first PREFIX declaration.
  const source = state.doc.toString();
  while (at < source.length) {
    const end = source.indexOf('\n', at);
    const next = end < 0 ? source.length : end + 1;
    const line = source.slice(at, next).trim();
    if (line && !line.startsWith('#')) break;
    at = next;
  }
  parseTree(state).iterate({
    enter(node) {
      if (node.name === 'BaseDecl' || node.name === 'PrefixDecl')
        at = Math.max(at, node.to);
    },
  });
  // Insert after the declaration's line ending (and any trailing comment),
  // rather than before it and leaving an extra blank line on every insertion.
  const lineEnd = source.indexOf('\n', at);
  if (lineEnd >= 0 && /^[ \t]*(?:#[^\n]*)?$/.test(source.slice(at, lineEnd)))
    at = lineEnd + 1;
  return {
    from: at,
    insert: `${at > 0 && state.sliceDoc(at - 1, at) !== '\n' ? '\n' : ''}PREFIX ${prefix}: <${iri}>\n`,
  };
}

export function addPrefix(
  view: EditorView,
  preferred: string,
  iri: string,
): string {
  namespaceCatalog({ prefixes: { [preferred]: iri } });
  const declared = prefixDeclarations(view.state);
  const existing = declared.find((entry) => entry.iri === iri);
  if (existing) return existing.prefix;
  let prefix = preferred;
  let number = 2;
  while (declared.some((entry) => entry.prefix === prefix))
    prefix = `${preferred || 'ns'}${number++}`;
  view.dispatch({
    changes: prefixEdit(view.state, prefix, iri),
    userEvent: 'input.prefix',
  });
  return prefix;
}

function compactTerms(state: EditorState) {
  // Document declarations can change independently of the dataset. Resolve
  // them once per request; the catalog match was precomputed at indexing time.
  const declared = new Map(
    prefixDeclarations(state).map(({ prefix, iri }) => [prefix, iri]),
  );
  const namespaces = [...declared].sort((a, b) => b[1].length - a[1].length);
  return (
    term: IndexedTerm,
  ): { label: string; prefix?: string; namespace?: string } => {
    const match = term.match;
    for (const [prefix, namespace] of namespaces) {
      if (match && namespace.length < match.namespace.length) break;
      const local = localName(term.iri, namespace);
      if (local) return { label: `${prefix}:${local}` };
    }
    if (!match) return { label: `<${term.iri}>` };
    let prefix = match.prefix;
    let suffix = 2;
    while (declared.has(prefix) && declared.get(prefix) !== match.namespace)
      prefix = `${match.prefix || 'ns'}${suffix++}`;
    return {
      label: `${prefix}:${match.local}`,
      prefix,
      namespace: match.namespace,
    };
  };
}

function applyTerm(
  view: EditorView,
  completion: Completion,
  from: number,
  to: number,
  indexed: IndexedTerm,
): void {
  const term = compactTerms(view.state)(indexed);
  const declaration =
    term.prefix !== undefined && term.namespace
      ? prefixEdit(view.state, term.prefix, term.namespace)
      : undefined;
  const changes = [
    ...(declaration ? [declaration] : []),
    { from, to, insert: term.label },
  ];
  view.dispatch({
    changes,
    selection: {
      anchor:
        from +
        term.label.length +
        (declaration && declaration.from <= from
          ? declaration.insert.length
          : 0),
    },
    annotations: pickedCompletion.of(completion),
    userEvent: 'input.complete',
  });
}

export interface SparqlCompletionSource {
  (context: CompletionContext): CompletionResult | null;
  /** Replace the dataset snapshot; undefined restores configured/built-in predicates. */
  setVocabulary(vocabulary?: Vocabulary): void;
  /** Namespace IRIs supplied by the host, in input order. */
  getNamespaces(): readonly string[];
}

export function createSparqlCompletion(
  options: SparqlOptions = {},
): SparqlCompletionSource {
  const catalog = namespaceCatalog(options);
  const indexTerm = createTermIndexer(catalog);
  const catalogMap = new Map(Object.entries(catalog));
  const predicates = (options.predicates ?? defaultPredicates).map(indexTerm);
  let dataset = options.vocabulary
    ? indexVocabulary(options.vocabulary, indexTerm)
    : undefined;

  function source(context: CompletionContext): CompletionResult | null {
    const analysis = analyzeSparqlCursor(context.state, context.pos);
    const { context: cursor, range } = analysis;
    if (cursor.blocked) return null;
    if (!context.explicit && !range.text) return null;
    const completions: Completion[] = [];
    const variablePrefix = range.text.startsWith('$') ? '$' : '?';
    if (!range.text || /^[?$]/.test(range.text)) {
      for (const variable of queryVariables(context.state, context.pos))
        completions.push({
          label: `${variablePrefix}${variable}`,
          type: 'variable',
        });
    }
    if (!/^[?$]/.test(range.text)) {
      const predicate = cursor.position === 'predicate';
      const declared =
        dataset && (predicate || cursor.position === 'object')
          ? new Map(
              prefixDeclarations(context.state).map(({ prefix, iri }) => [
                prefix,
                iri,
              ]),
            )
          : undefined;
      const semantic = declared
        ? classContext(
            analysis,
            (prefix) => declared.get(prefix) ?? catalogMap.get(prefix),
          )
        : undefined;
      if (predicate || semantic?.typeObject) {
        const compact = compactTerms(context.state);
        function completion(
          term: IndexedTerm,
          type: 'property' | 'class',
          label = compact(term).label,
        ): Completion {
          return {
            label,
            type,
            detail:
              term.entities === undefined
                ? (term.description ?? term.iri)
                : `${term.entities.toLocaleString('en')} entities`,
            apply: (view, chosen, from, to) =>
              applyTerm(view, chosen, from, to, term),
          };
        }
        if (dataset) {
          const seen = new Set<string>();
          const candidates: Completion[] = [];
          // Class partitions are already ordered by their own counts. Keep
          // their union ahead of dataset-wide suggestions, without duplicates.
          const partitions =
            semantic?.classes.flatMap((iri) => {
              const partition = dataset?.byClass.get(iri);
              return partition ? [partition] : [];
            }) ?? [];
          const specific =
            partitions.length > 1
              ? ranked(partitions.flat())
              : (partitions[0] ?? []);
          const terms = predicate
            ? [...specific, ...dataset.properties]
            : dataset.classes;
          const needle = range.text.toLowerCase();
          for (const term of terms) {
            if (seen.has(term.iri)) continue;
            seen.add(term.iri);
            const label = compact(term).label;
            if (label.toLowerCase().includes(needle))
              candidates.push(
                completion(term, predicate ? 'property' : 'class', label),
              );
          }
          if (predicate && 'a'.startsWith(needle)) {
            const typeKeyword = {
              label: 'a',
              type: 'keyword',
              detail: 'rdf:type',
            };
            if (needle === 'a') candidates.unshift(typeKeyword);
            else candidates.push(typeKeyword);
          }
          // CodeMirror's fuzzy score would reorder frequency-ranked results.
          // Filter this dataset list ourselves, retaining its explicit order.
          candidates.push(...completions);
          return candidates.length
            ? {
                from: range.from,
                to: range.to,
                options: candidates,
                filter: false,
              }
            : null;
        }
        if (predicate) {
          completions.push({ label: 'a', type: 'keyword', detail: 'rdf:type' });
          completions.push(
            ...predicates.map((term) => completion(term, 'property')),
          );
        }
      }
    }
    if (!/^[?$]/.test(range.text)) {
      const keywords =
        cursor.position === 'expression'
          ? [
              'BOUND',
              'STR',
              'LANG',
              'LANGMATCHES',
              'REGEX',
              'CONTAINS',
              'IF',
              'COALESCE',
              'EXISTS',
              'isIRI',
              'isLiteral',
            ]
          : cursor.position === 'other' || cursor.position === 'subject'
            ? [
                'SELECT',
                'ASK',
                'WHERE',
                'FILTER',
                'OPTIONAL',
                'SERVICE',
                'GRAPH',
                'BIND',
                'VALUES',
                'UNION',
                'MINUS',
                'LIMIT',
                'ORDER BY',
                'GROUP BY',
              ]
            : [];
      completions.push(
        ...keywords.map((label) => ({ label, type: 'keyword' })),
      );
    }
    return completions.length
      ? { from: range.from, to: range.to, options: completions }
      : null;
  }
  return Object.assign(source, {
    setVocabulary(vocabulary?: Vocabulary) {
      dataset = vocabulary ? indexVocabulary(vocabulary, indexTerm) : undefined;
    },
    getNamespaces: () => [...(dataset?.namespaces ?? [])],
  });
}
