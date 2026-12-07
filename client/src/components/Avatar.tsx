import { StyleSheet, Text, View } from 'react-native';

import { AvatarHues, AvatarInk, FontFamily, Radius } from '@/constants/theme';

export function avatarHue(userId: string): string {
  let h = 0;
  for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) >>> 0;
  return AvatarHues[h % AvatarHues.length] ?? AvatarHues[0];
}

/** First grapheme for CJK names, up to two initials for spaced Latin names. */
export function initialsOf(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '?';
  const first = Array.from(trimmed)[0] ?? '?';
  if (/[㐀-鿿]/.test(first)) return first;
  const parts = trimmed.split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((p) => Array.from(p)[0] ?? '');
  return letters.join('').toUpperCase();
}

/** Initials on a deterministic muted hue so two players with the same name still look different. */
export function Avatar({ userId, name, size = 40 }: { userId: string; name: string; size?: number }) {
  const initials = initialsOf(name);
  return (
    <View style={[styles.wrap, { width: size, height: size, borderRadius: Radius.pill, backgroundColor: avatarHue(userId) }]} accessibilityLabel={name} accessibilityRole="image">
      <Text style={[styles.text, { fontSize: Math.round(size * 0.4), lineHeight: Math.round(size * 0.5), fontFamily: FontFamily }]}>{initials}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  text: { color: AvatarInk, fontWeight: '600' },
});
