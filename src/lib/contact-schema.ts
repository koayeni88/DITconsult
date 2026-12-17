import { z } from 'zod';

/**
 * Single source of truth for the contact form contract. The browser form uses the
 * limits and checks below for inline validation and re-validates the final payload
 * with `contactPayloadSchema` before sending; /api/contact parses with the same schema.
 */

export const CONTACT_LIMITS = {
  fullName: 120,
  businessEmail: 254,
  company: 200,
  phone: 30,
  serviceNeeded: 100,
  preferredDate: 30,
  message: 4000,
  trainingTopic: 160,
  otherTrainingTopic: 2000,
  participantCount: 40,
  deliveryFormat: 40,
  timeframe: 40,
  learningGoals: 2000,
} as const;

export const MESSAGE_MIN_LENGTH = 10;

/** The form sends "Other: <detail>" as the service label, so leave room for the prefix. */
export const OTHER_SERVICE_PREFIX = 'Other: ';
export const OTHER_SERVICE_MAX_LENGTH = CONTACT_LIMITS.serviceNeeded - OTHER_SERVICE_PREFIX.length;

export const INQUIRY_TYPES = ['general', 'training'] as const;
export type InquiryType = (typeof INQUIRY_TYPES)[number];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

const TOO_LONG = 'One or more fields exceed the maximum length.';

/** Single-line text: trimmed, internal whitespace collapsed, optional. */
const line = (max: number) =>
  z
    .string()
    .default('')
    .transform((value) => value.trim().replace(/\s+/g, ' '))
    .pipe(z.string().max(max, TOO_LONG));

/** Multi-line text: trimmed only, so line breaks survive into the email. */
const text = (max: number) =>
  z
    .string()
    .default('')
    .transform((value) => value.trim())
    .pipe(z.string().max(max, TOO_LONG));

const required = (schema: z.ZodType<string>, message: string) =>
  schema.refine((value) => value.length > 0, { message });

export const contactPayloadSchema = z.object({
  fullName: required(line(CONTACT_LIMITS.fullName), 'Full name is required.'),
  businessEmail: required(line(CONTACT_LIMITS.businessEmail), 'Email is required.')
    .transform((value) => value.toLowerCase())
    .refine(isValidEmail, { message: 'Invalid email address.' }),
  company: required(line(CONTACT_LIMITS.company), 'Company is required.'),
  phone: line(CONTACT_LIMITS.phone),
  serviceNeeded: required(line(CONTACT_LIMITS.serviceNeeded), 'Please select a service.'),
  preferredDate: line(CONTACT_LIMITS.preferredDate),
  message: required(text(CONTACT_LIMITS.message), 'Message is required.').refine(
    (value) => value.length >= MESSAGE_MIN_LENGTH,
    { message: `Message must be at least ${MESSAGE_MIN_LENGTH} characters.` }
  ),
  consent: z.literal(true, { error: 'Privacy policy consent is required.' }),
  inquiryType: z.enum(INQUIRY_TYPES).default('general'),
  trainingTopic: line(CONTACT_LIMITS.trainingTopic),
  otherTrainingTopic: text(CONTACT_LIMITS.otherTrainingTopic),
  participantCount: line(CONTACT_LIMITS.participantCount),
  deliveryFormat: line(CONTACT_LIMITS.deliveryFormat),
  timeframe: line(CONTACT_LIMITS.timeframe),
  learningGoals: text(CONTACT_LIMITS.learningGoals),
});

/** What the browser sends. */
export type ContactPayloadInput = z.input<typeof contactPayloadSchema>;
/** What the API works with after parsing. */
export type ContactPayload = z.output<typeof contactPayloadSchema>;
