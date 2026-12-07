import type { ResponseCodec } from './response-codec.js';

/** Discards the response body and resolves with no value. */
export function empty(): ResponseCodec<void> {
  return {
    async decode(response) { await response.body?.cancel(); },
  };
}
