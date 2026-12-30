import { Image } from 'expo-image';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Channel } from '@/constants/channels';
import { Colors, Radius } from '@/constants/theme';

import { DeveloperCredit } from './developer-credit';
import { TvButton } from './tv-button';

export type StatusBadgeTone = 'live' | 'warning' | 'neutral';

export type StatusAction = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  preferredFocus?: boolean;
  testID?: string;
};

type StatusPanelProps = {
  channel?: Channel;
  badge?: { label: string; tone: StatusBadgeTone };
  title: string;
  message?: string;
  loading?: boolean;
  loadingLabel?: string;
  actions?: StatusAction[];
  footnote?: string;
};

/**
 * Full-screen panel used while tuning, when a channel is offline, or when
 * playback fails. It replaces the video area entirely — nothing is ever drawn
 * on top of an active player.
 */
export function StatusPanel({
  channel,
  badge,
  title,
  message,
  loading = false,
  loadingLabel,
  actions = [],
  footnote,
}: StatusPanelProps) {
  const isTV = Platform.isTV;
  const insets = useSafeAreaInsets();
  const insetRight = 20 + insets.right;
  const { width } = useWindowDimensions();
  const avatarSize = isTV ? (width >= 1200 ? 116 : 86) : 80;
  const ringSize = avatarSize + 14;

  return (
    <View
      style={[
        styles.root,
        { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 10) },
      ]}>
      <View pointerEvents="none" style={[styles.glow, styles.glowTop]} />
      <View pointerEvents="none" style={[styles.glow, styles.glowBottom]} />

      <View style={styles.centerArea}>
        <View style={[styles.content, { maxWidth: isTV ? 820 : 520 }]}>
          {channel ? (
            <View style={styles.channelBlock}>
              <View
                style={[
                  styles.avatarRing,
                  {
                    width: ringSize,
                    height: ringSize,
                    borderRadius: Math.round(ringSize * 0.3),
                    backgroundColor: `${channel.accent}2E`,
                  },
                ]}>
                <Image
                  source={channel.avatar}
                  style={{
                    width: avatarSize,
                    height: avatarSize,
                    borderRadius: Math.round(avatarSize * 0.25),
                  }}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={120}
                />
              </View>
              <Text style={[styles.channelName, isTV && styles.channelNameTv]} numberOfLines={1}>
                {channel.name}
              </Text>
            </View>
          ) : null}

          {badge ? (
            <View
              style={[
                styles.badge,
                badge.tone === 'live' && styles.badgeLive,
                badge.tone === 'warning' && styles.badgeWarning,
              ]}>
              {badge.tone === 'live' ? <View style={styles.badgeDot} /> : null}
              <Text
                style={[
                  styles.badgeText,
                  badge.tone === 'live' && styles.badgeTextLive,
                  badge.tone === 'warning' && styles.badgeTextWarning,
                ]}>
                {badge.label}
              </Text>
            </View>
          ) : null}

          <Text style={[styles.title, isTV && styles.titleTv]}>{title}</Text>

          {message ? (
            <Text style={[styles.message, isTV && styles.messageTv]}>{message}</Text>
          ) : null}

          {loading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size={isTV ? 'large' : 'small'} color={Colors.focus} />
              {loadingLabel ? <Text style={styles.loadingText}>{loadingLabel}</Text> : null}
            </View>
          ) : null}

          {actions.length > 0 ? (
            <View style={styles.actions}>
              {actions.map((action, index) => (
                <TvButton
                  key={action.label}
                  label={action.label}
                  onPress={action.onPress}
                  variant={action.variant ?? 'secondary'}
                  preferredFocus={action.preferredFocus ?? (isTV && index === 0)}
                  testID={action.testID}
                />
              ))}
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.footerArea}>
        {footnote ? (
          <Text style={[styles.footnote, isTV && styles.footnoteTv]} numberOfLines={2}>
            {footnote}
          </Text>
        ) : null}
        <DeveloperCredit
          style={[styles.credit, isTV && styles.creditTv, { right: insetRight }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
    overflow: 'hidden',
  },
  glow: {
    position: 'absolute',
    borderRadius: 999,
  },
  glowTop: {
    width: 520,
    height: 520,
    top: -280,
    right: -180,
    backgroundColor: 'rgba(255, 75, 62, 0.09)',
  },
  glowBottom: {
    width: 620,
    height: 620,
    bottom: -380,
    left: -240,
    backgroundColor: 'rgba(56, 132, 255, 0.08)',
  },
  centerArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  content: {
    width: '100%',
    alignItems: 'center',
  },
  channelBlock: {
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  avatarRing: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  channelName: {
    color: Colors.text,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: 0.3,
    textAlign: 'center',
  },
  channelNameTv: {
    fontSize: 30,
    lineHeight: 36,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 12,
  },
  badgeLive: {
    backgroundColor: Colors.liveSoft,
  },
  badgeWarning: {
    backgroundColor: 'rgba(255, 176, 32, 0.16)',
  },
  badgeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.live,
  },
  badgeText: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  badgeTextLive: {
    color: '#FF8A80',
  },
  badgeTextWarning: {
    color: '#FFC46B',
  },
  title: {
    color: Colors.text,
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  titleTv: {
    fontSize: 26,
    lineHeight: 32,
  },
  message: {
    color: Colors.textSecondary,
    fontSize: 14.5,
    lineHeight: 21,
    textAlign: 'center',
    maxWidth: 460,
  },
  messageTv: {
    fontSize: 16,
    lineHeight: 23,
    maxWidth: 640,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 18,
  },
  loadingText: {
    color: Colors.textSecondary,
    fontSize: 13.5,
    letterSpacing: 0.2,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginTop: 24,
  },
  footerArea: {
    minHeight: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footnote: {
    color: Colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  footnoteTv: {
    fontSize: 12.5,
  },
  credit: {
    position: 'absolute',
    bottom: 2,
    fontSize: 10.5,
  },
  creditTv: {
    fontSize: 11.5,
    lineHeight: 16,
  },
});
