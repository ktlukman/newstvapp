# News TV

A live news streaming app built with Expo and React Native TV. It runs on Android TV, Android/iOS phones and tablets, and the web.

## Features

- Grid of live news channels with artwork, responsive layout, and TV focus rings.
- Resolves each channel's current YouTube live stream on-device (native builds) or through a CORS proxy (web builds) and plays it with YouTube's official IFrame Player API.
- Android TV support: leanback launcher entry, TV banner/icon, D-pad focus navigation, and hardware remote controls.
- Hardware remote shortcuts while watching:
  - **OK / Play-Pause**: play or pause the stream
  - **Left / Right** or **CH + / CH −**: switch channels (wraps around the lineup)
  - **INFO / MENU**: show or hide the stream info bar
  - **STOP**: return to the channel grid
  - **BACK**: return to the channel grid
- Offline, loading, timeout, and playback-error states with remote-friendly action buttons, including a "Watch on YouTube" fallback when a stream blocks embedded playback.
- Remembers the last watched channel and restores TV focus to it when returning to the grid.
- Web player using YouTube's standard embed player with the resolved video id.

## Requirements

- Node.js 22.13 or newer
- Android Studio with an Android TV emulator or a physical Android TV device for TV development
- Expo SDK 58 with `react-native-tvos`

Expo Go does not support TV. Use a development build (`npx expo run:android`) to run on Android TV.

## Setup

```bash
npm install
```

Start the dev server:

```bash
npx expo start
```

Generate native projects and run on Android (phone or Android TV emulator/device):

```bash
npm run prebuild
npx expo run:android
```

Android TV is enabled through the `@react-native-tvos/config-tv` plugin in `app.json` (`"isTV": true`). It adds the leanback launcher intent, removes portrait-lock, marks TV hardware features as optional so the same APK also runs on phones, and bundles the TV banner and icon.

## Checks

```bash
npm run typecheck
npm run lint
```

## Adding channels

Append an entry to `CHANNELS` in `src/constants/channels.ts` and add a square JPEG avatar under `assets/channels/`:

```ts
{
  id: 'my-channel',
  name: 'My Channel',
  channelId: 'UCxxxxxxxxxxxxxxxxxxxxxx', // YouTube channel ID (starts with UC)
  avatar: require('../../assets/channels/my-channel.jpg'),
  accent: '#E63946',
}
```

The app finds the channel's current live stream by loading `https://www.youtube.com/channel/<channelId>/live` and reading the canonical live video ID. Native builds fetch it directly; web builds fetch it through the public CORS proxy `https://proxy.cors.dev/` because YouTube pages do not allow cross-origin browser requests. If a web-resolved stream is unavailable in the viewer's region, the player retries other live broadcasts listed on the channel's `/streams` page; if embedded playback is still blocked, the error panel offers a "Watch on YouTube" action that opens the channel's live page on YouTube. Channels that are not live show an offline panel with options to try again or move to the next channel.

## Project structure

- `src/app/index.tsx` — channel grid (home screen)
- `src/app/player/[id].tsx` — player screen, stream resolution, and remote controls
- `src/components/` — WebView/iframe YouTube player, status panel, TV button
- `src/hooks/use-tv-remote.ts` — hardware TV remote event hook
- `src/lib/youtube.ts` — YouTube URL helpers, live-page parsing, and error messages
- `src/lib/resolve-live.ts` — native live-stream resolver
- `src/lib/resolve-live.web.ts` — web live-stream resolver (via CORS proxy)
- `src/lib/player-html.ts` — local HTML document hosting the YouTube IFrame API
- `src/constants/channels.ts` — channel lineup
