import type { HttpTransport } from '../../ports/transport.js';
/** Uses the platform Fetch API, with half-duplex streaming uploads. */
export declare function fetchTransport(fetcher?: typeof fetch): HttpTransport<Response>;
