import { Currency, isGuestProfile, type Locale, type Profile, type SkillLevel, UpdateProfileInput } from '@badmintonsmash/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useDeleteMe, useEvents, useMe, useUpdateMe } from '@/api/hooks';
import { useSession } from '@/auth/session';
import { useEnsureIdentity } from '@/auth/useEnsureIdentity';
import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { BottomSheet, SheetOption } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { useDialog } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { LanguageToggle } from '@/components/LanguageToggle';
import { LargeTitle } from '@/components/LargeTitle';
import { LEVEL_OPTIONS } from '@/components/LevelChip';
import { ListRow } from '@/components/ListRow';
import { Pill } from '@/components/Pill';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Skeleton } from '@/components/Skeleton';
import { SwitchRow } from '@/components/SwitchRow';
import { TextField } from '@/components/TextField';
import { Spacing } from '@/constants/theme';
import { LOCALE_LABELS, setLocale, useLocale, useT } from '@/i18n';
import { env } from '@/lib/env';
import { errorDetail, errorMessage, issuesToFieldErrors } from '@/lib/errors';

type Handles = NonNullable<Profile['paymentHandles']>;
const HANDLE_KEYS = ['etransfer', 'wechat', 'alipay', 'venmo', 'zelle', 'paypal', 'other'] as const;
/** Shown by default in the editor; the rest sit behind "更多收款方式". */
const PRIMARY_HANDLE_KEYS = ['etransfer', 'wechat'] as const;
const MORE_HANDLE_KEYS = ['alipay', 'venmo', 'zelle', 'paypal', 'other'] as const;
type Editor = 'name' | 'level' | 'contact' | 'handles' | 'notifications' | 'defaults';

