import type { BodyCodec } from './body-codec.js';
import type { StreamingResponseCodec } from './response-codec.js';
export declare function stream(): BodyCodec<ReadableStream<Uint8Array>> & StreamingResponseCodec<Uint8Array>;
