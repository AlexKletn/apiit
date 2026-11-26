import type { BodyCodec } from './body-codec.js';
import type { ResponseCodec, StreamingResponseCodec } from './response-codec.js';

export function httpCodec<Input, Item>(
  codec: BodyCodec<Input> & StreamingResponseCodec<Item>,
): BodyCodec<Input> & StreamingResponseCodec<Item>;

/** Defines a codec with independently typed request encoding and response decoding. */
export function httpCodec<Input, Output>(
  codec: BodyCodec<Input> & ResponseCodec<Output>,
): BodyCodec<Input> & ResponseCodec<Output>;

export function httpCodec<Input, Output>(
  codec: BodyCodec<Input> & (ResponseCodec<Output> | StreamingResponseCodec<Output>),
) {
  return codec;
}
