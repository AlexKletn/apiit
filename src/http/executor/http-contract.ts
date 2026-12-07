import type { CoreExecutionError, EndpointTypes } from '../../core/index.js';
import type { BodyCodec } from '../codecs/body-codec.js';
import type { RawResponseCodec } from '../codecs/raw.js';
import type { ResponseCodec, StreamingResponseCodec } from '../codecs/response-codec.js';
import type { HttpMiddleware } from '../middleware/http-middleware.js';
import type { HttpProgress, HttpTransport } from '../ports/transport.js';
import type { HttpError } from '../response/http-error.js';
import type { BodySource } from '../request/body-source.js';
import type { PathKeys } from '../request/path-template.js';
import type { QueryDeclaration, QueryInput } from '../request/query-field.js';

/** An HTTP endpoint declaration with URL bindings, body codecs, and transport requirements. */
export interface HttpDefinition {
  readonly method: string;
  readonly path: string;
  /** Permits middleware to retry an operation the caller knows is safe to repeat. */
  readonly allowRetry?: boolean;
  /** Requires overlapping request and response streaming. */
  readonly fullDuplex?: true;
  /** Requires response trailers and exposes them on the execution. */
  readonly trailers?: true;
  readonly body?: BodyCodec<never>;
  readonly bodyFrom?: BodySource;
  readonly response?: ResponseCodec<unknown> | StreamingResponseCodec<unknown>;
  readonly query?: Readonly<Record<string, QueryDeclaration>>;
  readonly headerParams?: Readonly<Record<string, string>>;
  readonly headers?: HeadersInit;
  readonly serializeQuery?: (fields: Readonly<Record<string, unknown>>) => string | URLSearchParams;
  readonly select?: (input: never) => unknown;
}

/** A declaration using the default JSON request and response codecs. */
export interface ExplicitHttpDefinition extends HttpDefinition {
  readonly body?: never;
  readonly response?: never;
  readonly select?: never;
}

/** Defaults and transport configuration shared by endpoints of an HTTP executor. */
export interface HttpOptions<Raw = unknown> {
  readonly baseURL?: string;
  readonly credentials?: RequestCredentials;
  readonly headers?: HeadersInit;
  readonly transport?: HttpTransport<Raw>;
  /** Transfer a dedicated transport to the Host. Supplied transports are external by default. */
  readonly transportOwnership?: 'host' | 'external';
  readonly middleware?: readonly HttpMiddleware[];
}

type PathInput<D> = D extends { path: infer P extends string }
  ? { [Key in PathKeys<P>]: string | number } : object;

type EncodedBody<D> = D extends { body: BodyCodec<infer T> } ? T : unknown;

type BodySelectionValidation<D> = D extends {
  body: BodyCodec<infer Input>;
  select: (input: never) => infer Selected;
} ? [Selected] extends [Input | undefined] ? unknown : { select: never } : unknown;

type BodyInput<D> = D extends { bodyFrom: { field: infer K extends string } }
  ? Record<K, EncodedBody<D>>
  : EncodedBody<D>;

type QueryFields<D> = D extends { query: infer Q } ? QueryInput<Q> : object;

type HeaderInput<D> = D extends { headerParams: infer H }
  ? { [K in keyof H]?: string | number | boolean } : object;

export type HttpFields<D> = PathInput<D> & QueryFields<D> & HeaderInput<D>;

type WithFields<D, Input> = keyof HttpFields<D> extends never ? Input : HttpFields<D> & Input;

type HttpInput<D> = D extends { select: (input: infer T) => unknown } ? WithFields<D, T>
  : D extends { body: BodyCodec<never> } | { bodyFrom: BodySource } ? WithFields<D, BodyInput<D>>
    : keyof HttpFields<D> extends never ? Record<string, unknown> | undefined
      : Record<never, never> extends HttpFields<D> ? HttpFields<D> | undefined : HttpFields<D>;

type HttpOutput<D, Raw> = D extends { response: RawResponseCodec } ? Raw
  : D extends { response: StreamingResponseCodec<infer T> } ? ReadableStream<T>
    : D extends { response: ResponseCodec<infer T> } ? T : unknown;

/** HTTP-specific endpoint metadata and URL construction using the endpoint’s typed input. */
export interface HttpEndpoint<D> {
  readonly method: string;
  readonly path: string;
  buildUrl(...args: undefined extends HttpInput<D>
    ? [input?: HttpInput<D>]
    : [input: HttpInput<D>]): string;
}

/** Upload and download progress events exposed by HTTP executions. */
export type HttpEvents = {
  'progress:download': HttpProgress;
  'progress:upload': HttpProgress;
};

type StreamExtension<D> = D extends { response: StreamingResponseCodec<infer T> }
  ? AsyncIterable<T> : Record<never, never>;
type TrailerExtension<D> = D extends { trailers: true }
  ? { readonly trailers: Promise<Headers> } : Record<never, never>;

/** Derives the HTTP endpoint contract from its declaration and raw response type. */
export interface HttpTypes<Raw = unknown> extends EndpointTypes {
  readonly explicitDefinition: ExplicitHttpDefinition;
  readonly input: HttpInput<this['definition']>;
  readonly validation: BodySelectionValidation<this['definition']>;
  readonly output: HttpOutput<this['definition'], Raw>;
  readonly endpoint: HttpEndpoint<this['definition']>;
  readonly events: HttpEvents;
  readonly error: CoreExecutionError | HttpError;
  readonly execution: StreamExtension<this['definition']> & TrailerExtension<this['definition']>;
}
