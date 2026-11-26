import { expect, test } from '@jest/globals';
import { host } from '../../src/index.js';
import { http, text } from '../../src/http/index.js';
import { mockHttpTransport } from '../../src/testing/index.js';

test('publishes byte counts from a transport that advertises upload progress', async () => {
  const transport = mockHttpTransport((request) => {
    request.onUploadProgress?.({ loaded: -1 });
    request.onUploadProgress?.({ loaded: 2 });
    request.onUploadProgress?.({ loaded: 4, total: 3 });
    request.onUploadProgress?.({ loaded: 5, total: 5 });
    return {
      status: 204, headers: new Headers(), body: null, raw: undefined,
    };
  }, { uploadProgress: true });
  const backend = host(http({ transport }));
  const execution = backend({ method: 'POST', path: '/upload', body: text() }, 'hello');
  const progress = [];
  execution.on('progress:upload', (event) => progress.push(event));
  await execution.completed;
  expect(progress).toEqual([
    { loaded: 2, total: undefined },
    { loaded: 4, total: undefined },
    { loaded: 5, total: 5 },
  ]);
  await backend.dispose();
});
