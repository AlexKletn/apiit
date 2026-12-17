export async function composeMiddleware(chain, execution, metadata, execute) {
    const context = Object.freeze({
        execution: Object.freeze({
            id: execution.id,
            get state() { return execution.state; },
            get error() { return execution.error; },
            signal: execution.signal,
            result: execution.result,
            completed: execution.completed,
            on: execution.on,
            off: execution.off,
            once: execution.once,
        }),
        metadata,
    });
    async function run(index) {
        if (context.execution.signal.aborted)
            return;
        const middleware = chain[index];
        if (!middleware) {
            await execute();
            return;
        }
        let advanced = false;
        let returned = false;
        let downstream;
        try {
            await middleware(context, () => {
                if (advanced || returned)
                    throw new Error('Middleware next() must be called once');
                advanced = true;
                downstream = run(index + 1);
                downstream.catch(() => { });
                return downstream;
            });
        }
        finally {
            returned = true;
        }
        const { state } = context.execution;
        if (!advanced && (state === 'pending' || state === 'running')) {
            throw new Error('Middleware returned without calling next()');
        }
        await downstream;
    }
    await run(0);
}
//# sourceMappingURL=middleware.js.map