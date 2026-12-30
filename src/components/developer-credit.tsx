import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { Colors } from '@/constants/theme';

export const DEVELOPER_CREDIT = 'Developed by LUQMAN K T, mob: +919036021500';

type DeveloperCreditProps = {
  style?: StyleProp<TextStyle>;
};

/** Small bottom-right attribution shown across the app. */
export function DeveloperCredit({ style }: DeveloperCreditProps) {
  return (
    <Text style={[styles.text, style]} numberOfLines={1} allowFontScaling={false}>
      {DEVELOPER_CREDIT}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: {
    color: Colors.textMuted,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.2,
    textAlign: 'right',
  },
});
