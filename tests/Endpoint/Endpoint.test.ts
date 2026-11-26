import {
  describe, expect, jest, test,
} from '@jest/globals';
import { MockServer } from 'jest-mock-server';
import { Endpoint, EndpointOptions } from '@/Endpoint';
import { Request } from '@/Request';

describe('Endpoint create', () => {
  test('create standalone', () => {
    const endpoint = Endpoint.create('get', '/');

    expect(endpoint).toBeInstanceOf(Endpoint);
  });

  test('with custom Fetch', () => {
    const endpoint = Endpoint.create('get', '/', {
      dataFormat: 'json', responseFormat: 'json',
    }, { fetch: globalThis.fetch });

    expect(endpoint).toBeInstanceOf(Endpoint);
  });

  test.each([
    {
      responseFormat: 'json',
      dataFormat: 'json',
    },
    {
      responseFormat: 'blob',
      dataFormat: 'json',
    },
    {
      responseFormat: 'text',
      dataFormat: 'string',
    },
    {
      responseFormat: 'text',
      dataFormat: 'form-data',
      headers: {
        foo: 'bar',
      },
    },
    {
      responseFormat: 'text',
      dataFormat: 'form-data',
      headers: {
        foo: 'bar',
      },
      queryParamsKeys: ['bar'],
    },
  ] as EndpointOptions[])('create endpoint with options: responseFormat=$responseFormat; dataFormat=$dataFormat', (options) => {
    expect(() => Endpoint.create('get', '/', options)).not.toThrow();
  });
});

describe('Endpoint request', () => {
  const server = new MockServer();
  const data = {
    foo: 'bar',
  };
  const params = {
    id: '69',
  };
  const query = {
    xQuery: '69',
  };

  beforeAll(async () => {
    await server.start();
  });
  afterAll(async () => {
    await server.stop();
  });
  beforeEach(() => {
    server.reset();
  });

  test('creating', () => {
    const endpoint = Endpoint.create('get', '/');
    const request = endpoint.request();
    request.getResult().catch(() => {});

    expect(request).toBeInstanceOf(Request);
  });

  test('parsing params using paramsConfig [get method]', async () => {
    server.get('/req/:id')
      .mockImplementationOnce((ctx) => {
        ctx.status = 200;

        ctx.body = {
          query: ctx.request.query,
          params: ctx.params,
        };
      });

    const endpoint = Endpoint.create('get', `${server.getURL().href}req/:id`, {
      paramsConfig: {
        id: { in: 'path' },
        xQuery: { in: 'query' },
      },
    });

    const request = endpoint.request({
      ...data, ...params, ...query,
    });

    await request.getResult().then((response) => {
      expect(response.data).toMatchObject({ params, query });
    });
  });

  test('parsing params using paramsConfig [post method]', async () => {
    server.post('/req/:id')
      .mockImplementationOnce((ctx) => {
        ctx.status = 200;

        ctx.body = {
          data: (ctx.request as typeof ctx.request & { body?: unknown }).body,
          query: ctx.request.query,
          params: ctx.params,
        };
      });

    const endpoint = Endpoint.create('post', `${server.getURL().href}req/:id`, {
      paramsConfig: {
        id: { in: 'path' },
        foo: { in: 'body' },
        xQuery: { in: 'query' },
      },
    });

    const request = endpoint.request({
      ...data, ...params, ...query,
    });

    await request.getResult().then((response) => {
      expect(response.data).toMatchObject({ params, query });
    });
  });

  test('parsing params [get method]', async () => {
    server.get('/req/:id')
      .mockImplementationOnce((ctx) => {
        ctx.status = 200;

        ctx.body = {
          query: ctx.request.query,
          params: ctx.params,
        };
      });

    const endpoint = Endpoint.create('get', `${server.getURL().href}req/:id`, {
      queryParamsKeys: ['xQuery'],
    });

    const request = endpoint.request({
      ...data, ...params, ...query,
    });

    await request.getResult().then((response) => {
      expect(response.data).toMatchObject({ params, query });
    });
  });

  test('parsing params [post method]', async () => {
    server.post('/req/:id')
      .mockImplementationOnce((ctx) => {
        ctx.status = 200;

        ctx.body = {
          data: (ctx.request as typeof ctx.request & { body?: unknown }).body,
          query: ctx.request.query,
          params: ctx.params,
        };
      });

    const endpoint = Endpoint.create('post', `${server.getURL().href}req/:id`, {
      queryParamsKeys: ['xQuery'],
    });

    const request = endpoint.request({
      ...data, ...params, ...query,
    });

    await request.getResult().then((response) => {
      expect(response.data).toMatchObject({ params, query });
    });
  });
});

describe('request options', () => {
  test('uses an explicit array body and a custom query serializer', async () => {
    const endpoint = Endpoint.create<{ id: string; tags: string[] }, unknown>(
      'post',
      '/items/:id?mode=batch#form',
      {
        queryParamsKeys: ['tags'],
        paramsSerializer: ({ tags }) => new URLSearchParams({ tags: String(tags) }),
      },
      {
        fetch: async (url, init) => {
          expect(url).toBe('/items/one?mode=batch&tags=a%2Cb#form');
          expect(JSON.parse(String(init.body))).toEqual([{ name: 'first' }]);
          expect(new Headers(init.headers).get('content-type')).toBe('application/json');
          return Response.json({ ok: true });
        },
      },
    );

    const request = endpoint.request({ id: 'one', tags: ['a', 'b'] }, undefined, {
      body: [{ name: 'first' }],
    });
    await expect(request.getResult()).resolves.toMatchObject({ data: { ok: true } });
  });

  test('applies a body parser to the fields remaining after splitting path and query', async () => {
    const endpoint = Endpoint.create('post', '/items/:id', {
      queryParamsKeys: ['mode'],
      dataFormat: ({ name }) => [name],
    }, {
      fetch: async (url, init) => {
        expect(url).toBe('/items/one?mode=batch');
        expect(init.body).toBe('["first"]');
        return Response.json({ ok: true });
      },
    });

    const request = endpoint.request({ id: 'one', mode: 'batch', name: 'first' });
    await expect(request.getResult()).resolves.toMatchObject({ data: { ok: true } });
  });

  test('skips Fetch if the positional signal has already aborted', async () => {
    const fetchRequest = jest.fn<typeof fetch>();
    const endpoint = Endpoint.create('get', '/items', {}, { fetch: fetchRequest });
    const request = endpoint.request({}, undefined, AbortSignal.abort());

    await expect(request.getResult()).rejects.toMatchObject({ code: 'ERR_CANCELED' });
    expect(fetchRequest).not.toHaveBeenCalled();
  });
});
