export interface RadioBrowserStation {
  stationuuid: string;
  name: string;
  favicon: string;
  country: string;
  countrycode?: string;
  tags: string;
  url_resolved: string;
  bitrate?: number;
  codec?: string;
  category?: 'News & Talk' | 'Music & Hits' | 'Sports' | 'Faith & Community';
  frequency?: string;
  description?: string;
  region?: string;
}

export const RADIO_COUNTRY_OPTIONS = [
  { code: 'RW', label: 'Rwanda' },
  { code: 'KE', label: 'Kenya' },
  { code: 'UG', label: 'Uganda' },
  { code: 'US', label: 'USA' },
  { code: 'GB', label: 'UK' },
  { code: 'ALL', label: 'Global' },
] as const;

export type RadioCountryCode = (typeof RADIO_COUNTRY_OPTIONS)[number]['code'];

const BASE_URL = 'https://de1.api.radio-browser.info/json/stations';

/**
 * Verified live Rwandan FM stations with real official broadcaster logos
 * and tested playable streams (HTTP streams upgraded safely via /api/radio/stream).
 */
export const RWANDA_VERIFIED_STATIONS: RadioBrowserStation[] = [
  {
    stationuuid: 'rw-radio-rwanda',
    name: 'Radio Rwanda',
    frequency: '100.7 FM',
    favicon: 'https://listen.rba.co.rw/radios/logos/radiorw.PNG',
    country: 'Rwanda',
    countrycode: 'RW',
    region: 'National',
    tags: 'news, talk, national',
    category: 'News & Talk',
    url_resolved: 'https://listen.rba.co.rw:8008/rwanda/',
    description: 'Rwanda national public radio broadcast (RBA) — news, sports & culture.',
  },
  {
    stationuuid: 'rw-kiss-fm',
    name: 'KISS FM 102.3',
    frequency: '102.3 FM',
    favicon: 'https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://kissfm.rw&size=128',
    country: 'Rwanda',
    countrycode: 'RW',
    region: 'Kigali',
    tags: 'music, hits, entertainment',
    category: 'Music & Hits',
    url_resolved: 'https://kissfm-atunwadigital.streamguys1.com/kissfm',
    description: 'Kigali #1 hit music & entertainment station live FM broadcast.',
  },
  {
    stationuuid: 'rw-radio-10',
    name: 'Radio 10',
    frequency: '87.6 FM',
    favicon: 'https://i0.wp.com/radiotv10.rw/wp-content/uploads/2026/07/R.TV10logo.png',
    country: 'Rwanda',
    countrycode: 'RW',
    region: 'Kigali',
    tags: 'sports, news, talk',
    category: 'Sports',
    url_resolved: 'https://radio10rwanda-atunwadigital.streamguys1.com/Radio10Rwanda',
    description: 'Radio 10 Rwanda 87.6 FM — live sports commentary, football & breaking news.',
  },
  {
    stationuuid: 'rw-magic-fm',
    name: 'Magic FM 90.7',
    frequency: '90.7 FM',
    favicon: 'https://rba.co.rw/icon/icr_home_magicfm.png',
    country: 'Rwanda',
    countrycode: 'RW',
    region: 'Kigali',
    tags: 'music, hits, urban',
    category: 'Music & Hits',
    url_resolved: 'https://listen.rba.co.rw:8008/magic/',
    description: 'RBA Magic FM 90.7 — non-stop urban hits, Afrobeat & youth culture from Kigali.',
  },
  {
    stationuuid: 'rw-radio-maria',
    name: 'Radio Maria Rwanda',
    frequency: '97.3 FM',
    favicon: 'https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://www.radiomaria.rw&size=128',
    country: 'Rwanda',
    countrycode: 'RW',
    region: 'National',
    tags: 'faith, community, talk',
    category: 'Faith & Community',
    url_resolved: 'http://dreamsiteradiocp.com:8044/stream',
    description: 'Radio Maria Rwanda live FM broadcast from Rwanda.',
  },
  {
    stationuuid: 'rw-radio-inteko',
    name: 'Radio Inteko',
    frequency: '101.5 FM',
    favicon: 'https://rba.co.rw/icon/icr_home_inteko.png',
    country: 'Rwanda',
    countrycode: 'RW',
    region: 'National',
    tags: 'news, talk, parliament',
    category: 'News & Talk',
    url_resolved: 'https://listen.rba.co.rw:8008/inteko/',
    description: 'Radio Inteko 101.5 FM — parliamentary sessions, civic updates & public debates.',
  },
  {
    stationuuid: 'rw-rc-huye',
    name: 'RC Huye',
    frequency: '100.4 FM',
    favicon: 'https://rba.co.rw/icon/icr_home_huye.png',
    country: 'Rwanda',
    countrycode: 'RW',
    region: 'Huye',
    tags: 'news, sports, regional',
    category: 'News & Talk',
    url_resolved: 'https://listen.rba.co.rw:8008/huye/',
    description: 'Radio Rwanda Huye community station — Southern Province news & live sports.',
  },
  {
    stationuuid: 'rw-rc-musanze',
    name: 'RC Musanze',
    frequency: '98.4 FM',
    favicon: 'https://rba.co.rw/icon/icr_home_musanze.png',
    country: 'Rwanda',
    countrycode: 'RW',
    region: 'Musanze',
    tags: 'news, community, regional',
    category: 'News & Talk',
    url_resolved: 'https://listen.rba.co.rw:8008/musanze/',
    description: 'Radio Rwanda Musanze — Northern Province news, music & talk.',
  },
  {
    stationuuid: 'rw-rc-rubavu',
    name: 'RC Rubavu',
    frequency: '95.1 FM',
    favicon: 'https://rba.co.rw/icon/icr_home_rubavu.png',
    country: 'Rwanda',
    countrycode: 'RW',
    region: 'Rubavu',
    tags: 'news, music, regional',
    category: 'Music & Hits',
    url_resolved: 'https://listen.rba.co.rw:8008/rubavu/',
    description: 'Radio Rwanda Rubavu — Western Province live FM broadcast from Lake Kivu.',
  },
  {
    stationuuid: 'rw-rc-rusizi',
    name: 'RC Rusizi',
    frequency: '95.4 FM',
    favicon: 'https://rba.co.rw/icon/icr_home_rusizi.png',
    country: 'Rwanda',
    countrycode: 'RW',
    region: 'Rusizi',
    tags: 'news, community, regional',
    category: 'News & Talk',
    url_resolved: 'https://listen.rba.co.rw:8008/rusizi/',
    description: 'Radio Rwanda Rusizi — live regional news & community programs.',
  },
  {
    stationuuid: 'rw-rc-nyagatare',
    name: 'RC Nyagatare',
    frequency: '98.8 FM',
    favicon: 'https://rba.co.rw/icon/icr_home_nyagatare.png',
    country: 'Rwanda',
    countrycode: 'RW',
    region: 'Nyagatare',
    tags: 'news, sports, regional',
    category: 'Sports',
    url_resolved: 'https://listen.rba.co.rw:8008/nyagatare/',
    description: 'Radio Rwanda Nyagatare — Eastern Province news, agriculture & sports.',
  },
  {
    stationuuid: 'rw-energy-radio',
    name: 'Energy Radio 88.8',
    frequency: '88.8 FM',
    favicon: 'https://rba.co.rw/IMG/favicon.png',
    country: 'Rwanda',
    countrycode: 'RW',
    region: 'Musanze',
    tags: 'music, hits, entertainment',
    category: 'Music & Hits',
    url_resolved: 'https://eu7.fastcast4u.com/proxy/energy?mp=%2F1',
    description: 'Energy Radio 88.8 FM — upbeat Rwandan hits & live entertainment.',
  },
  {
    stationuuid: 'rw-kc-radio',
    name: 'KC Radio Kigali',
    frequency: 'Online FM',
    favicon: 'https://rba.co.rw/IMG/favicon.png',
    country: 'Rwanda',
    countrycode: 'RW',
    region: 'Kigali',
    tags: 'music, hits, lifestyle',
    category: 'Music & Hits',
    url_resolved: 'https://a1.asurahosting.com/listen/kc_radio/radio.mp3',
    description: 'KC Radio Kigali live streaming music & lifestyle radio.',
  },
];

