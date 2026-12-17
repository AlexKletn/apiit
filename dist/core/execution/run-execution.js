import { composeMiddleware } from '../middleware/middleware.js';
export async function runExecution(preparation, input, middleware, execution, context) {
    if ('failure' in preparation) {
        context.fail(preparation.failure, 'preparation');
        return;
    }
    try {
        await composeMiddleware(middleware, execution, context.metadata, async () => {
            try {
                await preparation.prepared.execute(input, context);
            }
            catch (cause) {
                context.fail(cause);
            }
        });
    }
    catch (cause) {
        context.fail(cause, 'middleware');
    }
}
//# sourceMappingURL=run-execution.js.map