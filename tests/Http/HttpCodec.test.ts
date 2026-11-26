import { expect, jest, test } from '@jest/globals';
import { host } from '../../src/index.js';
import {
  binary, blob, formData, http, httpCodec, json, stream, text,
} from '../../src/http/index.js';
import { mockHttpTransport } from '../../src/testing/index.js';

test('uses a custom codec with different input and output types', async () => {
  const csv = httpCodec({
    contentType: 'text/csv',
    encode(values: readonly number[]) {
      return values.join(',');
    },
    async decode(response) {
      const csvText = await text().decode(response);
      return { sum: Number(csvText) };
    },
  });
  const backend = host(http({
    transport: mockHttpTransport((request) => {
      expect(request.body).toBe('1,2,3');
      expect(request.headers.get('content-type')).toBe('text/csv');
      const response = new Response('6');
      return {
        status: 200, headers: response.headers, body: response.body, raw: response,
      };
    }),
  }));
  const calculate = backend.endpoint({
    method: 'POST', path: '/calculate', body: csv, response: csv,
  });
  const totals: { sum: number } = await calculate([1, 2, 3]);
  expect(totals).toEqual({ sum: 6 });
  await backend.dispose();
});

test('distinguishes malformed JSON from rejected application data', async () => {
  const rejected = new Error('expected a positive number');
  const validate = json((value) => {
    if (typeof value !== 'number' || value <= 0) throw rejected;
    return value;
  });
  const transport = mockHttpTransport(({ url }) => {
    const response = new Response(url === '/malformed' ? '{' : '-1');
    return {
      status: 200, headers: response.headers, body: response.body, raw: response,
    };
  });
  const backend = host(http({ transport }));
  await expect(backend({
    method: 'GET', path: '/malformed', response: validate,
  })).rejects.toMatchObject({ kind: 'decoding', cause: expect.objectContaining({ name: 'SyntaxError' }) });
  await expect(backend({
    method: 'GET', path: '/invalid', response: validate,
  })).rejects.toMatchObject({ kind: 'validation', cause: rejected });
  await backend.dispose();
});

test.each([
  { body: text(), input: {} },
  { body: formData(), input: 'wrong' },
  { body: blob(), input: {} },
  { body: binary(), input: [] },
  { body: stream(), input: {} },
  { body: json(), input: Symbol('no JSON representation') },
])('rejects invalid input before dispatch for built-in body codecs', async ({ body, input }) => {
  const send = jest.fn<() => never>();
  const backend = host(http({ transport: mockHttpTransport(send) }));
  const endpoint = backend.endpoint({ method: 'POST', path: '/', body });
  const execution = Reflect.apply(endpoint, undefined, [input]);
  await expect(execution).rejects.toMatchObject({ kind: 'encoding' });
  expect(send).not.toHaveBeenCalled();
  await backend.dispose();
});
