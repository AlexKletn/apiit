import type { ResponseFormat } from '@/Host/types';
import type { ProgressEvent } from './types';

export async function readResponse(
  response: Response,
  format: ResponseFormat,
  report: (progress: ProgressEvent) => void,
): Promise<unknown> {
  const contentLength = response.headers.get('content-length');
  const length = Number(contentLength);
  const total = contentLength !== null && Number.isSafeInteger(length) && length >= 0 && !response.headers.has('content-encoding')
    ? length : undefined;
  let loaded = 0;
  const body = response.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      loaded += chunk.byteLength;
      report({
        loaded,
        total,
        progress: total && loaded <= total ? loaded / total : undefined,
        bytes: chunk.byteLength,
        download: true,
      });
      controller.enqueue(chunk);
    },
  }));
  const reader = new Response(body, { headers: response.headers });
  if (format === 'blob') return reader.blob();
  const text = await reader.text();
  if (format === 'text' || !text) return text;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
