/** Accepts a boolean query field, with an optional wire name. */
export function boolean(name) {
    return { name, accepts: (value) => typeof value === 'boolean' };
}
/** Allows omission of a query field while retaining its value type. */
export function optional(field) {
    return { ...field, optional: true };
}
export function compileQuery(declaration) {
    return Object.entries(declaration).map(([key, field]) => {
        if (field === true || typeof field === 'string') {
            return { key, name: field === true ? key : field, read: (value) => value };
        }
        if (!field || typeof field !== 'object' || !('accepts' in field)
            || typeof field.accepts !== 'function') {
            throw new TypeError(`Invalid query declaration: ${key}`);
        }
        const name = 'name' in field ? field.name : undefined;
        const optionalField = 'optional' in field ? field.optional : undefined;
        if ((name !== undefined && typeof name !== 'string')
            || (optionalField !== undefined && typeof optionalField !== 'boolean')) {
            throw new TypeError(`Invalid query declaration: ${key}`);
        }
        const accepts = field.accepts.bind(field);
        return {
            key,
            name: typeof name === 'string' ? name : key,
            read(value) {
                if (value === undefined && optionalField)
                    return undefined;
                if (!accepts(value))
                    throw new TypeError(`Invalid or missing query parameter: ${key}`);
                return value;
            },
        };
    });
}
//# sourceMappingURL=query-field.js.map