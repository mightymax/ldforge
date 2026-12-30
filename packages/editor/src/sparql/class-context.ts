import type { SyntaxNode } from '@lezer/common';
import { ancestors, type analyzeSparqlCursor } from './analysis.js';
import { defaultPrefixes } from './vocabulary.js';

const rdfType = defaultPrefixes.rdf + 'type';
const triples = ['TriplesSameSubjectPath', 'TriplesSameSubject'];
const lists = ['PropertyListPathNotEmpty', 'PropertyListNotEmpty'];
const verbs = ['VerbPath', 'Verb', 'VerbSimple'];
const objects = ['ObjectListPath', 'ObjectList'];

/** Use the recovered syntax tree: the cursor marker has the same role as a real IRI. */
export function classContext(
  analysis: ReturnType<typeof analyzeSparqlCursor>,
  namespaceFor: (prefix: string) => string | undefined,
): { typeObject: boolean; classes: string[] } {
  const { node, probe, tree, context } = analysis;
  const text = (part: SyntaxNode) => probe.slice(part.from, part.to).trim();
  function iri(value: string): string | undefined {
    if (/^<[^<>]+>$/.test(value)) return value.slice(1, -1);
    const colon = value.indexOf(':');
    if (colon < 0 || /\s/.test(value)) return;
    const namespace = namespaceFor(value.slice(0, colon));
    if (namespace !== undefined) return namespace + value.slice(colon + 1);
  }
  const isType = (verb: SyntaxNode) =>
    text(verb) === 'a' || iri(text(verb)) === rdfType;
  const chain = ancestors(node);
  const owner = chain.find((part) => lists.includes(part.name));
  if (!owner) return { typeObject: false, classes: [] };
  if (context.position === 'object') {
    const objectList = chain.find((part) => objects.includes(part.name));
    if (!objectList || objectList.parent?.from !== owner.from)
      return { typeObject: false, classes: [] };
    const previous = objectList.prevSibling;
    return {
      typeObject:
        !!previous && verbs.includes(previous.name) && isType(previous),
      classes: [],
    };
  }
  if (context.position !== 'predicate')
    return { typeObject: false, classes: [] };
  const verb = chain.find((part) => verbs.includes(part.name));
  // Do not assume subject class properties describe the other end of a path.
  if (!verb || text(verb) !== '<urn:ldforge:cursor>')
    return { typeObject: false, classes: [] };

  const found = new Set<string>();
  function collect(list: SyntaxNode) {
    for (let child = list.firstChild; child; child = child.nextSibling) {
      if (!verbs.includes(child.name) || !isType(child)) continue;
      const next = child.nextSibling;
      if (!next || !objects.includes(next.name)) continue;
      for (let object = next.firstChild; object; object = object.nextSibling) {
        if (!['ObjectPath', 'Object'].includes(object.name)) continue;
        const value = iri(text(object));
        if (value) found.add(value);
      }
    }
  }
  collect(owner);
  // Other triples with the same subject in the same graph pattern are also
  // useful. Never mix sibling OPTIONAL/UNION/GRAPH/SERVICE or subquery scopes.
  const triple = chain.find((part) => triples.includes(part.name));
  const topList = triple?.getChild(owner.name);
  const subject = triple?.getChild('VarOrTerm');
  const scope = chain.find((part) => part.name === 'GroupGraphPattern');
  const canonical = (part: SyntaxNode) => {
    const value = text(part);
    return /^[?$]/.test(value) ? '?' + value.slice(1) : iri(value);
  };
  if (triple && topList?.from === owner.from && subject && scope) {
    const key = canonical(subject);
    if (key)
      tree.iterate({
        from: scope.from,
        to: scope.to,
        enter(ref) {
          const part = ref.node;
          if (part.name === 'GroupGraphPattern' && part.from !== scope.from)
            return false;
          if (!triples.includes(part.name) || part.from === triple.from) return;
          const other = part.getChild('VarOrTerm');
          if (!other || canonical(other) !== key) return;
          for (const name of lists) {
            const list = part.getChild(name);
            if (list) collect(list);
          }
        },
      });
  }
  return { typeObject: false, classes: [...found] };
}
