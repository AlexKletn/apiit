import {
  describe, expect, jest, test,
} from '@jest/globals';
import { MockServer } from 'jest-mock-server';
import { Host } from '@/Host';
import { Endpoint, EndpointOptions } from '@/Endpoint';

describe('Create host', () => {
  test('with headers', () => {
    const host = Host.create('/api', {
      'header-1': () => 'header 1',
      'header-2': 'header 2',
    });

    expect(host).toBeInstanceOf(Host);
  });
  test('without headers', () => {
    const host = Host.create('/api');

    expect(host).toBeInstanceOf(Host);
  });
  test('uses injected Fetch and reads updated headers for an existing endpoint', async () => {
    const fetchRequest: typeof fetch = async (url, init) => {
      expect(url).toBe('/api/test');
      expect(new Headers(init.headers).get('Accept')).toBe('application/xml');
      return Response.json({ ok: true });
    };
    const host = Host.create({ baseURL: '/api', fetch: fetchRequest }, {
      Accept: 'application/json',
    });
    const endpoint = host.createEndpoint('get', 'test');
    host.updateHeaders({ Accept: 'application/xml' });

    await expect(endpoint.request().getResult()).resolves.toMatchObject({ data: { ok: true } });
  });
});

describe('events', () => {
  const mockServer = new MockServer();
  let eventHandlers;
  let host: Host;

  beforeAll(async () => {
    await mockServer.start();
  });
  afterAll(async () => { await mockServer.stop(); });

  beforeEach(async () => {
    mockServer.reset();

    eventHandlers = {
      handler: () => {},
    };
    host = Host.create(mockServer.getURL().toString());
  });

  test('error event', async () => {
    const eventHandingCallings = jest.spyOn(eventHandlers, 'handler');
    host.on('error', () => eventHandlers.handler());

    await expect(host.createEndpoint('get', 'ds').request().getResult()).rejects.toMatchObject({ status: 404 });

    expect(eventHandingCallings).toBeCalled();
  });
  test('request event', async () => {
    const eventHandingCallings = jest.spyOn(eventHandlers, 'handler');
    host.on('request', () => eventHandlers.handler());

    await expect(host.createEndpoint('get', 'ds').request().getResult()).rejects.toMatchObject({ status: 404 });

    expect(eventHandingCallings).toBeCalled();
  });
  test('success event', async () => {
    const eventHandingCallings = jest.spyOn(eventHandlers, 'handler');

    mockServer.get('/test')
      .mockImplementationOnce((ctx) => {
        ctx.status = 200;
      })
      .mockImplementationOnce((ctx) => {
        ctx.status = 201;
      });

    host.on('success', () => {
      eventHandlers.handler();
    });

    await host.createEndpoint('get', 'test').request().getResult();

    expect(eventHandingCallings).toBeCalled();
  });

  test('events off', async () => {
    const eventHandingCallings = jest.spyOn(eventHandlers, 'handler');
    const handler = () => eventHandlers.handler();
    host.on('request', handler);
    host.off('request', handler);

    await expect(host.createEndpoint('get', 'ds').request().getResult()).rejects.toMatchObject({ status: 404 });

    expect(eventHandingCallings).not.toBeCalled();
  });
});

