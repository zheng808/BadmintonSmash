import type { EventSummary } from '@badmintonsmash/shared';

import type { Messages, UiLocale } from '@/i18n';
import { formatCents } from '@/lib/format';

type FeeSource = Pick<EventSummary, 'fee' | 'settledPerPlayerCents'>;

/**
 * The fee line shown on the hero, list cards and bars for everyone (signed-out visitors included):
 * the final per-player share once the host has settled, else the fixed price, else AA (with the estimate if given).
 */
export function feeText(e: FeeSource, t: Messages, locale: UiLocale, withEstimate = true): string {
  const { fee } = e;
  if (e.settledPerPlayerCents !== undefined) return t.event.feeSettled(formatCents(e.settledPerPlayerCents, fee.currency, locale));
  if (fee.mode === 'fixed' && fee.fixedAmountCents !== undefined) return t.event.feeFixed(formatCents(fee.fixedAmountCents, fee.currency, locale));
  const estimate = withEstimate && fee.estimateCents !== undefined ? ` · ${t.event.feeEstimate(formatCents(fee.estimateCents, fee.currency, locale))}` : '';
  return `${t.event.feeSettleAfter}${estimate}`;
}
