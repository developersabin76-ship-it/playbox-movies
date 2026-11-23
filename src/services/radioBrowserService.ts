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
}

export const RADIO_COUNTRY_OPTIONS = [
  { code: 'ALL', label: 'All Countries' },
  { code: 'RW', label: 'Rwanda' },
  { code: 'KE', label: 'Kenya' },
  { code: 'UG', label: 'Uganda' },
  { code: 'US', label: 'USA' },
  { code: 'GB', label: 'UK' },
] as const;

export type RadioCountryCode = (typeof RADIO_COUNTRY_OPTIONS)[number]['code'];

const BASE_URL = 'https://de1.api.radio-browser.info/json/stations';

function normalizeStations(raw: any[]): RadioBrowserStation[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const results: RadioBrowserStation[] = [];

  for (const item of raw) {
    const urlResolved = typeof item?.url_resolved === 'string' ? item.url_resolved.trim() : '';
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    if (!urlResolved || !name) continue;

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

    results.push({
      stationuuid: id,
      name,
      favicon: typeof item?.favicon === 'string' ? item.favicon.trim() : '',
      country: typeof item?.country === 'string' ? item.country.trim() : '',
      countrycode: typeof item?.countrycode === 'string' ? item.countrycode.trim() : undefined,
      tags: cleanTags,
      url_resolved: urlResolved,
      bitrate: typeof item?.bitrate === 'number' ? item.bitrate : undefined,
      codec: typeof item?.codec === 'string' ? item.codec : undefined,
    });
  }

  return results;
}

export async function fetchDefaultRadioStations(signal?: AbortSignal): Promise<RadioBrowserStation[]> {
  const endpoint = `${BASE_URL}/search?limit=40&hidebroken=true&is_https=true&order=clickcount&reverse=true`;
  const res = await fetch(endpoint, { signal });
  if (!res.ok) {
    throw new Error(`Radio Browser API error (${res.status})`);
  }
  const data = await res.json();
  return normalizeStations(data);
}

export async function fetchRadioStationsByCountry(
  countryCode: string,
  signal?: AbortSignal
): Promise<RadioBrowserStation[]> {
  const code = countryCode.trim().toUpperCase();
  if (!code || code === 'ALL') {
    return fetchDefaultRadioStations(signal);
  }
  const endpoint = `${BASE_URL}/bycountrycodeexact/${encodeURIComponent(code)}?limit=50&hidebroken=true&is_https=true`;
  const res = await fetch(endpoint, { signal });
  if (!res.ok) {
    throw new Error(`Radio Browser API error (${res.status})`);
  }
  const data = await res.json();
  return normalizeStations(data);
}

export async function searchRadioStationsByName(
  query: string,
  signal?: AbortSignal
): Promise<RadioBrowserStation[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return fetchDefaultRadioStations(signal);
  }
  const endpoint = `${BASE_URL}/byname/${encodeURIComponent(cleanQuery)}?limit=30&hidebroken=true&is_https=true`;
  const res = await fetch(endpoint, { signal });
  if (!res.ok) {
    throw new Error(`Radio Browser API error (${res.status})`);
  }
  const data = await res.json();
  return normalizeStations(data);
}
