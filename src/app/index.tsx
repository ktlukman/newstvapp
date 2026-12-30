import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type PressableInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DeveloperCredit } from '@/components/developer-credit';
import { CHANNELS, getChannelInitials, type Channel } from '@/constants/channels';
import { Colors, Radius } from '@/constants/theme';
import { getLastWatchedChannelId, setLastWatchedChannelId } from '@/lib/last-watched';
import { requestTvFocus } from '@/lib/tv-focus';

const TV_COLUMNS = 5;
const GRID_MAX_WIDTH = 1480;
const TV_HEADER_HEIGHT = 48;
const TV_HEADER_MARGIN = 10;
const TV_FOOTER_HEIGHT = 20;
const TV_FOOTER_MARGIN = 8;
const TV_TOP_PADDING = 14;
const TV_BOTTOM_PADDING = 8;
const TV_REMOTE_HINTS = 'D-pad  Move   ·   OK  Open channel';
// Focus requests can fire before the splash screen / navigation transition
// finishes, so retry briefly until a tile actually receives focus.
const TV_FOCUS_RETRY_DELAYS_MS = [80, 200, 450, 800, 1300] as const;

function resolveFocusTargetId(preferredId: string | null): string | null {
  if (preferredId !== null && CHANNELS.some((channel) => channel.id === preferredId)) {
    return preferredId;
  }
  // On first load there is no remembered channel yet: focus the first tile
  // so the viewer can press OK immediately instead of pressing Down first.
  return CHANNELS[0]?.id ?? null;
}

