export function compileBodySource(source, select, protocolKeys) {
    if (source && select)
        throw new TypeError('Choose one HTTP body source');
    if (select) {
        // The endpoint's inferred input type is taken from this same selection callback.
        return (input) => select(input);
    }
    if (source === 'input')
        return (input) => input;
    if (source) {
        const { field } = source;
        if (!field || protocolKeys.includes(field))
            throw new TypeError('Conflicting HTTP body field');
        return (input) => {
            if (input === null || typeof input !== 'object' || !Object.hasOwn(input, field)) {
                throw new TypeError(`Missing HTTP body field: ${field}`);
            }
            return Reflect.get(input, field);
        };
    }
    return (_input, remaining) => remaining;
}
//# sourceMappingURL=body-source.js.map