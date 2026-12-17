'use client';

import { useState, useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import Button from '@/components/common/Button';
import { SERVICES, COMPANY_NAME, COMPANY_EMAIL } from '@/lib/constants';
import { ENGAGEMENT_PACKAGES } from '@/lib/content';
import { TRAINING_TOPIC_OPTIONS, DELIVERY_FORMAT_OPTIONS, TIMEFRAME_OPTIONS } from '@/lib/training';
import {
  CONTACT_LIMITS,
  MESSAGE_MIN_LENGTH,
  OTHER_SERVICE_MAX_LENGTH,
  OTHER_SERVICE_PREFIX,
  contactPayloadSchema,
  isValidEmail,
  type ContactPayloadInput,
} from '@/lib/contact-schema';
import CountryCodePicker, { COUNTRY_CODES } from './CountryCodePicker';
import TrainingDetailsFields from './TrainingDetailsFields';

export interface ContactFormInputs {
  fullName: string;
  businessEmail: string;
  company: string;
  phone?: string;
  serviceNeeded: string;
  otherService?: string;
  message: string;
  preferredDate?: string;
  consent: boolean;
  website?: string;
  trainingTopic?: string;
  otherTrainingTopic?: string;
  participantCount?: string;
  deliveryFormat?: string;
  timeframe?: string;
  learningGoals?: string;
}

/** Fields surfaced in the accessible error summary, in visual order */
const SUMMARY_FIELDS: { field: keyof ContactFormInputs; label: string }[] = [
  { field: 'fullName', label: 'Full name' },
  { field: 'businessEmail', label: 'Business email' },
  { field: 'company', label: 'Company' },
  { field: 'serviceNeeded', label: 'Service needed' },
  { field: 'otherService', label: 'Inquiry details' },
  { field: 'message', label: 'Message' },
  { field: 'consent', label: 'Privacy policy consent' },
];

export default function ContactForm() {
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [countryCode, setCountryCode] = useState('+1');
  const [invalidSubmits, setInvalidSubmits] = useState(0);

  // Auto-detect country code from IP on mount
  useEffect(() => {
    fetch('https://ipapi.co/json/')
      .then((r) => r.json())
      .then((data) => {
        const calling = data?.country_calling_code as string | undefined;
        if (calling && COUNTRY_CODES.some((c) => c.code === calling)) {
          setCountryCode(calling);
        }
      })
      .catch(() => {}); // silently fall back to +1
  }, []);

  const searchParams = useSearchParams();
  const packageParam = searchParams.get('service') ?? '';
  const topicParam = searchParams.get('topic') ?? '';
  const typeParam = searchParams.get('type') ?? '';
  const resourceParam = (searchParams.get('resource') ?? '').slice(0, 120);

  const contactServiceOptions = [
    ...SERVICES.map((service) => ({ id: service.id, title: service.title })),
  ];

  const packageToService: Record<string, string> = {
    'cloud-posture-review': 'cloud-security',
    'compliance-readiness-sprint': 'compliance',
    'remediation-acceleration': 'ai-remediation',
    training: 'corporate-training',
    educational: 'educational-consulting',
    'educational-training': 'educational-consulting',
  };

  const initialService =
    packageToService[packageParam] ||
    packageToService[typeParam] ||
    (contactServiceOptions.some((s) => s.id === packageParam) ? packageParam : '');

  const initialTopic = TRAINING_TOPIC_OPTIONS.some((o) => o.id === topicParam) ? topicParam : '';

  const { register, handleSubmit, control, formState: { errors }, reset } = useForm<ContactFormInputs>({
    defaultValues: {
      serviceNeeded: initialService,
      trainingTopic: initialTopic,
      consent: false,
      website: '',
      otherService: '',
      otherTrainingTopic: '',
      deliveryFormat: '',
      timeframe: '',
      message: resourceParam ? `Please send me the "${resourceParam}" download.` : '',
    },
  });

  const selectedService = useWatch({ control, name: 'serviceNeeded' });
  const selectedTopic = useWatch({ control, name: 'trainingTopic' });
  const isOtherService = selectedService === 'other';
  const isEducationalInquiry =
    selectedService === 'educational-consulting' || selectedService === 'educational-training';
  const isTrainingInquiry =
    selectedService === 'corporate-training' || isEducationalInquiry;
  const showOtherTrainingTopic =
    isEducationalInquiry && (selectedTopic === 'others' || selectedTopic === 'other');

  const summaryErrors = SUMMARY_FIELDS.filter(({ field }) => errors[field]).map(({ field, label }) => ({
    field,
    label,
    message: errors[field]?.message as string | undefined,
  }));

  const onSubmit = async (data: ContactFormInputs) => {
    setSubmitting(true);
    setSubmitError(null);
    setInvalidSubmits(0);

    const packageLabel = ENGAGEMENT_PACKAGES.find((p) => p.id === packageParam)?.name;
    const otherDetail = data.otherService?.trim() ?? '';
    const serviceLabel =
      packageLabel ||
      (data.serviceNeeded === 'other'
        ? `${OTHER_SERVICE_PREFIX}${otherDetail}`
        : contactServiceOptions.find((s) => s.id === data.serviceNeeded)?.title || data.serviceNeeded);

    const trainingTopicLabel =
      data.trainingTopic === 'others' || data.trainingTopic === 'other'
        ? 'Others'
        : data.trainingTopic
          ? TRAINING_TOPIC_OPTIONS.find((o) => o.id === data.trainingTopic)?.label || data.trainingTopic
          : '';
    const deliveryFormatLabel =
      data.deliveryFormat
        ? DELIVERY_FORMAT_OPTIONS.find((o) => o.id === data.deliveryFormat)?.label || data.deliveryFormat
        : '';
    const timeframeLabel =
      data.timeframe
        ? TIMEFRAME_OPTIONS.find((o) => o.id === data.timeframe)?.label || data.timeframe
        : '';

    // Training details are only sent for training-type inquiries, even if the visitor
    // filled them in before switching to a different service.
    const training = isTrainingInquiry;
    // consent is checked by the schema below, so keep it a plain boolean here.
    const payload: Omit<ContactPayloadInput, 'consent'> & { consent: boolean } = {
      fullName: data.fullName,
      businessEmail: data.businessEmail,
      company: data.company,
      phone: data.phone ? `${countryCode} ${data.phone}` : '',
      serviceNeeded: serviceLabel,
      preferredDate: data.preferredDate || '',
      message: data.message,
      consent: data.consent === true,
      inquiryType: training ? 'training' : 'general',
      trainingTopic: training ? trainingTopicLabel : '',
      otherTrainingTopic: training ? data.otherTrainingTopic?.trim() || '' : '',
      participantCount: training ? data.participantCount || '' : '',
      deliveryFormat: training ? deliveryFormatLabel : '',
      timeframe: training ? timeframeLabel : '',
      learningGoals: training ? data.learningGoals || '' : '',
    };

    // Same schema the API uses: catch anything the inline rules missed before a round trip.
    const checked = contactPayloadSchema.safeParse(payload);
    if (!checked.success) {
      setSubmitError(checked.error.issues[0]?.message ?? 'Please check the form and try again.');
      setSubmitting(false);
      return;
    }

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, website: data.website || '' }),
      });

      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        const serverMessage = (json as { error?: string }).error;
        // Prefer the server's user-facing message; never surface stack traces or secrets.
        throw new Error(
          serverMessage ||
            `We couldn't send your message right now. Please try again shortly or email ${COMPANY_EMAIL} directly.`
        );
      }

      setSubmitted(true);
      reset();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : `We couldn't send your message right now. Please try again shortly or email ${COMPANY_EMAIL} directly.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-effect rounded-2xl p-8 md:p-12 text-center"
      >
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-primary-500/40 bg-primary-500/15 text-2xl font-bold text-primary-400">
          ✓
        </div>
        <h3 className="text-2xl font-bold text-white mb-2">Message received</h3>
        <p className="text-white/70">
          Your inquiry has been sent to {COMPANY_NAME}. We typically confirm within one business day, then schedule a
          short discovery call and recommend a scoped next step.
        </p>
      </motion.div>
    );
  }

  const inputClass =
    'w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2.5 text-white placeholder-white/40 focus:outline-none focus:border-primary-500 transition-colors';

  return (
    <form
      onSubmit={handleSubmit(onSubmit, () => setInvalidSubmits((n) => n + 1))}
      className="glass-effect rounded-2xl p-6 md:p-8 space-y-5 w-full"
      aria-describedby="form-sensitive-notice"
      noValidate
    >
      {/* Honeypot — hidden from users */}
      <div className="absolute opacity-0 pointer-events-none h-0 overflow-hidden" aria-hidden="true">
        <label htmlFor="website">Website</label>
        <input id="website" type="text" tabIndex={-1} autoComplete="off" {...register('website')} />
      </div>

      {/* Persistent live region: react-hook-form moves focus to the first invalid
          field, so this announces the full list without competing for focus. */}
      <div aria-live="assertive">
        {invalidSubmits > 0 && summaryErrors.length > 0 && (
          <div
            id="form-error-summary"
            tabIndex={-1}
            className="rounded-lg border border-red-400 bg-red-50 p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 dark:border-red-500/40 dark:bg-red-500/10"
          >
            <h2 className="text-sm font-semibold text-red-800 dark:text-red-200">
              {summaryErrors.length === 1
                ? 'There is 1 problem with your submission'
                : `There are ${summaryErrors.length} problems with your submission`}
            </h2>
            <ul className="mt-2 space-y-1 text-sm text-red-700 list-disc list-inside dark:text-red-200/90">
              {summaryErrors.map(({ field, label, message }) => (
                <li key={field}>
                  <a href={`#${field}`} className="underline hover:no-underline">
                    {label}: {message}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <p id="form-sensitive-notice" className="text-xs text-white/55 leading-relaxed">
        Do not include passwords, access keys, API tokens, protected health information, or incident evidence in
        this form. We will arrange a secure channel if sensitive material is required. Fields marked{' '}
        <span className="text-red-600 dark:text-red-400">*</span> are required.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">

        {/* Full Name */}
        <div>
          <label htmlFor="fullName" className="block text-sm font-semibold text-white mb-1.5">
            Full name <span className="text-red-600 dark:text-red-400">*</span>
          </label>
          <input
            id="fullName"
            type="text"
            autoComplete="name"
            placeholder="Jordan Lee"
            required
            aria-invalid={errors.fullName ? true : undefined}
            aria-describedby={errors.fullName ? 'fullName-error' : undefined}
            maxLength={CONTACT_LIMITS.fullName}
            {...register('fullName', { required: 'Full name is required' })}
            className={inputClass}
          />
          {errors.fullName && (
            <p id="fullName-error" className="text-red-600 dark:text-red-400 text-xs mt-1">
              {errors.fullName.message}
            </p>
          )}
        </div>

        {/* Business Email */}
        <div>
          <label htmlFor="businessEmail" className="block text-sm font-semibold text-white mb-1.5">
            Business email <span className="text-red-600 dark:text-red-400">*</span>
          </label>
          <input
            id="businessEmail"
            type="email"
            autoComplete="email"
            placeholder="name@company.com"
            required
            aria-invalid={errors.businessEmail ? true : undefined}
            aria-describedby={errors.businessEmail ? 'businessEmail-error' : undefined}
            maxLength={CONTACT_LIMITS.businessEmail}
            {...register('businessEmail', {
              required: 'Email is required',
              validate: (value) => isValidEmail(value) || 'Enter a valid business email',
            })}
            className={inputClass}
          />
          {errors.businessEmail && (
            <p id="businessEmail-error" className="text-red-600 dark:text-red-400 text-xs mt-1">
              {errors.businessEmail.message}
            </p>
          )}
        </div>

        {/* Company */}
        <div>
          <label htmlFor="company" className="block text-sm font-semibold text-white mb-1.5">
            Company <span className="text-red-600 dark:text-red-400">*</span>
          </label>
          <input
            id="company"
            type="text"
            autoComplete="organization"
            placeholder="Your company"
            required
            aria-invalid={errors.company ? true : undefined}
            aria-describedby={errors.company ? 'company-error' : undefined}
            maxLength={CONTACT_LIMITS.company}
            {...register('company', { required: 'Company is required' })}
            className={inputClass}
          />
          {errors.company && (
            <p id="company-error" className="text-red-600 dark:text-red-400 text-xs mt-1">
              {errors.company.message}
            </p>
          )}
        </div>

        {/* Phone */}
        <div>
          <label htmlFor="phone" className="block text-sm font-semibold text-white mb-1.5">
            Phone <span className="text-white/40 font-normal">(optional)</span>
          </label>
          <div className="flex gap-2">
            <CountryCodePicker value={countryCode} onChange={setCountryCode} />
            <input
              id="phone"
              type="tel"
              autoComplete="tel"
              placeholder="555 123-4567"
              // Leave room for the "+1868 " country-code prefix added on submit
              maxLength={CONTACT_LIMITS.phone - 6}
              {...register('phone')}
              className="flex-1 min-w-0 bg-white/10 border border-white/20 rounded-lg px-4 py-2.5 text-white placeholder-white/40 focus:outline-none focus:border-primary-500 transition-colors"
            />
          </div>
        </div>

        {/* Service Needed */}
        <div className="sm:col-span-2">
          <label htmlFor="serviceNeeded" className="block text-sm font-semibold text-white mb-1.5">
            Service needed <span className="text-red-600 dark:text-red-400">*</span>
          </label>
          <select
            id="serviceNeeded"
            required
            aria-invalid={errors.serviceNeeded ? true : undefined}
            aria-describedby={errors.serviceNeeded ? 'serviceNeeded-error' : undefined}
            {...register('serviceNeeded', { required: 'Please select a service' })}
            className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-primary-500 transition-colors"
          >
            <option value="">Select a service</option>
            {contactServiceOptions.map((service) => (
              <option key={service.id} value={service.id} className="bg-slate-900">
                {service.title}
              </option>
            ))}
            <option value="other" className="bg-slate-900">Other</option>
          </select>
          {errors.serviceNeeded && (
            <p id="serviceNeeded-error" className="text-red-600 dark:text-red-400 text-xs mt-1">
              {errors.serviceNeeded.message}
            </p>
          )}

          {isOtherService && (
            <div className="mt-3">
              <label htmlFor="otherService" className="block text-sm font-semibold text-white mb-1.5">
                What are you inquiring about?
              </label>
              <input
                id="otherService"
                type="text"
                placeholder="Describe the service or topic you need help with"
                aria-invalid={errors.otherService ? true : undefined}
                aria-describedby={errors.otherService ? 'otherService-error' : undefined}
                maxLength={OTHER_SERVICE_MAX_LENGTH}
                {...register('otherService', {
                  validate: (value, formValues) =>
                    formValues.serviceNeeded !== 'other' ||
                    (typeof value === 'string' && value.trim().length >= 3) ||
                    'Please describe what you are inquiring about',
                })}
                className={inputClass}
              />
              {errors.otherService && (
                <p id="otherService-error" className="text-red-600 dark:text-red-400 text-xs mt-1">
                  {errors.otherService.message}
                </p>
              )}
            </div>
          )}

          {isTrainingInquiry && (
            <TrainingDetailsFields
              register={register}
              inputClass={inputClass}
              isEducationalInquiry={isEducationalInquiry}
              showOtherTrainingTopic={showOtherTrainingTopic}
            />
          )}
        </div>

        {/* Preferred Date */}
        <div className="sm:col-span-2">
          <label htmlFor="preferredDate" className="block text-sm font-semibold text-white mb-1.5">
            Preferred consultation date{' '}
            <span className="text-white/40 font-normal">(optional)</span>
          </label>
          <input id="preferredDate" type="date" {...register('preferredDate')} className={inputClass} />
        </div>

        {/* Message */}
        <div className="sm:col-span-2">
          <label htmlFor="message" className="block text-sm font-semibold text-white mb-1.5">
            Message <span className="text-red-600 dark:text-red-400">*</span>
          </label>
          <textarea
            id="message"
            placeholder="Describe your environment, objectives, and constraints"
            required
            aria-invalid={errors.message ? true : undefined}
            aria-describedby={errors.message ? 'message-error' : undefined}
            {...register('message', {
              required: 'Message is required',
              minLength: {
                value: MESSAGE_MIN_LENGTH,
                message: `Message must be at least ${MESSAGE_MIN_LENGTH} characters`,
              },
            })}
            maxLength={CONTACT_LIMITS.message}
            rows={4}
            className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2.5 text-white placeholder-white/40 focus:outline-none focus:border-primary-500 transition-colors resize-none"
          />
          {errors.message && (
            <p id="message-error" className="text-red-600 dark:text-red-400 text-xs mt-1">
              {errors.message.message}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-start gap-3">
        <input
          id="consent"
          type="checkbox"
          required
          aria-invalid={errors.consent ? true : undefined}
          aria-describedby={errors.consent ? 'consent-error' : undefined}
          {...register('consent', { required: 'You must agree to the privacy policy' })}
          className="mt-1 h-4 w-4 rounded border-white/30 bg-white/10 text-primary-500 focus:ring-primary-400"
        />
        <label htmlFor="consent" className="text-sm text-white/70 leading-relaxed">
          I agree to the{' '}
          <a href="/privacy" className="text-primary-400 hover:underline" target="_blank" rel="noopener noreferrer">
            Privacy Policy
          </a>{' '}
          and consent to {COMPANY_NAME} contacting me about my inquiry. <span className="text-red-600 dark:text-red-400">*</span>
        </label>
      </div>
      {errors.consent && (
        <p id="consent-error" className="text-red-600 dark:text-red-400 text-xs">
          {errors.consent.message}
        </p>
      )}

      {submitError && <p className="text-red-600 dark:text-red-400 text-sm" role="alert">{submitError}</p>}

      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
        {submitting ? 'Sending…' : 'Send inquiry'}
      </Button>
    </form>
  );
}
