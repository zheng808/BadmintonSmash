import { formatCents, type Currency, type PaymentStatus, type Signup } from '@badmintonsmash/shared';

import { SheetOption } from '@/components/BottomSheet';
import { useT } from '@/i18n';

/** The host's three payment choices for one player, for use inside a BottomSheet. */
export function PaymentOptions({ signup, currency, onSet }: { signup: Signup; currency: Currency; onSet: (status: PaymentStatus) => void }) {
  const t = useT();
  const amount = signup.amountOwedCents !== undefined ? ` · ${formatCents(signup.amountOwedCents, currency)}` : '';
  return (
    <>
      <SheetOption icon="checkmark-circle-outline" label={`${t.event.paid}${amount}`} selected={signup.paymentStatus === 'paid'} onPress={() => onSet('paid')} />
      <SheetOption icon="time-outline" label={t.event.unpaidShort} caption={signup.claimedPaidAt && signup.paymentStatus !== 'paid' ? t.event.claimedPaid : undefined} selected={signup.paymentStatus === 'unpaid' || signup.paymentStatus === undefined} onPress={() => onSet('unpaid')} />
      <SheetOption icon="remove-circle-outline" label={t.roster.waive} selected={signup.paymentStatus === 'waived'} onPress={() => onSet('waived')} />
    </>
  );
}
