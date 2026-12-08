import { formatCents, type Event } from '@badmintonsmash/shared';

import type { Messages } from '@/i18n';

/** Fee line for the 接龙 text and share kit: 每人 $X / 预计每人 $X / 活动后结算 / 已结算 · 每人 $X. */
export function rosterFeeLine(event: Pick<Event, 'fee' | 'settledPerPlayerCents'>, t: Messages): string {
  const c = event.fee.currency;
  if (event.settledPerPlayerCents !== undefined) return t.event.feeFinalized(formatCents(event.settledPerPlayerCents, c));
  if (event.fee.mode === 'fixed' && event.fee.fixedAmountCents !== undefined) return t.event.feeFixed(formatCents(event.fee.fixedAmountCents, c));
  if (event.fee.estimateCents !== undefined) return t.share.feeEstimate(formatCents(event.fee.estimateCents, c));
  return t.share.feeSettleAfter;
}
