import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { host } from 'apiit';
import { ExecutionError } from 'apiit/core';
import type {
  Contract, EndpointTypes, Execution, ExecutionContext, Executor, PreparedEndpoint, ScopeTypes,
} from 'apiit/core';
import { boolean, http, httpCodec, json, ndjson, raw, text } from 'apiit/http';
import { fetchTransport } from 'apiit/http/fetch';
import { iterateStream } from 'apiit/streams';
import { mockHttpTransport } from 'apiit/testing';

const require = createRequire(import.meta.url);
assert.throws(() => require('apiit'), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
const internalModule = ['apiit', 'dist', 'core', 'host', 'host.js'].join('/');
await assert.rejects(import(internalModule), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });

const transport = fetchTransport(async (input) => {
  assert.equal(input, 'https://example.test/users/a%2Fb');
  return Response.json({ name: 'Alex' });
});
const api = host(http({ baseURL: 'https://example.test', transport }));
const get = api.endpoint({ method: 'GET', path: '/users/:id', response: json<{ name: string }>() });
const user: { name: string } = await get({ id: 'a/b' });
assert.deepEqual(user, { name: 'Alex' });
const explicit = api.endpoint<{ id: string }, { name: string }>({
  method: 'GET', path: '/users/:id',
});
const explicitUser: { name: string } = await explicit({ id: 'a/b' });
assert.deepEqual(explicitUser, user);
await api.dispose();

const events = host(http({
  transport: mockHttpTransport(() => {
    const response = new Response('1\n2\n');
    return { status: 200, headers: response.headers, body: response.body, raw: response };
  }),
}));
const execution = events({ method: 'GET', path: '/events', response: ndjson<number>() });
const numbers: number[] = [];
for await (const value of execution) numbers.push(value);
await execution.completed;
assert.deepEqual(numbers, [1, 2]);
await events.dispose();

assert.equal(typeof iterateStream, 'function');
assert.equal(typeof ExecutionError, 'function');

const custom = httpCodec({
  encode(value: number) { return String(value); },
  async decode(response) { return { value: Number(await text().decode(response)) }; },
});
const rawValue = { resourceId: 7 };
const customTransport = mockHttpTransport(() => ({
  status: 200, headers: new Headers(), body: null, raw: rawValue,
}));
const rawApi = host(http({ transport: customTransport }));
const customResponse: { resourceId: number } = await rawApi({
  method: 'GET', path: '/', response: raw(),
});
assert.equal(customResponse, rawValue);
await rawApi.dispose();

if (false) {
  // @ts-expect-error The explicit input requires id.
  explicit({});
  api.endpoint<{ id: string }, { name: string }>({
    method: 'GET',
    path: '/users/:id',
    // @ts-expect-error A custom codec must supply its own result type.
    response: ndjson<number>(),
  });
  // @ts-expect-error The URL template requires id.
  get();
  // @ts-expect-error URL building requires the same path parameters.
  get.buildUrl();
  // @ts-expect-error An id must be a string or a number.
  get({ id: true });
  // @ts-expect-error This endpoint returns a user, not an iterable execution.
  const invalid: AsyncIterable<number> = get({ id: '42' });
  const convert = api.endpoint({ method: 'POST', path: '/', body: custom, response: custom });
  const converted: { value: number } = await convert(42);
  // @ts-expect-error The encoder accepts a number.
  convert('42');
  const select = api.endpoint({
    method: 'POST',
    path: '/users/:id',
    query: { active: boolean() },
    select: ({ name }: { name: string }) => ({ name }),
  });
  select({ id: '42', active: false, name: 'Alex' });
  // @ts-expect-error The selector does not waive the path parameter.
  select({ active: false, name: 'Alex' });
  // @ts-expect-error The selector does not waive required query parameters.
  select({ id: '42', name: 'Alex' });
  const fetchResponse: Response = await host(http())({
    method: 'GET', path: '/', response: raw(),
  });
  const explicitFetchResponse: Response = await api({
    method: 'GET', path: '/', response: raw(),
  });
  const withMiddleware = host(http({
    transport: customTransport, middleware: [(request, next) => next(request)],
  }));
  // @ts-expect-error Middleware can replace the response with another raw value.
  const replaced: typeof rawValue = await withMiddleware({ method: 'GET', path: '/', response: raw() });
  void [invalid, converted, fetchResponse, explicitFetchResponse, replaced];
}

function checkEventTypes(
  context: ExecutionContext<number, { state: number; progress: number }>,
  execution: Execution<number, { state: number; progress: number }>,
) {
  context.emit('progress', 1);
  // @ts-expect-error Executors cannot emit lifecycle events.
  context.emit('state', 1);
  // @ts-expect-error The custom event requires a number.
  context.emit('progress', 'one');
  execution.on('state', ({ current }) => assert.equal(typeof current, 'string'));
}
void checkEventTypes;

