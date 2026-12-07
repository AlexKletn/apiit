import type { BodyCodec } from './body-codec.js';
import type { ResponseCodec } from './response-codec.js';
import { responseBody } from './response-body.js';

/** Encodes and decodes binary bodies as ArrayBuffer values. */
export function binary(): BodyCodec<ArrayBuffer> & ResponseCodec<ArrayBuffer> {
  return {
    encode(value) {
      // The native getter accepts ArrayBuffers from other realms and rejects lookalikes.
      Reflect.get(ArrayBuffer.prototype, 'byteLength', value);
      return value;
    },
    decode: (response) => responseBody(response).arrayBuffer(),
  };
}
