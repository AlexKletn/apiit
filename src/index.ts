/**
 * Declare typed API operations by binding a Host to a protocol executor.
 *
 * @example
 * ```ts
 * import { host } from "jsr:@obscur/apiit";
 * import { http, json } from "jsr:@obscur/apiit/http";
 *
 * const api = host(http({ baseURL: "https://example.com/api" }));
 * const getUser = api.endpoint({
 *   method: "GET",
 *   path: "/users/:id",
 *   response: json<{ name: string }>(),
 * });
 *
 * const user = await getUser({ id: "42" });
 * ```
 *
 * @module
 */

export * from './core/index.js';
