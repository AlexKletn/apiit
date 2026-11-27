import { expect, jest, test } from '@jest/globals';
import { host } from '../../src/index.js';
import type { Middleware } from '../../src/core/index.js';
import {
  boolean, http, raw, type HttpMiddleware, type HttpRequest,
} from '../../src/http/index.js';
import { mockHttpTransport } from '../../src/testing/index.js';

test('composes nested paths and mapping snapshots with one input', async () => {
  const headers = new Headers({ 'X-Mode': 'parent', 'X-Shared': 'yes' });
  const query = { active: boolean('enabled') };
  const transport = mockHttpTransport((request) => ({
    status: 200, headers: new Headers(), body: null, raw: request,
  }));
  const api = host(http({ baseURL: '/api/', transport }));
  const projects = api.scope({ path: '/projects/:projectId/', headers, query });
  const project = projects.endpoint({ method: 'GET', response: raw() });
  const documents = projects.scope({ path: '/' }).scope({
    path: '/documents//',
    headers: { 'x-mode': 'child' },
    headerParams: { etag: 'If-None-Match' },
  });
  const get = documents.endpoint({
    method: 'GET',
    path: '/:documentId/:projectId/?fixed=1#part',
    response: raw(),
    headers: { 'X-MODE': 'endpoint' },
  });
  headers.set('X-Shared', 'changed');
  query.active = boolean('changed');
  const input = {
    projectId: 'a/b', documentId: 10, active: true, etag: 'v1',
  };
  const url = '/api/projects/a%2Fb/documents/10/a%2Fb/?fixed=1&enabled=true#part';

  expect(project.path).toBe('/projects/:projectId/');
  expect(get.path).toBe('/projects/:projectId/documents/:documentId/:projectId/?fixed=1#part');
  expect(get.buildUrl(input)).toBe(url);
  expect(get.host).toBe(api);
  expect(Object.isFrozen(get.definition.query)).toBe(true);
  const request = await get(input);
  expect(request.url).toBe(url);
  expect(Object.fromEntries(request.headers)).toEqual({
    'if-none-match': 'v1', 'x-mode': 'endpoint', 'x-shared': 'yes',
  });
  const parentRequest = await project({ projectId: 3, active: false });
  expect(parentRequest.url).toBe('/api/projects/3/?enabled=false');
  expect(parentRequest.headers.get('x-mode')).toBe('parent');
  await api.dispose();
});

test('keeps the Core and protocol middleware chains ordered and isolated', async () => {
  const trace: string[] = [];
  const core = (name: string): Middleware => async (_invocation, next) => {
    trace.push(`${name} in`);
    await next();
    trace.push(`${name} out`);
  };
  const protocol = (name: string): HttpMiddleware => async (request, next) => {
    trace.push(`${name} in`);
    const response = await next(request);
    trace.push(`${name} out`);
    return response;
  };
  const requests = jest.fn<(request: HttpRequest) => void>();
  const api = host(http({
    middleware: [protocol('http')],
    transport: mockHttpTransport((request) => {
      requests(request);
      trace.push(request.url);
      return {
        status: 204, headers: new Headers(), body: null, raw: null,
      };
    }),
  }), { middleware: [core('host')] });
  const refresh = api.scope({ path: '/auth' }).endpoint({ method: 'POST', path: '/refresh' });
  const token: HttpMiddleware = async (request, next) => {
    await refresh();
    await new Promise<void>((resolve) => { setImmediate(resolve); });
    return protocol('token')(request, next);
  };
  const policies = [token];
  const protectedBranch = api.scope({ middleware: [core('outer')], protocol: { middleware: policies } });
  const users = protectedBranch.scope({
    path: '/users', middleware: [core('inner')], protocol: { middleware: [protocol('users')] },
  });
  const definition = { method: 'GET', middleware: [core('endpoint')] } as const;
  const get = users.endpoint(definition);
  policies.length = 0;
  expect(requests).not.toHaveBeenCalled();
  const remove = api.use(core('dynamic'));
  const execution = get();
  remove();
  await execution.completed;
  await new Promise<void>((resolve) => { setImmediate(resolve); });
  expect(trace).toEqual([
    'host in', 'dynamic in', 'outer in', 'inner in', 'endpoint in', 'http in',
    'host in', 'http in', '/auth/refresh', 'http out', 'host out',
    'token in', 'users in', '/users', 'users out', 'token out', 'http out',
    'endpoint out', 'inner out', 'outer out', 'dynamic out', 'host out',
  ]);

  trace.length = 0;
  await users(definition).completed;
  expect(trace).toContain('/users');
  expect(trace).not.toContain('dynamic in');
  expect(requests).toHaveBeenCalledTimes(4);
  await api.dispose();
});

test('rejects invalid scope declarations and conflicting inherited mappings', async () => {
  const api = host(http());
  expect(() => api.scope({ path: 'https://example.test/users' })).toThrow('Invalid HTTP scope path');
  expect(() => api.scope({ path: '/users?q=1' })).toThrow('Invalid HTTP scope path');
  expect(() => api.scope({ path: '/users#section' })).toThrow('Invalid HTTP scope path');
  expect(() => api.scope({ requirements: { trailers: true } })).toThrow('does not support trailers');
  expect(() => Reflect.apply(api.scope, undefined, [{ transport: {} }])).toThrow('transport');

  const scope = api.scope({ path: '/:id', query: { enabled: 'flag' }, headerParams: { tag: 'ETag' } });
  expect(() => scope.scope({ path: '/:enabled' })).toThrow('Conflicting HTTP parameters');
  expect(() => scope.scope({ query: { enabled: 'newFlag' } })).toThrow('Conflicting HTTP parameters');
  expect(() => scope.endpoint({ method: 'GET', query: { other: 'flag' } }))
    .toThrow('Conflicting HTTP parameter names');
  expect(() => scope.endpoint({ method: 'GET', headerParams: { other: 'etag' } }))
    .toThrow('Conflicting HTTP parameter names');
  await expect(scope({ method: 'GET', path: '/:tag' }, { id: 1, tag: 'v1' }).completed)
    .rejects.toMatchObject({ kind: 'preparation' });
  await api.dispose();
});

test('inherits transport requirements without allowing a child endpoint to weaken them', async () => {
  const transport = mockHttpTransport((request) => ({
    status: 200,
    headers: new Headers(),
    body: null,
    raw: request,
    trailers: Promise.resolve(new Headers({ checksum: 'value' })),
  }), { trailers: true });
  const api = host(http({ transport }));
  const required = api.scope({ requirements: { trailers: true } });
  expect(() => Reflect.apply(required.scope, undefined, [{ requirements: { trailers: false } }]))
    .toThrow('Invalid HTTP scope requirement: trailers');
  const scope = required.scope({ path: '/results' });
  const execute = scope.endpoint({ method: 'GET', response: raw() })();
  expect((await execute).trailers).toBe(true);
  expect((await execute.trailers).get('checksum')).toBe('value');
  await execute.completed;
  await api.dispose();
});
