import { ApiClientError } from '@/api/client';
import { t } from '@/i18n';

type Issue = { path: PropertyKey[]; message: string; code?: string };

/** Localised message for one validation issue, chosen by field path and zod code. Never the raw English. */
function issueMessage(issue: Issue): string {
  const m = t().errors;
  const key = String(issue.path[0] ?? '_');
  const tooBig = issue.code === 'too_big';
  switch (key) {
    case 'title':
      return tooBig ? m.titleLong : m.titleShort;
    case 'venue':
      return m.venueRequired;
    case 'startsAt':
      return m.dateRequired;
    case 'endsAt':
      return m.endsAfterStart;
    case 'capacity':
      return m.capacityRange;
    case 'fee':
    case 'fixedAmountCents':
      return m.fixedAmountRequired;
    case 'signupOpensAt':
    case 'signupClosesAt':
      return /before startsAt/.test(issue.message) ? t().form.windowBeforeStart : /after signupOpensAt/.test(issue.message) ? t().form.windowOrder : m.dateRequired;
    case 'timezone':
      return m.timezoneRequired;
    case 'displayName':
      return t().guest.invalidName;
    case 'email':
      return m.emailInvalid;
    case 'description':
    case 'shuttleBrand':
    case 'note':
      return m.tooLong;
    default:
      return tooBig ? m.tooLong : m.invalidField;
  }
}

/** zod issues -> { fieldName: localised message } using the first path segment. */
export function issuesToFieldErrors(issues: ReadonlyArray<Issue>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? '_');
    if (!(key in out)) out[key] = issueMessage(issue);
  }
  return out;
}

/** Localised, human-readable message for any thrown value (API errors map by error.code). */
export function errorMessage(e: unknown): string {
  const m = t().errors;
  if (e instanceof ApiClientError) {
    switch (e.code) {
      case 'validation_error': {
        const first = Array.isArray(e.details) && e.details.length > 0 ? issueMessage(e.details[0] as Issue) : undefined;
        return first ? `${m.validation}：${first}` : m.validation;
      }
      case 'conflict':
        return m.conflict;
      case 'forbidden':
        return m.forbidden;
      case 'not_found':
        return m.notFound;
      case 'rate_limited':
        return m.rateLimited;
      case 'unauthorized':
        return m.unauthorized;
      case 'signup_window_closed':
        return t().event.cannotJoin.signup_window_closed;
      case 'event_not_open':
        return t().event.cannotJoin.event_not_open;
      case 'network_error':
        return m.network;
      default:
        return t().common.somethingWrong;
    }
  }
  return t().common.somethingWrong;
}

/** The original (server / runtime) text, for the collapsed "详情" only. */
export function errorDetail(e: unknown): string | undefined {
  if (e instanceof ApiClientError) return `${e.code} (${e.status}): ${e.message}`;
  if (e instanceof Error && e.message) return e.message;
  return undefined;
}
