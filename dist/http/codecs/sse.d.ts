import type { StreamingResponseCodec } from './response-codec.js';
import { TextRecordOptions } from './text-record-limit.js';
export interface ServerSentEvent {
    readonly data: string;
    readonly event: string;
    readonly id: string;
}
/** Decodes SSE and maps each complete event to the caller's output type. */
export declare function sse<T>(decode: (event: ServerSentEvent) => T, options?: TextRecordOptions): StreamingResponseCodec<T>;
