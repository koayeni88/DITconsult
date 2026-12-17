'use client';

import type { UseFormRegister } from 'react-hook-form';
import { CONTACT_LIMITS } from '@/lib/contact-schema';
import {
  TRAINING_TOPIC_OPTIONS,
  TRAINING_CATEGORIES,
  DELIVERY_FORMAT_OPTIONS,
  TIMEFRAME_OPTIONS,
} from '@/lib/training';
import type { ContactFormInputs } from './ContactForm';

const selectClass =
  'w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-primary-500 transition-colors';
const textareaClass =
  'w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2.5 text-white placeholder-white/40 focus:outline-none focus:border-primary-500 transition-colors resize-none';

type Props = {
  register: UseFormRegister<ContactFormInputs>;
  inputClass: string;
  isEducationalInquiry: boolean;
  showOtherTrainingTopic: boolean;
};

/** Optional training / institutional-advisory details, shown for training-type inquiries. */
export default function TrainingDetailsFields({
  register,
  inputClass,
  isEducationalInquiry,
  showOtherTrainingTopic,
}: Props) {
  return (
    <div className="mt-5 space-y-5 rounded-xl border border-primary-500/20 bg-primary-500/5 p-4 sm:p-5">
      <p className="text-sm text-white/70">
        Optional details help us understand your training or institutional advisory preferences. Format and
        timeframe are preferences, not commitments. Prices and any credential details are confirmed after we speak.
      </p>

      <div>
        <label htmlFor="trainingTopic" className="block text-sm font-semibold text-white mb-1.5">
          Training topic{' '}
          <span className="text-white/40 font-normal">(optional)</span>
        </label>
        <select id="trainingTopic" {...register('trainingTopic')} className={selectClass}>
          <option value="" className="bg-slate-900">
            Select a topic area
          </option>
          {TRAINING_CATEGORIES.map((category) => (
            <optgroup key={category.id} label={category.title} className="bg-slate-900">
              {TRAINING_TOPIC_OPTIONS.filter((o) => o.categoryId === category.id).map((option) => (
                <option key={option.id} value={option.id} className="bg-slate-900">
                  {option.label}
                </option>
              ))}
            </optgroup>
          ))}
          {isEducationalInquiry ? (
            <option value="others" className="bg-slate-900">
              Others
            </option>
          ) : (
            <option value="other" className="bg-slate-900">
              Other / multiple areas
            </option>
          )}
        </select>
      </div>

      {showOtherTrainingTopic && (
        <div>
          <label htmlFor="otherTrainingTopic" className="block text-sm font-semibold text-white mb-1.5">
            Other topic details{' '}
            <span className="text-white/40 font-normal">(optional)</span>
          </label>
          <textarea
            id="otherTrainingTopic"
            rows={3}
            maxLength={CONTACT_LIMITS.otherTrainingTopic}
            placeholder="Type any additional information about the topic you need"
            aria-describedby="otherTrainingTopic-hint"
            {...register('otherTrainingTopic')}
            className={textareaClass}
          />
          <p id="otherTrainingTopic-hint" className="text-white/45 text-xs mt-1.5">
            Use this field for any topic or details that are not listed above.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div>
          <label htmlFor="participantCount" className="block text-sm font-semibold text-white mb-1.5">
            Approximate participant count{' '}
            <span className="text-white/40 font-normal">(optional)</span>
          </label>
          <input
            id="participantCount"
            type="text"
            inputMode="numeric"
            maxLength={CONTACT_LIMITS.participantCount}
            placeholder="e.g. 25"
            {...register('participantCount')}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="deliveryFormat" className="block text-sm font-semibold text-white mb-1.5">
            Preferred delivery format{' '}
            <span className="text-white/40 font-normal">(optional)</span>
          </label>
          <select id="deliveryFormat" {...register('deliveryFormat')} className={selectClass}>
            {DELIVERY_FORMAT_OPTIONS.map((option) => (
              <option key={option.id || 'empty'} value={option.id} className="bg-slate-900">
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="timeframe" className="block text-sm font-semibold text-white mb-1.5">
          Preferred timeframe{' '}
          <span className="text-white/40 font-normal">(optional)</span>
        </label>
        <select id="timeframe" {...register('timeframe')} className={selectClass}>
          {TIMEFRAME_OPTIONS.map((option) => (
            <option key={option.id || 'empty'} value={option.id} className="bg-slate-900">
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="learningGoals" className="block text-sm font-semibold text-white mb-1.5">
          Learning goals{' '}
          <span className="text-white/40 font-normal">(optional)</span>
        </label>
        <textarea
          id="learningGoals"
          rows={3}
          maxLength={CONTACT_LIMITS.learningGoals}
          placeholder="What should participants be able to do or understand afterward?"
          {...register('learningGoals')}
          className={textareaClass}
        />
      </div>
    </div>
  );
}
