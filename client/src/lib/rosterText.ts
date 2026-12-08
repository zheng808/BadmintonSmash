/**
 * Plain-text roster for pasting into chat (WeChat "接龙" style). Pure; no React.
 *
 * Example output:
 *   Thursday drop-in
 *   Thu, Dec 4, 7:00 p.m. – 9:00 p.m. PST · Richmond Oval
 *
 *   1. Alice
 *   2. Bob
 *
 *   候补 / Waitlist:
 *   1. Carol
 */
export interface RosterTextInput {
  title: string;
  dateLine: string;
  venueLine?: string;
  /** Full street address, on its own line after the date/venue line. */
  addressLine?: string;
  /** e.g. "每人 $10" / "预计每人 $10" / "活动后结算" / "已结算 · 每人 $10". */
  feeLine?: string;
  confirmed: readonly string[];
  waitlist: readonly string[];
  /** Defaults to the bilingual "候补 / Waitlist:" header. */
  waitlistHeader?: string;
  /** Optional line before the footer, e.g. "还剩 3 位" or "已满 · 候补 2 人". */
  summaryLine?: string;
  /** Optional trailing line, e.g. "报名 👉 <link>". */
  footer?: string;
}

/** Name for on-screen rows: paid players get a ✅ (the 代报 marker is a separate pill). */
export function rosterDisplayName(s: { displayName: string; paymentStatus?: string }): string {
  return s.paymentStatus === 'paid' ? `${s.displayName} ✅` : s.displayName;
}

/** Name as it appears in the 接龙 text: host-added players get （代）, paid players a ✅. */
export function rosterName(s: { displayName: string; paymentStatus?: string; addedByHost?: boolean }): string {
  return rosterDisplayName({ ...s, displayName: s.addedByHost ? `${s.displayName}（代）` : s.displayName });
}

export function buildRosterText(input: RosterTextInput): string {
  const lines: string[] = [input.title.trim()];
  const where = [input.dateLine.trim(), input.venueLine?.trim()].filter((s): s is string => !!s).join(' · ');
  if (where) lines.push(where);
  if (input.addressLine?.trim()) lines.push(input.addressLine.trim());
  if (input.feeLine?.trim()) lines.push(input.feeLine.trim());
  lines.push('');
  if (input.confirmed.length === 0) {
    lines.push('1.');
  } else {
    input.confirmed.forEach((name, i) => lines.push(`${i + 1}. ${name}`));
  }
  if (input.waitlist.length > 0) {
    lines.push('', input.waitlistHeader ?? '候补 / Waitlist:');
    input.waitlist.forEach((name, i) => lines.push(`${i + 1}. ${name}`));
  }
  // The tail is the recruiting part: how many spots are open, then where to sign up.
  if (input.summaryLine || input.footer) lines.push('');
  if (input.summaryLine) lines.push(input.summaryLine);
  if (input.footer) lines.push(input.footer);
  return lines.join('\n');
}
