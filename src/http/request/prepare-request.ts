import type { BodyCodec } from '../codecs/body-codec.js';
import { json } from '../codecs/json.js';
import type { HttpDefinition, HttpOptions } from '../executor/http-contract.js';
import type { HttpRequest } from '../ports/transport.js';
import { compileBodySource } from './body-source.js';
import { compilePath } from './path-template.js';
import { compileQuery } from './query-field.js';

function fields(input: unknown): Record<string, unknown> {
  const data: Record<string, unknown> = Object.create(null);
  if (input && typeof input === 'object') {
    const prototype: unknown = Object.getPrototypeOf(input);
    if (prototype === Object.prototype || prototype === null) {
      Object.entries(input).forEach(([key, value]) => {
        if (value !== undefined) data[key] = value;
      });
    }
  }
  return data;
}

function queryValue(params: URLSearchParams, key: string, value: unknown) {
  if (value === undefined) return;
  if (Array.isArray(value)) {
    value.forEach((item) => queryValue(params, key, item));
    return;
  }
  if (value !== null && typeof value === 'object') throw new TypeError(`Invalid query field: ${key}`);
  params.append(key, String(value));
}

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

export function prepareRequest(definition: HttpDefinition, options: HttpOptions) {
  const method = definition.method.toUpperCase();
  const { path } = definition;
  const { bodyFrom, select, serializeQuery } = definition;
  // The declaration ties the selector to the codec, but external data still needs validation.
  const codec = (definition.body ?? json<unknown>()) as BodyCodec<unknown>;
  const template = compilePath(path);
  const query = compileQuery(definition.query ?? {});
  const headerParams = compileHeaders(definition.headerParams ?? {});
  const keys = [
    ...template.keys, ...query.map(({ key }) => key), ...headerParams.map(({ key }) => key),
  ];
  if (!/^[!#$%&'*+.^_`|~\w-]+$/.test(method)) throw new TypeError('Invalid HTTP method');
  const noBody = method === 'GET' || method === 'HEAD';
  if (new Set(keys).size !== keys.length) throw new TypeError('Conflicting HTTP parameters');
  if (noBody && (definition.body || select || bodyFrom)) throw new TypeError(`${method} cannot have a body`);
  const readBody = compileBodySource(bodyFrom, select, keys);
  const queryNames = query.map(({ name }) => name);
  const headerNames = headerParams.map(({ name }) => name);
  if (new Set(queryNames).size !== queryNames.length
    || new Set(headerNames).size !== headerNames.length) {
    throw new TypeError('Conflicting HTTP parameter names');
  }
  const baseURL = options.baseURL?.replace(/\/$/, '') ?? '';
  const headers = new Headers(options.headers);
  new Headers(definition.headers).forEach((value, key) => headers.set(key, value));

  function split(input: unknown) {
    const data = fields(input);
    const route = template.build(data);
    const provided = new Headers(headers);
    headerParams.forEach(({ key, name }) => {
      const value = data[key];
      if (value === undefined) return;
      if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
        throw new TypeError(`Invalid header parameter: ${key}`);
      }
      provided.set(name, String(value));
    });
    const queryFields: Record<string, unknown> = Object.create(null);
    query.forEach(({ key, name, read }) => {
      const value = read(data[key]);
      if (value !== undefined) queryFields[name] = value;
    });
    keys.forEach((key) => { delete data[key]; });
    if (noBody) {
      Object.entries(data).forEach(([key, value]) => {
        if (value !== undefined) {
          if (Object.hasOwn(queryFields, key)) throw new TypeError(`Conflicting query field: ${key}`);
          queryFields[key] = value;
        }
      });
    }
    const defaultParams = new URLSearchParams();
    let params: string;
    if (serializeQuery) params = String(serializeQuery(queryFields)).replace(/^\?/, '');
    else {
      Object.entries(queryFields).forEach(([key, value]) => queryValue(defaultParams, key, value));
      params = defaultParams.toString();
    }
    const fullPath = baseURL ? `${baseURL}/${route.replace(/^\//, '')}` : route;
    const hashAt = fullPath.indexOf('#');
    const beforeHash = hashAt < 0 ? fullPath : fullPath.slice(0, hashAt);
    const hash = hashAt < 0 ? '' : fullPath.slice(hashAt);
    const separator = beforeHash.includes('?') ? '&' : '?';
    const url = params ? `${beforeHash}${separator}${params}${hash}` : fullPath;
    return { url, data, provided };
  }

  function request(input: unknown, signal: AbortSignal): HttpRequest {
    const { url, data, provided } = split(input);
    const prototype: unknown = input == null ? undefined : Object.getPrototypeOf(input);
    const remaining = prototype === Object.prototype || prototype === null ? data : input;
    const value = noBody ? undefined : readBody(input, remaining);
    const body = noBody || value === undefined ? undefined : codec.encode(value);
    if (body !== undefined && codec.contentType && !provided.has('content-type')) {
      provided.set('content-type', codec.contentType);
    }
    return {
      url, headers: provided, method, body, signal, credentials: options.credentials ?? 'same-origin',
    };
  }

  return {
    method, path, buildUrl: (input: unknown) => split(input).url, request,
  };
}
