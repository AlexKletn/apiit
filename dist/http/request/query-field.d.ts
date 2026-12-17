export interface QueryField<T> {
    readonly name?: string;
    readonly optional?: boolean;
    accepts(value: unknown): value is T;
}
export type QueryDeclaration = string | true | QueryField<unknown>;
type QueryValue<Q> = Q extends QueryField<infer T> ? T : string | number | boolean | readonly (string | number | boolean)[];
type Optional<Q> = Q extends string | true | {
    readonly optional: true;
} ? true : false;
export type QueryInput<Fields> = {
    [Key in keyof Fields as Optional<Fields[Key]> extends true ? never : Key]: QueryValue<Fields[Key]>;
} & {
    [Key in keyof Fields as Optional<Fields[Key]> extends true ? Key : never]?: QueryValue<Fields[Key]>;
};
/** Accepts a boolean query field, with an optional wire name. */
export declare function boolean(name?: string): QueryField<boolean> & {
    readonly optional?: false;
};
/** Allows omission of a query field while retaining its value type. */
export declare function optional<T>(field: QueryField<T>): QueryField<T> & {
    readonly optional: true;
};
export declare function compileQuery(declaration: Readonly<Record<string, unknown>>): {
    key: string;
    name: string;
    read: (value: unknown) => unknown;
}[];
export {};
