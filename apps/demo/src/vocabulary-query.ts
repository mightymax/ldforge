// Explicit opt-in inventory of the endpoint's default graph. This aggregation
// scans data and can exceed endpoint time limits on very large datasets.
export const vocabularyQuery = `SELECT ?kind ?class ?property (COUNT(DISTINCT ?subject) AS ?entities)
WHERE {
  {
    ?subject ?property ?value .
    BIND("property" AS ?kind)
  }
  UNION
  {
    ?subject a ?class .
    BIND("class" AS ?kind)
  }
  UNION
  {
    ?subject a ?class ; ?property ?value .
    BIND("class-property" AS ?kind)
  }
}
GROUP BY ?kind ?class ?property
ORDER BY ?kind ?class DESC(?entities)`;
