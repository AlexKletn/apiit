import type { ParamsSerializer, RequestData } from '@/Request';
import type { DataFormat, HeaderStatic, ResponseFormat } from '@/Host/types';

export type ParamsConfig = Record<string, {
  in: 'body' | 'query' | 'path'
}>;

export interface EndpointOptions {
  dataFormat?: DataFormat;
  responseFormat?: ResponseFormat;
  queryParamsKeys?: string[];
  paramsSerializer?: ParamsSerializer;
  headers?: Record<string, HeaderStatic>;
  // @deprecated
  paramsConfig?: ParamsConfig;
  pathParamRegex?: RegExp
}

export interface EndpointRequestOptions {
  signal?: AbortSignal;
  body?: RequestData;
}
