import type { HttpDefinition } from '../executor/http-contract.js';
import { compileQuery } from './query-field.js';

function compileHeaders(declaration: Readonly<Record<string, unknown>>) {
  return Object.entries(declaration).map(([key, name]) => {
    if (typeof name !== 'string') throw new TypeError(`Invalid header declaration: ${key}`);
    // Use the platform's header-name grammar during endpoint preparation.
    const probe = new Headers();
    try {
      probe.set(name, '');
    } catch (cause) {
      throw new TypeError(`Invalid header declaration: ${key}`, { cause });
    }
    return { key, name: name.toLowerCase() };
  });
}

export function compileHttpParameters(
  definition: Pick<HttpDefinition, 'query' | 'headerParams'>,
  pathKeys: ReadonlySet<string>,
) {
  const query = compileQuery(definition.query ?? {});
  const headerParams = compileHeaders(definition.headerParams ?? {});
  const keys = [...pathKeys, ...query.map(({ key }) => key), ...headerParams.map(({ key }) => key)];
  if (new Set(keys).size !== keys.length) throw new TypeError('Conflicting HTTP parameters');
  const queryNames = query.map(({ name }) => name);
  const headerNames = headerParams.map(({ name }) => name);
  if (new Set(queryNames).size !== queryNames.length
    || new Set(headerNames).size !== headerNames.length) {
    throw new TypeError('Conflicting HTTP parameter names');
  }
  return { query, headerParams, keys };
}
