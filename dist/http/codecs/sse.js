import { stream } from './stream.js';
import { textRecordLimit } from './text-record-limit.js';
import { textRecordStream } from './text-record-stream.js';
/** Decodes SSE and maps each complete event to the caller's output type. */
export function sse(decode, options = {}) {
    const checkLength = textRecordLimit(options);
    return {
        streaming: true,
        async decode(response) {
            const body = await stream().decode(response);
            let data = [];
            let dataLength = 0;
            let event = '';
            let id = '';
            function parse(value) {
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
                if (field === 'event')
                    event = content;
                if (field === 'id' && !content.includes('\0'))
                    id = content;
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
//# sourceMappingURL=sse.js.map