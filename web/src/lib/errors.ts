import { isApiError } from '@/api/client';
import { t } from '@/i18n';

interface Issue {
  path?: PropertyKey[];
  message: string;
}

/** A localized message for a field; zod / API English never reaches the page. */
function fieldMessage(key: string): string {
  const m = t().errors;
  return m.fields[key] ?? m.invalid;
}

/** zod issues -> { fieldName: localized message } keyed by the first path segment. */
export function issuesToFieldErrors(issues: Issue[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path?.[0] ?? '_');
    if (!out[key]) out[key] = fieldMessage(key);
  }
  return out;
}

type Known = 'notStarted' | 'removed' | 'alreadySignedUp' | 'capacityBelow' | 'busy' | 'notSignedUp' | 'startInPast' | 'userNotFound' | 'settleNotStarted';
/** Server sentences we can say better in the user's language. */
const KNOWN: Array<[RegExp, Known]> = [
  [/Settlement opens/i, 'settleNotStarted'],
  [/has not started/i, 'notStarted'],
  [/removed you/i, 'removed'],
  [/already signed up/i, 'alreadySignedUp'],
  [/Capacity cannot be below/i, 'capacityBelow'],
  [/busy right now/i, 'busy'],
  [/Not signed up/i, 'notSignedUp'],
  [/must be in the future/i, 'startInPast'],
  [/User not found/i, 'userNotFound'],
];

/** Localized text for anything thrown by the API client; raw server text is only logged. */
export function errorMessage(e: unknown): string {
  const m = t();
  if (isApiError(e)) {
    for (const [re, key] of KNOWN) if (re.test(e.message)) return m.errors[key];
    if (e.code === 'validation_error' && Array.isArray(e.details)) {
      const first = (e.details as Issue[])[0];
      const key = first?.path?.[0];
      if (key !== undefined) return fieldMessage(String(key));
    }
    console.warn('api error', e.code, e.message);
    return m.errors.codes[e.code] ?? m.common.somethingWrong;
  }
  if (e) console.warn('error', e);
  return m.common.somethingWrong;
}
