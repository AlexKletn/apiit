export class ExecutionError extends Error {
    kind;
    executionId;
    constructor(kind, executionId, cause, message = cause instanceof Error ? cause.message : kind) {
        super(message, { cause });
        this.kind = kind;
        this.executionId = executionId;
    }
}
export function executionFailure(id, cause, kind) {
    const previous = cause instanceof ExecutionError ? cause : undefined;
    const inherited = previous?.kind === 'cancelled' ? undefined : previous?.kind;
    const effective = kind ?? inherited ?? 'internal';
    if (previous?.executionId === id && previous.kind === effective)
        return previous;
    return new ExecutionError(effective, id, cause);
}
//# sourceMappingURL=execution-error.js.map