import type { HttpResponse } from '../ports/transport.js';

/** Decodes an HTTP response into a typed result. */
export interface ResponseCodec<T> {
  readonly streaming?: false;
  readonly transfersBody?: boolean;
  /** Releases any body reader acquired by the codec before throwing or rejecting. */
  decode(response: HttpResponse): T | Promise<T>;
}

/** Decodes a response into a stream whose consumption is tracked by the execution. */
export interface StreamingResponseCodec<T> extends Omit<ResponseCodec<ReadableStream<T>>, 'streaming'> {
  readonly streaming: true;
  readonly transfersBody?: false;
}
