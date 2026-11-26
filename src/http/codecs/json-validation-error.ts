export class JsonValidationError extends Error {
  constructor(cause: unknown) {
    super('JSON response validation failed', { cause });
  }
}
