/** Bytes transferred so far and the total size when known. */
export interface HttpProgress {
  /** Bytes transferred for the current attempt. */
  readonly loaded: number;
  /** Total bytes, when known. */
  readonly total?: number;
}

/** A prepared request with cancellation and transport requirements. */
export interface HttpRequest {
  readonly url: string;
  readonly method: string;
  readonly headers: Headers;
  readonly body?: BodyInit;
  readonly signal: AbortSignal;
  readonly credentials: RequestCredentials;
  readonly fullDuplex?: true;
  readonly trailers?: true;
  readonly onUploadProgress?: (progress: HttpProgress) => void;
}

/** A transport response with a byte stream, raw result, and optional exchange promises. */
export interface HttpResponse<Raw = unknown> {
  readonly status: number;
  readonly headers: Headers;
  readonly body: ReadableStream<Uint8Array> | null;
  readonly raw: Raw;
  /** Settles when the transport receives trailers, or when the exchange is aborted. */
  readonly trailers?: Promise<Headers>;
  /** For a full-duplex exchange, settles when the transport finishes sending the request. */
  readonly requestCompleted?: Promise<void>;
}

/** Sends prepared HTTP requests and declares the features the executor can require. */
export interface HttpTransport<Raw = unknown> {
  readonly capabilities: {
    readonly requestStreaming: boolean;
    readonly responseStreaming: boolean;
    readonly fullDuplex: boolean;
    readonly uploadProgress: boolean;
    readonly trailers: boolean;
  };
  send(request: HttpRequest): Promise<HttpResponse<Raw>>;
  /** Releases transport resources after its outstanding exchanges have settled. */
  dispose?(): void | Promise<void>;
}
