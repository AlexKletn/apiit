import type { StreamingResponseCodec } from './response-codec.js';
import { stream } from './stream.js';
import { TextRecordOptions, textRecordLimit } from './text-record-limit.js';
import { textRecordStream } from './text-record-stream.js';

/** Decodes newline-delimited JSON and rejects oversized records. */
export function ndjson<T>(
  decode: (line: string) => T = JSON.parse,
  options: TextRecordOptions = {},
): StreamingResponseCodec<T> {
  const checkLength = textRecordLimit(options);
  return {
    streaming: true,
    async decode(response) {
      return textRecordStream(await stream().decode(response), {
        delimiter: /\r?\n/,
        flushLastLine: true,
        checkLength,
        parse: (line) => (line.trim() ? { value: decode(line) } : undefined),
      });
    },
  };
}
