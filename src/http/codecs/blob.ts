import type { BodyCodec } from './body-codec.js';
import type { ResponseCodec } from './response-codec.js';
import { responseBody } from './response-body.js';

/** Encodes and decodes HTTP bodies as Blob values. */
export function blob(): BodyCodec<Blob> & ResponseCodec<Blob> {
  return {
    encode(value) {
      // Use the platform brand check without copying or consuming the body.
      Reflect.get(Blob.prototype, 'size', value);
      return value;
    },
    decode: (response) => responseBody(response).blob(),
  };
}
