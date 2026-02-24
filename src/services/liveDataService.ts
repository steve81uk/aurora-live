/**
 * Live Space Weather Data Service
 * Provides unified real-time data from multiple NOAA/NASA sources with auto-refresh
 * Implements 60-second polling with error fallbacks and caching
 */

export interface LiveSpaceWeatherData {
  kpIndex: number;
  solarWind: {
    speed: number;      // km/s
    density: number;    // particles/cm³
    temperature: number; // Kelvin
    bz: number;         // nanoTesla (IMF Bz component)
    bt: number;         // nanoTesla (IMF magnitude)
  };
  geomagnetic: {
    stormLevel: string; // 'quiet' | 'active' | 'minor' | 'moderate' | 'strong' | 'severe'
    planetaryA: number; // Planetary A-index
    dstIndex: number;   // Disturbance Storm Time (estimated)
  };
  solar: {
    solarFluxF107: number; // 10.7cm radio flux (SFU)
    sunspotNumber: number;
    xrayFlux: string;      // Class (A, B, C, M, X)
  };
  alerts: Array<{
    id: string;
    type: 'CME' | 'flare' | 'storm' | 'radiation';
    severity: 'watch' | 'warning' | 'alert';
    message: string;
    timestamp: string;
    localTime?: string;
  }>;
  timestamp: Date;
  dataQuality: 'excellent' | 'good' | 'degraded' | 'fallback';
}

// Singleton state for auto-refresh
let refreshInterval: number | null = null;
let currentData: LiveSpaceWeatherData | null = null;
let listeners: Array<(data: LiveSpaceWeatherData) => void> = [];
let isRefreshing = false;
const NOAA_BASE = import.meta.env.VITE_NOAA_PROXY_BASE || '/api/noaa';

async function fetchJsonWithFallback<T>(url: string, fallback: T): Promise<T> {
  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`Request failed (${response.status})`);
    }
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error(`Unexpected content type: ${contentType}`);
    }
    return (await response.json()) as T;
  } catch {
    return fallback;
  }
}

/**
 * Fetch real-time Kp Index from NOAA SWPC
 */
async function fetchKpData(): Promise<{ kp: number; planetaryA: number }> {
  const data = await fetchJsonWithFallback<any[]>(`${NOAA_BASE}/json/planetary_k_index_1m.json`, []);
  const latest = data[data.length - 1] || {};
  return {
    kp: parseFloat(latest.kp_index) || 3,
    planetaryA: parseFloat(latest.a_running) || 10
  };
}

/**
 * Fetch NOAA SWPC alerts (solar flares, geomagnetic storms, CMEs)
 */
async function fetchNOAAAlertsData(): Promise<Array<{
  id: string;
  type: 'CME' | 'flare' | 'storm' | 'radiation';
  severity: 'watch' | 'warning' | 'alert';
  message: string;
  timestamp: string;
  localTime: string;
}>> {
  const rawAlerts = await fetchJsonWithFallback<any[]>(`${NOAA_BASE}/products/alerts.json`, []);

  return rawAlerts.slice(0, 10).map((alert: any, index: number) => {
      // Determine type from message
      let type: 'CME' | 'flare' | 'storm' | 'radiation' = 'storm';
      const msg = alert.message?.toLowerCase() || '';
      if (msg.includes('flare') || msg.includes('x-ray')) type = 'flare';
      else if (msg.includes('cme') || msg.includes('coronal')) type = 'CME';
      else if (msg.includes('radiation') || msg.includes('proton')) type = 'radiation';
      
      // Determine severity
      let severity: 'watch' | 'warning' | 'alert' = 'watch';
      if (msg.includes('warning')) severity = 'warning';
      else if (msg.includes('alert')) severity = 'alert';
      
      // Convert UTC to local time
      const utcDate = new Date(alert.issue_datetime || Date.now());
      const localTime = utcDate.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
      
    return {
      id: `noaa-${index}-${Date.now()}`,
      type,
      severity,
      message: alert.message || 'Unknown alert',
      timestamp: alert.issue_datetime || new Date().toISOString(),
      localTime
    };
  });
}

