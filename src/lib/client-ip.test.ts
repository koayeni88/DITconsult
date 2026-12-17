import { describe, expect, it } from 'vitest';
import { getClientIp } from './client-ip';

const headers = (init: Record<string, string>) => new Headers(init);

describe('getClientIp', () => {
  it('takes the address added by the single trusted proxy, ignoring a forged first hop', () => {
    expect(getClientIp(headers({ 'x-forwarded-for': '6.6.6.6, 203.0.113.9' }), 1)).toBe('203.0.113.9');
  });

  it('counts hops from the right with more than one proxy', () => {
    const xff = 'forged, 198.51.100.7, 172.70.1.1';
    expect(getClientIp(headers({ 'x-forwarded-for': xff }), 2)).toBe('198.51.100.7');
  });

  it('falls back to X-Real-IP when the chain is shorter than the trusted hops', () => {
    expect(getClientIp(headers({ 'x-real-ip': '192.0.2.4' }), 1)).toBe('192.0.2.4');
  });

  it('ignores proxy headers entirely when no proxy is trusted', () => {
    expect(
      getClientIp(headers({ 'x-forwarded-for': '1.2.3.4', 'x-real-ip': '1.2.3.4' }), 0)
    ).toBe('unknown');
  });

  it('returns unknown when no headers are present', () => {
    expect(getClientIp(headers({}), 1)).toBe('unknown');
  });
});