export default function ProfileScreen() {
  const t = useT();
  const locale = useLocale();
  const dialog = useDialog();
  const { session, signOut, isDev, setDevUser } = useSession();
  const ensure = useEnsureIdentity();
  const signedIn = session.status === 'signedIn';
  const me = useMe();
  const update = useUpdateMe();
  const del = useDeleteMe();

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [skillLevel, setSkillLevel] = useState<SkillLevel | ''>('');
  const [handles, setHandles] = useState<Handles>({});
  const [emailNonEssential, setEmailNonEssential] = useState(true);
  const [currency, setCurrency] = useState<Currency>('CAD');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [editor, setEditor] = useState<Editor | undefined>();
  const [langSheet, setLangSheet] = useState(false);
  const [moreHandles, setMoreHandles] = useState(false);
  const [handlesRevealed, setHandlesRevealed] = useState(false);
  const hosting = useEvents('hosting');
  const [devUser, setDevUserText] = useState(session.status === 'signedIn' ? session.userId : env.devUser);

  const seed = (p: Profile) => {
    setDisplayName(p.displayName);
    setPhone(p.phone ?? '');
    setSkillLevel(p.skillLevel ?? '');
    setHandles(p.paymentHandles ?? {});
    setEmailNonEssential(p.notificationPrefs?.emailNonEssential ?? true);
    setCurrency(p.eventDefaults?.currency ?? 'CAD');
  };

  useEffect(() => {
    const p = me.data;
    if (!p) return;
    seed(p);
    if (p.locale && p.locale !== locale) void setLocale(p.locale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.data]);

  const save = () => {
    const cleanHandles: Handles = {};
    for (const k of HANDLE_KEYS) {
      const v = handles[k]?.trim();
      if (v) cleanHandles[k] = v;
    }
    const candidate = {
      displayName: displayName.trim(),
      phone: phone.trim() || undefined,
      skillLevel: skillLevel || null,
      locale,
      paymentHandles: cleanHandles,
      notificationPrefs: { emailNonEssential },
      eventDefaults: { currency, timezone: me.data?.eventDefaults?.timezone },
    };
    const parsed = UpdateProfileInput.safeParse(candidate);
    if (!parsed.success) {
      setErrors(issuesToFieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    update.mutate(parsed.data, {
      onSuccess: () => {
        dialog.toast(t.profile.saved);
        setEditor(undefined);
      },
    });
  };

  const cancelEdit = () => {
    if (me.data) seed(me.data);
    setErrors({});
    setEditor(undefined);
  };

  const changeLocale = (next: Locale) => {
    void setLocale(next);
    setLangSheet(false);
    if (me.data) update.mutate({ displayName: me.data.displayName, locale: next, paymentHandles: me.data.paymentHandles }, { onSuccess: () => dialog.toast(t.common.saved) });
  };

  const deleteAccount = async () => {
    const ok = await dialog.confirm({ title: t.auth.deleteAccount, message: t.auth.deleteConfirm, confirmLabel: t.auth.deleteAccount, destructive: true });
    if (!ok) return;
    del.mutate(undefined, { onSuccess: () => void signOut() });
  };

  const isGuest = !!me.data && isGuestProfile(me.data);

  // A guest who signs out loses the device secret, i.e. the account. Say so first, then land on the signed-out Home.
  const onSignOut = async (title: string = t.auth.signOut) => {
    if (isGuest) {
      const ok = await dialog.confirm({ title, message: t.guest.signOutWarning, confirmLabel: t.auth.signOut, destructive: true });
      if (!ok) return;
    }
    await signOut();
    router.replace('/');
  };

  const p = me.data;
  const handleCount = p ? HANDLE_KEYS.filter((k) => p.paymentHandles?.[k]).length : 0;
  const hostsSomething = (hosting.data?.items.length ?? 0) > 0;
  const showHandlesRow = handleCount > 0 || hostsSomething || handlesRevealed;
  const hasMoreHandles = MORE_HANDLE_KEYS.some((k) => (handles[k] ?? '').trim().length > 0);
  const editorTitle: Record<Editor, string> = {
    name: t.auth.displayName,
    level: t.level.skillLevel,
    contact: t.profile.contact,
    handles: t.profile.paymentHandles,
    notifications: t.profile.notifications,
    defaults: t.profile.defaults,
  };

  if (!signedIn) {
    return (
      <Screen>
        <LargeTitle title={t.profile.title} right={<LanguageToggle />} />
        <Card tone="primary">
          <AppText variant="heading">{t.profile.startTitle}</AppText>
          <AppText variant="secondary">{t.home.welcomeBody}</AppText>
          <Button title={t.profile.startCta} size="md" icon="person-outline" onPress={() => void ensure()} />
        </Card>
        <Card style={styles.group}>
          <ListRow leading="language-outline" title={t.profile.language} subtitle={LOCALE_LABELS[locale]} chevron onPress={() => setLangSheet(true)} />
        </Card>
        <Button title={t.guest.haveAccount} variant="ghost" size="sm" onPress={() => router.push({ pathname: '/(auth)/sign-in', params: { redirect: '/profile' } })} />
        <BottomSheet visible={langSheet} onClose={() => setLangSheet(false)} title={t.profile.language}>
          {(['zh-CN', 'en'] as const).map((l) => (
            <SheetOption key={l} label={LOCALE_LABELS[l]} selected={l === locale} onPress={() => changeLocale(l)} />
          ))}
        </BottomSheet>
      </Screen>
    );
  }

  return (
    <Screen>
      <LargeTitle title={t.profile.title} right={<LanguageToggle />} />
      {me.isError ? <ErrorBanner message={errorMessage(me.error)} detail={errorDetail(me.error)} onRetry={() => void me.refetch()} /> : null}
      {update.isError ? <ErrorBanner message={errorMessage(update.error)} detail={errorDetail(update.error)} /> : null}
      {del.isError ? <ErrorBanner message={errorMessage(del.error)} detail={errorDetail(del.error)} /> : null}

      {me.isLoading || !p ? (
        <View style={styles.header}>
          <Skeleton width={64} height={64} radius={32} />
          <View style={styles.flex}>
            <Skeleton width="50%" height={24} />
            <Skeleton width="70%" height={14} />
          </View>
        </View>
      ) : (
        <View style={styles.header}>
          <Avatar userId={p.userId} name={p.displayName} size={64} />
          <View style={styles.flex}>
            <AppText variant="title" numberOfLines={1}>
              {p.displayName}
            </AppText>
            {p.email ? <AppText variant="caption">{p.email}</AppText> : <Pill label={t.guest.bannerTitle} variant="neutral" />}
          </View>
        </View>
      )}

      {isGuest ? (
        <Card tone="accent">
          <AppText variant="bodyStrong">{t.guest.bannerTitle}</AppText>
          <AppText variant="secondary">{t.guest.bannerBody}</AppText>
          <Button title={t.guest.attachCta} size="md" onPress={() => router.push('/attach-email')} icon="mail-outline" />
        </Card>
      ) : null}

      {p ? (
        <Card style={styles.group}>
          <ListRow leading="person-outline" title={t.auth.displayName} subtitle={p.displayName} chevron onPress={() => setEditor('name')} />
          <ListRow divider leading="ribbon-outline" title={t.level.skillLevel} subtitle={p.skillLevel ? t.level[p.skillLevel] : t.level.notSet} chevron onPress={() => setEditor('level')} />
          <ListRow divider leading="call-outline" title={t.profile.contact} subtitle={[p.email, p.phone].filter(Boolean).join(' · ') || t.level.notSet} chevron onPress={() => setEditor('contact')} />
          {showHandlesRow ? (
            <ListRow divider leading="card-outline" title={t.profile.paymentHandles} subtitle={handleCount > 0 ? HANDLE_KEYS.filter((k) => p.paymentHandles?.[k]).map((k) => t.profile[k]).join(' · ') : t.level.notSet} chevron onPress={() => setEditor('handles')} />
          ) : null}
          <ListRow divider leading="language-outline" title={t.profile.language} subtitle={LOCALE_LABELS[locale]} chevron onPress={() => setLangSheet(true)} />
          <ListRow divider leading="notifications-outline" title={t.profile.notifications} subtitle={p.notificationPrefs?.emailNonEssential === false ? t.level.notSet : t.profile.emailNonEssential} chevron onPress={() => setEditor('notifications')} />
          <ListRow divider leading="calculator-outline" title={t.profile.defaults} subtitle={`${p.eventDefaults?.currency ?? 'CAD'}`} chevron onPress={() => setEditor('defaults')} />
        </Card>
      ) : null}

      {p && !showHandlesRow ? (
        <Button
          title={t.profile.setupHandles}
          variant="ghost"
          icon="card-outline"
          onPress={() => {
            setHandlesRevealed(true);
            setEditor('handles');
          }}
        />
      ) : null}

      <Card style={styles.group}>
        <ListRow leading="swap-horizontal-outline" title={t.profile.switchIdentity} subtitle={t.profile.switchHint} chevron onPress={() => void onSignOut(t.profile.switchIdentity)} />
      </Card>

      <View style={styles.bottom}>
        <Button title={t.auth.signOut} variant="ghost" icon="log-out-outline" onPress={() => void onSignOut()} />
        <Button title={t.auth.deleteAccount} variant="ghostDestructive" icon="trash-outline" onPress={() => void deleteAccount()} loading={del.isPending} />
      </View>

      {isDev ? (
        <Card>
          <AppText variant="heading">Dev</AppText>
          <TextField label={t.profile.devUser} value={devUser} onChangeText={setDevUserText} autoCapitalize="none" />
          <Button title={t.profile.devSwitch} variant="tonal" size="sm" onPress={() => void setDevUser(devUser)} />
        </Card>
      ) : null}

      <BottomSheet visible={langSheet} onClose={() => setLangSheet(false)} title={t.profile.language}>
        {(['zh-CN', 'en'] as const).map((l) => (
          <SheetOption key={l} label={LOCALE_LABELS[l]} selected={l === locale} onPress={() => changeLocale(l)} />
        ))}
      </BottomSheet>

      <BottomSheet visible={!!editor} onClose={cancelEdit} title={editor ? editorTitle[editor] : undefined}>
        <View style={styles.editor}>
          {editor === 'name' ? <TextField label={t.auth.displayName} value={displayName} onChangeText={setDisplayName} error={errors.displayName} maxLength={40} autoFocus /> : null}
          {editor === 'level' ? (
            <SegmentedControl
              options={[{ value: '' as SkillLevel | '', label: t.level.notSet }, ...LEVEL_OPTIONS.map((l) => ({ value: l as SkillLevel | '', label: t.level[l] }))]}
              value={skillLevel}
              onChange={setSkillLevel}
            />
          ) : null}
          {editor === 'contact' ? (
            <>
              {p?.email ? <TextField label={t.auth.email} value={p.email} editable={false} /> : null}
              <TextField label={t.profile.phone} value={phone} onChangeText={setPhone} keyboardType="phone-pad" error={errors.phone} optional={t.common.optional} />
            </>
          ) : null}
          {editor === 'handles' ? (
            <>
              {PRIMARY_HANDLE_KEYS.map((k) => (
                <TextField key={k} label={t.profile[k]} value={handles[k] ?? ''} onChangeText={(v) => setHandles((h) => ({ ...h, [k]: v }))} autoCapitalize="none" optional={t.common.optional} />
              ))}
              {moreHandles || hasMoreHandles ? (
                MORE_HANDLE_KEYS.map((k) => (
                  <TextField key={k} label={t.profile[k]} value={handles[k] ?? ''} onChangeText={(v) => setHandles((h) => ({ ...h, [k]: v }))} autoCapitalize="none" multiline={k === 'other'} optional={t.common.optional} />
                ))
              ) : (
                <Button title={t.profile.moreHandles} variant="ghost" size="sm" icon="chevron-down" onPress={() => setMoreHandles(true)} />
              )}
            </>
          ) : null}
          {editor === 'notifications' ? <SwitchRow label={t.profile.emailNonEssential} value={emailNonEssential} onChange={setEmailNonEssential} /> : null}
          {editor === 'defaults' ? (
            <>
              <SegmentedControl label={t.form.currency} options={Currency.options.map((c) => ({ value: c, label: c }))} value={currency} onChange={setCurrency} />
            </>
          ) : null}
          <View style={styles.editorActions}>
            <Button title={t.common.cancel} variant="tonal" onPress={cancelEdit} style={styles.flex} />
            <Button title={t.common.save} onPress={save} loading={update.isPending} style={styles.flex} />
          </View>
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.x4 },
  flex: { flex: 1, gap: Spacing.x1 },
  group: { paddingVertical: Spacing.x1, gap: 0 },
  bottom: { alignItems: 'center', gap: Spacing.x1, paddingTop: Spacing.x4 },
  editor: { gap: Spacing.x4, paddingTop: Spacing.x2 },
  editorActions: { flexDirection: 'row', gap: Spacing.x2, paddingTop: Spacing.x2 },
});
