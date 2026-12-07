import { ExecutionError } from '../../core/index.js';
import { text } from '../codecs/text.js';
import type { HttpResponse } from '../ports/transport.js';

/** An unsuccessful HTTP response with status, headers, and any decoded error data. */
export class HttpError extends ExecutionError<'protocol'> {
  constructor(
    id: string,
    readonly status: number,
    readonly headers: Headers,
    readonly data: unknown,
    cause?: unknown,
  ) {
    super('protocol', id, cause, `HTTP ${status}`);
  }

  static async fromResponse(id: string, response: HttpResponse): Promise<HttpError> {
    const { status, headers } = response;
    let body: string;
    try {
      body = await text().decode(response);
    } catch (cause) {
      return new HttpError(id, status, headers, undefined, cause);
    }

    let data: unknown = body;
    try {
      data = JSON.parse(body);
    } catch {
      // Error responses can contain plain text regardless of their declared content type.
    }
    return new HttpError(id, status, headers, data);
  }
}

/** Narrows an unknown failure to an HTTP status error. */
export function isHttpError(error: unknown): error is HttpError {
  return error instanceof HttpError;
}
