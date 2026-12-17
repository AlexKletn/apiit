export class JsonValidationError extends Error {
    constructor(cause) {
        super('JSON response validation failed', { cause });
    }
}
//# sourceMappingURL=json-validation-error.js.map