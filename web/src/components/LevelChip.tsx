import type { SkillLevel } from '@badmintonsmash/shared';

import { Chip } from '@/components/ui';
import { useT } from '@/i18n';

const TONE: Record<SkillLevel, 'ok' | 'primary' | 'warn'> = { beginner: 'ok', intermediate: 'primary', advanced: 'warn' };

/** Small badge for a player's or a session's skill level; renders nothing when unset. */
export function LevelChip({ level }: { level?: SkillLevel | undefined }) {
  const t = useT();
  if (!level) return null;
  return <Chip tone={TONE[level]}>{t.level[level]}</Chip>;
}
