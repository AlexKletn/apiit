import type { HttpDefinition } from '../executor/http-contract.js';
export declare function compileHttpParameters(definition: Pick<HttpDefinition, 'query' | 'headerParams'>, pathKeys: ReadonlySet<string>): {
    query: {
        key: string;
        name: string;
        read: (value: unknown) => unknown;
    }[];
    headerParams: {
        key: string;
        name: string;
    }[];
    keys: string[];
};
