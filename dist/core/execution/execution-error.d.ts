export type ExecutionErrorKind = 'preparation' | 'encoding' | 'transport' | 'protocol' | 'decoding' | 'validation' | 'middleware' | 'cancelled' | 'timeout' | 'internal';
export declare class ExecutionError<Kind extends ExecutionErrorKind = ExecutionErrorKind> extends Error {
    readonly kind: Kind;
    readonly executionId: string;
    constructor(kind: Kind, executionId: string, cause: unknown, message?: string);
}
type FailureKind = Exclude<ExecutionErrorKind, 'cancelled'>;
export type CoreExecutionError = ExecutionError<Exclude<ExecutionErrorKind, 'protocol' | 'cancelled'>>;
export declare function executionFailure(id: string, cause: unknown, kind?: FailureKind): ExecutionError<any>;
export {};
