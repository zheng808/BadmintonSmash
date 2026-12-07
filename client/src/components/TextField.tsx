import { useState } from 'react';
import { Platform, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { AppText } from '@/components/AppText';
import { FontFamily, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export interface TextFieldProps extends TextInputProps {
  label?: string;
  error?: string;
  helper?: string;
  optional?: string;
}

/** 48 pt input, label above, caption helper/error below, 2 px primary focus ring on web. */
export function TextField({ label, error, helper, optional, style, multiline, onFocus, onBlur, ...rest }: TextFieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const web = Platform.OS === 'web';
  return (
    <View style={styles.wrap}>
      {label ? (
        <AppText variant="label" color="text">
          {label}
          {optional ? <AppText variant="caption"> · {optional}</AppText> : null}
        </AppText>
      ) : null}
      <TextInput
        placeholderTextColor={theme.textTertiary}
        multiline={multiline}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          { fontFamily: FontFamily },
          multiline && styles.multiline,
          { backgroundColor: theme.surfaceAlt, borderColor: error ? theme.danger : focused ? theme.primary : theme.border, color: theme.text },
          web && focused && { outlineStyle: 'solid', outlineWidth: 2, outlineColor: theme.primary, outlineOffset: 1 },
          style,
        ]}
        {...rest}
      />
      {error ? (
        <AppText variant="caption" color="danger">
          {error}
        </AppText>
      ) : helper ? (
        <AppText variant="caption">{helper}</AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.x1 + 2 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: Spacing.x3, paddingVertical: Spacing.x2 + 2, fontSize: 16, lineHeight: 22 },
  multiline: { minHeight: 104, textAlignVertical: 'top' },
});