export default function HomeScreen() {
  const isTV = Platform.isTV;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const router = useRouter();

  const [preferredFocusId, setPreferredFocusId] = useState<string | null>(() =>
    isTV ? resolveFocusTargetId(getLastWatchedChannelId()) : null
  );
  const lastFocusedIdRef = useRef<string | null>(null);
  const tileRefs = useRef(new Map<string, PressableInstance>());
  const cancelFocusRetriesRef = useRef<(() => void) | null>(null);

  // Restore TV focus to the last watched channel tile whenever the grid
  // screen regains focus (initial launch and after coming back from a player).
  useFocusEffect(
    useCallback(() => {
      if (!isTV) {
        return undefined;
      }
      const targetId = resolveFocusTargetId(
        getLastWatchedChannelId() ?? lastFocusedIdRef.current
      );
      setPreferredFocusId(targetId);

      // Imperative requests defer until the view is attached to the window
      // and retry past the splash screen / navigation transition.
      let frame: number | undefined;
      const timers: ReturnType<typeof setTimeout>[] = [];
      const cancelRetries = () => {
        if (frame !== undefined) {
          cancelAnimationFrame(frame);
          frame = undefined;
        }
        for (const timer of timers) {
          clearTimeout(timer);
        }
        timers.length = 0;
        if (cancelFocusRetriesRef.current === cancelRetries) {
          cancelFocusRetriesRef.current = null;
        }
      };
      cancelFocusRetriesRef.current?.();
      cancelFocusRetriesRef.current = cancelRetries;

      if (targetId) {
        const attemptFocus = () => {
          if (cancelFocusRetriesRef.current !== cancelRetries) {
            return;
          }
          requestTvFocus(tileRefs.current.get(targetId));
        };
        frame = requestAnimationFrame(attemptFocus);
        for (const delay of TV_FOCUS_RETRY_DELAYS_MS) {
          timers.push(setTimeout(attemptFocus, delay));
        }
      }

      return () => {
        cancelRetries();
        setPreferredFocusId(null);
      };
    }, [isTV])
  );

  const handleFocus = useCallback((channelId: string) => {
    lastFocusedIdRef.current = channelId;
    // A tile now owns focus (either our target or one the viewer navigated
    // to), so stop any pending retries instead of pulling focus back.
    cancelFocusRetriesRef.current?.();
  }, []);

  const openChannel = useCallback(
    (channel: Channel) => {
      setLastWatchedChannelId(channel.id);
      router.push({ pathname: '/player/[id]', params: { id: channel.id } });
    },
    [router]
  );

  // ---- Responsive grid sizing -------------------------------------------
  const columns = isTV ? TV_COLUMNS : width >= 960 ? 5 : width >= 640 ? 4 : 3;
  const rows = Math.max(1, Math.ceil(CHANNELS.length / columns));
  const gap = isTV ? 10 : 12;
  const sidePadding = isTV ? 36 : 16;
  const contentWidth = Math.min(width, GRID_MAX_WIDTH);
  const tileWidth = Math.max(72, Math.floor((contentWidth - sidePadding * 2 - gap * (columns - 1)) / columns));

  const topPadding = insets.top + (isTV ? TV_TOP_PADDING : 10);
  const bottomPadding = insets.bottom + (isTV ? TV_BOTTOM_PADDING : 24);

  const tvGridHeight =
    height -
    topPadding -
    bottomPadding -
    (TV_HEADER_HEIGHT + TV_HEADER_MARGIN + TV_FOOTER_HEIGHT + TV_FOOTER_MARGIN);
  const tvTileHeight = Math.max(76, Math.floor((tvGridHeight - gap * (rows - 1)) / rows));

  const fontSize = isTV ? (height >= 700 ? 16 : 13) : 13;
  const nameLineHeight = Math.round(fontSize * 1.24);
  const nameAreaHeight = nameLineHeight * 2;
  const logoSize = isTV
    ? Math.max(28, Math.min(tvTileHeight - nameAreaHeight - 22, tileWidth - 24))
    : Math.min(Math.round(tileWidth * 0.62), 112);
  const tileHeight = isTV ? tvTileHeight : logoSize + nameAreaHeight + 30;
  const logoRadius = Math.max(10, Math.round(logoSize * 0.27));

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: topPadding,
            paddingBottom: bottomPadding,
          },
        ]}
        contentInsetAdjustmentBehavior="never"
        focusable={false}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}>
        <View style={[styles.inner, { maxWidth: GRID_MAX_WIDTH, paddingHorizontal: sidePadding }]}>
          <View
            style={[
              styles.header,
              isTV
                ? { height: TV_HEADER_HEIGHT, marginBottom: TV_HEADER_MARGIN }
                : styles.headerPhone,
            ]}>
            <View style={styles.brand}>
              <View style={styles.brandRow}>
                <View style={styles.titleDot} />
                <Text
                  style={[styles.title, isTV ? styles.titleTv : styles.titlePhone]}
                  accessibilityRole="header">
                  NEWS TV
                </Text>
              </View>
              <Text style={styles.subtitle}>Live news channels · Pick a channel to watch</Text>
            </View>
            <View style={styles.countPill}>
              <Text style={styles.countText}>{CHANNELS.length} CHANNELS</Text>
            </View>
          </View>

          <View style={[styles.grid, { columnGap: gap, rowGap: gap }]}>
            {CHANNELS.map((channel) => {
              const tvFocusProps = isTV
                ? { hasTVPreferredFocus: preferredFocusId === channel.id }
                : undefined;

              return (
                <Pressable
                  key={channel.id}
                  {...tvFocusProps}
                  ref={(instance) => {
                    if (instance) {
                      tileRefs.current.set(channel.id, instance);
                    } else {
                      tileRefs.current.delete(channel.id);
                    }
                  }}
                  onPress={() => openChannel(channel)}
                  onFocus={() => handleFocus(channel.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${channel.name} live stream`}
                  accessibilityHint="Opens the live stream"
                  testID={`channel-tile-${channel.id}`}
                  style={({ pressed, focused }) => [
                    styles.tile,
                    { width: tileWidth, height: tileHeight },
                    focused && styles.tileFocused,
                    pressed && !focused && styles.tilePressed,
                  ]}>
                  {({ focused }) => (
                    <>
                      <View
                        style={[
                          styles.logoWrap,
                          {
                            width: logoSize,
                            height: logoSize,
                            borderRadius: logoRadius,
                            backgroundColor: `${channel.accent}33`,
                          },
                        ]}>
                        <Text
                          style={[styles.logoInitials, { fontSize: Math.round(logoSize * 0.34) }]}
                          allowFontScaling={false}>
                          {getChannelInitials(channel.name)}
                        </Text>
                        <Image
                          source={channel.avatar}
                          style={[styles.logoImage, { borderRadius: logoRadius }]}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          transition={120}
                          accessibilityElementsHidden
                          importantForAccessibility="no"
                        />
                      </View>
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.channelName,
                          {
                            fontSize,
                            lineHeight: nameLineHeight,
                          },
                          focused && styles.channelNameFocused,
                        ]}>
                        {channel.name}
                      </Text>
                    </>
                  )}
                </Pressable>
              );
            })}
          </View>

          {isTV ? (
            <View style={styles.footer}>
              <Text style={styles.footerText} numberOfLines={1}>
                {TV_REMOTE_HINTS}
              </Text>
              <DeveloperCredit style={styles.footerCredit} />
            </View>
          ) : (
            <View style={styles.footerPhone}>
              <DeveloperCredit />
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerPhone: {
    marginBottom: 14,
  },
  brand: {
    flexShrink: 1,
    justifyContent: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  titleDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.live,
  },
  title: {
    color: Colors.text,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  titleTv: {
    fontSize: 24,
    lineHeight: 28,
  },
  titlePhone: {
    fontSize: 22,
    lineHeight: 26,
  },
  subtitle: {
    color: Colors.textSecondary,
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 1,
  },
  countPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    marginLeft: 12,
  },
  countText: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
  },
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 8,
    borderRadius: Radius.lg,
    backgroundColor: Colors.card,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  tileFocused: {
    backgroundColor: Colors.cardFocused,
    borderColor: Colors.focus,
    transform: [{ scale: 1.045 }],
    elevation: 8,
    zIndex: 5,
    shadowColor: Colors.focus,
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  tilePressed: {
    backgroundColor: Colors.cardHover,
    borderColor: Colors.borderStrong,
  },
  logoWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoInitials: {
    color: Colors.text,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  logoImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  channelName: {
    marginTop: 6,
    color: Colors.textSecondary,
    fontWeight: '600',
    textAlign: 'center',
    includeFontPadding: false,
  },
  channelNameFocused: {
    color: Colors.text,
  },
  footer: {
    height: TV_FOOTER_HEIGHT,
    marginTop: TV_FOOTER_MARGIN,
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerText: {
    color: Colors.textMuted,
    fontSize: 12,
    letterSpacing: 0.2,
  },
  footerCredit: {
    position: 'absolute',
    right: 0,
    top: 2,
    fontSize: 12,
    lineHeight: 16,
  },
  footerPhone: {
    marginTop: 18,
    alignItems: 'flex-end',
  },
});
