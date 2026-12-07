import type { SkillLevel } from '@badmintonsmash/shared';

import { Pill } from '@/components/Pill';
import { useT } from '@/i18n';

/** Badge for a player's or session's skill level (accentSoft). Renders nothing when unset. */
export function LevelChip({ level, small }: { level: SkillLevel | undefined; small?: boolean }) {
  const t = useT();
  if (!level) return null;
  return <Pill label={t.level[level]} variant="level" small={small} />;
}

export const LEVEL_OPTIONS = ['beginner', 'intermediate', 'advanced'] as const;
