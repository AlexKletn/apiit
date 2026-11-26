import {
  describe, expect, jest, test,
} from '@jest/globals';
import { MockServer } from 'jest-mock-server';
import { Request } from '@/Request';
import RequestFailedException from '@/Request/Exceptions/RequestFailedException';

describe('Request', () => {
  test('create', () => {
    expect(() => Request.create({
      method: 'get',
      path: 'test',
    }).getResult().catch(() => {})).not.toThrow();
  });
});

describe('Send request', () => {
  const server = new MockServer();

  beforeAll(async () => {
    await server.start();
  });
  afterAll(async () => {
    await server.stop();
  });
  beforeEach(() => {
    server.reset();
  });

  test('success', async () => {
    server.get('/success')
      .mockImplementationOnce((ctx) => {
        ctx.status = 200;
      });

    const request = Request.create({
      method: 'get',
      path: 'success',
    }, { baseURL: server.getURL().href });

    await expect(request.getResult()).resolves.not.toBeNull();
  });

  test('success then', async () => {
    server.get('/success')
      .mockImplementationOnce((ctx) => {
        ctx.status = 200;
      });

    const request = Request.create({
      method: 'get',
      path: 'success',
    }, { baseURL: server.getURL().href });

    await expect(request).resolves.not.toBeNull();
  });

  test('with payload (data and query params)', async () => {
    const data = {
      foo: 'bar',
    };
    const params = {
      id: '69',
    };

    server.post('/su')
      .mockImplementationOnce((ctx) => {
        ctx.status = 200;
        ctx.body = {
          data: (ctx.request as typeof ctx.request & { body?: unknown }).body,
          params: ctx.request.query,
        };
      });

    const request = Request.create({
      method: 'post',
      path: 'su',
      payload: {
        data, params,
      },
    }, { baseURL: server.getURL().href });

    await request.getResult().then((response) => {
      expect(response.data).toMatchObject({ data, params });
    });
  });

  test('with headers', async () => {
    const headers = {
      Authorization: 'XXX',
    };

    server.get('/success')
      .mockImplementationOnce((ctx) => {
        ctx.status = 200;
        ctx.body = {
          Authorization: ctx.request.headers.authorization,
        };
      });

    const request = Request.create({
      method: 'get',
      path: 'success',
      headers,
    }, { baseURL: server.getURL().href });

    await request.getResult().then((response) => {
      expect(response.data).toMatchObject(headers);
    });
  });

  test('fail', async () => {
    const errors = {
      field: 'you crazy',
    };

    server.get('/error')
      .mockImplementation((ctx) => {
        ctx.status = 401;
        ctx.body = errors;
      });

    const request = Request
      .create({
        method: 'get',
        path: 'error',
      }, { baseURL: server.getURL().href });

    await request.getResult().catch((e) => {
      expect(e.data).toMatchObject(errors);
      expect(e.status).toEqual(401);
    });

    await expect(request.getResult()).rejects.toThrow(RequestFailedException);
  });

  test('fail promise like', async () => {
    const errors = {
      field: 'you crazy',
    };

    server.get('/error')
      .mockImplementation((ctx) => {
        ctx.status = 401;
        ctx.body = errors;
      });

    const request = Request
      .create({
        method: 'get',
        path: 'error',
      }, { baseURL: server.getURL().href });

    await request.catch((e) => {
      expect(e.data).toMatchObject(errors);
      expect(e.status).toEqual(401);
    });

    await expect(request.getResult()).rejects.toThrow(RequestFailedException);
  });

  test('cancel', async () => {
    const request = Request
      .create({
        method: 'get',
        path: 'error',
      }, { baseURL: server.getURL().href });

    request.cancel();

    await request.getResult().catch((e) => {
      expect(e.code).toEqual('ERR_CANCELED');
      expect(e.isCanceled).toBeTruthy();
    });

    await expect(request.getResult()).rejects.toThrow(RequestFailedException);
  });
});

describe('Request events', () => {
  const server = new MockServer();

  beforeAll(async () => {
    await server.start();
  });
  afterAll(async () => {
    await server.stop();
  });
  beforeEach(() => {
    server.reset();
  });

  test('load', async () => {
    const testBody = {
      foo: 'bar',
    };
    server.get('/success')
      .mockImplementationOnce((ctx) => {
        ctx.body = testBody;
        ctx.status = 200;
        ctx.headers['content-type'] = 'application/json';
      });

    const handler = jest.fn();

    const request = Request.create({
      method: 'get',
      path: 'success',
    }, { baseURL: server.getURL().href });

    request.on('load', handler);
    await request.getResult();

    expect(handler).toBeCalledTimes(1);
  });

  test('error', async () => {
    const handler = jest.fn();

    const request = Request.create({
      method: 'get',
      path: 'error',
    }, { baseURL: server.getURL().href });

    request.on('error', handler);
    await request.getResult().catch(() => {});

    expect(handler).toBeCalledTimes(1);
  });

  test('events off', async () => {
    const handler = jest.fn();

    const request = Request.create({
      method: 'get',
      path: 'error',
    }, { baseURL: server.getURL().href });

    await request.getResult().catch(() => {});

    request.on('error', handler);
    request.off('error', handler);

    await request.getResult().catch(() => {});

    expect(handler).toBeCalledTimes(0);
  });
});

describe('Fetch transport', () => {
  test('preserves the cause when a network failure has no response', async () => {
    const cause = new TypeError('Network unavailable');
    const request = Request.create({ method: 'get', path: '/items' }, {
      fetch: async () => { throw cause; },
    });

    await expect(request.getResult()).rejects.toMatchObject({
      code: 'ERR_NETWORK', cause, status: undefined,
    });
  });

  test('reports received bytes while reading a response', async () => {
    const request = Request.create({ method: 'get', path: '/items' }, {
      fetch: async () => new Response('{"ok":true}', {
        headers: { 'content-length': '11' },
      }),
    });
    const progress = jest.fn();
    request.on('progress:download', progress);

    await expect(request.getResult()).resolves.toMatchObject({ data: { ok: true } });
    expect(progress).toHaveBeenLastCalledWith(expect.objectContaining({
      loaded: 11, total: 11, progress: 1, download: true,
    }));
  });

  test('passes FormData through so Fetch sets the multipart boundary', async () => {
    const form = new FormData();
    form.append('name', 'document');
    const request = Request.create({
      method: 'post',
      path: 'https://example.test/files',
      payload: { data: form },
    }, {
      fetch: async (url, init) => {
        const outgoing = new globalThis.Request(url, init);
        expect(outgoing.headers.get('content-type')).toContain('multipart/form-data; boundary=');
        expect((await outgoing.formData()).get('name')).toBe('document');
        return Response.json({ ok: true });
      },
    });

    await expect(request.getResult()).resolves.toMatchObject({ data: { ok: true } });
  });
});
