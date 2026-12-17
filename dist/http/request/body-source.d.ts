export type BodySource = 'input' | {
    readonly field: string;
};
export declare function compileBodySource(source: BodySource | undefined, select: ((input: never) => unknown) | undefined, protocolKeys: readonly string[]): (_input: unknown, remaining: unknown) => unknown;
