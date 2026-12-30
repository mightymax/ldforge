---
'@ldforge/editor': minor
---

Add loadVocabularyFromSparql() to build a dataset vocabulary from an explicit host-supplied SELECT query, using an endpoint or an existing QueryExecutor. Support cancellation, validate result bindings, and document endpoint timeout limitations of full-data aggregation on very large datasets. Related: #19.
