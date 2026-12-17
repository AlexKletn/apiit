import { responseBody } from './response-body.js';
export function blob() {
    return {
        encode(value) {
            // Use the platform brand check without copying or consuming the body.
            Reflect.get(Blob.prototype, 'size', value);
            return value;
        },
        decode: (response) => responseBody(response).blob(),
    };
}
//# sourceMappingURL=blob.js.map