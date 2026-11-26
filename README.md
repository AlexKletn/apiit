# Apiit

TypeScript library for declaring client HTTP endpoints over the platform Fetch API.
Use it in modern browsers and runtimes with Fetch, including Node.js 18+.

```ts
import { createHost } from 'apiit';

const api = createHost('/api');
const user = api.createEndpoint<{ id: string }, { name: string }>('get', '/users/:id');
const { data } = await user.request({ id: '42' });
```

`createHost({ baseURL, fetch, credentials }, headers)` accepts an injected Fetch
function and Fetch credentials mode. Credentials default to `same-origin`.
Relative URLs work in browsers. Use an absolute base URL in Node.js.

Requests start immediately and support `await`, `getResult()`, `cancel()`,
and download progress through `progress:download` and `progress`.
The total may be unavailable. Fetch does not expose standard upload progress events.
Use `dataFormat: 'form-data'` for multipart or `dataFormat: 'string'` with a
string in `payload.body`. Fetch sets the multipart boundary when the request
does not specify a Content-Type header.

HTTP failures reject with an error that includes the status, parsed response body,
and response headers. Network failures and cancellation preserve the original
cause and use `ERR_NETWORK` and `ERR_CANCELED`, respectively.

## Direct requests and cancellation

```ts
const controller = new AbortController();

const request = api.request({
  url: '/items',
  method: 'post',
  data: [{ name: 'First item' }],
  signal: controller.signal,
});

controller.abort(); // request.cancel() also cancels this request.
```

Endpoints accept a signal as the third argument, either by itself or as
`{ signal, body }`. The explicit body can be a JSON array, string, Blob or
FormData. It takes precedence over the endpoint's default body builder.
A function passed as `dataFormat` receives the remaining body fields after
path and query parameters have been removed. Use `paramsSerializer` on an
endpoint or direct request to override the default query encoding.
Combining an external signal with `cancel()` uses `AbortSignal.any()`.

## Interceptors

```ts
const requestInterceptor = api.useRequestInterceptor(async ({ url, init }) => {
  const headers = new Headers(init.headers);
  headers.set('authorization', `Bearer ${await getToken()}`);
  return { url, init: { ...init, headers } };
});

const responseInterceptor = api.useResponseInterceptor((response) => {
  if (response.status === 401) onUnauthorized();
});

api.ejectRequestInterceptor(requestInterceptor);
api.ejectResponseInterceptor(responseInterceptor);
```

Interceptors run in registration order and can return a replacement request or
response. Returning nothing keeps the current value. Response interceptors
receive the Fetch response before its body is read, including HTTP errors.
Clone the response before reading its body if it should still be available
to Apiit.
