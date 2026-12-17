export function extendFacade(target, extensions) {
    if (!extensions)
        return;
    const descriptors = Object.getOwnPropertyDescriptors(extensions);
    Reflect.ownKeys(descriptors).forEach((key) => {
        if (key in target || key === 'then')
            throw new TypeError(`Reserved property: ${String(key)}`);
    });
    Object.defineProperties(target, descriptors);
}
//# sourceMappingURL=extend-facade.js.map