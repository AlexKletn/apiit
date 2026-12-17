import type { HttpResponse } from '../ports/transport.js';
export interface ResponseCodec<T> {
    readonly streaming?: false;
    readonly transfersBody?: boolean;
    /** Releases any body reader acquired by the codec before throwing or rejecting. */
    decode(response: HttpResponse): T | Promise<T>;
}
export interface StreamingResponseCodec<T> extends Omit<ResponseCodec<ReadableStream<T>>, 'streaming'> {
    readonly streaming: true;
    readonly transfersBody?: false;
}
