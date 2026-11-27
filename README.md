# Apiit

Apiit is a TypeScript toolkit for declaring client API operations. Bind a Host to
an executor, declare endpoints, and call them with typed input. The HTTP executor
uses Fetch by default and accepts a custom transport.

```ts
import { host } from 'apiit';
import { http, json } from 'apiit/http';

const api = host(http({ baseURL: '/api' }));
const getUser = api.endpoint({
  method: 'GET',
  path: '/users/:id',
  response: json<{ name: string }>(),
});

const user = await getUser({ id: '42' });
```

A path parameter occupies a complete segment, such as `/users/:id`. Its
name and required input field are inferred from the path. A query string or
fragment in the declaration stays literal.

Use an absolute base URL in Node.js. The package ships native ES modules and
TypeScript declarations.

Declare endpoints with plain objects. Apiit snapshots and freezes nested plain
objects and arrays. Callbacks and protocol objects, such as a codec implemented
as a class instance, are kept by reference and retain their own state.

For methods with a request body, the default body contains the input fields
left after path, query, and header mapping. Set `bodyFrom: 'input'` to encode
the entire input or `bodyFrom: { field: 'items' }` to encode one field.
Use `select(input)` for a custom transformation and `body` to choose the codec.

Use `httpCodec({ encode, decode })` for a custom format with separately typed
input and output. The decoder receives an `HttpResponse`; for example, use
`text().decode(response)` to read its body as text.

For the default JSON codecs, you can declare an endpoint with
`api.endpoint<Input, Output>({ method, path })`. The types describe the
application contract. Pass a validator to `json(validate)` to check the decoded
value. A validator failure is reported as `validation`, with the original
error in `cause`.

## Scopes

Use `scope()` to reuse configuration across a branch of endpoints. Scopes can
be nested and share the root Host's executor, events, and disposal.

```ts
const documents = api
  .scope({ path: '/projects/:projectId' })
  .scope({ path: '/documents' });

const getDocument = documents.endpoint({
  method: 'GET',
  path: '/:documentId',
  response: json<{ title: string }>(),
});

const document = await getDocument({ projectId: '42', documentId: '10' });
```

The endpoint exposes its effective `definition` and the root `host`. The path
parameters from both the scopes and endpoint are part of the same input. Omit
the endpoint path to use the scope path as is. A leading slash on a child path
still appends to the parent. Joining paths removes duplicate slashes at the
join, preserves internal slashes and keeps the last segment's trailing slash.
Repeated parameter names use the same input value. A scope path accepts URL
path segments only. An endpoint may still include a literal query or fragment.

HTTP scopes inherit static `headers`, `query`, and `headerParams`. Closer
static headers take precedence, with case-insensitive names. Mappings are
additive and conflicting input fields or wire names fail during declaration.
`requirements: { fullDuplex: true, trailers: true }` can require either HTTP
feature for a branch. The executor checks transport support when creating the
scope and applies the flags to each endpoint's definition.

Scope `middleware` adds Core middleware between Host and endpoint middleware.
HTTP `protocol.middleware` runs after the middleware configured on the HTTP
executor, in outer-to-inner scope order. Scope policies are captured when the
scope is created. Changes made through `host.use()` affect subsequent calls,
including calls to existing scoped endpoints.

Call `scope(definition, input, options)` to execute an operation directly.
Disposing the Host cancels active work across all scopes. Creating scopes or
endpoints after disposal starts throws. Calling an existing endpoint returns
a failed execution.

Custom executors can implement the `ScopeComposition` SPI. Use the fourth
generic argument of `Executor` to describe protocol options and type
projections with `ScopeTypes`. The port derives each context from its parent
and resolves the local declaration before `prepare(definition, context)`.
Without the port, scopes can still compose Core middleware.

## Execution

Calling an endpoint starts an execution in the next microtask. Await the
execution to get its result. Call `execution.cancel(reason)` or pass
`{ signal, timeout }` as the second argument. Timeout is in milliseconds.

A streaming result can become available while the operation is still running.
Await `execution.completed` for full completion.

```ts
import { ndjson } from 'apiit/http';

const tokens = api.endpoint({
  method: 'GET',
  path: '/tokens',
  response: ndjson<{ text: string }>(),
});

const execution = tokens();
for await (const token of execution) {
  console.log(token.text);
}
await execution.completed;
```

NDJSON and SSE cap unfinished text records at 1,048,576 UTF-16 code units by
default. Pass `{ maxRecordCodeUnits }` as the second argument to either codec
to adjust the limit. An oversized record fails the stream and execution.

Call `await api.dispose()` to cancel active work and release resources owned by
the Host. Use `json<T>()` to specify a compile-time type. For runtime validation,
supply a codec that validates the decoded data.

Supplied HTTP transports are shared by default. Pass
`http({ transport, transportOwnership: 'host' })` for a dedicated transport.
The Host calls its `dispose()` after pending exchanges and their cleanup settle.
Use a dedicated executor and transport for each owning Host.

Declare `fullDuplex: true` for an HTTP endpoint that needs simultaneous upload
and download. Supply a streaming body and response codec, and a transport
that advertises full duplex. The transport returns a `requestCompleted`
promise and settles it when the upload finishes or the request is aborted.
The response stream can close before the upload, and `execution.completed`
waits for both directions.

For a transport that supports response trailers, declare `trailers: true`
and read `await execution.trailers` after consuming the response body.
`execution.completed` waits for the trailers. The transport settles its
trailers promise when the headers arrive or the exchange is aborted.

## Migrating from Apiit 1.x

Import `host` from `apiit` and HTTP features from `apiit/http`. Use a native
ESM import in Node.js or an ESM-aware TypeScript build. Any Axios-specific
configuration belongs in a custom transport if your application still needs it.

| Apiit 1.x | Apiit 2.0 |
| --- | --- |
| `createHost(baseURL, headers)` | `host(http({ baseURL, headers }))` |
| `host.createEndpoint(method, path, options)` | `host.endpoint({ method, path, ...options })` |
| `endpoint.request(input)` and `request.getResult()` | `endpoint(input)` and `await execution` |
| `(await request).data` | `await execution` returns decoded data directly |
| `queryParamsKeys: ['notify']` | `query: { notify: true }` |
| `dataFormat: 'form-data'` | `body: formData()` with a FormData input |
| `responseFormat: 'text'` | `response: text()` |
| `request.on('load', handler)` | `execution.on('completed', handler)` or `await execution.completed` |

Parameters named in the path are still extracted from the input. Move explicitly
mapped query fields into `query`. Fields left over become query parameters for
GET and HEAD, and the body for methods that allow one. For a one-off operation,
call `api(definition, input, options)`.

Use HTTP middleware for request-specific headers. For example, this setup reads
the current token each time it sends a request.

```ts
const api = host(http({
  baseURL: '/api',
  middleware: [async (request, next) => {
    const headers = new Headers(request.headers);
    headers.set('authorization', `Bearer ${await getToken()}`);
    return next({ ...request, headers });
  }],
}));
```

Check HTTP status failures with `isHttpError(error)` from `apiit/http`. The error
exposes `status`, `headers`, and `data`. Use `response: raw()` when the response
itself is the result and your application will consume the body. For progress,
subscribe to `progress:download`. Transports with upload progress also report
`progress:upload`. Both events provide byte counts in `loaded` and, when known,
`total`. The default Fetch adapter reports download progress.

The [2.0 specification](docs/apiit-2.0-api.md) describes the broader design.
