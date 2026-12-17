import { responseBody } from './response-body.js';
export function formData() {
    return {
        encode(value) {
            // The platform checks the FormData receiver without mutating its entries.
            FormData.prototype.has.call(value, '');
            return value;
        },
        decode: (response) => responseBody(response).formData(),
    };
}
//# sourceMappingURL=form-data.js.map