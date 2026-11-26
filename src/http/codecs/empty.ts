import type { ResponseCodec } from './response-codec.js';

export function empty(): ResponseCodec<void> {
  return {
    async decode(response) { await response.body?.cancel(); },
  };
}
