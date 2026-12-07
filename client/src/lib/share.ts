import { Platform, Share } from 'react-native';

export type ShareOutcome = 'shared' | 'copied' | 'failed';

export async function shareLink(url: string, title: string): Promise<ShareOutcome> {
  if (Platform.OS === 'web') {
    const nav = (globalThis as { navigator?: Navigator }).navigator;
    if (nav?.share) {
      try {
        await nav.share({ title, url });
        return 'shared';
      } catch {
        // user dismissed or unsupported payload; fall through to clipboard
      }
    }
    if (nav?.clipboard) {
      await nav.clipboard.writeText(url);
      return 'copied';
    }
    return 'failed';
  }
  await Share.share(Platform.OS === 'ios' ? { url, message: title } : { message: `${title}\n${url}` });
  return 'shared';
}

/** Plain text (e.g. the 接龙 roster): clipboard on web, the share sheet on native. */
export async function shareText(text: string): Promise<ShareOutcome> {
  if (Platform.OS === 'web') {
    const nav = (globalThis as { navigator?: Navigator }).navigator;
    if (nav?.clipboard) {
      await nav.clipboard.writeText(text);
      return 'copied';
    }
    return 'failed';
  }
  await Share.share({ message: text });
  return 'shared';
}

/** Copy a short value: clipboard on web, the share sheet on native (no clipboard module without a dependency). */
export async function copyText(text: string): Promise<ShareOutcome> {
  return shareText(text);
}
