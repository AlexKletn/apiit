/** The stage or outcome associated with an execution failure. */
export type ExecutionErrorKind =
  | 'preparation' | 'encoding' | 'transport' | 'protocol' | 'decoding'
  | 'validation' | 'middleware' | 'cancelled' | 'timeout' | 'internal';

/** An invocation failure with a category, execution ID, and original cause. */
export class ExecutionError<Kind extends ExecutionErrorKind = ExecutionErrorKind> extends Error {
  constructor(
    readonly kind: Kind,
    readonly executionId: string,
    cause: unknown,
    message = cause instanceof Error ? cause.message : kind,
  ) {
    super(message, { cause });
  }
}

type FailureKind = Exclude<ExecutionErrorKind, 'cancelled'>;

/** A failure the core can report independently of protocol errors and cancellation. */
export type CoreExecutionError = ExecutionError<Exclude<ExecutionErrorKind, 'protocol' | 'cancelled'>>;

export function executionFailure(id: string, cause: unknown, kind?: FailureKind) {
  const previous = cause instanceof ExecutionError ? cause : undefined;
  const inherited = previous?.kind === 'cancelled' ? undefined : previous?.kind;
  const effective = kind ?? inherited ?? 'internal';
  if (previous?.executionId === id && previous.kind === effective) return previous;
  return new ExecutionError(effective, id, cause);
}
