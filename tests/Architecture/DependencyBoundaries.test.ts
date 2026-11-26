import { expect, test } from '@jest/globals';
import { readdirSync, readFileSync } from 'node:fs';
import {
  dirname, join, relative, resolve,
} from 'node:path';
import { preProcessFile } from 'typescript';

const sources = resolve(__dirname, '../../src');

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith('.ts') ? [path] : [];
  });
}

function imports(file: string) {
  const { importedFiles } = preProcessFile(readFileSync(file, 'utf8'), true, true);
  return importedFiles.map(({ fileName }) => (
    fileName.startsWith('.') ? relative(sources, resolve(dirname(file), fileName)) : fileName
  ));
}

test('core depends only on other core modules', () => {
  const violations = sourceFiles(join(sources, 'core')).flatMap((file) => (
    imports(file).filter((target) => !target.startsWith('core/')).map((target) => ({
      from: relative(sources, file), target,
    }))
  ));
  expect(violations).toEqual([]);
});

test('only HTTP composition imports a concrete transport adapter', () => {
  const violations = sourceFiles(join(sources, 'http')).flatMap((file) => {
    const from = relative(sources, file);
    if (from === 'http/index.ts' || from.startsWith('http/adapters/')) return [];
    return imports(file).filter((target) => (
      target.startsWith('http/adapters/') || target === 'http/index.js'
    )).map((target) => ({ from, target }));
  });
  expect(violations).toEqual([]);
});
