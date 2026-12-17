export interface BodyCodec<T> {
    readonly contentType?: string;
    encode(value: T): BodyInit;
}
