import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  mailConfig: { apiKey: 're_test', to: 'support@ditconsult.com', from: 'Site <website@ditconsult.com>' },
}));

vi.mock('resend', () => ({
  Resend: vi.fn(function Resend() {
    return { emails: { send: mocks.send } };
  }),
}));

vi.mock('@/lib/mail-config', () => ({
  getMailConfig: () => mocks.mailConfig,
}));

type RouteModule = typeof import('./route');
let POST: RouteModule['POST'];

const VALID = {
  fullName: '  Jordan   Lee ',
  businessEmail: 'Jordan@Example.com',
  company: 'Acme',
  serviceNeeded: 'Cloud Security Assessment',
  message: 'We need a review of our AWS accounts.',
  consent: true,
};

let ipCounter = 0;
/** Each request comes from a new client IP unless one is given. */
function request(body: unknown, { ip, headers = {} }: { ip?: string; headers?: Record<string, string> } = {}) {
  return new Request('http://localhost/api/contact', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': ip ?? `203.0.113.${++ipCounter}`,
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

async function call(req: Request) {
  const res = await POST(req);
  return { status: res.status, json: (await res.json()) as { error?: string; success?: boolean } };
}

beforeEach(async () => {
  // Fresh module per test so the in-memory rate limiter starts empty.
  vi.resetModules();
  mocks.send.mockReset().mockResolvedValue({ data: { id: 'email_1' }, error: null });
  mocks.mailConfig.apiKey = 're_test';
  delete process.env.TRUSTED_PROXY_HOPS;
  ({ POST } = await import('./route'));
});

describe('POST /api/contact', () => {
  it('sends a normalized email for a valid inquiry', async () => {
    const { status, json } = await call(request(VALID));
    expect(status).toBe(200);
    expect(json).toEqual({ success: true });

    expect(mocks.send).toHaveBeenCalledTimes(1);
    const email = mocks.send.mock.calls[0][0];
    expect(email.to).toBe('support@ditconsult.com');
    expect(email.replyTo).toBe('jordan@example.com');
    expect(email.subject).toBe('[DITconsult Contact Form] Inquiry from Jordan Lee');
    expect(email.text).toContain('Service: Cloud Security Assessment');
  });

  it('escapes HTML from visitor input', async () => {
    await call(request({ ...VALID, company: '<script>alert(1)</script>' }));
    const { html } = mocks.send.mock.calls[0][0];
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('includes training details only for training inquiries', async () => {
    const training = { trainingTopic: 'Phishing awareness', participantCount: '25' };

    await call(request({ ...VALID, ...training, inquiryType: 'training' }));
    expect(mocks.send.mock.calls[0][0].text).toContain('Training topic: Phishing awareness');

    await call(request({ ...VALID, ...training, inquiryType: 'general' }));
    expect(mocks.send.mock.calls[1][0].text).not.toContain('Training topic');
  });

  it.each([
    ['missing name', { ...VALID, fullName: '   ' }, 'Full name is required.'],
    ['invalid email', { ...VALID, businessEmail: 'not-an-email' }, 'Invalid email address.'],
    ['no consent', { ...VALID, consent: false }, 'Privacy policy consent is required.'],
    ['short message', { ...VALID, message: 'hi' }, 'Message must be at least 10 characters.'],
    ['field too long', { ...VALID, company: 'x'.repeat(201) }, 'One or more fields exceed the maximum length.'],
  ])('rejects %s', async (_name, body, error) => {
    const { status, json } = await call(request(body));
    expect(status).toBe(400);
    expect(json.error).toBe(error);
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('rejects malformed JSON and non-object bodies', async () => {
    expect((await call(request('{nope'))).status).toBe(400);
    expect((await call(request([VALID]))).status).toBe(400);
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('pretends success for honeypot submissions without sending', async () => {
    const { status, json } = await call(request({ ...VALID, website: 'https://spam.example' }));
    expect(status).toBe(200);
    expect(json).toEqual({ success: true });
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('rejects bodies over 32 KB by declared length', async () => {
    const { status } = await call(request(VALID, { headers: { 'content-length': '40000' } }));
    expect(status).toBe(413);
  });

  it('rejects oversized streamed bodies that have no Content-Length', async () => {
    const chunk = new TextEncoder().encode('x'.repeat(8_192));
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent++ < 10) controller.enqueue(chunk);
        else controller.close();
      },
    });
    const req = new Request('http://localhost/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.1' },
      body: stream,
      duplex: 'half',
    } as RequestInit);

    expect(req.headers.get('content-length')).toBeNull();
    expect((await call(req)).status).toBe(413);
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('returns 503 without sending when the Resend key is missing', async () => {
    mocks.mailConfig.apiKey = '';
    const { status } = await call(request(VALID));
    expect(status).toBe(503);
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('explains unverified-domain errors from Resend', async () => {
    mocks.send.mockResolvedValue({
      data: null,
      error: { name: 'validation_error', message: 'The ditconsult.com domain is not verified.' },
    });
    const { status, json } = await call(request(VALID));
    expect(status).toBe(500);
    expect(json.error).toMatch(/verified in Resend/);
  });

  it('returns a generic error when Resend throws', async () => {
    mocks.send.mockRejectedValue(new Error('network down'));
    const { status, json } = await call(request(VALID));
    expect(status).toBe(500);
    expect(json.error).toMatch(/couldn't send your message/);
  });

  describe('rate limiting', () => {
    it('allows 5 sends per client per hour', async () => {
      const ip = '192.0.2.10';
      for (let i = 0; i < 5; i++) {
        expect((await call(request(VALID, { ip }))).status).toBe(200);
      }
      expect((await call(request(VALID, { ip }))).status).toBe(429);
      expect(mocks.send).toHaveBeenCalledTimes(5);
      expect((await call(request(VALID, { ip: '192.0.2.11' }))).status).toBe(200);
    });

    it('does not let a failed send use up the send budget', async () => {
      const ip = '192.0.2.20';
      mocks.send.mockRejectedValue(new Error('network down'));
      for (let i = 0; i < 6; i++) await call(request(VALID, { ip }));

      mocks.send.mockResolvedValue({ data: { id: 'email_2' }, error: null });
      expect((await call(request(VALID, { ip }))).status).toBe(200);
    });

    it('caps total requests, including invalid ones, at 30 per client', async () => {
      const ip = '192.0.2.30';
      for (let i = 0; i < 30; i++) {
        expect((await call(request({}, { ip }))).status).toBe(400);
      }
      expect((await call(request(VALID, { ip }))).status).toBe(429);
    });

    it('cannot be bypassed by forging the first X-Forwarded-For hop', async () => {
      for (let i = 0; i < 5; i++) {
        await call(request(VALID, { ip: `10.0.0.${i}, 192.0.2.40` }));
      }
      const { status } = await call(request(VALID, { ip: '10.9.9.9, 192.0.2.40' }));
      expect(status).toBe(429);
    });
  });
});
