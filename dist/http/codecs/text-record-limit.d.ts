export interface TextRecordOptions {
    /** Maximum decoded record size in UTF-16 code units. Defaults to 1,048,576. */
    readonly maxRecordCodeUnits?: number;
}
export declare function textRecordLimit({ maxRecordCodeUnits }: TextRecordOptions): (length: number) => void;
