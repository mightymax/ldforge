# @ldforge/renderers

## 1.1.3

### Patch Changes

- c9a5957: Follow the browser's light or dark preference in the editor and results, with readable SPARQL and JSON syntax colors. Hosts can override the scheme through `--ldforge-color-scheme`. The demo site lets visitors choose System, Light, or Dark and remembers their choice across pages.
- c9a5957: Use three lines and a chevron for the table button that opens resource details. The chevron points up while the details are open.

## 1.1.2

### Patch Changes

- b2b5313: Add shared SPARQL, RDF and linked-data npm keywords plus package-specific keywords to improve package discoverability.
- Updated dependencies [b2b5313]
  - @ldforge/core@1.0.2

## 1.1.1

### Patch Changes

- 5dea99e: Change the LDForge license from EUPL-1.2 to MIT. Update package license metadata, bundled LICENSE files and license documentation. Third-party dependencies retain their own licenses.
- Updated dependencies [5dea99e]
  - @ldforge/core@1.0.1

## 1.1.0

### Minor Changes

- 6c49ebc: Show tables at full height by default instead of inside a capped result panel. Add scroll: true and per-query table-scroll/table-height configuration, with Plugin wizard controls, to opt into a bounded viewport and large-result virtualization. Restore shared result-panel sizing when leaving the table. Update the renderer guide and packaged editor API documentation with defaults, validation, accessibility and performance considerations.
