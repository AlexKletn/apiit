import type {
  FetchOptions, Headers, HeaderStatic, Methods, ResponseFormat,
  RequestInterceptor, ResponseInterceptor,
} from '@/Host/types';
import type { ResponseSuccessful } from '@/ResponseParser';
import type RequestFailedException from './Exceptions/RequestFailedException';

export type RequestParams = Record<string, unknown>;

export type RequestData = FormData | Blob | string | RequestParams | readonly unknown[];

export type ParamsSerializer = (params: RequestParams) => string | URLSearchParams;

export interface RequestOptions {
  responseFormat?: ResponseFormat;
  signal?: AbortSignal;
  paramsSerializer?: ParamsSerializer;
  method: Methods;
  path: string;
  payload?: {
    data?: RequestData,
    params?: Record<string, unknown>
  }
  headers?: Record<string, HeaderStatic>,
}

export interface ProgressEvent {
  loaded: number;
  total?: number;
  progress?: number;
  bytes: number;
  rate?: number;
  estimated?: number;
  upload?: boolean;
  download?: boolean;
}

export type RequestEvents = 'progress:download' | 'progress' | 'error' | 'load' | 'cancel';

export interface RequestTransport extends FetchOptions {
  headers?: () => Headers;
  requestInterceptors?: () => readonly RequestInterceptor[];
  responseInterceptors?: () => readonly ResponseInterceptor[];
  onRequest?: (request: { method: string; path: string; headers: globalThis.Headers }) => void;
  onSuccess?: (response: ResponseSuccessful<unknown>) => void;
  onError?: (error: RequestFailedException) => void;
}
