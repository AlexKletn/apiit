import type { BodyCodec } from './body-codec.js';
import type { ResponseCodec } from './response-codec.js';
import { responseBody } from './response-body.js';
import { JsonValidationError } from './json-validation-error.js';

/** Encodes JSON and optionally validates or transforms the decoded response. */
export function json<T>(
  validate?: (value: unknown) => T | Promise<T>,
): BodyCodec<T> & ResponseCodec<T> {
  return {
    contentType: 'application/json',
    encode(value) {
      const encoded = JSON.stringify(value);
      if (encoded === undefined) throw new TypeError('HTTP JSON body must have a JSON representation');
      return encoded;
    },
    async decode(response) {
      const value: unknown = await responseBody(response).json();
      // A caller-supplied type alone is an assertion about the server's response.
      if (!validate) return value as T;
      try {
        return await validate(value);
      } catch (cause) {
        throw new JsonValidationError(cause);
      }
    },
  };
}
