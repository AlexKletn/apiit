import type { HttpResponse } from '../ports/transport.js';

export function responseBody(response: HttpResponse) {
  return new Response(response.body, { headers: response.headers });
}
