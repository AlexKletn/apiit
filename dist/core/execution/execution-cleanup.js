export function createExecutionCleanup(report) {
    const queued = [];
    let failure;
    let started = false;
    let pending = 0;
    let finish;
    const completed = new Promise((resolve) => { finish = resolve; });
    async function run(handler) {
        try {
            await handler(failure);
        }
        catch (cause) {
            report(cause);
        }
    }
    function done() {
        pending -= 1;
        if (pending === 0)
            finish();
    }
    function track(handler) {
        pending += 1;
        run(handler).then(done);
    }
    function add(handler) {
        if (!started)
            queued.push(handler);
        else if (pending)
            track(handler);
        else
            run(handler);
    }
    function start(error) {
        failure = error;
        started = true;
        // Keep disposal pending while synchronous handlers register further cleanup.
        pending = 1;
        queued.splice(0).forEach(track);
        done();
    }
    return { add, start, completed };
}
//# sourceMappingURL=execution-cleanup.js.map