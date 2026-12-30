import { useEffect, useRef } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  type PressableInstance,
} from 'react-native';

import { Colors, Radius } from '@/constants/theme';
import { requestTvFocus } from '@/lib/tv-focus';

type TvButtonVariant = 'primary' | 'secondary' | 'ghost';

type TvButtonProps = {
  label: string;
  onPress: () => void;
  variant?: TvButtonVariant;
  /** Requests TV focus on mount (used for the primary action of a screen state). */
  preferredFocus?: boolean;
  testID?: string;
};

/**
 * Pill button with a clear focus ring for D-pad / remote navigation.
 * On Android TV, OK triggers `onPress` natively; no extra TV key handling needed.
 */
export function TvButton({
  label,
  onPress,
  variant = 'secondary',
  preferredFocus = false,
  testID,
}: TvButtonProps) {
  const isTV = Platform.isTV;
  const tvProps = isTV ? { hasTVPreferredFocus: preferredFocus } : undefined;
  const buttonRef = useRef<PressableInstance | null>(null);

  // `hasTVPreferredFocus` only fires when the prop changes while attached, so
  // also request focus imperatively once the button has mounted.
  useEffect(() => {
    if (!isTV || !preferredFocus) {
      return undefined;
    }
    const frame = requestAnimationFrame(() => {
      requestTvFocus(buttonRef.current);
    });
    return () => cancelAnimationFrame(frame);
  }, [isTV, preferredFocus]);

  return (
    <Pressable
      {...tvProps}
      ref={buttonRef}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed, focused }) => [
        styles.base,
        isTV && styles.baseTv,
        variant === 'primary' && styles.primary,
        variant === 'ghost' && styles.ghost,
        focused && styles.focused,
        pressed && styles.pressed,
      ]}>
      {({ focused }) => (
        <Text
          style={[
            styles.label,
            isTV && styles.labelTv,
            variant === 'primary' && styles.labelPrimary,
            variant === 'ghost' && styles.labelGhost,
            focused && variant === 'ghost' && styles.labelFocused,
          ]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 44,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: Radius.pill,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  baseTv: {
    minHeight: 48,
    paddingHorizontal: 24,
    paddingVertical: 11,
  },
  primary: {
    backgroundColor: Colors.focus,
    borderColor: Colors.focus,
  },
  ghost: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  focused: {
    borderColor: Colors.white,
    transform: [{ scale: 1.05 }],
    elevation: 6,
    zIndex: 2,
    shadowColor: '#000000',
    shadowOpacity: 0.45,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  pressed: {
    opacity: 0.82,
  },
  label: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  labelTv: {
    fontSize: 17,
  },
  labelPrimary: {
    color: Colors.white,
  },
  labelGhost: {
    color: Colors.textSecondary,
  },
  labelFocused: {
    color: Colors.white,
  },
});
