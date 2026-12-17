import { ExecutionError } from '../../core/index.js';
import { text } from '../codecs/text.js';
export class HttpError extends ExecutionError {
    status;
    headers;
    data;
    constructor(id, status, headers, data, cause) {
        super('protocol', id, cause, `HTTP ${status}`);
        this.status = status;
        this.headers = headers;
        this.data = data;
    }
    static async fromResponse(id, response) {
        const { status, headers } = response;
        let body;
        try {
            body = await text().decode(response);
        }
        catch (cause) {
            return new HttpError(id, status, headers, undefined, cause);
        }
        let data = body;
        try {
            data = JSON.parse(body);
        }
        catch {
            // Error responses can contain plain text regardless of their declared content type.
        }
        return new HttpError(id, status, headers, data);
    }
}
/** Narrows an unknown failure to an HTTP status error. */
export function isHttpError(error) {
    return error instanceof HttpError;
}
//# sourceMappingURL=http-error.js.map