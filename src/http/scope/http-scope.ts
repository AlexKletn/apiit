import type { ScopeTypes } from '../../core/index.js';
import type {
  ExplicitHttpDefinition, HttpDefinition, HttpFields,
} from '../executor/http-contract.js';
import type { HttpMiddleware } from '../middleware/http-middleware.js';
import type { Pathname } from '../request/path-template.js';

/** Protocol options inherited by endpoints created within an HTTP scope. */
export interface HttpScopeOptions extends Pick<HttpDefinition, 'headers' | 'query' | 'headerParams'> {
  readonly path?: string;
  readonly protocol?: { readonly middleware?: readonly HttpMiddleware[] };
  readonly requirements?: Pick<HttpDefinition, 'fullDuplex' | 'trailers'>;
}

type ScopedHttpDefinition = Omit<HttpDefinition, 'path'> & { readonly path?: string };

export interface HttpScopeContext {
  readonly path: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly query?: HttpDefinition['query'];
  readonly headerParams?: HttpDefinition['headerParams'];
  readonly middleware: readonly HttpMiddleware[];
  readonly requirements?: HttpScopeOptions['requirements'];
}

type WithoutLeadingSlash<P extends string> = P extends `/${infer Rest}`
  ? WithoutLeadingSlash<Rest> : P;

type WithoutTrailingSlash<P extends string> = P extends `${infer Rest}/`
  ? WithoutTrailingSlash<Rest> : P;

type AbsolutePath<P extends string> = P extends `/${string}` ? P : `/${P}`;

type JoinPath<Parent extends string, Child extends string> = Parent extends ''
  ? Child extends '' ? '' : AbsolutePath<Child>
  : Child extends '' ? Parent
    : `${WithoutTrailingSlash<Parent>}/${WithoutLeadingSlash<Child>}`;

type PathOf<T> = 'path' extends keyof T
  ? Extract<T['path'], string> | (undefined extends T['path'] ? '' : never) : '';

type PathSuffix<P extends string> = P extends `${Pathname<P>}${infer Suffix}` ? Suffix : '';

type ScopedEndpointPath<Parent extends string, Local extends string> =
  Local extends string ? `${EndpointPath<JoinPath<Parent, Pathname<Local>>>}${PathSuffix<Local>}` : never;

type Field<T, K extends PropertyKey> = K extends keyof T ? NonNullable<T[K]> : object;

type Mappings<Parent, Local> = {
  readonly query: Field<Parent, 'query'> & Field<Local, 'query'>;
  readonly headerParams: Field<Parent, 'headerParams'> & Field<Local, 'headerParams'>;
};

type ComposedHttpScope<Parent, Local> = Mappings<Parent, Local> & {
  readonly path: JoinPath<PathOf<Parent>, PathOf<Local>>;
  readonly requirements: Field<Parent, 'requirements'> & Field<Local, 'requirements'>;
};

type EndpointPath<Path extends string> = Path extends '' ? '/' : Path;

type EffectiveHttpDefinition<Parent, Local> = Local extends object
  ? Omit<Local, 'path' | 'headers' | 'query' | 'headerParams'>
  & Mappings<Parent, Local>
  & Field<Parent, 'requirements'>
  & {
    readonly path: ScopedEndpointPath<PathOf<Parent>, PathOf<Local>>;
    readonly headers: Readonly<Record<string, string>>;
  }
  : never;

/** Maps inherited HTTP scope options into effective declarations and endpoint input types. */
export interface HttpScopeTypes extends ScopeTypes {
  readonly context: HttpScopeContext;
  readonly options: HttpScopeOptions;
  readonly declaration: ScopedHttpDefinition;
  readonly explicitDefinition: Omit<ExplicitHttpDefinition, 'path'> & { readonly path?: string };
  readonly composed: ComposedHttpScope<this['parent'], this['options']>;
  readonly effective: EffectiveHttpDefinition<this['parent'], this['definition']>;
  readonly inheritedInput: HttpFields<this['parent']>;
}
