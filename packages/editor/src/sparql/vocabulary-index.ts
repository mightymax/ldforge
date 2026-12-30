import { isAbsoluteIri } from './vocabulary.js';
import type { Vocabulary, VocabularyProperty } from './vocabulary.js';

export interface NamespaceMatch {
  readonly prefix: string;
  readonly namespace: string;
  readonly local: string;
}
export interface IndexedTerm {
  readonly iri: string;
  readonly description: string | undefined;
  readonly entities: number | undefined;
  readonly match?: NamespaceMatch;
}
export function localName(iri: string, namespace: string): string | undefined {
  if (!iri.startsWith(namespace)) return;
  const local = iri.slice(namespace.length);
  return /^[A-Za-z_][\w.-]*[\w-]$|^[A-Za-z_]$/.test(local) ? local : undefined;
}

/** Resolve catalog names once per vocabulary, not for each term on each keystroke. */
export function createTermIndexer(catalog: Readonly<Record<string, string>>) {
  const namespaces = Object.entries(catalog).sort(
    (a, b) => b[1].length - a[1].length,
  );
  return (term: VocabularyProperty): IndexedTerm => {
    const { iri, description, entities } = term;
    if (!isAbsoluteIri(iri)) throw new Error(`Invalid vocabulary IRI: ${iri}`);
    if (entities !== undefined && (!Number.isFinite(entities) || entities < 0))
      throw new Error(`Invalid vocabulary entities: ${entities}`);
    for (const [prefix, namespace] of namespaces) {
      const local = localName(iri, namespace);
      if (local)
        return {
          iri,
          description,
          entities,
          match: { prefix, namespace, local },
        };
    }
    return { iri, description, entities };
  };
}

export function ranked(terms: readonly IndexedTerm[]): IndexedTerm[] {
  const unique = new Map<string, IndexedTerm>();
  for (const term of terms) {
    const previous = unique.get(term.iri);
    if (!previous || (term.entities ?? -1) > (previous.entities ?? -1))
      unique.set(term.iri, term);
  }
  return [...unique.values()].sort(
    (a, b) => (b.entities ?? -1) - (a.entities ?? -1),
  );
}

export function indexVocabulary(
  vocabulary: Vocabulary,
  indexTerm: (term: VocabularyProperty) => IndexedTerm,
) {
  const properties = vocabulary.properties.map(indexTerm);
  const classes = new Map<string, IndexedTerm[]>();
  const classTerms: IndexedTerm[] = [];
  for (const item of vocabulary.classes) {
    classTerms.push(indexTerm(item));
    const local = (item.properties ?? []).map(indexTerm);
    classes.set(item.iri, ranked([...(classes.get(item.iri) ?? []), ...local]));
    // Class-only partitions are useful globally too, but their counts are not
    // dataset-wide counts and must not be used to rank the global list.
    for (const term of local) properties.push({ ...term, entities: undefined });
  }
  const namespaces = [...new Set(vocabulary.namespaces ?? [])];
  for (const namespace of namespaces) {
    if (!isAbsoluteIri(namespace))
      throw new Error(`Invalid vocabulary namespace: ${namespace}`);
  }
  return {
    properties: ranked(properties),
    classes: ranked(classTerms),
    byClass: classes,
    namespaces,
  };
}
