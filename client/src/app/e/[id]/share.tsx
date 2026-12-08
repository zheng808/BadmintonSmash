import { formatEventRange, isGuestProfile, sortRoster, spotsLeft } from '@badmintonsmash/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';

import { useEvent, useMe } from '@/api/hooks';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { useDialog } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { Screen } from '@/components/Screen';
import { HeroSkeleton } from '@/components/Skeleton';
import { Radius, Spacing } from '@/constants/theme';
import { useScreenTitle } from '@/hooks/use-screen-title';
import { useTheme } from '@/hooks/use-theme';
import { dateLocale, useLocale, useT } from '@/i18n';
import { eventShareUrl } from '@/lib/env';
import { errorDetail, errorMessage } from '@/lib/errors';
import { rosterFeeLine } from '@/lib/feeText';
import { buildRosterText, rosterDisplayName, rosterName } from '@/lib/rosterText';
import { copyText, shareLink, shareText } from '@/lib/share';

/**
 * Host share kit: the screen a host lands on right after creating a session, and reachable later
 * from the event page. Everything the host would otherwise hunt for: the link, the 接龙 text ready
 * for the WeChat group, and a nudge for guest hosts to attach an email.
 */
export default function ShareKitScreen() {
  const t = useT();
  const locale = useLocale();
  const theme = useTheme();
  const dialog = useDialog();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useEvent(id);
  useScreenTitle(q.data ? `${t.share.title} · ${q.data.event.title}` : undefined);
  const me = useMe();

  if (q.isLoading) {
    return (
      <Screen>
        <HeroSkeleton />
      </Screen>
    );
  }
  if (q.isError || !q.data) {
    return (
      <Screen>
        <ErrorBanner message={errorMessage(q.error)} detail={errorDetail(q.error)} onRetry={() => void q.refetch()} />
      </Screen>
    );
  }

  const { event, roster } = q.data;
  const url = eventShareUrl(event.eventId);
  const sorted = sortRoster(roster);
  const left = spotsLeft(event);
  const text = buildRosterText({
    title: event.title,
    dateLine: formatEventRange(event.startsAt, event.endsAt, event.timezone, dateLocale(locale)),
    venueLine: event.venue.name,
      addressLine: event.venue.address,
      feeLine: rosterFeeLine(event, t),
    confirmed: sorted.filter((s) => s.status === 'confirmed').map(rosterName),
    waitlist: sorted.filter((s) => s.status === 'waitlisted').map((s) => s.displayName),
    summaryLine: left > 0 ? t.share.spotsLeft(left) : t.share.full(event.waitlistCount),
    footer: t.share.cta(url),
  });
  const web = Platform.OS === 'web';

  const toastIfCopied = (outcome: 'shared' | 'copied' | 'failed') => {
    if (outcome === 'copied') dialog.toast(t.common.copied);
  };
  const openEvent = () => router.replace({ pathname: '/e/[id]', params: { id: event.eventId } });

  return (
    <Screen>
      <View style={styles.hero}>
        <AppText variant="title">{t.share.kitTitle}</AppText>
        <AppText variant="secondary">{t.share.kitHint}</AppText>
      </View>

      {me.data && isGuestProfile(me.data) ? (
        <Card tone="accent">
          <View style={styles.nudgeRow}>
            <Icon name="mail-outline" size={22} color={theme.accent} />
            <AppText variant="bodyStrong" style={styles.flex}>
              {t.guest.bannerTitle}
            </AppText>
          </View>
          <AppText variant="secondary">{t.guest.hostNudge}</AppText>
          <Button title={t.guest.attachCta} size="md" variant="tonal" onPress={() => router.push('/attach-email')} />
        </Card>
      ) : null}

      <Card>
        <AppText variant="heading">{event.title}</AppText>
        <AppText variant="caption">
          {formatEventRange(event.startsAt, event.endsAt, event.timezone, dateLocale(locale))} · {event.venue.name}
        </AppText>
        <View style={[styles.linkRow, { backgroundColor: theme.surfaceAlt }]}>
          <Icon name="link-outline" size={18} />
          <AppText variant="caption" numberOfLines={1} style={styles.flex} selectable>
            {url}
          </AppText>
          <IconButton name={web ? 'copy-outline' : 'share-outline'} accessibilityLabel={`${t.common.copy} ${t.share.link}`} size={18} onPress={() => void copyText(url).then(toastIfCopied)} />
        </View>
        <Button title={t.share.link} icon="share-social-outline" fullWidth onPress={() => void shareLink(url, event.title).then(toastIfCopied)} />
      </Card>

      <Card>
        <View style={styles.previewHead}>
          <AppText variant="heading" style={styles.flex}>
            {t.share.preview}
          </AppText>
          <IconButton name={web ? 'copy-outline' : 'share-outline'} accessibilityLabel={t.share.copyRoster} size={18} tonal onPress={() => void shareText(text).then(toastIfCopied)} />
        </View>
        <View style={[styles.preview, { backgroundColor: theme.surfaceAlt }]}>
          <AppText variant="secondary" selectable>
            {text}
          </AppText>
        </View>
        <Button title={t.share.copyRoster} variant="tonal" icon={web ? 'copy-outline' : 'share-outline'} fullWidth onPress={() => void shareText(text).then(toastIfCopied)} />
      </Card>

      <Button title={t.share.openEvent} variant="ghost" icon="arrow-forward" onPress={openEvent} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: Spacing.x1, paddingBottom: Spacing.x2 },
  nudgeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.x2 },
  flex: { flex: 1 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.x2, borderRadius: Radius.sm, paddingLeft: Spacing.x3, paddingRight: Spacing.x1, minHeight: 48 },
  previewHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.x2 },
  preview: { padding: Spacing.x4, borderRadius: Radius.md },
});
