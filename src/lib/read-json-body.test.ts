import { describe, expect, it } from 'vitest';
import { readJsonBody } from './read-json-body';

const URL = 'http://localhost/api/contact';
const encoder = new TextEncoder();

/** A streamed request: no Content-Length header, delivered in chunks. */
function chunkedRequest(chunks: string[], extraHeaders: Record<string, string> = {}) {
  let pulled = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (pulled < chunks.length) controller.enqueue(encoder.encode(chunks[pulled++]));
      else controller.close();
    },
  });
  const req = new Request(URL, {
    method: 'POST',
    body: stream,
    headers: extraHeaders,
    duplex: 'half',
  } as RequestInit);
  return { req, pulledCount: () => pulled };
}

describe('readJsonBody', () => {
  it('parses a small JSON body', async () => {
    const req = new Request(URL, { method: 'POST', body: '{"a":1}' });
    expect(await readJsonBody(req, 100)).toEqual({ ok: true, value: { a: 1 } });
  });

  it('rejects early on a declared Content-Length over the limit', async () => {
    const req = new Request(URL, {
      method: 'POST',
      body: '{}',
      headers: { 'content-length': '5000' },
    });
    expect(await readJsonBody(req, 100)).toEqual({ ok: false, reason: 'too_large' });
  });

  it('enforces the limit on streamed bodies without Content-Length', async () => {
    const { req } = chunkedRequest(['{"a":"', 'x'.repeat(80), 'x'.repeat(80), '"}']);
    expect(req.headers.get('content-length')).toBeNull();
    expect(await readJsonBody(req, 100)).toEqual({ ok: false, reason: 'too_large' });
  });

  it('stops reading once the limit is exceeded', async () => {
    const { req, pulledCount } = chunkedRequest(Array.from({ length: 50 }, () => 'x'.repeat(40)));
    expect(await readJsonBody(req, 100)).toEqual({ ok: false, reason: 'too_large' });
    expect(pulledCount()).toBeLessThan(10);
  });

  it('accepts a streamed body that stays within the limit', async () => {
    const { req } = chunkedRequest(['{"name":', '"Jordan"}']);
    expect(await readJsonBody(req, 100)).toEqual({ ok: true, value: { name: 'Jordan' } });
  });

  it('reports malformed JSON and empty bodies as invalid', async () => {
    expect(await readJsonBody(new Request(URL, { method: 'POST', body: '{nope' }), 100)).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(await readJsonBody(new Request(URL, { method: 'POST' }), 100)).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });
});
