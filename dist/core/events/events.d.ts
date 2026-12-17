export type Handler<T> = (value: T) => unknown;
export type Subscriber<Events extends object> = {
    on<K extends keyof Events>(event: K, handler: Handler<Events[K]>): () => void;
    once<K extends keyof Events>(event: K, handler: Handler<Events[K]>): () => void;
    off<K extends keyof Events>(event: K, handler: Handler<Events[K]>): void;
};
export declare function createEvents<Events extends object>(report: (cause: unknown) => void): {
    subscriber: Subscriber<Events>;
    emit: <K extends keyof Events>(event: K, value: Events[K]) => void;
    close: () => void;
};
