import type { ResponseCodec } from './response-codec.js';

export interface RawResponseCodec extends ResponseCodec<unknown> {
  readonly rawResponse: true;
  readonly transfersBody: true;
}

/** Returns the transport's raw response and transfers ownership of its body. */
export function raw(): RawResponseCodec {
  return { rawResponse: true, transfersBody: true, decode: (response) => response.raw };
}
