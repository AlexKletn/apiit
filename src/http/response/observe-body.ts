import type { ExecutionContext } from '../../core/index.js';
import type { HttpEvents } from '../executor/http-contract.js';
import type { HttpResponse } from '../ports/transport.js';

export function observeBody(
  response: HttpResponse,
  context: ExecutionContext<unknown, HttpEvents>,
): HttpResponse {
  if (!response.body) return response;
  const size = response.headers.get('content-length');
  const length = size && /^\d+$/.test(size) ? Number(size) : NaN;
  const total = Number.isSafeInteger(length) ? length : undefined;
  const reader = response.body.getReader();
  let loaded = 0;
  let ended = false;
  let cancellation: Promise<void> | undefined;

  function cancel(reason: unknown) {
    if (cancellation) return cancellation;
    if (ended) return undefined;
    ended = true;
    cancellation = reader.cancel(reason).finally(() => reader.releaseLock());
    return cancellation;
  }

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      context.onCleanup(async (failure) => {
        const reason = context.signal.aborted ? context.signal.reason : failure?.cause;
        if (!ended) {
          if (failure) controller.error(reason);
          else controller.close();
        }
        await cancel(reason);
      });
    },
    async pull(controller) {
      try {
        const chunk = await reader.read();
        if (ended) return;
        if (chunk.done) {
          ended = true;
          reader.releaseLock();
          controller.close();
          return;
        }
        loaded += chunk.value.byteLength;
        context.emit('progress:download', { loaded, total });
        if (!ended) controller.enqueue(chunk.value);
      } catch (cause) {
        if (ended) return;
        ended = true;
        reader.releaseLock();
        controller.error(cause);
      }
    },
    cancel,
  }, { highWaterMark: 0 });

  return { ...response, body };
}
