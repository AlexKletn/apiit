/** Describes a typed query input field and how it maps to a URL parameter. */
export interface QueryField<T> {
  readonly name?: string;
  readonly optional?: boolean;
  accepts(value: unknown): value is T;
}

/** Shorthand or typed declaration for a field mapped into the URL query string. */
export type QueryDeclaration = string | true | QueryField<unknown>;

type QueryValue<Q> = Q extends QueryField<infer T> ? T
  : string | number | boolean | readonly (string | number | boolean)[];

type Optional<Q> = Q extends string | true | { readonly optional: true } ? true : false;

export type QueryInput<Fields> = {
  [Key in keyof Fields as Optional<Fields[Key]> extends true ? never : Key]:
  QueryValue<Fields[Key]>;
} & {
  [Key in keyof Fields as Optional<Fields[Key]> extends true ? Key : never]?:
  QueryValue<Fields[Key]>;
};

/** Accepts a boolean query field, with an optional wire name. */
export function boolean(name?: string): QueryField<boolean> & { readonly optional?: false } {
  return { name, accepts: (value): value is boolean => typeof value === 'boolean' };
}

/** Allows omission of a query field while retaining its value type. */
export function optional<T>(field: QueryField<T>): QueryField<T> & { readonly optional: true } {
  return { ...field, optional: true };
}

export function compileQuery(declaration: Readonly<Record<string, unknown>>) {
  return Object.entries(declaration).map(([key, field]) => {
    if (field === true || typeof field === 'string') {
      return { key, name: field === true ? key : field, read: (value: unknown) => value };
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
      read(value: unknown) {
        if (value === undefined && optionalField) return undefined;
        if (!accepts(value)) throw new TypeError(`Invalid or missing query parameter: ${key}`);
        return value;
      },
    };
  });
}
