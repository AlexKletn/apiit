import type { BodyCodec } from './body-codec.js';
import type { ResponseCodec } from './response-codec.js';
/** Encodes JSON and optionally validates or transforms the decoded response. */
export declare function json<T>(validate?: (value: unknown) => T | Promise<T>): BodyCodec<T> & ResponseCodec<T>;
