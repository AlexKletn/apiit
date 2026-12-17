interface TextRecordStreamOptions<T> {
    delimiter: RegExp;
    flushLastLine?: boolean;
    checkLength(length: number): void;
    parse(line: string): {
        value: T;
    } | undefined;
}
export declare function textRecordStream<T>(source: ReadableStream<Uint8Array>, options: TextRecordStreamOptions<T>): ReadableStream<T>;
export {};
