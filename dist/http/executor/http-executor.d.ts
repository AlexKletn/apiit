import type { Executor } from '../../core/index.js';
import type { HttpScopeTypes } from '../scope/http-scope.js';
import type { HttpTransport } from '../ports/transport.js';
import type { HttpDefinition, HttpOptions, HttpTypes } from './http-contract.js';
export declare function createHttpExecutor(options: HttpOptions, transport: HttpTransport): Executor<HttpDefinition, HttpTypes, Record<never, never>, HttpScopeTypes>;
