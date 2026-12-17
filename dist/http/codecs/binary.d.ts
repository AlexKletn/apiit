import type { BodyCodec } from './body-codec.js';
import type { ResponseCodec } from './response-codec.js';
export declare function binary(): BodyCodec<ArrayBuffer> & ResponseCodec<ArrayBuffer>;
