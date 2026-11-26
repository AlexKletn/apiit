import type { HeaderStatic, Methods } from '@/Host';
import type { RequestParams, RequestTransport } from '@/Request';
import { Request } from '@/Request';
import type { EndpointOptions, EndpointRequestOptions } from './types';

function requestBody(body: RequestParams, payload: RequestParams, format: EndpointOptions['dataFormat']) {
  if (typeof format === 'function') return format(body);
  if (format === 'string') return typeof payload.body === 'string' ? payload.body : undefined;
  if (format !== 'form-data') return body;
  if (payload.body instanceof FormData) return payload.body;

  const form = new FormData();
  Object.entries(body).forEach(([key, value]) => {
    if (value != null) form.append(key, value instanceof Blob ? value : String(value));
  });
  return form;
}

class Endpoint<RequestType extends RequestParams, ResponseType> {
  static create<RequestType extends RequestParams, ResponseType>(
    method: Methods,
    path: string,
    options: EndpointOptions = {},
    transport: RequestTransport = {},
  ) {
    return new Endpoint<RequestType, ResponseType>(method, path, options, transport);
  }

  private constructor(
    readonly method: Methods,
    readonly path: string,
    readonly options: EndpointOptions,
    readonly transport: RequestTransport,
  ) {}

  request(
    payload: RequestType = {} as RequestType,
    headers?: Record<string, HeaderStatic>,
    options?: AbortSignal | EndpointRequestOptions,
  ) {
    const { signal, body: explicitBody } = options instanceof AbortSignal
      ? { signal: options, body: undefined } : options ?? {};
    const {
      dataFormat, responseFormat, queryParamsKeys = [], paramsConfig,
    } = this.options;
    const pathPattern = this.options.pathParamRegex ?? /^:([A-Z0-9_.~-]+)$/i;
    const [pathname] = this.path.split(/(?=[?#])/s, 2);
    const pathKeys = new Set<string>();
    const path = pathname.split('/').map((segment) => {
      const match = segment.match(pathPattern);
      const key = match?.[1];
      if (!key || !Object.hasOwn(payload, key)) return segment;
      pathKeys.add(key);
      return encodeURIComponent(String(payload[key]));
    }).join('/') + this.path.slice(pathname.length);

    const params: RequestParams = Object.create(null);
    const body: RequestParams = Object.create(null);
    const bodyAllowed = !['GET', 'HEAD'].includes(this.method.toUpperCase());

    Object.entries(payload).forEach(([key, value]) => {
      if (pathKeys.has(key)) return;
      if (paramsConfig) {
        if (paramsConfig[key]?.in === 'query') params[key] = value;
        if (bodyAllowed && paramsConfig[key]?.in === 'body') body[key] = value;
      } else if (!bodyAllowed || queryParamsKeys.includes(key)) {
        params[key] = value;
      } else {
        body[key] = value;
      }
    });

    return Request.create<ResponseType>({
      method: this.method,
      path,
      responseFormat,
      signal,
      paramsSerializer: this.options.paramsSerializer,
      payload: {
        data: bodyAllowed ? explicitBody ?? requestBody(body, payload, dataFormat) : undefined,
        params,
      },
      headers: { ...this.options.headers, ...headers },
    }, this.transport);
  }
}

export default Endpoint;
