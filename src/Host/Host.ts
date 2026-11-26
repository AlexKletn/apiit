import { Events } from '@/EventsEmitter';
import { Endpoint } from '@/Endpoint';
import type { EndpointOptions } from '@/Endpoint/types';
import { Request } from '@/Request';
import type { RequestParams, RequestTransport } from '@/Request';
import type RequestFailedException from '@/Request/Exceptions/RequestFailedException';

import type {
  DirectRequestOptions, FetchOptions, Headers, HostEvents, Methods,
  RequestInterceptor, ResponseInterceptor,
} from './types';

class Host {
  static create(baseURL: string | FetchOptions, headers: Headers = {}): Host {
    if (typeof baseURL === 'string') return new Host({ baseURL }, headers);
    if (baseURL && typeof baseURL === 'object') return new Host(baseURL, headers);
    throw new TypeError('Expected a base URL or Fetch options');
  }

  readonly #events = new Events<HostEvents, unknown>();
  readonly #headers: Headers;
  readonly #requestInterceptors = new Map<number, RequestInterceptor>();
  readonly #responseInterceptors = new Map<number, ResponseInterceptor>();
  #nextInterceptorId = 0;

  private constructor(private readonly options: FetchOptions, headers: Headers) {
    this.#headers = { ...headers };
  }

  updateHeaders(headers: Headers) {
    Object.assign(this.#headers, headers);
  }

  createEndpoint<RequestType extends RequestParams, ResponseType>(
    method: Methods,
    path: string,
    options?: EndpointOptions,
  ): Endpoint<RequestType, ResponseType> {
    return Endpoint.create<RequestType, ResponseType>(method, path, options, this.#transport());
  }

  request<ResponseType = unknown>({
    url, method = 'get', params, data, ...options
  }: DirectRequestOptions) {
    return Request.create<ResponseType>({
      ...options,
      method,
      path: url,
      payload: { data, params },
    }, this.#transport());
  }

  useRequestInterceptor(handler: RequestInterceptor): number {
    const id = this.#nextInterceptorId;
    this.#nextInterceptorId += 1;
    this.#requestInterceptors.set(id, handler);
    return id;
  }

  ejectRequestInterceptor(id: number): void {
    this.#requestInterceptors.delete(id);
  }

  useResponseInterceptor(handler: ResponseInterceptor): number {
    const id = this.#nextInterceptorId;
    this.#nextInterceptorId += 1;
    this.#responseInterceptors.set(id, handler);
    return id;
  }

  ejectResponseInterceptor(id: number): void {
    this.#responseInterceptors.delete(id);
  }

  #transport(): RequestTransport {
    return {
      ...this.options,
      headers: () => this.#headers,
      requestInterceptors: () => [...this.#requestInterceptors.values()],
      responseInterceptors: () => [...this.#responseInterceptors.values()],
      onRequest: (details) => this.#events.emit('request', details),
      onSuccess: (response) => this.#events.emit('success', response),
      onError: (error: RequestFailedException) => this.#events.emit('error', error),
    };
  }

  on(event: HostEvents, handler: (event: unknown) => void) {
    this.#events.on(event, handler);
  }

  off(event: HostEvents, handler: (event: unknown) => void) {
    this.#events.off(event, handler);
  }

  static parseHeaders(headers: Headers) {
    const entries = Object.entries(headers);
    return {
      headersStatic: Object.fromEntries(entries.filter(([, value]) => typeof value !== 'function')),
      headersGetters: Object.fromEntries(entries.filter(([, value]) => typeof value === 'function')),
    };
  }
}

export default Host;
