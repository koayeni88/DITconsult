import { readFileSync, statSync } from 'fs';
import { join } from 'path';
import { COMPANY_EMAIL } from '@/lib/constants';

const DEFAULT_FROM = 'DITconsult Website <website@ditconsult.com>';
const MAIL_KEYS = ['RESEND_API_KEY', 'CONTACT_EMAIL', 'FROM_EMAIL'] as const;
const ENV_FILES = ['.env', '.env.local'] as const;

/**
 * Env files are read at runtime from the deployment folder and must never be bundled,
 * so keep the bundler from tracing (and copying) the whole project for this lookup.
 */
function envFilePath(name: string): string {
  return join(/* turbopackIgnore: true */ process.cwd(), name);
}

export type MailConfig = { apiKey: string; to: string; from: string };

function cleanEnvValue(value: string): string {
  return value.replace(/^\uFEFF/, '').replace(/\r/g, '').trim().replace(/^['"]|['"]$/g, '').trim();
}

/** mtime signature of the env files, so edits on disk are picked up without per-request reads. */
function filesSignature(): string {
  return ENV_FILES.map((name) => {
    try {
      return String(statSync(envFilePath(name)).mtimeMs);
    } catch {
      return '-';
    }
  }).join('|');
}

/**
 * Mail keys from .env / .env.local on disk. These take precedence over process.env because
 * a PM2 process can keep a stale RESEND_API_KEY in its environment after the file is updated
 * (and Next never overrides variables that are already set).
 */
function readFileEnv(): Record<string, string> {
  const found: Record<string, string> = {};
  for (const name of ENV_FILES) {
    let contents: string;
    try {
      contents = readFileSync(envFilePath(name), 'utf8');
    } catch {
      continue;
    }
    for (const rawLine of contents.split('\n')) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
      const index = trimmed.indexOf('=');
      const key = trimmed.slice(0, index).trim();
      if ((MAIL_KEYS as readonly string[]).includes(key)) {
        found[key] = cleanEnvValue(trimmed.slice(index + 1));
      }
    }
  }
  return found;
}

function resolve(): MailConfig {
  const files = readFileEnv();
  const pick = (key: (typeof MAIL_KEYS)[number]) => files[key] || cleanEnvValue(process.env[key] ?? '');

  const apiKey = pick('RESEND_API_KEY');
  const to = (pick('CONTACT_EMAIL') || COMPANY_EMAIL).toLowerCase();
  const rawFrom = pick('FROM_EMAIL');
  const from = rawFrom.includes('@') ? rawFrom : DEFAULT_FROM;

  if (!apiKey) {
    console.error('[Contact API] RESEND_API_KEY is not configured — contact form submissions will fail.');
  }
  return { apiKey, to, from };
}

let cached: { signature: string; config: MailConfig } | null = null;

export function getMailConfig(): MailConfig {
  const signature = filesSignature();
  if (!cached || cached.signature !== signature) {
    cached = { signature, config: resolve() };
  }
  return cached.config;
}