describe('endpoint creating', () => {
  let host: Host;

  beforeEach(() => {
    host = Host.create('/');
  });

  test.each([
    {
      method: 'get',
    },
    {
      method: 'post',
    },
    {
      method: 'put',
    },
    {
      method: 'delete',
    },
  ])('create endpoint $method', ({ method }) => {
    const endpoint = host.createEndpoint(method, 'test');

    expect(endpoint).toBeInstanceOf(Endpoint);
  });

  test.each(
    [
      {
        dataFormat: 'json',
        responseFormat: 'json',
      },
      {
        dataFormat: 'form-data',
        responseFormat: 'json',
      },
      {
        dataFormat: 'string',
        responseFormat: 'blob',
      },
      {
        dataFormat: 'json',
        responseFormat: 'text',
      },
    ] as EndpointOptions[],
  )('create with (dataFormat: $dataFormat, responseFormat: $responseFormat)', ({ dataFormat, responseFormat }) => {
    const endpoint = host.createEndpoint('get', 'test', { dataFormat, responseFormat });

    expect(endpoint).toBeInstanceOf(Endpoint);
  });

  test('create with headers', () => {
    const endpoint = host.createEndpoint('get', 'test', {
      headers: {
        a: 'fsd',
      },
    });

    expect(endpoint).toBeInstanceOf(Endpoint);
  });
});

describe('static methods', () => {
  test('parseHeaders', () => {
    const getters = {
      Test: () => 'afdasf',
      Foo: () => 'bar',
    };

    const statics = {
      Auth: 'Barear',
    };

    const { headersGetters, headersStatic } = Host.parseHeaders({ ...getters, ...statics });

    expect(headersStatic).toMatchObject(statics);
    expect(headersGetters).toMatchObject(getters);
  });
});

describe('direct requests and interceptors', () => {
  test('runs async interceptors on existing endpoints and direct requests until ejected', async () => {
    const paths: string[] = [];
    const fetchRequest: typeof fetch = async (path, init) => {
      paths.push(String(path));
      return Response.json({
        authorization: new Headers(init.headers).get('authorization'),
      });
    };
    const host = Host.create({ baseURL: '/api', fetch: fetchRequest });
    const endpoint = host.createEndpoint('get', '/items');
    const requestId = host.useRequestInterceptor(async ({ url, init }) => {
      const headers = new Headers(init.headers);
      headers.set('authorization', 'Bearer example');
      return { url: `${url}?intercepted`, init: { ...init, headers } };
    });
    const responseId = host.useResponseInterceptor(async (response) => {
      const data = await response.json();
      return Response.json({ ...data, intercepted: true });
    });

    await expect(endpoint.request().getResult()).resolves.toMatchObject({
      data: { authorization: 'Bearer example', intercepted: true },
    });
    await expect(host.request({ url: '/direct' }).getResult()).resolves.toMatchObject({
      data: { authorization: 'Bearer example', intercepted: true },
    });
    host.ejectRequestInterceptor(requestId);
    host.ejectResponseInterceptor(responseId);
    await expect(endpoint.request().getResult()).resolves.toMatchObject({
      data: { authorization: null },
    });
    expect(paths).toEqual(['/api/items?intercepted', '/api/direct?intercepted', '/api/items']);
  });

  test('allows inspecting HTTP errors before they become RequestFailedException', async () => {
    const host = Host.create({ fetch: async () => new Response(null, { status: 401 }) });
    const status = jest.fn();
    host.useResponseInterceptor((response) => { status(response.status); });

    await expect(host.request({ url: '/private' }).getResult()).rejects.toMatchObject({
      code: 'ERR_HTTP', status: 401,
    });
    expect(status).toHaveBeenCalledWith(401);
  });

  test('combines the caller signal with cancel on the returned request', async () => {
    const fetchRequest: typeof fetch = async (_path, init) => (
      new Promise<Response>((_resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
      })
    );
    const host = Host.create({ fetch: fetchRequest });
    const controller = new AbortController();
    const reason = new Error('Page closed');
    const request = host.request({ url: '/direct', signal: controller.signal });
    controller.abort(reason);
    await expect(request.getResult()).rejects.toMatchObject({ code: 'ERR_CANCELED', cause: reason });

    const otherController = new AbortController();
    const otherRequest = host.request({ url: '/direct', signal: otherController.signal });
    otherRequest.cancel();
    await expect(otherRequest.getResult()).rejects.toMatchObject({ code: 'ERR_CANCELED' });
    expect(otherController.signal.aborted).toBe(false);
  });
});
