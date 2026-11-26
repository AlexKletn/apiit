import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const require = createRequire(import.meta.url);
const run = promisify(execFile);
const root = fileURLToPath(new URL('../../', import.meta.url));
const directory = mkdtempSync(join(tmpdir(), 'apiit-package-'));
const cache = join(directory, 'cache');

async function npm(cwd, ...args) {
  const { stdout } = await run('npm', [...args, '--cache', cache], { cwd, encoding: 'utf8' });
  return stdout;
}

try {
  const [archive] = JSON.parse(await npm(root, 'pack', '--ignore-scripts', '--json', '--pack-destination', directory));
  await npm(directory, 'install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', join(directory, archive.filename));
  const manifestPath = join(directory, 'node_modules', 'apiit', 'package.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.type, 'module');
  assert.deepEqual(manifest.dependencies ?? {}, {});
  assert.equal(manifest.sideEffects, false);
  assert.deepEqual(Object.keys(manifest.exports).sort(), [
    '.', './core', './http', './http/fetch', './streams', './testing',
  ]);
  assert.ok(archive.files.every(({ path }) => (
    path.startsWith('dist/') || ['README.md', 'LICENSE', 'package.json'].includes(path)
  )), 'Unexpected file in the runtime package');
  Object.values(manifest.exports).forEach((entry) => {
    assert.deepEqual(Object.keys(entry).sort(), ['import', 'types']);
    assert.match(entry.import, /\.js$/);
    assert.match(entry.types, /\.d\.ts$/);
  });

  copyFileSync(new URL('./consumer.mts', import.meta.url), join(directory, 'consumer.mts'));
  await run(process.execPath, [
    require.resolve('typescript/bin/tsc'), '--strict', '--target', 'ES2022',
    '--module', 'NodeNext', '--types', 'node', '--typeRoots', join(root, 'node_modules', '@types'), 'consumer.mts',
  ], { cwd: directory });
  await run(process.execPath, ['consumer.mjs'], { cwd: directory });
  console.log('Packed Apiit passed ESM runtime and public TypeScript declaration checks.');
} catch (cause) {
  console.error(cause.stderr || cause.stdout || cause);
  process.exitCode = 1;
} finally {
  rmSync(directory, { recursive: true, force: true });
}
