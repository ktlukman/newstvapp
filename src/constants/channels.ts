export type Channel = {
  /** URL-safe identifier used as the route param (`/player/[id]`). */
  id: string;
  name: string;
  /** YouTube channel ID (starts with `UC`). */
  channelId: string;
  avatar: number;
  accent: string;
};

/**
 * Channels shown on the home grid, in remote-control order.
 * Channel Up / Channel Down cycles through this list.
 *
 * To add a channel: append an entry here and drop a square JPEG avatar in
 * `assets/channels/` (e.g. `assets/channels/my-channel.jpg`).
 */
export const CHANNELS: Channel[] = [
  {
    id: '24news',
    name: '24 News',
    channelId: 'UCup3etEdjyF1L3sRbU-rKLw',
    avatar: require('../../assets/channels/24news.jpg'),
    accent: '#E63946',
  },
  {
    id: 'manorama',
    name: 'Manorama News',
    channelId: 'UCP0uG-mcMImgKnJz-VjJZmQ',
    avatar: require('../../assets/channels/manoramatv.jpg'),
    accent: '#D62839',
  },
  {
    id: 'asianetnews',
    name: 'Asianet News',
    channelId: 'UCf8w5m0YsRa8MHQ5bwSGmbw',
    avatar: require('../../assets/channels/asianettv.jpg'),
    accent: '#C1121F',
  },
  {
    id: 'bigtvnews',
    name: 'Big TV News',
    channelId: 'UClFe5TPbW1MVrOPpbNHTDoQ',
    avatar: require('../../assets/channels/bigtv.jpg'),
    accent: '#E4572E',
  },
  {
    id: 'kairali',
    name: 'Kairali News',
    channelId: 'UCnEvxaWfVL91XIYuyQRO5QA',
    avatar: require('../../assets/channels/kairalitv.jpg'),
    accent: '#D90429',
  },
  {
    id: 'reporter',
    name: 'Reporter TV',
    channelId: 'UCFx1nseXKTc1Culiu3neeSQ',
    avatar: require('../../assets/channels/reportertv.jpg'),
    accent: '#F77F00',
  },
  {
    id: 'cnnnews18',
    name: 'CNN-News18',
    channelId: 'UCef1-8eOpJgud7szVPlZQAQ',
    avatar: require('../../assets/channels/cnnnews18.jpg'),
    accent: '#D90429',
  },
  {
    id: 'timesnow',
    name: 'Times Now',
    channelId: 'UC6RJ7-PaXg6TIH2BzZfTV7w',
    avatar: require('../../assets/channels/timesnow.jpg'),
    accent: '#1D4ED8',
  },
  {
    id: 'republicworld',
    name: 'Republic World',
    channelId: 'UCwqusr8YDwM-3mEYTDeJHzw',
    avatar: require('../../assets/channels/republicworld.jpg'),
    accent: '#DC2626',
  },
  {
    id: 'republicbharat',
    name: 'Republic Bharat',
    channelId: 'UC7wXt18f2iA3EDXeqAVuKng',
    avatar: require('../../assets/channels/republicbharat.jpg'),
    accent: '#EA580C',
  },
  {
    id: 'zeenews',
    name: 'Zee News',
    channelId: 'UCIvaYmXn910QMdemBG3v1pQ',
    avatar: require('../../assets/channels/zeenews.jpg'),
    accent: '#2563EB',
  },
  {
    id: 'wion',
    name: 'WION',
    channelId: 'UC_gUM8rL-Lrg6O3adPW9K1g',
    avatar: require('../../assets/channels/wion.jpg'),
    accent: '#7C3AED',
  },
  {
    id: 'tv9bharatvarsh',
    name: 'TV9 Bharatvarsh',
    channelId: 'UCOutOIcn_oho8pyVN3Ng-Pg',
    avatar: require('../../assets/channels/tv9bharatvarsh.jpg'),
    accent: '#0EA5E9',
  },
  {
    id: 'indiatv',
    name: 'India TV',
    channelId: 'UCttspZesZIDEwwpVIgoZtWQ',
    avatar: require('../../assets/channels/indiatv.jpg'),
    accent: '#EF4444',
  },
  {
    id: 'ddnews',
    name: 'DD News',
    channelId: 'UCKwucPzHZ7zCUIf7If-Wo1g',
    avatar: require('../../assets/channels/ddnews.jpg'),
    accent: '#F59E0B',
  },
  {
    id: 'bbcnews',
    name: 'BBC News',
    channelId: 'UC16niRr50-MSBwiO3YDb3RA',
    avatar: require('../../assets/channels/bbcnews.jpg'),
    accent: '#B91C1C',
  },
  {
    id: 'skynews',
    name: 'Sky News',
    channelId: 'UCoMdktPbSTixAyNGwb-UYkQ',
    avatar: require('../../assets/channels/skynews.jpg'),
    accent: '#E11D48',
  },
  {
    id: 'aljazeera',
    name: 'Al Jazeera English',
    channelId: 'UCNye-wNBqNL5ZzHSJj3l8Bg',
    avatar: require('../../assets/channels/aljazeera.jpg'),
    accent: '#C9A227',
  },
  {
    id: 'cnn',
    name: 'CNN',
    channelId: 'UCupvZG-5ko_eiXAupbDfxWw',
    avatar: require('../../assets/channels/cnn.jpg'),
    accent: '#CC0000',
  },
  {
    id: 'dwnews',
    name: 'DW News',
    channelId: 'UCknLrEdhRCp1aegoMqRaCZg',
    avatar: require('../../assets/channels/dwnews.jpg'),
    accent: '#0284C7',
  },
];

export function getChannelById(id: string | undefined | null): Channel | undefined {
  if (!id) return undefined;
  return CHANNELS.find((channel) => channel.id === id);
}

/**
 * Returns the channel `delta` steps away from `id`, wrapping around the list.
 * Used by Channel Up/Down (delta = ±1) and Left/Right (delta = ∓1).
 */
export function getAdjacentChannel(id: string, delta: number): Channel | undefined {
  if (CHANNELS.length === 0) return undefined;
  const currentIndex = CHANNELS.findIndex((channel) => channel.id === id);
  const baseIndex = currentIndex === -1 ? 0 : currentIndex;
  const nextIndex = (((baseIndex + delta) % CHANNELS.length) + CHANNELS.length) % CHANNELS.length;
  return CHANNELS[nextIndex];
}

/** Two-letter fallback used if an avatar image fails to render. */
export function getChannelInitials(name: string): string {
  const words = name
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'TV';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
