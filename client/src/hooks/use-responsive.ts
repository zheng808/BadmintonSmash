import { Platform, useWindowDimensions } from 'react-native';

import { gutterFor, WideBreakpoint } from '@/constants/theme';

export function useResponsive() {
  const { width } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const isWide = isWeb && width >= WideBreakpoint;
  return { width, isWide, isWeb, gutter: gutterFor(width) };
}