type LocalOperation =
  | { method: 'sum' }
  | { method: 'notify' }
  | { method: 'ping' };

interface LocalTypes extends EndpointTypes {
  readonly input: this['definition'] extends { method: 'sum' } ? number[]
    : this['definition'] extends { method: 'notify' } ? string : void;
  readonly output: this['definition'] extends { method: 'sum' } ? number
    : this['definition'] extends { method: 'ping' } ? 'pong' : void;
}
type LocalPrepared<D> = PreparedEndpoint<Contract<LocalTypes, D>>;

const messages: string[] = [];
const prepared = {
  sum: {
    execute(input, context) { context.succeed(input.reduce((sum, value) => sum + value, 0)); },
  },
  notify: {
    execute(input, context) {
      messages.push(input);
      context.succeed(undefined);
    },
  },
  ping: { execute(_input, context) { context.succeed('pong'); } },
} satisfies { [Method in LocalOperation['method']]: LocalPrepared<
  Extract<LocalOperation, { method: Method }>
> };

const executor: Executor<LocalOperation, LocalTypes> = {
  prepare<D extends LocalOperation>(definition: Readonly<D>) {
    // The mapped table checks each prepared operation against that same method.
    return prepared[definition.method] as LocalPrepared<D>;
  },
};
const local = host(executor);
const sum = local.endpoint({ method: 'sum' });
const notify = local.endpoint({ method: 'notify' });
const ping = local.endpoint({ method: 'ping' });
const total: number = await sum([1, 2, 3]);
assert.equal(total, 6);
const notification = notify('ready');
const sent: void = await notification;
assert.equal(sent, undefined);
await notification.completed;
assert.deepEqual(messages, ['ready']);
const pong: 'pong' = await ping();
assert.equal(pong, 'pong');
await local.dispose();

if (false) {
  // @ts-expect-error The sum endpoint only accepts number arrays.
  sum('1,2,3');
  // @ts-expect-error Notification input is required.
  notify();
  // @ts-expect-error A local notification has no delivered application value.
  const confirmation: boolean = await notify('ready');
  // @ts-expect-error An input-free endpoint cannot accept a positional input.
  ping('unexpected');
  void confirmation;
}

function checkHttpFailureTypes() {
  const execution = host(http())({ method: 'GET', path: '/status' });
  execution.on('error', (failure) => {
    if (failure.kind === 'protocol') {
      const status: number = failure.status;
      assert.equal(typeof status, 'number');
    }
  });
  const failure = execution.error;
  if (failure?.kind === 'protocol') {
    const status: number = failure.status;
    assert.equal(typeof status, 'number');
  }
}
void checkHttpFailureTypes;

class LocalProtocolError extends ExecutionError<'protocol'> {
  readonly protocolCode = 'rejected';
}

interface GuardedTypes extends EndpointTypes {
  readonly input: void;
  readonly output: void;
  readonly error: LocalProtocolError;
}

if (false) {
  // @ts-expect-error A narrowed protocol error contract requires a type guard.
  const unchecked: PreparedEndpoint<GuardedTypes> = { execute() {} };
  void unchecked;
}

interface ExtensionTypes extends EndpointTypes {
  readonly input: void;
  readonly output: void;
  readonly endpoint: { methodName: string };
  readonly execution: { requestId: string };
}

const extended = host<object, ExtensionTypes, { label: string }>({
  extensions: { label: 'local' },
  prepare: () => ({
    extensions: { methodName: 'notify' },
    extendExecution: () => ({ requestId: 'local-1' }),
    execute(_input, context) { context.succeed(undefined); },
  }),
});
const extendedEndpoint = extended.endpoint({});
const extendedExecution = extendedEndpoint();
assert.equal(extended.label, 'local');
assert.equal(extendedEndpoint.methodName, 'notify');
assert.equal(extendedExecution.requestId, 'local-1');
await extendedExecution.completed;
await extended.dispose();

if (false) {
  // @ts-expect-error The prepared endpoint must supply its declared execution extension.
  const missingFactory: PreparedEndpoint<ExtensionTypes> = {
    extensions: { methodName: 'notify' }, execute() {},
  };
  // @ts-expect-error The prepared endpoint must supply its declared endpoint extension.
  const missingEndpoint: PreparedEndpoint<ExtensionTypes> = {
    extendExecution: () => ({ requestId: 'local-1' }), execute() {},
  };
  // @ts-expect-error The executor must supply its declared host extension.
  const missingHost: Executor<LocalOperation, LocalTypes, { label: string }> = executor;
  void [missingFactory, missingEndpoint, missingHost];
}

