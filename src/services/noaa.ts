import type { KpIndexData, SolarWind, ForecastData } from '../types/aurora';

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const cache = new Map<string, CacheEntry<any>>();
const CACHE_DURATION = 15 * 60 * 1000; // 15 minutes

const MOCK_KP_DATA: KpIndexData = {
  id: 'mock-kp',
  timestamp: new Date().toISOString(),
  kpValue: 4.6,
  status: 'unsettled'
};

const MOCK_SOLAR_WIND: SolarWind = {
  speed: 450,
  density: 5.0,
  bz: -3.5
};

const MOCK_FORECAST_DATA: ForecastData = {
  current: {
    id: 'mock-kp-current',
    timestamp: new Date().toISOString(),
    kpValue: 4.6,
    status: 'unsettled'
  },
  prediction: Array.from({ length: 8 }, (_, idx) => ({
    id: `mock-kp-pred-${idx}`,
    timestamp: new Date(Date.now() + idx * 3 * 60 * 60 * 1000).toISOString(),
    kpValue: 4.6 + (Math.random() - 0.5) * 2,
    status: getKpStatus(4.6 + (Math.random() - 0.5) * 2)
  }))
};

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  
  const now = Date.now();
  if (now - entry.timestamp > CACHE_DURATION) {
    cache.delete(key);
    return null;
  }
  
  return entry.data;
}

function setCache<T>(key: string, data: T): void {
  cache.set(key, { data, timestamp: Date.now() });
}

const SWPC = 'https://services.swpc.noaa.gov/';

// NOAA has served these products both as header-row arrays ([["time_tag","Kp",...],[...]]) and as
// object arrays ([{time_tag, Kp, ...}]); the object form is current. Accept either.
type Row = Record<string, unknown>;
function rows(raw: unknown): Row[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new Error('empty NOAA response');
  if (Array.isArray(raw[0])) {
    const [head, ...body] = raw as unknown[][];
    return body.map((r) => Object.fromEntries((head as string[]).map((k, i) => [k, r[i]])));
  }
  return raw as Row[];
}
const num = (v: unknown) => (typeof v === 'number' ? v : parseFloat(String(v)));

async function getJson(path: string): Promise<unknown> {
  const response = await fetch(SWPC + path);
  if (!response.ok) throw new Error(`${path}: ${response.status} ${response.statusText}`);
  return response.json();
}

function kpRow(time: string, kp: number, id: string): KpIndexData {
  return { id, timestamp: time, kpValue: Math.round(kp * 100) / 100, status: getKpStatus(kp) };
}

export async function fetchKpIndex(): Promise<KpIndexData> {
  const cacheKey = 'kp-index';
  const cached = getCached<KpIndexData>(cacheKey);
  if (cached) return cached;

  try {
    // measured live value: NOAA's 1-minute estimated planetary Kp
    const latest = rows(await getJson('json/planetary_k_index_1m.json')).at(-1)!;
    const kp = num(latest.estimated_kp ?? latest.kp_index);
    if (!Number.isFinite(kp)) throw new Error('Invalid Kp value');
    const kpData = kpRow(String(latest.time_tag), kp, `kp-${Date.now()}`);
    setCache(cacheKey, kpData);
    return kpData;
  } catch (error) {
    console.warn('API failed, using mock Kp data:', error instanceof Error ? error.message : 'Unknown error');
    return MOCK_KP_DATA;
  }
}

export async function fetchSolarWind(): Promise<SolarWind> {
  const cacheKey = 'solar-wind';
  const cached = getCached<SolarWind>(cacheKey);
  if (cached) return cached;

  try {
    // real-time solar wind (these JSON feeds send CORS headers; products/solar-wind/*.json do not).
    // Several spacecraft report at once; 'active' marks the one NOAA is using.
    const [plasma, mag] = await Promise.all([getJson('json/rtsw/rtsw_wind_1m.json'), getJson('json/rtsw/rtsw_mag_1m.json')]);
    const live = (raw: unknown, key: string) =>
      rows(raw).find((r) => r.active && r[key] != null && Number.isFinite(num(r[key])));
    const p = live(plasma, 'proton_speed');
    const m = live(mag, 'bz_gsm');
    if (!p || !m) throw new Error('no active solar wind sample');
    const solarWind: SolarWind = { speed: num(p.proton_speed), density: num(p.proton_density), bz: num(m.bz_gsm) };
    setCache(cacheKey, solarWind);
    return solarWind;
  } catch (error) {
    console.warn('API failed, using mock solar wind data:', error instanceof Error ? error.message : 'Unknown error');
    return MOCK_SOLAR_WIND;
  }
}

export async function fetchAuroraForecast(): Promise<ForecastData> {
  const cacheKey = 'aurora-forecast';
  const cached = getCached<ForecastData>(cacheKey);
  if (cached) return cached;

  try {
    // 3-hour Kp: 'observed' rows are measured; 'estimated' (period in progress) and 'predicted' are forecasts
    const all = rows(await getJson('products/noaa-planetary-k-index-forecast.json'));
    const observed = all.filter((r) => r.observed === 'observed');
    const current = observed.at(-1);
    if (!current) throw new Error('no observed Kp');
    const ahead = all.filter((r) => String(r.time_tag) > String(current.time_tag)).slice(0, 8);
    const forecastData: ForecastData = {
      current: kpRow(String(current.time_tag), num(current.kp), `kp-current-${Date.now()}`),
      prediction: ahead.map((r, idx) => kpRow(String(r.time_tag), num(r.kp), `kp-pred-${idx}`)),
    };
    setCache(cacheKey, forecastData);
    return forecastData;
  } catch (error) {
    console.warn('API failed, using mock forecast data:', error instanceof Error ? error.message : 'Unknown error');
    return MOCK_FORECAST_DATA;
  }
}

function getKpStatus(kpValue: number): string {
  if (kpValue < 4) return 'quiet';
  if (kpValue < 5) return 'unsettled';
  if (kpValue < 6) return 'active';
  if (kpValue < 7) return 'minor storm';
  if (kpValue < 8) return 'moderate storm';
  if (kpValue < 9) return 'strong storm';
  return 'severe storm';
}
