import { Image } from 'expo-image';
import { useKeepAwake } from 'expo-keep-awake';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DeveloperCredit } from '@/components/developer-credit';
import { StatusPanel, type StatusAction } from '@/components/status-panel';
import YoutubePlayer, { type YoutubePlayerHandle } from '@/components/youtube-player';
import {
  CHANNELS,
  getAdjacentChannel,
  getChannelById,
  type Channel,
} from '@/constants/channels';
import { Colors, Radius } from '@/constants/theme';
import { useTvRemote } from '@/hooks/use-tv-remote';
import { setLastWatchedChannelId } from '@/lib/last-watched';
import { resolveAlternateLiveStreams, resolveLiveStream } from '@/lib/resolve-live';
import {
  buildLivePageUrl,
  getPlayerErrorMessage,
  LiveStreamError,
  type LiveStream,
} from '@/lib/youtube';

const PLAYER_READY_TIMEOUT_MS = 20_000;
const INFO_VISIBLE_MS = 7_000;

const TV_LOADING_FOOTNOTE = '◀ ▶  or  CH +/−  Switch channel   ·   BACK  Channel grid';
const TV_ACTION_FOOTNOTE =
  '◀ ▶  Move   ·   OK  Select   ·   CH +/−  Switch channel   ·   BACK  Channel grid';

type ResolveState =
  | { status: 'resolving'; channelId: string }
  | { status: 'offline'; channelId: string; channel: Channel }
  | { status: 'error'; channelId: string; channel: Channel; message: string }
  | { status: 'playing'; channelId: string; channel: Channel; stream: LiveStream };

type PlayerIssue =
  | { kind: 'ended' }
  | { kind: 'timeout' }
  | { kind: 'fatal'; message: string }
  | { kind: 'player-error'; code: number };

type PlayerStageProps = {
  channel: Channel;
  stream: LiveStream;
  onNextChannel: () => void;
  onPrevChannel: () => void;
  onBack: () => void;
  onRecheckStream: () => void;
};

