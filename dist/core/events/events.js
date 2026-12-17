export function createEvents(report) {
    let closed = false;
    const events = new Map();
    function off(event, handler) {
        const handlers = events.get(event);
        handlers?.delete(handler);
        if (!handlers?.size)
            events.delete(event);
    }
    function add(event, handler, once) {
        if (closed)
            return () => { };
        const handlers = events.get(event) ?? new Map();
        const subscription = handlers.get(handler) ?? {
            once,
            // Registration and dispatch use the same event key and therefore the same payload type.
            invoke: (value) => handler(value),
        };
        handlers.set(handler, subscription);
        events.set(event, handlers);
        return () => {
            if (events.get(event)?.get(handler) === subscription)
                off(event, handler);
        };
    }
    const subscriber = {
        on: (event, handler) => add(event, handler, false),
        once: (event, handler) => add(event, handler, true),
        off,
    };
    function emit(event, value) {
        const handlers = events.get(event);
        if (!handlers)
            return;
        [...handlers].forEach(([handler, subscription]) => {
            if (closed || handlers.get(handler) !== subscription)
                return;
            if (subscription.once)
                off(event, handler);
            try {
                Promise.resolve(subscription.invoke(value)).catch(report);
            }
            catch (cause) {
                report(cause);
            }
        });
    }
    function close() {
        closed = true;
        events.clear();
    }
    return { subscriber, emit, close };
}
//# sourceMappingURL=events.js.map