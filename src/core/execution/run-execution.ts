import type { EndpointTypes, PreparedEndpoint } from '../executor/executor.js';
import { composeMiddleware, Middleware } from '../middleware/middleware.js';
import type { Execution, ExecutionContext } from './execution.js';

export type InvocationPreparation<C extends EndpointTypes> =
  { prepared: PreparedEndpoint<C> } | { failure: unknown };

export async function runExecution<C extends EndpointTypes>(
  preparation: InvocationPreparation<C>,
  input: C['input'],
  middleware: readonly Middleware[],
  execution: Execution<C['output']>,
  context: ExecutionContext<C['output']>,
) {
  if ('failure' in preparation) {
    context.fail(preparation.failure, 'preparation');
    return;
  }

  try {
    await composeMiddleware(middleware, execution, context.metadata, async () => {
      try {
        await preparation.prepared.execute(input, context);
      } catch (cause) {
        context.fail(cause);
      }
    });
  } catch (cause) {
    context.fail(cause, 'middleware');
  }
}