if (false) {
  const invalidSelection = {
    method: 'POST', path: '/', body: json<number>(), select: () => 'wrong',
  } as const;
  // @ts-expect-error The selector must produce the body codec's input type.
  api.endpoint(invalidSelection);
  // @ts-expect-error Direct invocations enforce the same selector contract.
  api(invalidSelection);
  const selectNumber = api.endpoint({
    method: 'POST',
    path: '/',
    body: json<number>(),
    select: (input: { value: string }) => Number(input.value),
  });
  selectNumber({ value: '42' });
}

const scopedApi = host(http({
  baseURL: 'https://example.test',
  transport: fetchTransport(async (input) => {
    assert.equal(input, 'https://example.test/projects/42/docs/10?active=true');
    return Response.json({ title: 'Scope' });
  }),
}));
const documents = scopedApi
  .scope({ path: '/projects/:projectId/' })
  .scope({ path: '/docs', query: { active: boolean() } });
const documentDefinition = {
  method: 'GET', path: '/:documentId', response: json<{ title: string }>(),
} as const;
const getDocument = documents.endpoint(documentDefinition);
const effectivePath: '/projects/:projectId/docs/:documentId' = getDocument.definition.path;
assert.equal(getDocument.path, effectivePath);
assert.equal(getDocument.host, scopedApi);
const documentInput = { projectId: '42', documentId: 10, active: true };
const document: { title: string } = await getDocument(documentInput);
assert.deepEqual(document, { title: 'Scope' });
assert.deepEqual(await documents(documentDefinition, documentInput), document);
const listDocuments = documents.endpoint<{ filter?: string }, string[]>({ method: 'GET' });

if (false) {
  // @ts-expect-error The inherited projectId is required.
  getDocument({ documentId: 10, active: true });
  // @ts-expect-error The endpoint's documentId is required.
  getDocument.buildUrl({ projectId: '42', active: true });
  // @ts-expect-error Inherited query validators also affect direct calls.
  documents(documentDefinition, { projectId: '42', documentId: 10, active: 'true' });
  // @ts-expect-error Explicit input still includes inherited HTTP parameters.
  listDocuments({ filter: 'drafts' });
  const listed: string[] = await listDocuments({ projectId: '42', active: true });
  // @ts-expect-error Endpoint fields are not valid scope options.
  scopedApi.scope({ method: 'GET' });
  // @ts-expect-error Core-only executors cannot accept HTTP scope options.
  local.scope({ path: '/files' });
  // @ts-expect-error A Core-only scope still checks declarations against its executor.
  local.scope({}).endpoint({ method: 'invalid' });
  void listed;
}
await scopedApi.dispose();

type QualifiedDefinition<Parent, Local> = Local & {
  readonly qualified: Parent extends string ? `${Parent}.${string}` : string;
};

interface NamespaceScope extends ScopeTypes {
  readonly options: { readonly namespace: string };
  readonly context: string;
  readonly declaration: { readonly method: string };
  readonly effective: QualifiedDefinition<this['parent'], this['definition']>;
  readonly composed: this['options'] extends { readonly namespace: infer Name extends string }
    ? this['parent'] extends string ? `${this['parent']}.${Name}` : Name : never;
}
interface NamedTypes extends EndpointTypes {
  readonly input: void;
  readonly output: string;
}
type NamedDefinition = { readonly method: string; readonly qualified?: string };
const namespaced: Executor<NamedDefinition, NamedTypes, Record<never, never>, NamespaceScope> = {
  scope: {
    rootContext: () => '',
    composeScope: (parent, { namespace }) => [parent, namespace].filter(Boolean).join('.'),
    resolveDefinition: (context, { method }) => ({ method, qualified: `${context}.${method}` }),
  },
  prepare: ({ method, qualified }) => ({
    execute(_input, context) { context.succeed(qualified ?? method); },
  }),
};
const remote = host(namespaced);
const storage = remote.scope({ namespace: 'storage' }).scope({ namespace: 'documents' });
const stored = storage.endpoint({ method: 'get' });
const qualified: `storage.documents.${string}` = stored.definition.qualified;
assert.equal(qualified, 'storage.documents.get');
assert.equal(await stored(), qualified);
assert.equal(await storage({ method: 'list' }), 'storage.documents.list');
await remote.dispose();

function checkWidenedPath(path: string) {
  const route = documents.endpoint({ method: 'GET', path });
  // @ts-expect-error A widened local path preserves the known mandatory projectId.
  route({ active: true });
  route({ projectId: '42', active: true });
  const withSuffix = documents.endpoint({ method: 'GET', path: '?format=json' });
  const suffixPath: '/projects/:projectId/docs?format=json' = withSuffix.definition.path;
  const withHeaders = documents.endpoint({ method: 'GET', headers: new Headers({ x: '1' }) });
  const header: string = withHeaders.definition.headers.x;
  const legacyExecutor: Executor<import('apiit/http').HttpDefinition, import('apiit/http').HttpTypes>
    = http({ middleware: [] });
  void [suffixPath, header, legacyExecutor];
}
void checkWidenedPath;
