import type { ScopeComposition } from '../../core/index.js';
import type { HttpDefinition } from '../executor/http-contract.js';
import type { HttpTransport } from '../ports/transport.js';
import { compileHttpParameters } from '../request/http-parameters.js';
import { compilePath } from '../request/path-template.js';
import type { HttpScopeOptions, HttpScopeTypes } from './http-scope.js';

const optionKeys = new Set<PropertyKey>([
  'path', 'headers', 'query', 'headerParams', 'protocol', 'requirements',
]);
const protocolKeys = new Set<PropertyKey>(['middleware']);
const requirementKeys = new Set<PropertyKey>(['fullDuplex', 'trailers']);

function validateOptions(value: object, keys: ReadonlySet<PropertyKey>, label: string) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`Invalid HTTP ${label}`);
  }
  const unsupported = Reflect.ownKeys(value).find((key) => !keys.has(key));
  if (unsupported !== undefined) {
    throw new TypeError(`Unsupported HTTP ${label}: ${String(unsupported)}`);
  }
}

function mergeMappings<T>(
  parent: Readonly<Record<string, T>> = {},
  local: Readonly<Record<string, T>> = {},
) {
  if (Object.keys(local).some((key) => Object.hasOwn(parent, key))) {
    throw new TypeError('Conflicting HTTP parameters');
  }
  return { ...parent, ...local };
}

function mergeHeaders(parent?: HeadersInit, local?: HeadersInit) {
  const headers = new Headers(parent);
  new Headers(local).forEach((value, name) => headers.set(name, value));
  return Object.fromEntries(headers);
}

function joinPath(parent: string, child: string) {
  if (!child) return parent;
  if (!parent) return child.startsWith('/') ? child : `/${child}`;
  return `${parent.replace(/\/+$/, '')}/${child.replace(/^\/+/, '')}`;
}

function isRelativePath(path: unknown): path is string {
  return typeof path === 'string'
    && !/^(?:\s*[a-z][\da-z+.-]*:|\s*\/\/)/i.test(path)
    && !path.includes('\\');
}

function validateRequirements(
  requirements: NonNullable<HttpScopeOptions['requirements']>,
  capabilities: HttpTransport['capabilities'],
) {
  validateOptions(requirements, requirementKeys, 'scope requirement');
  Object.entries(requirements).forEach(([key, enabled]) => {
    if (enabled !== true) throw new TypeError(`Invalid HTTP scope requirement: ${key}`);
  });
  if (requirements.trailers && !capabilities.trailers) {
    throw new TypeError('HTTP transport does not support trailers');
  }
  if (requirements.fullDuplex && (!capabilities.fullDuplex
    || !capabilities.requestStreaming || !capabilities.responseStreaming)) {
    throw new TypeError('HTTP transport does not support full duplex');
  }
}

export function createHttpScopeComposition(
  capabilities: HttpTransport['capabilities'],
): ScopeComposition<HttpDefinition, HttpScopeTypes> {
  return {
    rootContext: () => ({ path: '', middleware: [] }),
    composeScope(parent, options) {
      validateOptions(options, optionKeys, 'scope option');
      const { path: segment = '', protocol = {}, requirements = {} } = options;
      if (!isRelativePath(segment) || /[?#]/.test(segment)) {
        throw new TypeError('Invalid HTTP scope path');
      }
      validateOptions(protocol, protocolKeys, 'scope protocol option');
      const { middleware = [] } = protocol;
      if (!Array.isArray(middleware) || middleware.some((item) => typeof item !== 'function')) {
        throw new TypeError('HTTP scope middleware must be an array of functions');
      }
      validateRequirements(requirements, capabilities);
      const path = joinPath(parent.path, segment);
      const query = mergeMappings(parent.query, options.query);
      const headerParams = mergeMappings(parent.headerParams, options.headerParams);
      compileHttpParameters({ query, headerParams }, compilePath(path).keys);
      return {
        path,
        query,
        headerParams,
        headers: mergeHeaders(parent.headers, options.headers),
        middleware: [...parent.middleware, ...middleware],
        requirements: { ...parent.requirements, ...requirements },
      };
    },
    resolveDefinition(context, local) {
      const { path = '' } = local;
      if (!isRelativePath(path)) throw new TypeError('Invalid scoped HTTP endpoint path');
      const suffixAt = path.search(/[?#]/);
      const pathname = suffixAt < 0 ? path : path.slice(0, suffixAt);
      const suffix = suffixAt < 0 ? '' : path.slice(suffixAt);
      return {
        ...local,
        ...context.requirements,
        path: (joinPath(context.path, pathname) || '/') + suffix,
        query: mergeMappings(context.query, local.query),
        headerParams: mergeMappings(context.headerParams, local.headerParams),
        headers: mergeHeaders(context.headers, local.headers),
      };
    },
  };
}
