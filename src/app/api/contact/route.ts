import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import { getClientIp } from '@/lib/client-ip';
import { COMPANY_EMAIL } from '@/lib/constants';
import { contactPayloadSchema } from '@/lib/contact-schema';
import { getMailConfig } from '@/lib/mail-config';
import { createRateLimiter } from '@/lib/rate-limit';
import { readJsonBody } from '@/lib/read-json-body';

const MAX_BODY_BYTES = 32_768;

const rateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  /** Total requests per IP per hour, so rejected attempts can't be hammered either */
  maxRequests: 30,
  /** Emails actually dispatched per IP per hour */
  maxSends: 5,
  /** Emails dispatched per hour across all visitors, in case IPs are rotated */
  globalMaxSends: 60,
});

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

function rowHtml(label: string, value: string, multiline = false): string {
  if (!value) return '';
  const style = multiline ? ' style="white-space:pre-wrap"' : '';
  return `<tr><td style="padding:6px 12px 6px 0;vertical-align:top;color:#555555;"><strong>${escapeHtml(label)}</strong></td><td style="padding:6px 0;color:#111111;"${style}>${escapeHtml(value)}</td></tr>`;
}

const GENERIC_SEND_ERROR =
  `We couldn't send your message right now. Please try again shortly or email ${COMPANY_EMAIL} directly.`;

const TOO_LARGE = () => NextResponse.json({ error: 'Request too large.' }, { status: 413 });

