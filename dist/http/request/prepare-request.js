import { json } from '../codecs/json.js';
import { compileBodySource } from './body-source.js';
import { compilePath } from './path-template.js';
import { compileHttpParameters } from './http-parameters.js';
function fields(input) {
    const data = Object.create(null);
    if (input && typeof input === 'object') {
        const prototype = Object.getPrototypeOf(input);
        if (prototype === Object.prototype || prototype === null) {
            Object.entries(input).forEach(([key, value]) => {
                if (value !== undefined)
                    data[key] = value;
            });
        }
    }
    return data;
}
function queryValue(params, key, value) {
    if (value === undefined)
        return;
    if (Array.isArray(value)) {
        value.forEach((item) => queryValue(params, key, item));
        return;
    }
    if (value !== null && typeof value === 'object')
        throw new TypeError(`Invalid query field: ${key}`);
    params.append(key, String(value));
}
export function prepareRequest(definition, options) {
    const method = definition.method.toUpperCase();
    const { path } = definition;
    const { bodyFrom, select, serializeQuery } = definition;
    // The declaration ties the selector to the codec, but external data still needs validation.
    const codec = (definition.body ?? json());
    const template = compilePath(path);
    const { query, headerParams, keys } = compileHttpParameters(definition, template.keys);
    if (!/^[!#$%&'*+.^_`|~\w-]+$/.test(method))
        throw new TypeError('Invalid HTTP method');
    const noBody = method === 'GET' || method === 'HEAD';
    if (noBody && (definition.body || select || bodyFrom))
        throw new TypeError(`${method} cannot have a body`);
    const readBody = compileBodySource(bodyFrom, select, keys);
    const baseURL = options.baseURL?.replace(/\/$/, '') ?? '';
    const headers = new Headers(options.headers);
    new Headers(definition.headers).forEach((value, key) => headers.set(key, value));
    function split(input) {
        const data = fields(input);
        const route = template.build(data);
        const provided = new Headers(headers);
        headerParams.forEach(({ key, name }) => {
            const value = data[key];
            if (value === undefined)
                return;
            if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
                throw new TypeError(`Invalid header parameter: ${key}`);
            }
            provided.set(name, String(value));
        });
        const queryFields = Object.create(null);
        query.forEach(({ key, name, read }) => {
            const value = read(data[key]);
            if (value !== undefined)
                queryFields[name] = value;
        });
        keys.forEach((key) => { delete data[key]; });
        if (noBody) {
            Object.entries(data).forEach(([key, value]) => {
                if (value !== undefined) {
                    if (Object.hasOwn(queryFields, key))
                        throw new TypeError(`Conflicting query field: ${key}`);
                    queryFields[key] = value;
                }
            });
        }
        const defaultParams = new URLSearchParams();
        let params;
        if (serializeQuery)
            params = String(serializeQuery(queryFields)).replace(/^\?/, '');
        else {
            Object.entries(queryFields).forEach(([key, value]) => queryValue(defaultParams, key, value));
            params = defaultParams.toString();
        }
        const fullPath = baseURL ? `${baseURL}/${route.replace(/^\//, '')}` : route;
        const hashAt = fullPath.indexOf('#');
        const beforeHash = hashAt < 0 ? fullPath : fullPath.slice(0, hashAt);
        const hash = hashAt < 0 ? '' : fullPath.slice(hashAt);
        const separator = beforeHash.includes('?') ? '&' : '?';
        const url = params ? `${beforeHash}${separator}${params}${hash}` : fullPath;
        return { url, data, provided };
    }
    function request(input, signal) {
        const { url, data, provided } = split(input);
        const prototype = input == null ? undefined : Object.getPrototypeOf(input);
        const remaining = prototype === Object.prototype || prototype === null ? data : input;
        const value = noBody ? undefined : readBody(input, remaining);
        const body = noBody || value === undefined ? undefined : codec.encode(value);
        if (body !== undefined && codec.contentType && !provided.has('content-type')) {
            provided.set('content-type', codec.contentType);
        }
        return {
            url, headers: provided, method, body, signal, credentials: options.credentials ?? 'same-origin',
        };
    }
    return {
        method, path, buildUrl: (input) => split(input).url, request,
    };
}
//# sourceMappingURL=prepare-request.js.map