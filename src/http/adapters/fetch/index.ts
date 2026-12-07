/**
 * Fetch transport for HTTP executors on runtimes that provide the Fetch API.
 *
 * @module
 */

import type { HttpTransport } from '../../ports/transport.js';

function supportsStreamingUpload() {
  if (typeof Request === 'undefined' || typeof ReadableStream === 'undefined') return false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) { controller.close(); },
  });
  try {
    const options = { method: 'POST', body, duplex: 'half' };
    const request = new Request('https://apiit.invalid/', options);
    // Some platforms accept a stream as input but coerce it to text.
    return request.body === body;
  } catch {
    return false;
  }
}

/** Uses the platform Fetch API, with half-duplex streaming uploads. */
export function fetchTransport(
  fetcher: typeof fetch = (input, init) => globalThis.fetch(input, init),
): HttpTransport<Response> {
  const requestStreaming = supportsStreamingUpload();
  return {
    capabilities: {
      requestStreaming,
      responseStreaming: typeof Response !== 'undefined' && 'body' in Response.prototype,
      fullDuplex: false,
      uploadProgress: false,
      trailers: false,
    },
    async send(request) {
      const {
        url, body, ...init
      } = request;
      const streaming = typeof ReadableStream !== 'undefined' && body instanceof ReadableStream;
      if (streaming && !requestStreaming) throw new TypeError('Fetch does not support streaming requests');
      const response = await fetcher(url, {
        ...init,
        body,
        ...(streaming && { duplex: 'half' }),
      });
      return {
        status: response.status,
        headers: response.headers,
        body: response.body,
        raw: response,
      };
    },
  };
}
