import { responseBody } from './response-body.js';
export function text() {
    return {
        contentType: 'text/plain;charset=UTF-8',
        encode(value) {
            if (typeof value !== 'string')
                throw new TypeError('HTTP text body must be a string');
            return value;
        },
        decode: (response) => responseBody(response).text(),
    };
}
//# sourceMappingURL=text.js.map