export async function POST(req: Request) {
  // Cheap early rejection on the declared size; readJsonBody enforces the real limit.
  if (Number(req.headers.get('content-length') || 0) > MAX_BODY_BYTES) return TOO_LARGE();

  const rate = rateLimiter.check(getClientIp(req.headers));
  if (rate.limited) {
    return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 });
  }

  const read = await readJsonBody(req, MAX_BODY_BYTES);
  if (!read.ok) {
    return read.reason === 'too_large'
      ? TOO_LARGE()
      : NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const body = read.value;

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  // Honeypot — bots fill hidden fields; pretend success so they stop.
  const honeypot = (body as Record<string, unknown>).website;
  if (typeof honeypot === 'string' && honeypot.trim().length > 0) {
    return NextResponse.json({ success: true });
  }

  const parsed = contactPayloadSchema.safeParse(body);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Invalid request.';
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const { apiKey, to: TO_EMAIL, from: FROM_EMAIL } = getMailConfig();
  if (!apiKey) {
    return NextResponse.json({ error: GENERIC_SEND_ERROR }, { status: 503 });
  }

  const resend = new Resend(apiKey);

  const {
    fullName,
    businessEmail,
    company,
    phone,
    serviceNeeded,
    preferredDate,
    message,
    inquiryType,
    trainingTopic,
    otherTrainingTopic,
    participantCount,
    deliveryFormat,
    timeframe,
    learningGoals,
  } = parsed.data;

  const isTraining = inquiryType === 'training';

  const inquiryId = `dit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  // Bracketed system-style subjects are less likely to look like spoofed personal mail
  // when Reply-To is a different domain than From (a common contact-form pattern).
  const subject = `[DITconsult Contact Form] Inquiry from ${fullName}`;

  const detailRows = [
    rowHtml('Name', fullName),
    rowHtml('Email', businessEmail),
    rowHtml('Phone', phone),
    rowHtml('Company', company),
    rowHtml('Service', serviceNeeded),
    preferredDate ? rowHtml('Preferred consultation date', preferredDate) : '',
    isTraining ? rowHtml('Training topic', trainingTopic) : '',
    isTraining ? rowHtml('Other topic details', otherTrainingTopic, true) : '',
    isTraining ? rowHtml('Approx. participants', participantCount) : '',
    isTraining ? rowHtml('Preferred format', deliveryFormat) : '',
    isTraining ? rowHtml('Preferred timeframe', timeframe) : '',
    isTraining ? rowHtml('Learning goals', learningGoals, true) : '',
  ].join('');

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
    <meta name="robots" content="noindex, nofollow" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background:#ffffff;color:#111111;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;">
    <div style="max-width:640px;margin:0 auto;padding:24px;">
      <p style="margin:0 0 12px;font-size:12px;letter-spacing:0.02em;color:#666666;text-transform:uppercase;">
        Automated notification · ditconsult.com contact form
      </p>
      <h1 style="margin:0 0 12px;font-size:18px;font-weight:bold;color:#111111;">
        New website inquiry
      </h1>
      <p style="margin:0 0 16px;color:#333333;">
        This message was generated automatically by the DITconsult website contact form.
        It is not a direct email from the visitor. The visitor&apos;s address is set as Reply-To
        so you can respond with one click.
      </p>
      <p style="margin:0 0 20px;padding:12px 14px;background:#f7f7f7;border:1px solid #e5e5e5;color:#222222;">
        <strong>From address:</strong> website@ditconsult.com<br />
        <strong>Reply goes to visitor:</strong> ${escapeHtml(businessEmail)}
      </p>
      <h2 style="margin:0 0 8px;font-size:15px;font-weight:bold;color:#111111;">Visitor details</h2>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;">
        ${detailRows}
      </table>
      <h2 style="margin:24px 0 8px;font-size:15px;font-weight:bold;color:#111111;">Message</h2>
      <p style="margin:0;white-space:pre-wrap;color:#111111;">${escapeHtml(message)}</p>
      <hr style="border:none;border-top:1px solid #dddddd;margin:28px 0;" />
      <p style="margin:0;font-size:12px;line-height:1.6;color:#666666;">
        DITconsult · https://ditconsult.com<br />
        Support mailbox: ${escapeHtml(COMPANY_EMAIL)}<br />
        Inquiry ID: ${escapeHtml(inquiryId)}
      </p>
    </div>
  </body>
</html>`;

  const textParts = [
    'AUTOMATED NOTIFICATION — ditconsult.com contact form',
    '',
    'This message was generated automatically by the DITconsult website contact form.',
    'It is not a direct email from the visitor.',
    "The visitor's address is set as Reply-To so you can respond with one click.",
    '',
    'From address: website@ditconsult.com',
    `Reply goes to visitor: ${businessEmail}`,
    '',
    'Visitor details',
    `Name: ${fullName}`,
    `Email: ${businessEmail}`,
    phone ? `Phone: ${phone}` : '',
    company ? `Company: ${company}` : '',
    serviceNeeded ? `Service: ${serviceNeeded}` : '',
    preferredDate ? `Preferred consultation date: ${preferredDate}` : '',
    isTraining && trainingTopic ? `Training topic: ${trainingTopic}` : '',
    isTraining && otherTrainingTopic ? `Other topic details:\n${otherTrainingTopic}` : '',
    isTraining && participantCount ? `Approx. participants: ${participantCount}` : '',
    isTraining && deliveryFormat ? `Preferred format: ${deliveryFormat}` : '',
    isTraining && timeframe ? `Preferred timeframe: ${timeframe}` : '',
    isTraining && learningGoals ? `Learning goals:\n${learningGoals}` : '',
    '',
    'Message:',
    message,
    '',
    '—',
    'DITconsult · https://ditconsult.com',
    `Support mailbox: ${COMPANY_EMAIL}`,
    `Inquiry ID: ${inquiryId}`,
  ].filter((line, index, arr) => !(line === '' && arr[index - 1] === ''));

  const text = textParts.join('\n');

  try {
    const { error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: TO_EMAIL,
      replyTo: businessEmail,
      subject,
      html,
      text,
      headers: {
        'X-Entity-Ref-ID': inquiryId,
        'Auto-Submitted': 'auto-generated',
        'X-Auto-Response-Suppress': 'All',
        'X-Mailer': 'DITconsult Contact Form',
      },
      tags: [
        { name: 'category', value: 'contact_form' },
        { name: 'source', value: 'ditconsult_website' },
      ],
    });

    if (error) {
      const resendMessage = error.message || 'no message';
      console.error(
        '[Contact API] Resend rejected send:',
        error.name || 'unknown',
        resendMessage,
        'from_has_at=' + String(FROM_EMAIL.includes('@')),
        'to=' + TO_EMAIL,
        'key_len=' + String(apiKey.length)
      );
      const testingOnly = /only send testing emails|domain is not verified/i.test(resendMessage);
      return NextResponse.json(
        {
          error: testingOnly
            ? 'Email delivery is limited until ditconsult.com is verified in Resend. Add the SPF/DKIM records from the Resend Domains page, then try again.'
            : GENERIC_SEND_ERROR,
        },
        { status: 500 }
      );
    }

    rate.recordSend();
  } catch (err) {
    const messageText = err instanceof Error ? err.message : 'unknown error';
    console.error('[Contact API] Unexpected send failure:', messageText);
    return NextResponse.json({ error: GENERIC_SEND_ERROR }, { status: 500 });
  }

  return NextResponse.json({ success: true }, { status: 200 });
}
