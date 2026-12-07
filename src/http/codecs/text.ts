import type { BodyCodec } from './body-codec.js';
import type { ResponseCodec } from './response-codec.js';
import { responseBody } from './response-body.js';

/** Encodes and decodes UTF-8 text bodies. */
export function text(): BodyCodec<string> & ResponseCodec<string> {
  return {
    contentType: 'text/plain;charset=UTF-8',
    encode(value) {
      if (typeof value !== 'string') throw new TypeError('HTTP text body must be a string');
      return value;
    },
    decode: (response) => responseBody(response).text(),
  };
}
