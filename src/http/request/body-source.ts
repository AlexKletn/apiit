/** Selects the entire endpoint input or one named field for the request body. */
export type BodySource = 'input' | { readonly field: string };

export function compileBodySource(
  source: BodySource | undefined,
  select: ((input: never) => unknown) | undefined,
  protocolKeys: readonly string[],
) {
  if (source && select) throw new TypeError('Choose one HTTP body source');
  if (select) {
    // The endpoint's inferred input type is taken from this same selection callback.
    return (input: unknown) => select(input as never);
  }
  if (source === 'input') return (input: unknown) => input;
  if (source) {
    const { field } = source;
    if (!field || protocolKeys.includes(field)) throw new TypeError('Conflicting HTTP body field');
    return (input: unknown) => {
      if (input === null || typeof input !== 'object' || !Object.hasOwn(input, field)) {
        throw new TypeError(`Missing HTTP body field: ${field}`);
      }
      return Reflect.get(input, field) as unknown;
    };
  }
  return (_input: unknown, remaining: unknown) => remaining;
}