/**
 * Returns a browser-safe playable URL.
 * HTTP-only streams (e.g. Radio Maria Rwanda) are proxied over HTTPS through /api/radio/stream.
 */
export function getPlayableRadioUrl(rawUrl?: string): string {
  const clean = (rawUrl || '').trim();
  if (!clean) return '';
  if (clean.startsWith('http://')) {
    return `/api/radio/stream?url=${encodeURIComponent(clean)}`;
  }
  return clean;
}

function isRealLogoUrl(url?: string): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  if (lower.includes('ui-avatars.com')) return false;
  return lower.startsWith('https://') || lower.startsWith('http://');
}

function inferCategory(tags: string, name: string): RadioBrowserStation['category'] {
  const hay = `${tags} ${name}`.toLowerCase();
  if (hay.includes('sport') || hay.includes('football') || hay.includes('radio 10') || hay.includes('radio10')) {
    return 'Sports';
  }
  if (hay.includes('music') || hay.includes('hit') || hay.includes('pop') || hay.includes('kiss') || hay.includes('magic')) {
    return 'Music & Hits';
  }
  if (hay.includes('news') || hay.includes('talk') || hay.includes('bbc') || hay.includes('info')) {
    return 'News & Talk';
  }
  return 'Faith & Community';
}

function normalizeStations(raw: any[]): RadioBrowserStation[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const results: RadioBrowserStation[] = [];

  for (const item of raw) {
    const urlResolved = typeof item?.url_resolved === 'string' ? item.url_resolved.trim() : '';
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    if (!urlResolved || !name) continue;
    // Skip broken Zeno 401 endpoints and raw HTTP Icecast admin web pages
    if (urlResolved.includes('stream.zeno.fm/')) continue;
    if (urlResolved === 'http://listen.rba.co.rw:8080/' || urlResolved === 'http://listen.rba.co.rw:8080/;') continue;

    const id = String(item.stationuuid || `${name}_${urlResolved}`);
    if (seen.has(id)) continue;
    seen.add(id);

    const rawTags = typeof item?.tags === 'string' ? item.tags : '';
    const cleanTags = rawTags
      .split(',')
      .map((t: string) => t.trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(', ');

    const rawFav = typeof item?.favicon === 'string' ? item.favicon.trim() : '';
    const favicon = isRealLogoUrl(rawFav) ? rawFav : '';

    results.push({
      stationuuid: id,
      name,
      favicon,
      country: typeof item?.country === 'string' ? item.country.trim() : 'Global',
      countrycode: typeof item?.countrycode === 'string' ? item.countrycode.trim() : undefined,
      tags: cleanTags,
      url_resolved: urlResolved,
      bitrate: typeof item?.bitrate === 'number' ? item.bitrate : undefined,
      codec: typeof item?.codec === 'string' ? item.codec : undefined,
      category: inferCategory(cleanTags, name),
      region: typeof item?.state === 'string' && item.state.trim() ? item.state.trim() : undefined,
      description: `${name} live FM broadcast from ${item?.country || 'online'}.`,
    });
  }

  return results;
}

export async function fetchDefaultRadioStations(signal?: AbortSignal): Promise<RadioBrowserStation[]> {
  try {
    const endpoint = `${BASE_URL}/search?limit=35&hidebroken=true&is_https=true&order=clickcount&reverse=true`;
    const res = await fetch(endpoint, { signal });
    if (!res.ok) return RWANDA_VERIFIED_STATIONS;
    const data = await res.json();
    const global = normalizeStations(data).filter((s) => Boolean(s.favicon));
    // Always prioritize verified Rwandan stations first with real logos
    const rwUrls = new Set(RWANDA_VERIFIED_STATIONS.map((s) => s.url_resolved));
    return [...RWANDA_VERIFIED_STATIONS, ...global.filter((g) => !rwUrls.has(g.url_resolved))];
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
    return RWANDA_VERIFIED_STATIONS;
  }
}

export async function fetchRadioStationsByCountry(
  countryCode: string,
  signal?: AbortSignal
): Promise<RadioBrowserStation[]> {
  const code = countryCode.trim().toUpperCase();
  if (code === 'RW') {
    return RWANDA_VERIFIED_STATIONS;
  }
  if (!code || code === 'ALL') {
    return fetchDefaultRadioStations(signal);
  }
  const endpoint = `${BASE_URL}/bycountrycodeexact/${encodeURIComponent(code)}?limit=45&hidebroken=true&is_https=true&order=clickcount&reverse=true`;
  const res = await fetch(endpoint, { signal });
  if (!res.ok) {
    throw new Error(`Radio Browser API error (${res.status})`);
  }
  const data = await res.json();
  const list = normalizeStations(data);
  // Put stations with real logos first
  return list.sort((a, b) => Number(Boolean(b.favicon)) - Number(Boolean(a.favicon)));
}

export async function searchRadioStationsByName(
  query: string,
  signal?: AbortSignal
): Promise<RadioBrowserStation[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return RWANDA_VERIFIED_STATIONS;
  }
  const q = cleanQuery.toLowerCase();
  const localMatches = RWANDA_VERIFIED_STATIONS.filter(
    (s) =>
      s.name.toLowerCase().includes(q) ||
      (s.frequency || '').toLowerCase().includes(q) ||
      (s.region || '').toLowerCase().includes(q) ||
      s.tags.toLowerCase().includes(q)
  );

  try {
    const endpoint = `${BASE_URL}/byname/${encodeURIComponent(cleanQuery)}?limit=25&hidebroken=true&is_https=true`;
    const res = await fetch(endpoint, { signal });
    if (!res.ok) return localMatches;
    const data = await res.json();
    const remote = normalizeStations(data);
    const seen = new Set(localMatches.map((m) => m.url_resolved));
    return [...localMatches, ...remote.filter((r) => !seen.has(r.url_resolved))];
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
    return localMatches;
  }
}
