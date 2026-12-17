export function textRecordLimit({ maxRecordCodeUnits = 1048576 }) {
    if (!Number.isSafeInteger(maxRecordCodeUnits) || maxRecordCodeUnits < 1) {
        throw new RangeError('maxRecordCodeUnits must be a positive safe integer');
    }
    return (length) => {
        if (length > maxRecordCodeUnits) {
            throw new RangeError(`HTTP text record exceeds ${maxRecordCodeUnits} UTF-16 code units`);
        }
    };
}
//# sourceMappingURL=text-record-limit.js.map