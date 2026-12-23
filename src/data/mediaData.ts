export interface Channel {
  id: string;
  name: string;
  logo: string;
  category: "StarTimes Channels" | "Rwandan Local TV" | "Radio Stations 📻" | string;
  streamUrl: string;
  embedType: "hls" | "youtube_live" | "iframe" | "audio";
  youtubeLiveId?: string;
  rating: string;
  currentProgram: { title: string; timeSlot: string; progress: number };
  mediaType?: 'video' | 'audio';
  country?: string;
  isVerified?: boolean;
  embeddingAllowed?: boolean;
  status?: string;
}

export interface ScrapedMovie {
  id: string;
  title: string;
  posterImage: string;
  category: string;
  embedUrl: string;
  rating: string;
  releaseYear?: string;
  language?: string;
}

export const INITIAL_CHANNELS: Channel[] = [
  // Rwandan Local Broadcasters
  {
    id: "rba-rwanda-tv",
    name: "RBA / Rwanda Television (RTV)",
    logo: "https://images.unsplash.com/photo-1593784991095-a205069470b6?auto=format&fit=crop&w=300&q=80",
    category: "Rwandan Local TV",
    streamUrl: "https://5c46fa289c89f.streamlock.net/rtv/rtv/playlist.m3u8",
    embedType: "hls",
    youtubeLiveId: "wH9m_a48zls",
    rating: "9.6",
    currentProgram: {
      title: "Amakuru Mashya (National Evening News)",
      timeSlot: "19:00 - 20:30 CAT",
      progress: 65
    },
    mediaType: "video",
    country: "Rwanda",
    isVerified: true,
    embeddingAllowed: true,
    status: "online"
  },
  {
    id: "kc2-rwanda",
    name: "KC2 Youth & Sports",
    logo: "https://images.unsplash.com/photo-1522869635100-9f4c5e86aa37?auto=format&fit=crop&w=300&q=80",
    category: "Rwandan Local TV",
    streamUrl: "https://5c46fa289c89f.streamlock.net/kc2/kc2/playlist.m3u8",
    embedType: "hls",
    rating: "9.2",
    currentProgram: {
      title: "Kigali Youth Beats & Sports League Live",
      timeSlot: "18:00 - 21:00 CAT",
      progress: 40
    },
    mediaType: "video",
    country: "Rwanda",
    isVerified: true,
    embeddingAllowed: true,
    status: "online"
  },
  {
    id: "isibo-tv-rwanda",
    name: "ISIBO TV",
    logo: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=300&q=80",
    category: "Rwandan Local TV",
    streamUrl: "https://5c46fa289c89f.streamlock.net/pub2live/myStream/playlist.m3u8",
    embedType: "hls",
    rating: "9.5",
    currentProgram: {
      title: "Take Over Show & Urban Afrobeats",
      timeSlot: "20:00 - 22:00 CAT",
      progress: 80
    },
    mediaType: "video",
    country: "Rwanda",
    isVerified: true,
    embeddingAllowed: true,
    status: "online"
  },
  {
    id: "btn-tv-rwanda",
    name: "BTN TV Rwanda",
    logo: "https://images.unsplash.com/photo-1585829365295-ab7cd400c167?auto=format&fit=crop&w=300&q=80",
    category: "Rwandan Local TV",
    streamUrl: "https://5c46fa289c89f.streamlock.net/pub2live/myStream/playlist.m3u8",
    embedType: "hls",
    rating: "9.4",
    currentProgram: {
      title: "BTN Prime News & Live Debate",
      timeSlot: "19:30 - 21:00 CAT",
      progress: 50
    },
    mediaType: "video",
    country: "Rwanda",
    isVerified: true,
    embeddingAllowed: true,
    status: "online"
  },
  {
    id: "tv10-rwanda",
    name: "TV10 Rwanda",
    logo: "https://images.unsplash.com/photo-1574375927938-d5a98e8ffe85?auto=format&fit=crop&w=300&q=80",
    category: "Rwandan Local TV",
    streamUrl: "https://5c46fa289c89f.streamlock.net/pub2live/myStream/playlist.m3u8",
    embedType: "hls",
    rating: "9.2",
    currentProgram: {
      title: "TV10 Sports Extra Live",
      timeSlot: "21:00 - 22:30 CAT",
      progress: 30
    },
    mediaType: "video",
    country: "Rwanda",
    isVerified: true,
    embeddingAllowed: true,
    status: "online"
  },
  {
    id: "tv1-rwanda",
    name: "TV1 Rwanda",
    logo: "https://images.unsplash.com/photo-1526778548025-fa2f459cd5c1?auto=format&fit=crop&w=300&q=80",
    category: "Rwandan Local TV",
    streamUrl: "https://5c46fa289c89f.streamlock.net/pub2live/myStream/playlist.m3u8",
    embedType: "hls",
    rating: "9.3",
    currentProgram: {
      title: "TV1 Bulletin & Entertainment Special",
      timeSlot: "18:30 - 20:00 CAT",
      progress: 75
    },
    mediaType: "video",
    country: "Rwanda",
    isVerified: true,
    embeddingAllowed: true,
    status: "online"
  },
  {
    id: "flash-tv-rwanda",
    name: "Flash TV Rwanda",
    logo: "https://images.unsplash.com/photo-1495020689067-958852a7765e?auto=format&fit=crop&w=300&q=80",
    category: "Rwandan Local TV",
    streamUrl: "https://5c46fa289c89f.streamlock.net/pub2live/myStream/playlist.m3u8",
    embedType: "hls",
    rating: "9.1",
    currentProgram: {
      title: "Flash Cultural Digest & World News",
      timeSlot: "19:00 - 20:30 CAT",
      progress: 45
    },
    mediaType: "video",
    country: "Rwanda",
    isVerified: true,
    embeddingAllowed: true,
    status: "online"
  },
  {
    id: "isango-star-tv",
    name: "Isango Star TV",
    logo: "https://images.unsplash.com/photo-1478760329108-5c3ed9d495a0?auto=format&fit=crop&w=300&q=80",
    category: "Rwandan Local TV",
    streamUrl: "https://5c46fa289c89f.streamlock.net/pub2live/myStream/playlist.m3u8",
    embedType: "hls",
    rating: "9.0",
    currentProgram: {
      title: "Isango Scene Live Music Countdown",
      timeSlot: "20:00 - 22:00 CAT",
      progress: 55
    },
    mediaType: "video",
    country: "Rwanda",
    isVerified: true,
    embeddingAllowed: true,
    status: "online"
  },

  // StarTimes Premium Channels
  {
    id: "startimes-sports-1",
    name: "StarTimes World Football HD",
    logo: "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&w=300&q=80",
    category: "StarTimes Channels",
    streamUrl: "https://5c46fa289c89f.streamlock.net/pub2live/myStream/playlist.m3u8",
    embedType: "hls",
    rating: "9.7",
    currentProgram: {
      title: "UEFA & CAF Champions League Match Day",
      timeSlot: "20:45 - 23:00 CAT",
      progress: 60
    },
    mediaType: "video",
    country: "International",
    isVerified: true,
    embeddingAllowed: true,
    status: "online"
  },
  {
    id: "startimes-novela-e",
    name: "StarTimes Novela E",
    logo: "https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=300&q=80",
    category: "StarTimes Channels",
    streamUrl: "https://5c46fa289c89f.streamlock.net/pub2live/myStream/playlist.m3u8",
    embedType: "hls",
    rating: "9.5",
    currentProgram: {
      title: "Passions & Secrets - Episode 42",
      timeSlot: "19:00 - 20:00 CAT",
      progress: 90
    },
    mediaType: "video",
    country: "International",
    isVerified: true,
    embeddingAllowed: true,
    status: "online"
  },
  {
    id: "startimes-kungfu",
    name: "StarTimes KungFu Channel",
    logo: "https://images.unsplash.com/photo-1517838277536-f5f99be501cd?auto=format&fit=crop&w=300&q=80",
    category: "StarTimes Channels",
    streamUrl: "https://5c46fa289c89f.streamlock.net/pub2live/myStream/playlist.m3u8",
    embedType: "hls",
    rating: "9.3",
    currentProgram: {
      title: "Shaolin Masters Martial Arts Classic",
      timeSlot: "20:00 - 21:45 CAT",
      progress: 25
    },
    mediaType: "video",
    country: "International",
    isVerified: true,
    embeddingAllowed: true,
    status: "online"
  },
  {
    id: "startimes-bollywood",
    name: "StarTimes Bollywood HD",
    logo: "https://images.unsplash.com/photo-1594909122845-11baa439b7bf?auto=format&fit=crop&w=300&q=80",
    category: "StarTimes Channels",
    streamUrl: "https://5c46fa289c89f.streamlock.net/pub2live/myStream/playlist.m3u8",
    embedType: "hls",
    rating: "9.4",
    currentProgram: {
      title: "Bollywood Gold Prime Feature",
      timeSlot: "19:30 - 22:30 CAT",
      progress: 50
    },
    mediaType: "video",
    country: "International",
    isVerified: true,
    embeddingAllowed: true,
    status: "online"
  },
  {
    id: "startimes-sino-drama",
    name: "StarTimes Sino Drama",
    logo: "https://images.unsplash.com/photo-1518676599626-5cd8c2d3f853?auto=format&fit=crop&w=300&q=80",
    category: "StarTimes Channels",
    streamUrl: "https://5c46fa289c89f.streamlock.net/pub2live/myStream/playlist.m3u8",
    embedType: "hls",
    rating: "9.1",
    currentProgram: {
      title: "Dynasty Legends Live Broadcast",
      timeSlot: "18:00 - 19:30 CAT",
      progress: 85
    },
    mediaType: "video",
    country: "International",
    isVerified: true,
    embeddingAllowed: true,
    status: "online"
  }
];

export const FALLBACK_AGASOBANUYE_MOVIES: ScrapedMovie[] = [];
