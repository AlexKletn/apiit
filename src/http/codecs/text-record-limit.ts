/** Configures the per-record size limit for text-based streaming codecs. */
export interface TextRecordOptions {
  /** Maximum decoded record size in UTF-16 code units. Defaults to 1,048,576. */
  readonly maxRecordCodeUnits?: number;
}

export function textRecordLimit({ maxRecordCodeUnits = 1_048_576 }: TextRecordOptions) {
  if (!Number.isSafeInteger(maxRecordCodeUnits) || maxRecordCodeUnits < 1) {
    throw new RangeError('maxRecordCodeUnits must be a positive safe integer');
  }
  return (length: number) => {
    if (length > maxRecordCodeUnits) {
      throw new RangeError(`HTTP text record exceeds ${maxRecordCodeUnits} UTF-16 code units`);
    }
  };
}
