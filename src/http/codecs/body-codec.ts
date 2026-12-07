/** Encodes a typed value into a request body and can supply its media type. */
export interface BodyCodec<T> {
  readonly contentType?: string;
  encode(value: T): BodyInit;
}
