export type Pathname<Path extends string> = Path extends `${infer Before}#${string}` ? Pathname<Before> : Path extends `${infer Before}?${string}` ? Before : Path;
type SegmentKey<Segment extends string> = Segment extends `:${infer Key}` ? Key : never;
type SegmentKeys<Path extends string> = Path extends `${infer First}/${infer Rest}` ? SegmentKey<First> | SegmentKeys<Rest> : SegmentKey<Path>;
export type PathKeys<Path extends string> = SegmentKeys<Pathname<Path>>;
export declare function compilePath(template: string): {
    keys: Set<string>;
    build: (fields: Readonly<Record<string, unknown>>) => string;
};
export {};
