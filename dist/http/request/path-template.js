export function compilePath(template) {
    const separator = template.search(/[?#]/);
    const pathname = separator < 0 ? template : template.slice(0, separator);
    const suffix = separator < 0 ? '' : template.slice(separator);
    const segments = pathname.split('/');
    const keys = new Set();
    const renderers = segments.map((segment) => {
        if (!segment.startsWith(':'))
            return () => segment;
        const key = segment.slice(1);
        if (!key)
            throw new TypeError('Empty path parameter name');
        keys.add(key);
        return (fields) => {
            const value = fields[key];
            if (!Object.hasOwn(fields, key) || value == null) {
                throw new TypeError(`Missing path parameter: ${key}`);
            }
            if ((typeof value !== 'string' && typeof value !== 'number')
                || value === '.' || value === '..') {
                throw new TypeError(`Invalid path parameter: ${key}`);
            }
            return encodeURIComponent(String(value));
        };
    });
    return {
        keys,
        build: (fields) => (renderers.map((render) => render(fields)).join('/') + suffix),
    };
}
//# sourceMappingURL=path-template.js.map