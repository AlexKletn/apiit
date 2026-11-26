import type { Headers, Methods } from '@/Host';

interface RequestFailedExceptionOptions {
  status: number | undefined;
  data: unknown;
  code: string;
  cause?: unknown;

  response: {
    headers: Headers;
  }

  request: {
    method: Methods,
    path: string,
    headers: Headers,
  }
}

class RequestFailedException extends Error {
  status: number | undefined;
  code: string;
  data: unknown;
  response: {
    headers: Headers;
  };

  request: {
    method: Methods,
    path: string,
    headers: Headers,
  };

  constructor({
    status, data, response, request, code, cause,
  }: RequestFailedExceptionOptions) {
    super(status === undefined ? code : `Request failed with HTTP ${status}`, { cause });

    this.status = status;
    this.code = code;
    this.data = data;
    this.response = response;
    this.request = request;
  }

  get isCanceled() {
    return this.code === 'ERR_CANCELED';
  }
}

export default RequestFailedException;