/**
 * Fetch real-time Solar Wind data from NOAA
 */
async function fetchSolarWindData() {
  const data = await fetchJsonWithFallback<any[]>(`${NOAA_BASE}/json/rtsw/rtsw_wind_1m.json`, []);
  const latest = data[data.length - 1] || {};
  return {
    speed: parseFloat(latest.wind_speed) || 400,
    density: parseFloat(latest.density) || 5,
    temperature: parseFloat(latest.temperature) || 100000,
    bz: parseFloat(latest.bz) || 0,
    bt: parseFloat(latest.bt) || 5
  };
}

/**
 * Fetch Solar Activity data (F10.7, sunspot number, X-ray)
 */
async function fetchSolarActivity() {
  const [f107Data, xrayData] = await Promise.all([
    fetchJsonWithFallback<any[]>(`${NOAA_BASE}/json/f107_cm_flux.json`, []),
    fetchJsonWithFallback<any[]>(`${NOAA_BASE}/json/goes/primary/xray-flares-latest.json`, []),
  ]);
  const latestF107 = f107Data[f107Data.length - 1] || {};
  const latestXray = xrayData[xrayData.length - 1] || {};

  return {
    solarFluxF107: parseFloat(latestF107.flux) || 150,
    sunspotNumber: Math.floor((parseFloat(latestF107.flux) - 63) / 0.88) || 50,
    xrayFlux: latestXray?.current_class || 'A1.0'
  };
}

/**
 * Fetch active space weather alerts
 */
async function fetchAlerts() {
  const data = await fetchJsonWithFallback<any[]>(`${NOAA_BASE}/products/alerts.json`, []);
  return data.slice(0, 5).map((alert: any, idx: number) => ({
    id: `alert-${Date.now()}-${idx}`,
    type: categorizeAlert(alert.message),
    severity: determineSeverity(alert.message),
    message: alert.message,
    timestamp: alert.issue_datetime
  }));
}

function categorizeAlert(message: string): 'CME' | 'flare' | 'storm' | 'radiation' {
  const msg = message.toLowerCase();
  if (msg.includes('cme') || msg.includes('coronal')) return 'CME';
  if (msg.includes('flare') || msg.includes('x-ray')) return 'flare';
  if (msg.includes('geomagnetic') || msg.includes('storm')) return 'storm';
  if (msg.includes('radiation') || msg.includes('proton')) return 'radiation';
  return 'storm';
}

function determineSeverity(message: string): 'watch' | 'warning' | 'alert' {
  const msg = message.toLowerCase();
  if (msg.includes('watch')) return 'watch';
  if (msg.includes('warning')) return 'warning';
  if (msg.includes('alert')) return 'alert';
  return 'watch';
}

function getStormLevel(kp: number): string {
  if (kp < 4) return 'quiet';
  if (kp < 5) return 'active';
  if (kp < 6) return 'minor';
  if (kp < 7) return 'moderate';
  if (kp < 8) return 'strong';
  return 'severe';
}

function estimateDst(kp: number, solarWindSpeed: number, bz: number): number {
  // Rough estimation: DST ≈ -30 * (Kp - 3) - (bz < 0 ? bz * 10 : 0)
  const baseDst = -30 * Math.max(0, kp - 3);
  const bzContribution = bz < 0 ? bz * 10 : 0;
  return Math.max(-500, baseDst + bzContribution);
}

/**
 * Main fetch function - gets all data from multiple sources
 */
