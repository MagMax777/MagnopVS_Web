export interface StoryItem {
  id: string;
  authorName: string;
  authorAvatar: string;
  authorLevel: number;
  mediaUrl: string;
  caption: string;
  timestamp: string;
  isSeen: boolean;
  audioTrack?: string;
  filterEffect?: string;
  viewsCount: number;
}

export interface ReelItem {
  id: string;
  title: string;
  authorName: string;
  authorAvatar: string;
  authorLevel: number;
  authorFaction: string;
  videoUrl?: string;
  coverUrl: string;
  soundTrack: string;
  likesCount: number;
  isLiked: boolean;
  commentsCount: number;
  sharesCount: number;
  tags: string[];
}

export interface LiveGift {
  id: string;
  name: string;
  icon: string;
  costMp: number;
  animationColor: string;
}

export interface LiveStreamComment {
  id: string;
  senderName: string;
  senderAvatar: string;
  text: string;
  giftName?: string;
  giftIcon?: string;
  timestamp: string;
}

export interface LiveStreamRoom {
  id: string;
  hostName: string;
  hostAvatar: string;
  hostTitle: string;
  hostLevel: number;
  title: string;
  streamCoverUrl: string;
  category: 'Gaming' | 'Alquimia' | 'Arte MCDS' | 'Música' | 'Charla' | 'PK Battle';
  viewersCount: number;
  likesCount: number;
  isLive: boolean;
  isPkMode?: boolean;
  pkOpponent?: {
    name: string;
    avatar: string;
    score: number;
  };
  pkHostScore?: number;
  comments: LiveStreamComment[];
}

export interface PinItem {
  id: string;
  title: string;
  authorName: string;
  authorAvatar: string;
  imageUrl: string;
  category: string;
  savesCount: number;
  isSaved: boolean;
  tags: string[];
  aspectRatio: 'square' | 'tall' | 'wide';
}

export interface ChannelMessage {
  id: string;
  authorName: string;
  authorAvatar: string;
  authorRole: string;
  content: string;
  timestamp: string;
  attachments?: string[];
  reactions: { emoji: string; count: number; users: string[] }[];
}

export interface NexoChannel {
  id: string;
  name: string;
  topic: string;
  type: 'text' | 'voice';
  unreadCount?: number;
  activeVoiceUsers?: { name: string; avatar: string }[];
  messages: ChannelMessage[];
}

// Alias for backwards compatibility if needed
export type DiscordChannel = NexoChannel;

// AVAILABLE GIFTS FOR LIVE STREAMS QUANTVM
export const VIRTUAL_GIFTS: LiveGift[] = [
  { id: 'g-1', name: 'Rosa de Plasma', icon: '🌹', costMp: 10, animationColor: '#ff007f' },
  { id: 'g-2', name: 'Gema Quantvm', icon: '💎', costMp: 50, animationColor: '#00f0ff' },
  { id: 'g-3', name: 'Loto Cósmico', icon: '🪷', costMp: 150, animationColor: '#7fffd4' },
  { id: 'g-4', name: 'Corona Aether', icon: '👑', costMp: 300, animationColor: '#ffd700' },
  { id: 'g-5', name: 'Dragón de Fuego', icon: '🐉', costMp: 500, animationColor: '#ff4500' }
];

// INITIAL MOCK STORIES (MagnopVS Transmedia Stories)
export const INITIAL_STORIES: StoryItem[] = [];

// INITIAL MICRO-CRÓNICAS (Video Feed)
export const INITIAL_REELS: ReelItem[] = [];

// INITIAL LIVE STREAMS (Transmisiones en Directo)
export const INITIAL_LIVE_STREAMS: LiveStreamRoom[] = [];

// INITIAL TABLEROS & PINS MCDS
export const INITIAL_PINS: PinItem[] = [];

// INITIAL NEXO & FREQUENCY CHANNELS
export const INITIAL_NEXO_CHANNELS: NexoChannel[] = [];

export const INITIAL_DISCORD_CHANNELS = INITIAL_NEXO_CHANNELS;

// RADIO QUANTVM DIRECTO / LIVE AUDIO BROADCAST
export interface RadioAudioStation {
  id: string;
  stationName: string;
  hostName: string;
  hostAvatar: string;
  genre: string;
  isLive: boolean;
  listenersCount: number;
  currentTrack: string;
  audioFrequency: string;
  coverArt: string;
  broadcastSchedule: string;
  liveChat: { id: string; sender: string; text: string; time: string }[];
}

export const INITIAL_RADIO_STATIONS: RadioAudioStation[] = [];

// PROGRAMACIÓN LINEAL 24/7 CONTINUA (CLOUD BROADCASTING)
export interface TvShowScheduleItem {
  id: string;
  timeSlot: string;
  title: string;
  durationMinutes: number;
  thumbnailUrl: string;
  category: string;
  description: string;
  isCurrent?: boolean;
}

