import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { URL, fileURLToPath } from 'node:url';
import process from 'node:process';

const root = fileURLToPath(new URL('../', import.meta.url));
const directory = mkdtempSync(`${root}.tmp-api-docs-`);
try {
  const examples = ['overview', 'configuration'].flatMap((page) => {
    const source = readFileSync(
      new URL(`../docs/api/${page}.md`, import.meta.url),
      'utf8',
    );
    return [...source.matchAll(/<!-- typecheck -->\s*```ts\n([\s\S]*?)```/g)];
  });
  if (!examples.length) throw new Error('Missing typed API examples.');
  const files = examples.map((match, index) => {
    const file = `${directory}/example-${index}.ts`;
    writeFileSync(file, match[1]);
    return file;
  });
  execFileSync(
    process.execPath,
    [
      fileURLToPath(
        new URL('../node_modules/typescript/bin/tsc', import.meta.url),
      ),
      '--noEmit',
      '--strict',
      '--noUncheckedIndexedAccess',
      '--exactOptionalPropertyTypes',
      '--module',
      'NodeNext',
      '--moduleResolution',
      'NodeNext',
      '--target',
      'ES2022',
      '--lib',
      'ES2022,DOM,DOM.Iterable',
      ...files,
    ],
    { stdio: 'inherit' },
  );
  process.stdout.write(
    `${files.length} API documentation examples typecheck against built package declarations.\n`,
  );
} finally {
  rmSync(directory, { recursive: true, force: true });
}