export async function fetchLiveSpaceWeather(): Promise<LiveSpaceWeatherData> {
  if (isRefreshing) {
    // Return cached data if refresh already in progress
    return currentData || getFallbackData();
  }
  
  isRefreshing = true;
  let dataQuality: 'excellent' | 'good' | 'degraded' | 'fallback' = 'excellent';
  
  try {
    // Fetch all data sources in parallel
    const [kpData, solarWind, solarActivity, alerts] = await Promise.allSettled([
      fetchKpData(),
      fetchSolarWindData(),
      fetchSolarActivity(),
      fetchNOAAAlertsData()
    ]);
    
    // Check data quality
    const failedSources = [kpData, solarWind, solarActivity, alerts].filter(
      result => result.status === 'rejected'
    ).length;
    
    if (failedSources === 0) dataQuality = 'excellent';
    else if (failedSources === 1) dataQuality = 'good';
    else if (failedSources === 2) dataQuality = 'degraded';
    else dataQuality = 'fallback';
    
    // Extract successful data or use defaults
    const kp = kpData.status === 'fulfilled' ? kpData.value : { kp: 3, planetaryA: 10 };
    const wind = solarWind.status === 'fulfilled' ? solarWind.value : { speed: 400, density: 5, temperature: 100000, bz: 0, bt: 5 };
    const solar = solarActivity.status === 'fulfilled' ? solarActivity.value : { solarFluxF107: 150, sunspotNumber: 50, xrayFlux: 'A1.0' };
    const alertsList = alerts.status === 'fulfilled' ? alerts.value : [];
    
    const newData: LiveSpaceWeatherData = {
      kpIndex: kp.kp,
      solarWind: wind,
      geomagnetic: {
        stormLevel: getStormLevel(kp.kp),
        planetaryA: kp.planetaryA,
        dstIndex: estimateDst(kp.kp, wind.speed, wind.bz)
      },
      solar: solar,
      alerts: alertsList,
      timestamp: new Date(),
      dataQuality
    };
    
    currentData = newData;
    isRefreshing = false;
    
    // Notify all listeners
    notifyListeners(newData);
    
    return newData;
    
  } catch (error) {
    console.error('Critical error fetching space weather:', error);
    isRefreshing = false;
    const fallback = getFallbackData();
    currentData = fallback;
    notifyListeners(fallback);
    return fallback;
  }
}

function getFallbackData(): LiveSpaceWeatherData {
  return {
    kpIndex: 3,
    solarWind: { speed: 400, density: 5, temperature: 100000, bz: 0, bt: 5 },
    geomagnetic: { stormLevel: 'quiet', planetaryA: 10, dstIndex: 0 },
    solar: { solarFluxF107: 150, sunspotNumber: 50, xrayFlux: 'A1.0' },
    alerts: [],
    timestamp: new Date(),
    dataQuality: 'fallback'
  };
}

/**
 * Start auto-refresh with 60-second interval
 */
export function startAutoRefresh(callback?: (data: LiveSpaceWeatherData) => void): void {
  if (callback && !listeners.includes(callback)) {
    listeners.push(callback);
  }

  if (refreshInterval) {
    return;
  }

  fetchLiveSpaceWeather();

  refreshInterval = setInterval(() => {
    fetchLiveSpaceWeather();
  }, 60000);

  console.log('🛰️ Live data auto-refresh started (60s interval)');
}

/**
 * Stop auto-refresh
 */
export function stopAutoRefresh(): void {
  if (refreshInterval) {
    clearInterval(refreshInterval);
    refreshInterval = null;
    console.log('⏹️ Live data auto-refresh stopped');
  }
}

/**
 * Subscribe to data updates
 */
export function subscribe(callback: (data: LiveSpaceWeatherData) => void): () => void {
  listeners.push(callback);
  
  // Return unsubscribe function
  return () => {
    listeners = listeners.filter(cb => cb !== callback);
  };
}

/**
 * Get current cached data (synchronous)
 */
export function getCurrentData(): LiveSpaceWeatherData | null {
  return currentData;
}

/**
 * Force immediate refresh
 */
export async function forceRefresh(): Promise<LiveSpaceWeatherData> {
  return fetchLiveSpaceWeather();
}

// Notify all listeners
function notifyListeners(data: LiveSpaceWeatherData): void {
  listeners.forEach(callback => {
    try {
      callback(data);
    } catch (error) {
      console.error('Listener error:', error);
    }
  });
}

/**
 * Check if there's an active solar flare
 */
export function isSolarFlareActive(data: LiveSpaceWeatherData | null): boolean {
  if (!data) return false;
  return data.alerts.some(alert => 
    (alert.type === 'flare' || alert.type === 'CME') && 
    alert.severity !== 'watch'
  );
}

// Clean up on module unload (browser only)
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    stopAutoRefresh();
  });
}
