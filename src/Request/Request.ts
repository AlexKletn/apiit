import { Events } from '@/EventsEmitter';
import { ResponseParser } from '@/ResponseParser';
import type { ResponseSuccessful } from '@/ResponseParser';
import type {
  ProgressEvent, RequestEvents, RequestOptions, RequestTransport,
} from './types';
import RequestFailedException from './Exceptions/RequestFailedException';
import { readResponse } from './read-response';
import type { FetchRequestContext } from '@/Host/types';
import { requestUrl } from './request-url';

class Request<ResponseType> implements PromiseLike<ResponseSuccessful<ResponseType>> {
  static create<ResponseType>(options: RequestOptions, transport: RequestTransport = {}) {
    return new Request<ResponseType>(options, transport);
  }

  readonly #controller = new AbortController();
  readonly #signal: AbortSignal;
  readonly #requestPromise: Promise<ResponseSuccessful<ResponseType>>;
  readonly #events = new Events<RequestEvents>();
  #settled = false;

  private constructor(options: RequestOptions, transport: RequestTransport) {
    this.#signal = options.signal
      ? AbortSignal.any([this.#controller.signal, options.signal])
      : this.#controller.signal;
    this.#requestPromise = this.#send(options, transport).finally(() => {
      this.#settled = true;
    });
  }

  async #send(options: RequestOptions, transport: RequestTransport) {
    let method = options.method.toUpperCase();
    let headers = new globalThis.Headers();
    let { path } = options;
    let response: Response | undefined;
    let responseHeaders: Record<string, string> = {};
    try {
      this.#signal.throwIfAborted();
      const requestInterceptors = transport.requestInterceptors?.() ?? [];
      const responseInterceptors = transport.responseInterceptors?.() ?? [];
      path = requestUrl(path, transport.baseURL, options.payload?.params, options.paramsSerializer);
      [transport.headers?.(), options.headers].forEach((source) => {
        Object.entries(source ?? {}).forEach(([key, value]) => {
          headers.set(key, String(typeof value === 'function' ? value() : value));
        });
      });

      let body: BodyInit | undefined;
      const data = options.payload?.data;
      if (data !== undefined && method !== 'GET' && method !== 'HEAD') {
        if (typeof data === 'string' || data instanceof FormData || data instanceof Blob) {
          body = data;
        } else {
          if (!headers.has('content-type')) headers.set('content-type', 'application/json');
          body = JSON.stringify(data);
        }
      }

      let outgoing: FetchRequestContext = {
        url: path,
        init: {
          method,
          headers,
          body,
          credentials: transport.credentials ?? 'same-origin',
          signal: this.#signal,
        },
      };
      if (requestInterceptors.length) {
        outgoing = await requestInterceptors.reduce(async (pending, intercept) => {
          const current = await pending;
          this.#signal.throwIfAborted();
          return (await intercept(current)) || current;
        }, Promise.resolve(outgoing));
      }

      path = outgoing.url;
      method = outgoing.init.method ?? method;
      headers = new globalThis.Headers(outgoing.init.headers);
      this.#signal.throwIfAborted();
      transport.onRequest?.({ method, path, headers });
      const fetchRequest = transport.fetch ?? globalThis.fetch;
      response = await fetchRequest(path, { ...outgoing.init, headers, signal: this.#signal });
      this.#signal.throwIfAborted();

      if (responseInterceptors.length) {
        response = await responseInterceptors.reduce(async (pending, intercept) => {
          const current = await pending;
          this.#signal.throwIfAborted();
          return (await intercept(current)) || current;
        }, Promise.resolve(response));
        this.#signal.throwIfAborted();
      }
      responseHeaders = Object.fromEntries(response.headers);
      const dataFormat = response.ok ? options.responseFormat ?? 'json' : 'json';
      const result = await readResponse(
        response,
        dataFormat,
        (progress) => this.#reportProgress(progress),
      );
      this.#signal.throwIfAborted();
      if (!response.ok) {
        throw new RequestFailedException({
          status: response.status,
          code: 'ERR_HTTP',
          data: result,
          response: { headers: responseHeaders },
          request: { method, path, headers: Object.fromEntries(headers) },
        });
      }

      const parsed = ResponseParser.parse({
        data: result as ResponseType,
        headers: responseHeaders,
      });
      this.#events.emit('load', parsed);
      transport.onSuccess?.(parsed);
      return parsed;
    } catch (cause) {
      const error = cause instanceof RequestFailedException ? cause : new RequestFailedException({
        status: response?.status,
        code: this.#signal.aborted ? 'ERR_CANCELED' : 'ERR_NETWORK',
        data: undefined,
        response: { headers: responseHeaders },
        request: { method, path, headers: Object.fromEntries(headers) },
        cause,
      });

      this.#events.emit('error', error);
      transport.onError?.(error);
      throw error;
    }
  }

  #reportProgress(progress: ProgressEvent): void {
    this.#events.emit('progress:download', progress);
    this.#events.emit('progress', progress);
  }

  then<TResult1 = ResponseSuccessful<ResponseType>, TResult2 = never>(
    onFulfilled?: (value: ResponseSuccessful<ResponseType>) => TResult1 | PromiseLike<TResult1>,
    onRejected?: (reason: RequestFailedException) => TResult2 | PromiseLike<TResult2>,
  ): Promise<TResult1 | TResult2> {
    return this.#requestPromise.then(onFulfilled, onRejected);
  }

  catch<TResult = never>(
    onRejected?: (reason: RequestFailedException) => TResult | PromiseLike<TResult>,
  ): Promise<ResponseSuccessful<ResponseType> | TResult> {
    return this.#requestPromise.catch(onRejected);
  }

  getResult() {
    return this.#requestPromise;
  }

  cancel() {
    if (this.#settled || this.#signal.aborted) return;
    this.#controller.abort();
    this.#events.emit('cancel', null);
  }

  on<Payload>(event: RequestEvents, handler: (event: Payload) => void) {
    this.#events.on(event, handler);
  }

  off<Payload>(event: RequestEvents, handler: (event: Payload) => void) {
    this.#events.off(event, handler);
  }
}

export default Request;
