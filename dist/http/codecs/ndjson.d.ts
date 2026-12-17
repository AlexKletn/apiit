import type { StreamingResponseCodec } from './response-codec.js';
import { TextRecordOptions } from './text-record-limit.js';
/** Decodes newline-delimited JSON and rejects oversized records. */
export declare function ndjson<T>(decode?: (line: string) => T, options?: TextRecordOptions): StreamingResponseCodec<T>;
