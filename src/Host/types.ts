import type { RequestData, RequestOptions } from '@/Request';

export type Methods = 'get' | 'head' | 'post' | 'put' | 'patch' | 'delete' | 'options'
| (string & Record<never, never>);

export type BodyParser = (fields: Record<string, unknown>) => RequestData | undefined;
export type DataFormat = 'json' | 'form-data' | 'string' | BodyParser;
export type ResponseFormat = 'json' | 'blob' | 'text';
export type HostEvents = 'error' | 'request' | 'success';

export type HeaderStatic = string | number;
export type HeaderGetter = () => string | number;

export type Headers = Record<string, HeaderStatic | HeaderGetter>;

export interface FetchOptions {
  baseURL?: string;
  fetch?: typeof globalThis.fetch;
  credentials?: RequestCredentials;
}

export interface DirectRequestOptions extends Omit<RequestOptions, 'path' | 'method' | 'payload'> {
  url: string;
  method?: Methods;
  data?: RequestData;
  params?: Record<string, unknown>;
}

export interface FetchRequestContext {
  url: string;
  init: RequestInit;
}

export type RequestInterceptor = (
  request: FetchRequestContext,
) => FetchRequestContext | void | Promise<FetchRequestContext | void>;

export type ResponseInterceptor = (
  response: Response,
) => Response | void | Promise<Response | void>;
