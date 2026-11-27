export type Pathname<Path extends string> = Path extends `${infer Before}#${string}`
  ? Pathname<Before>
  : Path extends `${infer Before}?${string}` ? Before : Path;

type SegmentKey<Segment extends string> = Segment extends `:${infer Key}` ? Key : never;

type SegmentKeys<Path extends string> = Path extends `${infer First}/${infer Rest}`
  ? SegmentKey<First> | SegmentKeys<Rest> : SegmentKey<Path>;

export type PathKeys<Path extends string> = SegmentKeys<Pathname<Path>>;

export function compilePath(template: string) {
  const separator = template.search(/[?#]/);
  const pathname = separator < 0 ? template : template.slice(0, separator);
  const suffix = separator < 0 ? '' : template.slice(separator);
  const segments = pathname.split('/');
  const keys = new Set<string>();
  const renderers = segments.map((segment) => {
    if (!segment.startsWith(':')) return () => segment;
    const key = segment.slice(1);
    if (!key) throw new TypeError('Empty path parameter name');
    keys.add(key);
    return (fields: Readonly<Record<string, unknown>>) => {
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
    build: (fields: Readonly<Record<string, unknown>>) => (
      renderers.map((render) => render(fields)).join('/') + suffix
    ),
  };
}
