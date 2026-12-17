import type { BodyCodec } from './body-codec.js';
import type { ResponseCodec } from './response-codec.js';
export declare function blob(): BodyCodec<Blob> & ResponseCodec<Blob>;