export default function PlayerScreen() {
  useKeepAwake();

  const router = useRouter();
  const params = useLocalSearchParams();
  const rawId =
    typeof params.id === 'string' ? params.id : Array.isArray(params.id) ? params.id[0] : undefined;
  const channel = getChannelById(rawId);

  const [resolveState, setResolveState] = useState<ResolveState | null>(null);
  const [attempt, setAttempt] = useState(0);

  // Remember the channel currently tuned so the home grid can restore TV
  // focus to it after the viewer leaves the player.
  useEffect(() => {
    if (channel) {
      setLastWatchedChannelId(channel.id);
    }
  }, [channel]);

  // Resolve the channel's current live stream. Runs again when the route id
  // changes (channel zapping) or the user retries.
  useEffect(() => {
    if (!channel) {
      return undefined;
    }

    const controller = new AbortController();

    resolveLiveStream(channel.channelId, controller.signal)
      .then((stream) => {
        if (controller.signal.aborted) {
          return;
        }
        if (stream) {
          setResolveState({
            status: 'playing',
            channelId: channel.id,
            channel,
            stream,
          });
        } else {
          setResolveState({ status: 'offline', channelId: channel.id, channel });
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setResolveState({
          status: 'error',
          channelId: channel.id,
          channel,
          message:
            error instanceof LiveStreamError
              ? error.message
              : 'Could not check this channel right now. Please try again.',
        });
      });

    return () => {
      controller.abort();
    };
  }, [attempt, channel]);

  // State that belongs to the channel currently shown in the route. While a
  // new channel resolves (or the id is unknown) we show the loading state
  // instead of flashing the previous channel's stream.
  const current: ResolveState | null = !channel
    ? null
    : resolveState && resolveState.channelId === channel.id
      ? resolveState
      : { status: 'resolving', channelId: channel.id };

  const goBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }, [router]);

  const switchToChannel = useCallback(
    (target: Channel | undefined) => {
      if (!target) {
        return;
      }
      router.setParams({ id: target.id });
    },
    [router]
  );

  const goNext = useCallback(() => {
    if (!channel) {
      return;
    }
    switchToChannel(getAdjacentChannel(channel.id, 1));
  }, [channel, switchToChannel]);

  const goPrev = useCallback(() => {
    if (!channel) {
      return;
    }
    switchToChannel(getAdjacentChannel(channel.id, -1));
  }, [channel, switchToChannel]);

  const retryResolve = useCallback(() => {
    if (!channel) {
      return;
    }
    setResolveState({ status: 'resolving', channelId: channel.id });
    setAttempt((value) => value + 1);
  }, [channel]);

  const isPlaying = current?.status === 'playing';
  // Only the loading panel has no focusable actions, so Left/Right can zap
  // channels there. On status panels with buttons Left/Right must stay with
  // the TV focus engine so viewers can move between actions.
  const canZapWithArrows = Boolean(channel) && (!current || current.status === 'resolving');

  // While no active player is mounted (loading, offline, error, unknown
  // channel) the remote's channel keys and Stop still work from here.
  const handleBrowseRemote = useCallback(
    (eventType: string) => {
      switch (eventType) {
        case 'channelUp':
        case 'fastForward':
        case 'next':
          goNext();
          break;
        case 'channelDown':
        case 'rewind':
        case 'previous':
          goPrev();
          break;
        case 'right':
          if (canZapWithArrows) {
            goNext();
          }
          break;
        case 'left':
          if (canZapWithArrows) {
            goPrev();
          }
          break;
        case 'stop':
          goBack();
          break;
        default:
          break;
      }
    },
    [canZapWithArrows, goBack, goNext, goPrev]
  );

  useTvRemote(!isPlaying, handleBrowseRemote);

  if (!channel) {
    return (
      <>
        <StatusBar hidden />
        <StatusPanel
          badge={{ label: 'NOT FOUND', tone: 'neutral' }}
          title="Channel not found"
          message="That channel isn't part of the News TV lineup."
          actions={[
            {
              label: 'Back to channels',
              onPress: goBack,
              variant: 'primary',
              testID: 'channel-not-found-back',
            },
          ]}
          footnote={Platform.isTV ? '◀ ▶  Move   ·   OK  Select   ·   BACK  Channel grid' : undefined}
        />
      </>
    );
  }

  if (current?.status === 'playing') {
    return (
      <>
        <StatusBar hidden />
        <PlayerStage
          key={`${channel.id}:${current.stream.videoId}`}
          channel={channel}
          stream={current.stream}
          onNextChannel={goNext}
          onPrevChannel={goPrev}
          onBack={goBack}
          onRecheckStream={retryResolve}
        />
      </>
    );
  }

  const footnote = Platform.isTV ? TV_ACTION_FOOTNOTE : undefined;

  if (!current || current.status === 'resolving') {
    return (
      <>
        <StatusBar hidden />
        <StatusPanel
          channel={channel}
          title="Tuning live stream"
          loading
          loadingLabel={`Looking for ${channel.name} on YouTube`}
          footnote={Platform.isTV ? TV_LOADING_FOOTNOTE : undefined}
        />
      </>
    );
  }

  if (current.status === 'offline') {
    return (
      <>
        <StatusBar hidden />
        <StatusPanel
          channel={channel}
          badge={{ label: 'OFFLINE', tone: 'neutral' }}
          title="Not live right now"
          message={`${channel.name} isn't streaming live on YouTube at the moment. Try again in a little while, or watch another channel.`}
          actions={[
            {
              label: 'Next channel',
              onPress: goNext,
              variant: 'primary',
              testID: 'offline-next',
            },
            { label: 'Try again', onPress: retryResolve, testID: 'offline-retry' },
            { label: 'All channels', onPress: goBack, variant: 'ghost', testID: 'offline-back' },
          ]}
          footnote={footnote}
        />
      </>
    );
  }

  return (
    <>
      <StatusBar hidden />
      <StatusPanel
        channel={channel}
        badge={{ label: 'CONNECTION', tone: 'warning' }}
        title="Couldn't load this channel"
        message={current.message}
        actions={[
          { label: 'Try again', onPress: retryResolve, variant: 'primary', testID: 'error-retry' },
          { label: 'Next channel', onPress: goNext, testID: 'error-next' },
          { label: 'All channels', onPress: goBack, variant: 'ghost', testID: 'error-back' },
        ]}
        footnote={footnote}
      />
    </>
  );
}

/**
 * Owns the WebView player for one resolved live stream. Everything player
 * related (boot timeout, play/pause state, stream info bar, error recovery)
 * lives here; the component is remounted per channel/stream via `key`.
 */
