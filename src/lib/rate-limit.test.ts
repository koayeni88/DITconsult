import { describe, expect, it } from 'vitest';
import { createRateLimiter } from './rate-limit';

const HOUR = 60 * 60 * 1000;

function setup(overrides: Partial<Parameters<typeof createRateLimiter>[0]> = {}) {
  let time = 1_000_000;
  const limiter = createRateLimiter({
    windowMs: HOUR,
    maxRequests: 3,
    maxSends: 2,
    globalMaxSends: 100,
    now: () => time,
    ...overrides,
  });
  return { limiter, advance: (ms: number) => (time += ms) };
}

describe('createRateLimiter', () => {
  it('limits total requests per client', () => {
    const { limiter } = setup();
    expect(limiter.check('a').limited).toBe(false);
    expect(limiter.check('a').limited).toBe(false);
    expect(limiter.check('a').limited).toBe(false);
    expect(limiter.check('a').limited).toBe(true);
    expect(limiter.check('b').limited).toBe(false);
  });

  it('limits sends separately from requests', () => {
    const { limiter } = setup({ maxRequests: 100 });
    limiter.check('a').recordSend();
    limiter.check('a').recordSend();
    expect(limiter.check('a').limited).toBe(true);
    expect(limiter.check('b').limited).toBe(false);
  });

  it('does not count a request as a send until recordSend is called', () => {
    const { limiter } = setup({ maxRequests: 100 });
    for (let i = 0; i < 10; i++) limiter.check('a');
    expect(limiter.check('a').limited).toBe(false);
  });

  it('applies a global send cap across clients', () => {
    const { limiter } = setup({ maxRequests: 100, globalMaxSends: 3 });
    limiter.check('a').recordSend();
    limiter.check('b').recordSend();
    limiter.check('c').recordSend();
    expect(limiter.check('d').limited).toBe(true);
  });

  it('resets per-client and global budgets after the window', () => {
    const { limiter, advance } = setup({ globalMaxSends: 1 });
    limiter.check('a').recordSend();
    limiter.check('a');
    limiter.check('a');
    expect(limiter.check('a').limited).toBe(true);
    expect(limiter.check('b').limited).toBe(true);

    advance(HOUR + 1);
    expect(limiter.check('a').limited).toBe(false);
    expect(limiter.check('b').limited).toBe(false);
  });

  it('sweeps expired clients so memory stays bounded', () => {
    const { limiter, advance } = setup();
    for (let i = 0; i < 50; i++) limiter.check(`ip-${i}`);
    expect(limiter.size()).toBe(50);

    advance(HOUR + 1);
    limiter.check('fresh');
    expect(limiter.size()).toBe(1);
  });

  it('evicts the oldest client when the hard cap is reached', () => {
    const { limiter } = setup({ maxEntries: 3 });
    limiter.check('first');
    limiter.check('second');
    limiter.check('third');
    limiter.check('fourth');
    expect(limiter.size()).toBe(3);

    // "first" was evicted, so it starts a fresh budget
    limiter.check('second');
    limiter.check('second');
    expect(limiter.check('second').limited).toBe(true);
    expect(limiter.check('first').limited).toBe(false);
  });
});
