import { empty } from '../codecs/empty.js';
import { json } from '../codecs/json.js';
import { JsonValidationError } from '../codecs/json-validation-error.js';
import { HttpError } from './http-error.js';
import { observeBody } from './observe-body.js';
import { trackStream } from './response.js';
export function prepareResponse(definition, method, capabilities) {
    const codec = definition.response ?? json();
    const { fullDuplex, trailers } = definition;
    if (trailers && !capabilities.trailers)
        throw new TypeError('HTTP transport does not support trailers');
    if (fullDuplex) {
        if (!capabilities.fullDuplex
            || !capabilities.requestStreaming || !capabilities.responseStreaming) {
            throw new TypeError('HTTP transport does not support full duplex');
        }
        if (!codec.streaming)
            throw new TypeError('Full duplex requires a streaming response codec');
    }
    if (codec.streaming && codec.transfersBody) {
        throw new TypeError('A streaming codec cannot transfer the raw response body');
    }
    if (codec.streaming && !capabilities.responseStreaming) {
        throw new TypeError('HTTP transport does not support streaming responses');
    }
    async function receive(response, context, publishTrailers) {
        let observed = response;
        try {
            const success = response.status >= 200 && response.status < 300;
            if (!codec.transfersBody || !success)
                observed = observeBody(response, context);
            if (fullDuplex && !response.requestCompleted) {
                context.fail(new Error('Full-duplex transport did not report request completion'), 'transport');
                return;
            }
            if (trailers && !response.trailers && success) {
                context.fail(new Error('HTTP transport did not report response trailers'), 'transport');
                return;
            }
            let transferFailed = false;
            const failTransfer = (cause) => {
                if (!transferFailed && !context.signal.aborted && success)
                    context.fail(cause, 'transport');
                transferFailed = true;
            };
            const pending = [];
            if (fullDuplex && response.requestCompleted) {
                pending.push(response.requestCompleted.catch(failTransfer));
            }
            if (trailers && response.trailers) {
                pending.push(response.trailers.then(publishTrailers, failTransfer));
            }
            const transfers = pending.length ? Promise.all(pending) : undefined;
            if (transfers)
                context.onCleanup(async () => { await transfers; });
            if (!success) {
                const error = await HttpError.fromResponse(context.id, observed);
                if (!context.signal.aborted)
                    context.fail(error);
                return;
            }
            const decoder = !definition.response && (method === 'HEAD' || response.status === 204)
                ? empty() : codec;
            const output = await decoder.decode(observed);
            if (context.signal.aborted || transferFailed) {
                if (output instanceof ReadableStream)
                    await output.cancel(context.signal.reason);
                return;
            }
            const complete = () => {
                if (!transfers)
                    context.complete();
                else {
                    transfers.then(() => {
                        if (!transferFailed && !context.signal.aborted)
                            context.complete();
                    });
                }
            };
            if (codec.streaming) {
                if (!(output instanceof ReadableStream)) {
                    throw new TypeError('A streaming codec must return a ReadableStream');
                }
                context.resolve(trackStream(output, context, complete));
            }
            else if (transfers) {
                context.resolve(output);
                complete();
            }
            else
                context.succeed(output);
        }
        catch (cause) {
            if (observed === response) {
                context.onCleanup(async () => {
                    if (response.body && !response.body.locked)
                        await response.body.cancel(cause);
                });
            }
            if (!context.signal.aborted) {
                if (cause instanceof JsonValidationError)
                    context.fail(cause.cause, 'validation');
                else
                    context.fail(cause, 'decoding');
            }
        }
    }
    return { receive, streaming: codec.streaming };
}
//# sourceMappingURL=prepare-response.js.map