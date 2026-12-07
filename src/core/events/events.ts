/** Receives the payload for a published event. */
export type Handler<T> = (value: T) => unknown;

/** Registers and removes handlers for typed events. */
export type Subscriber<Events extends object> = {
  on<K extends keyof Events>(event: K, handler: Handler<Events[K]>): () => void;
  once<K extends keyof Events>(event: K, handler: Handler<Events[K]>): () => void;
  off<K extends keyof Events>(event: K, handler: Handler<Events[K]>): void;
};

type Subscription = { once: boolean; invoke: Handler<unknown> };

export function createEvents<Events extends object>(report: (cause: unknown) => void) {
  let closed = false;
  const events = new Map<keyof Events, Map<Handler<never>, Subscription>>();

  function off(event: keyof Events, handler: Handler<never>) {
    const handlers = events.get(event);
    handlers?.delete(handler);
    if (!handlers?.size) events.delete(event);
  }

  function add<K extends keyof Events>(event: K, handler: Handler<Events[K]>, once: boolean) {
    if (closed) return () => {};
    const handlers = events.get(event) ?? new Map<Handler<never>, Subscription>();
    const subscription = handlers.get(handler) ?? {
      once,
      // Registration and dispatch use the same event key and therefore the same payload type.
      invoke: (value: unknown) => handler(value as Events[K]),
    };
    handlers.set(handler, subscription);
    events.set(event, handlers);
    return () => {
      if (events.get(event)?.get(handler) === subscription) off(event, handler);
    };
  }

  const subscriber: Subscriber<Events> = {
    on: (event, handler) => add(event, handler, false),
    once: (event, handler) => add(event, handler, true),
    off,
  };

  function emit<K extends keyof Events>(event: K, value: Events[K]) {
    const handlers = events.get(event);
    if (!handlers) return;
    [...handlers].forEach(([handler, subscription]) => {
      if (closed || handlers.get(handler) !== subscription) return;
      if (subscription.once) off(event, handler);
      try {
        Promise.resolve(subscription.invoke(value)).catch(report);
      } catch (cause) {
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
