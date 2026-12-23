export const UI_LANGUAGES = [
  'English',
  'Kinyarwanda',
  'French',
  'Swahili',
];

export const CONTENT_LANGUAGES = [
  'Kinyarwanda',
  'English',
  'French',
  'Swahili',
  'Spanish',
  'Korean',
  'Hindi',
];

export const MOVIE_GENRES = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Romance',
  'Horror',
  'Science Fiction',
  'Thriller',
  'Documentary',
  'Animation',
  'Family',
  'Fantasy',
  'History',
  'Mystery',
];

export const TMDB_GENRE_MAP: Record<string, number> = {
  Action: 28,
  Adventure: 12,
  Animation: 16,
  Comedy: 35,
  Crime: 80,
  Documentary: 99,
  Drama: 18,
  Family: 10751,
  Fantasy: 14,
  History: 36,
  Horror: 27,
  Mystery: 9648,
  Romance: 10749,
  'Science Fiction': 878,
  'Sci-Fi': 10765,
  Thriller: 53,
};

export const SERIES_GENRES = [
  'Crime',
  'Drama',
  'Comedy',
  'Romance',
  'Documentary',
  'Thriller',
  'Sci-Fi',
  'Adventure',
  'Animation',
];

export interface CompetitionOption {
  id: string;
  code: string;
  name: string;
  country: string;
}

export const FOOTBALL_COMPETITIONS: CompetitionOption[] = [
  { id: '39', code: 'PL', name: 'Premier League', country: 'England' },
  { id: '140', code: 'PD', name: 'La Liga', country: 'Spain' },
  { id: '135', code: 'SA', name: 'Serie A', country: 'Italy' },
  { id: '78', code: 'BL1', name: 'Bundesliga', country: 'Germany' },
  { id: '61', code: 'FL1', name: 'Ligue 1', country: 'France' },
  { id: '2', code: 'CL', name: 'UEFA Champions League', country: 'Europe' },
  { id: '3', code: 'EL', name: 'UEFA Europa League', country: 'Europe' },
  { id: '6', code: 'AFCON', name: 'Africa Cup of Nations', country: 'Africa' },
  { id: '405', code: 'RWPL', name: 'Rwanda Premier League', country: 'Rwanda' },
];

export interface TeamOption {
  id: string;
  name: string;
  leagueCode: string;
  country: string;
}

export const POPULAR_FOOTBALL_TEAMS: TeamOption[] = [
  { id: '541', name: 'Real Madrid', leagueCode: 'PD', country: 'Spain' },
  { id: '529', name: 'Barcelona', leagueCode: 'PD', country: 'Spain' },
  { id: '530', name: 'Atletico Madrid', leagueCode: 'PD', country: 'Spain' },
  { id: '42', name: 'Arsenal', leagueCode: 'PL', country: 'England' },
  { id: '40', name: 'Liverpool', leagueCode: 'PL', country: 'England' },
  { id: '50', name: 'Manchester City', leagueCode: 'PL', country: 'England' },
  { id: '33', name: 'Manchester United', leagueCode: 'PL', country: 'England' },
  { id: '49', name: 'Chelsea', leagueCode: 'PL', country: 'England' },
  { id: '47', name: 'Tottenham Hotspur', leagueCode: 'PL', country: 'England' },
  { id: '85', name: 'Paris Saint-Germain', leagueCode: 'FL1', country: 'France' },
  { id: '157', name: 'Bayern Munich', leagueCode: 'BL1', country: 'Germany' },
  { id: '165', name: 'Borussia Dortmund', leagueCode: 'BL1', country: 'Germany' },
  { id: '168', name: 'Bayer Leverkusen', leagueCode: 'BL1', country: 'Germany' },
  { id: '496', name: 'Juventus', leagueCode: 'SA', country: 'Italy' },
  { id: '489', name: 'AC Milan', leagueCode: 'SA', country: 'Italy' },
  { id: '505', name: 'Inter Milan', leagueCode: 'SA', country: 'Italy' },
  { id: '492', name: 'Napoli', leagueCode: 'SA', country: 'Italy' },
  { id: '497', name: 'AS Roma', leagueCode: 'SA', country: 'Italy' },
  { id: 'apr_fc', name: 'APR FC', leagueCode: 'RWPL', country: 'Rwanda' },
  { id: 'rayon_sports', name: 'Rayon Sports', leagueCode: 'RWPL', country: 'Rwanda' },
  { id: 'police_fc_rw', name: 'Police FC Rwanda', leagueCode: 'RWPL', country: 'Rwanda' },
  { id: 'kiyovu_sports', name: 'Kiyovu Sports', leagueCode: 'RWPL', country: 'Rwanda' },
  { id: 'as_kigali', name: 'AS Kigali', leagueCode: 'RWPL', country: 'Rwanda' },
];

export const NEWS_INTERESTS = [
  'Football',
  'Entertainment',
  'Technology',
  'International News',
  'Education',
  'Science',
  'Rwanda News',
  'Business',
  'Music & Culture',
];
