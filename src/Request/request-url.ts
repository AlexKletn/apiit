import type { ParamsSerializer } from './types';

function appendParam(query: URLSearchParams, key: string, value: unknown): void {
  if (value == null) return;
  if (value instanceof Date) query.append(key, value.toISOString());
  else if (typeof value === 'object') {
    Object.entries(value).forEach(([field, item]) => appendParam(query, `${key}[${field}]`, item));
  } else query.append(key, String(value));
}

function serializeParams(params: Record<string, unknown>): URLSearchParams {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value.forEach((item) => appendParam(query, `${key}[]`, item));
    } else {
      appendParam(query, key, value);
    }
  });
  return query;
}

export function requestUrl(
  path: string,
  baseURL = '',
  params: Record<string, unknown> = {},
  serialize: ParamsSerializer = serializeParams,
): string {
  const url = !baseURL || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(path)
    ? path
    : `${baseURL.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
  const query = serialize(params).toString().replace(/^\?/, '');
  if (!query) return url;

  const hashIndex = url.indexOf('#');
  const address = hashIndex === -1 ? url : url.slice(0, hashIndex);
  const hash = hashIndex === -1 ? '' : url.slice(hashIndex);
  let separator = address.includes('?') ? '&' : '?';
  if (/[?&]$/.test(address)) separator = '';
  return `${address}${separator}${query}${hash}`;
}
