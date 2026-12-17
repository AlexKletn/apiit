import type { Execution } from '../execution/execution.js';
export interface Invocation {
    readonly execution: Readonly<Pick<Execution<unknown>, 'id' | 'state' | 'signal' | 'error' | 'result' | 'completed' | 'on' | 'off' | 'once'>>;
    readonly metadata: Map<PropertyKey, unknown>;
}
export type Middleware = (context: Invocation, next: () => Promise<void>) => void | Promise<void>;
export declare function composeMiddleware(chain: readonly Middleware[], execution: Execution<unknown>, metadata: Map<PropertyKey, unknown>, execute: () => void | Promise<void>): Promise<void>;
