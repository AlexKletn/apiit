import { responseBody } from './response-body.js';
export function binary() {
    return {
        encode(value) {
            // The native getter accepts ArrayBuffers from other realms and rejects lookalikes.
            Reflect.get(ArrayBuffer.prototype, 'byteLength', value);
            return value;
        },
        decode: (response) => responseBody(response).arrayBuffer(),
    };
}
//# sourceMappingURL=binary.js.map