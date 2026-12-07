/**
 * Test helpers for running HTTP endpoints against in-memory transport handlers.
 *
 * @module
 */

import type { HttpRequest, HttpResponse, HttpTransport } from '../http/ports/transport.js';

/** Creates an HTTP transport backed by a deterministic test handler. */
export function mockHttpTransport<Raw>(
  send: (request: HttpRequest) => HttpResponse<Raw> | Promise<HttpResponse<Raw>>,
  capabilities: Partial<HttpTransport['capabilities']> = {},
): HttpTransport<Raw> {
  return {
    capabilities: {
      requestStreaming: true,
      responseStreaming: true,
      fullDuplex: false,
      uploadProgress: false,
      trailers: false,
      ...capabilities,
    },
    async send(request) { return send(request); },
  };
}