export interface LinearTvChannel {
  id: string;
  channelName: string;
  channelNumber: string;
  badge: string;
  category: '24/7 Transmedia' | 'Lore & Anime' | 'MCDS Design' | 'Música & Ambient' | 'Deportes Quantvm';
  videoPreviewUrl: string;
  currentProgram: TvShowScheduleItem;
  schedule: TvShowScheduleItem[];
  viewersCount: number;
  isBroadcasting: boolean;
}

export const INITIAL_LINEAR_TV_CHANNELS: LinearTvChannel[] = [];

// CASTLE / STRUCKD / ROBLOX INSPIRED INTERACTIVE WORLDS
export interface InteractiveWorldItem {
  id: string;
  title: string;
  creatorName: string;
  creatorAvatar: string;
  thumbnailUrl: string;
  worldType: 'mini-game' | 'social-space' | 'art-gallery' | 'simulation';
  plays: number;
  likes: number;
  rating: number;
  ratingCount: number;
  tags: string[];
  description: string;
}

export const INITIAL_INTERACTIVE_WORLDS: InteractiveWorldItem[] = [];

// =========================================================
// 1. RADAR DE SINTONÍA & PROXIMIDAD CUÁNTICA
// =========================================================
export interface DatingProfile {
  id: string;
  name: string;
  age: number;
  level: number;
  distanceKm: number; // Distancia cuántica en km o metros
  faction: string;
  title: string;
  avatar: string;
  galleryImages: string[];
  bio: string;
  intentions: 'Aventuras en Mazmorras' | 'Dúo PvP' | 'Citas de Silicio' | 'Compañero de Gremio' | 'Rolplay Cuántico';
  tags: string[];
  audioNote: string;
  audioDurationSec: number;
  isOnline: boolean;
  verified: boolean;
  lookingFor: string;
  tapsCount: {
    fire: number;
    claw: number;
    pulse: number;
    heart: number;
  };
}

export const INITIAL_DATING_PROFILES: DatingProfile[] = [];

// =========================================================
// 2. DEVOCIÓN ESTELAR & PACTOS DE DISCIPLINA
// =========================================================
export interface PactItem {
  id: string;
  title: string;
  masterName: string;
  masterAvatar: string;
  devotionType: 'Sumisión Cuántica' | 'Disciplina de Gremio' | 'Tributo de MagnoPoints' | 'Voto de Silencio' | 'Entrenamiento Físico';
  description: string;
  requirements: string[];
  durationDays: number;
  rewardXp: number;
  rewardMp: number;
  status: 'active' | 'completed' | 'available';
  progressPercent: number;
  streakDays: number;
}

export const INITIAL_PACTS: PactItem[] = [];

// =========================================================
// 3. PERFILES HOLO-RETRO & TOP 8 CAMARADAS
// =========================================================
export interface MySpaceProfileData {
  ownerName: string;
  ownerAvatar: string;
  statusHeadline: string;
  skinTheme: 'cyberpunk' | 'vaporwave' | 'matrix' | 'gold';
  top8: Array<{
    id: string;
    name: string;
    avatar: string;
    role: string;
    quote: string;
  }>;
  profileSong: {
    title: string;
    artist: string;
    duration: string;
    frequency: string;
    genre: string;
  };
  hi5Counters: {
    five: number;
    sparkle: number;
    fire: number;
    respect: number;
  };
  guestbookEntries: Array<{
    id: string;
    authorName: string;
    authorAvatar: string;
    message: string;
    stickerUrl?: string;
    timestamp: string;
  }>;
}

export const INITIAL_MYSPACE_DATA: MySpaceProfileData = {
  ownerName: '',
  ownerAvatar: '',
  statusHeadline: '',
  skinTheme: 'cyberpunk',
  top8: [],
  profileSong: { title: '', artist: '', duration: '', frequency: '', genre: '' },
  hi5Counters: { five: 0, sparkle: 0, fire: 0, respect: 0 },
  guestbookEntries: [],
};

// =========================================================
// 4. BITÁCORA VISUAL & MANIFIESTOS (ESTÉTICA, EXIF FOTOGRAFÍA & RE-SINTONÍAS)
// =========================================================
export interface TumblrFlickrPost {
  id: string;
  type: 'photo' | 'quote' | 'aesthetic' | 'text';
  authorName: string;
  authorAvatar: string;
  authorHandle: string;
  content: string;
  quoteSource?: string;
  imageUrl?: string;
  exifData?: {
    camera: string;
    lens: string;
    iso: string;
    shutter: string;
    resolution: string;
  };
  tags: string[];
  notesCount: number;
  isLiked: boolean;
  isReblogged: boolean;
  timestamp: string;
}

export const INITIAL_TUMBLR_FLICKR_POSTS: TumblrFlickrPost[] = [];