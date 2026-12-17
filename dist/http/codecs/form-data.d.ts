import type { BodyCodec } from './body-codec.js';
import type { ResponseCodec } from './response-codec.js';
export declare function formData(): BodyCodec<FormData> & ResponseCodec<FormData>;
