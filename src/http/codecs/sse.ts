import type { StreamingResponseCodec } from './response-codec.js';
import { stream } from './stream.js';
import { TextRecordOptions, textRecordLimit } from './text-record-limit.js';
import { textRecordStream } from './text-record-stream.js';

/** A parsed server-sent event passed to the caller’s mapping function. */
export interface ServerSentEvent {
  readonly data: string;
  readonly event: string;
  readonly id: string;
}

/** Decodes SSE and maps each complete event to the caller's output type. */
export function sse<T>(
  decode: (event: ServerSentEvent) => T,
  options: TextRecordOptions = {},
): StreamingResponseCodec<T> {
  const checkLength = textRecordLimit(options);
  return {
    streaming: true,
    async decode(response) {
      const body = await stream().decode(response);
      let data: string[] = [];
      let dataLength = 0;
      let event = '';
      let id = '';

      function parse(value: string): { value: T } | undefined {
        if (value === '') {
          const result = data.length ? { data: data.join('\n'), event: event || 'message', id } : undefined;
          data = [];
          dataLength = 0;
          event = '';
          return result ? { value: decode(result) } : undefined;
        }
        const colon = value.indexOf(':');
        const field = colon < 0 ? value : value.slice(0, colon);
        const content = colon < 0 ? '' : value.slice(colon + 1).replace(/^ /, '');
        if (field === 'data') {
          dataLength += content.length + (data.length > 0 ? 1 : 0);
          checkLength(dataLength);
          data.push(content);
        }
        if (field === 'event') event = content;
        if (field === 'id' && !content.includes('\0')) id = content;
        return undefined;
      }

      return textRecordStream(body, {
        // A trailing CR may be followed by LF in the next chunk.
        delimiter: /\r\n|\n|\r(?!$)/,
        checkLength,
        parse,
      });
    },
  };
}
