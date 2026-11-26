import type { BodyCodec } from './body-codec.js';
import type { StreamingResponseCodec } from './response-codec.js';

export function stream(): BodyCodec<ReadableStream<Uint8Array>>
& StreamingResponseCodec<Uint8Array> {
  return {
    streaming: true,
    encode(value) {
      if (!(value instanceof ReadableStream)) throw new TypeError('HTTP stream body must be a ReadableStream');
      return value;
    },
    decode: (response) => response.body ?? new ReadableStream({
      start(controller) { controller.close(); },
    }),
  };
}
