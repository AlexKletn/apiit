import type { HttpRequest, HttpResponse } from '../ports/transport.js';
import { createAttemptSender } from './attempt-sender.js';
import { linkRequestSignal } from './request-signal.js';

/** Sends a prepared request through the remaining HTTP middleware and transport. */
export type HttpSend = (request: HttpRequest) => Promise<HttpResponse>;

/** Wraps a prepared HTTP exchange and can modify the request or response. */
export type HttpMiddleware = (
  request: HttpRequest,
  next: HttpSend,
) => Promise<HttpResponse>;

type ExchangeResult = { response: HttpResponse }
| { kind: 'middleware' | 'transport'; cause: unknown };

export function sendWithMiddleware(
  request: HttpRequest,
  middleware: readonly HttpMiddleware[],
  send: HttpSend,
  onCleanup: (handler: () => void | Promise<void>) => void,
  allowRetry: boolean,
): Promise<ExchangeResult> {
  const transportFailures = new Set<unknown>();
  const bodies = new Set<ReadableStream<Uint8Array>>();
  const pending = new Set<Promise<HttpResponse>>();
  const transfers = new Set<Promise<unknown>>();
  let accepting = true;

  function track(next: HttpSend): HttpSend {
    return (current) => {
      if (!accepting) return Promise.reject(new Error('HTTP middleware exchange has settled'));
      const response = Promise.resolve().then(() => {
        request.signal.throwIfAborted();
        return next(current);
      }).then((result) => {
        if (result.body) bodies.add(result.body);
        [result.requestCompleted, result.trailers].forEach((transfer) => {
          if (!transfer) return;
          transfer.catch(() => {});
          transfers.add(transfer);
        });
        return result;
      });
      pending.add(response);
      response.then(() => pending.delete(response), () => pending.delete(response));
      return response;
    };
  }

  const sendAttempt = createAttemptSender(send, allowRetry, request.signal, (cause) => {
    // Middleware sees the original rejection so it can decide whether to retry.
    transportFailures.add(cause);
  });
  const exchange = middleware.reduceRight<HttpSend>(
    (next, handler) => track((current) => handler(current, next)),
    track((current) => sendAttempt({
      ...current,
      signal: linkRequestSignal(request.signal, current.signal, onCleanup),
      fullDuplex: request.fullDuplex,
      trailers: request.trailers,
      onUploadProgress: request.onUploadProgress,
    })),
  );

  const outcome = exchange(request).then<ExchangeResult, ExchangeResult>(
    (response) => ({ response }),
    (cause) => ({ kind: transportFailures.has(cause) ? 'transport' : 'middleware', cause }),
  ).finally(() => { accepting = false; });

  onCleanup(async () => {
    const result = await outcome;
    await Promise.allSettled(pending);
    const retained = 'response' in result ? result.response.body : undefined;
    const discarded = [...bodies].filter((body) => body !== retained && !body.locked);
    try {
      const results = await Promise.allSettled(discarded.map((body) => body.cancel()));
      const failures = results.flatMap((entry) => (entry.status === 'rejected' ? [entry.reason] : []));
      if (failures.length) throw new AggregateError(failures, 'Could not cancel discarded HTTP bodies');
    } finally {
      await Promise.allSettled(transfers);
      bodies.clear();
      transfers.clear();
    }
  });

  return outcome;
}
