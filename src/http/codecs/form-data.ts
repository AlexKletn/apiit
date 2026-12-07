import type { BodyCodec } from './body-codec.js';
import type { ResponseCodec } from './response-codec.js';
import { responseBody } from './response-body.js';

/** Encodes and decodes FormData bodies, letting the platform set the multipart boundary. */
export function formData(): BodyCodec<FormData> & ResponseCodec<FormData> {
  return {
    encode(value) {
      // The platform checks the FormData receiver without mutating its entries.
      FormData.prototype.has.call(value, '');
      return value;
    },
    decode: (response) => responseBody(response).formData(),
  };
}
