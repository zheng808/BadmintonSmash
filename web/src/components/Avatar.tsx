/** Initials on one of eight muted hues chosen from the user id, so two players called Alex look different. */
const HUES = ['#C7E9D1', '#CFE3F7', '#F7E1C7', '#E9D5F5', '#F5D5D5', '#D5EDF0', '#EDE6C7', '#DDE3EA'];

function hue(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return HUES[h % HUES.length] ?? HUES[0]!;
}

function initials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '?';
  const first = Array.from(trimmed)[0] ?? '?';
  return /[A-Za-z]/.test(first) ? first.toUpperCase() : first;
}

export function Avatar({ id, name, size }: { id: string; name: string; size?: 'lg' }) {
  return (
    <span className={`avatar ${size ?? ''}`} style={{ background: hue(id) }} aria-hidden>
      {initials(name)}
    </span>
  );
}
