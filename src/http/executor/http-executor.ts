import type {
  Contract, Execution, ExecutionContext, ExecutionExtensionContext, Executor, PreparedEndpoint,
} from '../../core/index.js';
import { iterateStream } from '../../streams/index.js';
import { HttpSend, sendWithMiddleware } from '../middleware/http-middleware.js';
import { createHttpScopeComposition } from '../scope/compose-http-scope.js';
import type { HttpScopeContext, HttpScopeTypes } from '../scope/http-scope.js';
import type { HttpRequest, HttpTransport } from '../ports/transport.js';
import { prepareRequest } from '../request/prepare-request.js';
import { isHttpError } from '../response/http-error.js';
import { prepareResponse } from '../response/prepare-response.js';
import { createResponseTrailers } from '../response/response-trailers.js';
import type {
  HttpDefinition, HttpEvents, HttpOptions, HttpTypes,
} from './http-contract.js';

function validateRequestBody(request: HttpRequest, capabilities: HttpTransport['capabilities']) {
  const streaming = request.body instanceof ReadableStream;
  if (request.fullDuplex && !streaming) {
    throw new TypeError('Full duplex requires a streaming request body');
  }
  if (streaming && !capabilities.requestStreaming) {
    throw new TypeError('HTTP transport does not support streaming requests');
  }
}

export function createHttpExecutor(
  options: HttpOptions,
  transport: HttpTransport,
): Executor<HttpDefinition, HttpTypes, Record<never, never>, HttpScopeTypes> {
  const settings = { ...options, headers: new Headers(options.headers) };
  let disposal: Promise<void> | undefined;
  const middleware = [...settings.middleware ?? []];
  const send: HttpSend = async (request) => {
    if (disposal) throw new Error('HTTP transport is disposed');
    validateRequestBody(request, transport.capabilities);
    return transport.send(request);
  };

  function prepare<D extends HttpDefinition>(definition: Readonly<D>, scope?: HttpScopeContext):
  PreparedEndpoint<Contract<HttpTypes, D>> {
    const chain = scope ? [...middleware, ...scope.middleware] : middleware;
    const route = prepareRequest(definition, settings);
    const { fullDuplex, trailers } = definition;
    const trailerExtensions = new WeakMap<AbortSignal, ReturnType<typeof createResponseTrailers>>();
    const responsePlan = prepareResponse(definition, route.method, transport.capabilities);

    async function execute(input: unknown, context: ExecutionContext<unknown, HttpEvents>) {
      let request: HttpRequest;
      try {
        request = route.request(input, context.signal);
        if (transport.capabilities.uploadProgress) {
          request = {
            ...request,
            onUploadProgress({ loaded, total }) {
              if (!Number.isSafeInteger(loaded) || loaded < 0 || context.signal.aborted) return;
              const knownTotal = Number.isSafeInteger(total) && (total ?? 0) >= loaded;
              context.emit('progress:upload', { loaded, total: knownTotal ? total : undefined });
            },
          };
        }
        if (fullDuplex || trailers) {
          const controller = new AbortController();
          context.onCleanup((failure) => {
            if (failure) controller.abort(failure.cause);
          });
          request = {
            ...request, signal: controller.signal, fullDuplex, trailers,
          };
        }
        validateRequestBody(request, transport.capabilities);
      } catch (cause) {
        context.fail(cause, 'encoding');
        return;
      }

      const retry = definition.allowRetry === true;
      const outcome = await sendWithMiddleware(request, chain, send, context.onCleanup, retry);
      if ('kind' in outcome) {
        if (!context.signal.aborted) context.fail(outcome.cause, outcome.kind);
        return;
      }
      const { response } = outcome;
      if (context.signal.aborted) {
        await response.body?.cancel(context.signal.reason);
        return;
      }

      await responsePlan.receive(response, context, trailerExtensions.get(context.signal)?.publish);
    }

    const contract = {
      isProtocolError: isHttpError,
      extensions: { method: route.method, path: route.path, buildUrl: route.buildUrl },
      extendExecution(
        execution: Pick<Execution<unknown>, 'result'>,
        _input: unknown,
        resources: ExecutionExtensionContext,
      ) {
        const extension = trailers ? createResponseTrailers(resources) : undefined;
        if (extension) trailerExtensions.set(resources.signal, extension);
        const iterator = responsePlan.streaming ? {
          [Symbol.asyncIterator]: () => iterateStream(
            execution.result as Promise<ReadableStream<unknown>>,
          ),
        } : {};
        return { ...iterator, ...(extension && { trailers: extension.trailers }) };
      },
      execute(input: unknown, context: ExecutionContext<unknown, HttpEvents>) {
        // The transport may return a body after cancellation and still owns it until it returns.
        const exchange = Promise.resolve().then(() => {
          if (!context.signal.aborted) return execute(input, context);
          return undefined;
        });
        context.onCleanup(() => exchange);
        return exchange;
      },
    };
    // The prepared route and response codec come from the same definition D as the public types.
    // The iterator is exposed only when that codec provides a validated ReadableStream.
    return contract as unknown as PreparedEndpoint<Contract<HttpTypes, D>>;
  }

  const scope = createHttpScopeComposition(transport.capabilities);
  if (settings.transportOwnership !== 'host') return { prepare, scope };
  return {
    prepare,
    scope,
    dispose() {
      disposal ??= Promise.resolve().then(() => transport.dispose?.());
      return disposal;
    },
  };
}