function PlayerStage({
  channel,
  stream,
  onNextChannel,
  onPrevChannel,
  onBack,
  onRecheckStream,
}: PlayerStageProps) {
  const isTV = Platform.isTV;
  const insets = useSafeAreaInsets();
  const position = CHANNELS.findIndex((item) => item.id === channel.id) + 1;

  const [ready, setReady] = useState(false);
  const [issue, setIssue] = useState<PlayerIssue | null>(null);
  const [paused, setPaused] = useState(false);
  const [infoVisible, setInfoVisible] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [activeVideoId, setActiveVideoId] = useState(stream.videoId);
  const [switchingStream, setSwitchingStream] = useState(false);

  const playerRef = useRef<YoutubePlayerHandle>(null);
  const readyRef = useRef(false);
  const issueRef = useRef<PlayerIssue | null>(null);
  const pausedRef = useRef(false);
  const triedVideoIdsRef = useRef<Set<string>>(new Set([stream.videoId]));
  const alternateQueueRef = useRef<LiveStream[] | null>(null);
  const errorHandlingVideoIdRef = useRef<string | null>(null);
  const alternateAbortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      alternateAbortRef.current?.abort();
    };
  }, []);

  const fail = useCallback((nextIssue: PlayerIssue) => {
    if (issueRef.current) {
      return;
    }
    issueRef.current = nextIssue;
    setIssue(nextIssue);
    setInfoVisible(false);
  }, []);

  const handlePlayerReady = useCallback(() => {
    readyRef.current = true;
    setReady(true);
  }, []);

  const handlePlayerState = useCallback(
    (state: number) => {
      if (state === 0) {
        // Live broadcast ended.
        fail({ kind: 'ended' });
        return;
      }
      if (state === 2) {
        pausedRef.current = true;
        setPaused(true);
      } else if (state === 1 || state === 3) {
        pausedRef.current = false;
        setPaused(false);
      }
    },
    [fail]
  );

  const handlePlayerError = useCallback(
    (code: number) => {
      const canUseAlternate = code === 100 || code === 101 || code === 150;
      if (!canUseAlternate) {
        fail({ kind: 'player-error', code });
        return;
      }
      if (errorHandlingVideoIdRef.current === activeVideoId) {
        return;
      }
      errorHandlingVideoIdRef.current = activeVideoId;
      setSwitchingStream(true);

      const tryAlternates = async () => {
        let queue = alternateQueueRef.current;
        if (queue === null) {
          const controller = new AbortController();
          alternateAbortRef.current = controller;
          try {
            queue = await resolveAlternateLiveStreams(
              channel.channelId,
              new Set(triedVideoIdsRef.current),
              controller.signal
            );
          } catch {
            queue = [];
          } finally {
            if (alternateAbortRef.current === controller) {
              alternateAbortRef.current = null;
            }
          }
          alternateQueueRef.current = queue;
        }

        if (!mountedRef.current) {
          return;
        }

        const next = queue.find((candidate) => !triedVideoIdsRef.current.has(candidate.videoId));
        if (!next) {
          errorHandlingVideoIdRef.current = null;
          setSwitchingStream(false);
          fail({ kind: 'player-error', code });
          return;
        }

        triedVideoIdsRef.current.add(next.videoId);
        alternateQueueRef.current = queue.filter(
          (candidate) => candidate.videoId !== next.videoId
        );
        errorHandlingVideoIdRef.current = null;
        readyRef.current = false;
        pausedRef.current = false;
        setReady(false);
        setPaused(false);
        setInfoVisible(false);
        setActiveVideoId(next.videoId);
        setSwitchingStream(false);
      };

      void tryAlternates();
    },
    [activeVideoId, channel.channelId, fail]
  );

  const openOnYouTube = useCallback(() => {
    void Linking.openURL(buildLivePageUrl(channel.channelId)).catch(() => {});
  }, [channel.channelId]);

  const handleFatalError = useCallback(
    (message: string) => {
      fail({ kind: 'fatal', message });
    },
    [fail]
  );

  // If YouTube's IFrame API does not become ready in time, stop waiting and
  // show a recoverable error instead of leaving an endless spinner.
  useEffect(() => {
    if (ready || issue || switchingStream) {
      return undefined;
    }
    const timer = setTimeout(() => {
      fail({ kind: 'timeout' });
    }, PLAYER_READY_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [fail, issue, ready, switchingStream]);

  // The stream info bar shrinks the player instead of covering it. It hides
  // itself automatically after a few seconds.
  useEffect(() => {
    if (!infoVisible) {
      return undefined;
    }
    const timer = setTimeout(() => setInfoVisible(false), INFO_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [infoVisible]);

  const play = useCallback(() => {
    if (issueRef.current) {
      return;
    }
    playerRef.current?.play();
    pausedRef.current = false;
    setPaused(false);
  }, []);

  const pause = useCallback(() => {
    if (issueRef.current) {
      return;
    }
    playerRef.current?.pause();
    pausedRef.current = true;
    setPaused(true);
  }, []);

  const togglePlayback = useCallback(() => {
    if (issueRef.current || !readyRef.current) {
      return;
    }
    if (pausedRef.current) {
      play();
    } else {
      pause();
    }
  }, [pause, play]);

  const retryPlayback = useCallback(() => {
    issueRef.current = null;
    readyRef.current = false;
    pausedRef.current = false;
    errorHandlingVideoIdRef.current = null;
    alternateQueueRef.current = null;
    setIssue(null);
    setReady(false);
    setPaused(false);
    setInfoVisible(false);
    setSwitchingStream(false);
    setRetryNonce((value) => value + 1);
  }, []);

  const toggleInfo = useCallback(() => {
    if (issueRef.current) {
      return;
    }
    setInfoVisible((visible) => !visible);
  }, []);

  const handleRemote = useCallback(
    (eventType: string) => {
      // When a playback issue panel is shown, its action buttons take TV
      // focus. Leave D-pad Left/Right and OK to the focus engine so viewers can
      // move between actions; only keep channel zapping and Stop here.
      if (issueRef.current) {
        switch (eventType) {
          case 'channelUp':
          case 'fastForward':
          case 'next':
            onNextChannel();
            break;
          case 'channelDown':
          case 'rewind':
          case 'previous':
            onPrevChannel();
            break;
          case 'stop':
            onBack();
            break;
          default:
            break;
        }
        return;
      }

      switch (eventType) {
        case 'select':
        case 'playPause':
          togglePlayback();
          break;
        case 'play':
          play();
          break;
        case 'pause':
          pause();
          break;
        case 'channelUp':
        case 'right':
        case 'fastForward':
        case 'next':
          onNextChannel();
          break;
        case 'channelDown':
        case 'left':
        case 'rewind':
        case 'previous':
          onPrevChannel();
          break;
        case 'info':
        case 'menu':
          toggleInfo();
          break;
        case 'stop':
          onBack();
          break;
        default:
          break;
      }
    },
    [onBack, onNextChannel, onPrevChannel, pause, play, toggleInfo, togglePlayback]
  );

  useTvRemote(true, handleRemote);

  let issueContent: ReactNode = null;

  if (issue) {
    const tryAgain: StatusAction = { label: 'Try again', onPress: retryPlayback, testID: 'player-retry' };
    const nextChannel: StatusAction = {
      label: 'Next channel',
      onPress: onNextChannel,
      testID: 'player-next',
    };
    const allChannels: StatusAction = {
      label: 'All channels',
      onPress: onBack,
      variant: 'ghost',
      testID: 'player-back',
    };
    const watchOnYouTube: StatusAction = {
      label: 'Watch on YouTube',
      onPress: openOnYouTube,
      testID: 'player-youtube',
    };

    let badge: { label: string; tone: 'neutral' | 'warning' };
    let title: string;
    let message: string;
    let actions: StatusAction[];

    if (issue.kind === 'ended') {
      badge = { label: 'STREAM ENDED', tone: 'neutral' };
      title = 'This live stream has ended';
      message = `${channel.name} is no longer broadcasting on this stream. Tune to another channel, or check again in a moment.`;
      actions = [
        { ...nextChannel, variant: 'primary' },
        { label: 'Check again', onPress: onRecheckStream, testID: 'player-recheck' },
        allChannels,
      ];
    } else if (issue.kind === 'timeout') {
      badge = { label: 'PLAYER TIMEOUT', tone: 'warning' };
      title = 'The stream is taking too long';
      message =
        'YouTube did not start the player in time. Check your internet connection, then try again.';
      actions = [{ ...tryAgain, variant: 'primary' }, nextChannel, allChannels];
    } else if (issue.kind === 'fatal') {
      badge = { label: 'PLAYBACK ERROR', tone: 'warning' };
      title = 'Playback stopped';
      message = issue.message;
      actions = [{ ...tryAgain, variant: 'primary' }, nextChannel, allChannels];
    } else {
      badge = { label: 'PLAYBACK ERROR', tone: 'warning' };
      title = 'Could not play this stream';
      message = getPlayerErrorMessage(issue.code);
      const blockedByOwner =
        issue.code === 100 || issue.code === 101 || issue.code === 150 || issue.code === 153;
      actions = blockedByOwner
        ? [{ ...nextChannel, variant: 'primary' }, watchOnYouTube, tryAgain, allChannels]
        : [{ ...tryAgain, variant: 'primary' }, nextChannel, allChannels];
    }

    issueContent = (
      <StatusPanel
        channel={channel}
        badge={badge}
        title={title}
        message={message}
        actions={actions}
        footnote={isTV ? TV_ACTION_FOOTNOTE : undefined}
      />
    );
  }

  return (
    <View style={styles.stage}>
      {issueContent ? (
        issueContent
      ) : (
        <>
          {infoVisible ? (
            <View
              style={[
                styles.infoBar,
                {
                  paddingTop: insets.top + (isTV ? 10 : 8),
                  paddingHorizontal: isTV ? 28 : 16,
                },
              ]}>
              <Image
                source={channel.avatar}
                style={[styles.infoAvatar, isTV && styles.infoAvatarTv]}
                contentFit="cover"
                cachePolicy="memory-disk"
              />
              <View style={styles.infoText}>
                <View style={styles.infoTitleRow}>
                  <Text
                    style={[styles.infoChannel, isTV && styles.infoChannelTv]}
                    numberOfLines={1}>
                    {channel.name}
                  </Text>
                  <View style={[styles.statePill, paused && styles.statePillPaused]}>
                    {paused ? null : <View style={styles.stateDot} />}
                    <Text style={[styles.stateText, paused && styles.stateTextPaused]}>
                      {paused ? 'PAUSED' : 'LIVE'}
                    </Text>
                  </View>
                </View>
                <Text style={styles.infoStreamTitle} numberOfLines={1}>
                  {stream.title ?? 'Live stream'}
                </Text>
              </View>
              <View style={styles.infoMeta}>
                <Text style={styles.infoPosition}>
                  CH {position > 0 ? position : 1} / {CHANNELS.length}
                </Text>
                {isTV ? <Text style={styles.infoHint}>INFO to hide</Text> : null}
              </View>
            </View>
          ) : null}

          <View style={styles.playerArea}>
            {switchingStream ? (
              <View style={styles.playerSwitching}>
                <ActivityIndicator size="large" color={Colors.focus} />
              </View>
            ) : (
              <YoutubePlayer
                key={`${activeVideoId}:${retryNonce}`}
                ref={playerRef}
                videoId={activeVideoId}
                onReady={handlePlayerReady}
                onStateChange={handlePlayerState}
                onError={handlePlayerError}
                onFatalError={handleFatalError}
              />
            )}
          </View>
        </>
      )}
      {issueContent ? null : (
        <View
          pointerEvents="none"
          style={[
            styles.creditWrap,
            {
              right: insets.right + (isTV ? 20 : 12),
              bottom: Math.max(insets.bottom, 8) + 6,
            },
          ]}>
          <DeveloperCredit style={[styles.credit, isTV && styles.creditTv]} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    backgroundColor: Colors.black,
  },
  playerArea: {
    flex: 1,
    backgroundColor: Colors.black,
  },
  playerSwitching: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.black,
  },
  infoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 10,
    backgroundColor: Colors.backgroundElevated,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  infoAvatar: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: Colors.card,
  },
  infoAvatarTv: {
    width: 46,
    height: 46,
    borderRadius: 13,
  },
  infoText: {
    flex: 1,
    minWidth: 0,
  },
  infoTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  infoChannel: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  infoChannelTv: {
    fontSize: 18,
  },
  infoStreamTitle: {
    color: Colors.textSecondary,
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 2,
  },
  statePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.pill,
    backgroundColor: Colors.liveSoft,
  },
  statePillPaused: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  stateDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.live,
  },
  stateText: {
    color: '#FF8A80',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  stateTextPaused: {
    color: Colors.textSecondary,
  },
  infoMeta: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    marginLeft: 8,
  },
  infoPosition: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  infoHint: {
    color: Colors.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  creditWrap: {
    position: 'absolute',
  },
  credit: {
    color: 'rgba(255, 255, 255, 0.55)',
    fontSize: 10.5,
    textShadowColor: 'rgba(0, 0, 0, 0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  creditTv: {
    fontSize: 11.5,
  },
});
