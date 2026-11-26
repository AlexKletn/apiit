/** Captures declaration data while preserving protocol objects and callbacks by identity. */
export function snapshotDefinition<T extends object>(definition: T): T {
  const copies = new WeakMap<object, object>();

  function copy(value: unknown): unknown {
    if (value === null || typeof value !== 'object') return value;
    const existing = copies.get(value);
    if (existing) return existing;
    const prototype: unknown = Object.getPrototypeOf(value);
    const array = Array.isArray(value);
    if (!array && prototype !== null && prototype !== Object.prototype) return value;

    const snapshot: object = array ? new Array<unknown>(value.length) : {};
    if (!array && prototype === null) Object.setPrototypeOf(snapshot, null);
    copies.set(value, snapshot);
    Reflect.ownKeys(value).forEach((key) => {
      if (array && key === 'length') return;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor) return;
      Object.defineProperty(snapshot, key, {
        enumerable: descriptor.enumerable,
        value: copy(Reflect.get(value, key)),
      });
    });
    return Object.freeze(snapshot);
  }

  const prototype: unknown = Object.getPrototypeOf(definition);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new TypeError('Endpoint definition must be a plain object');
  }
  // The snapshot preserves each field's value type, including opaque objects by identity.
  return copy(definition) as T;
}
