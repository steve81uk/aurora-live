import { useEffect, useState } from 'react';

export interface SpaceCoreDonkiFlare {
  id?: string;
  class?: string;
  beginTime?: string;
  source?: string;
  activeRegion?: number;
}

export interface SpaceCoreDonkiCme {
  id?: string;
  startTime?: string;
  type?: string;
  speed?: number;
  halfAngle?: number;
  longitude?: number;
  latitude?: number;
}

export interface SpaceCoreData {
  CurrentKP: number;
  SolarWind: {
    speed: number;
    density: number;
    bz: number;
    bt: number;
  };
  Status?: string;
  Trends?: {
    KP?: string;
    Wind?: string;
  };
  CMEArrivalHours?: number;
  History?: Array<{
    time: string;
    kp: number;
    speed: number;
  }>;
  DONKI?: {
    flare: SpaceCoreDonkiFlare[];
    cme: SpaceCoreDonkiCme[];
  };
  Starlink?: {
    count: number;
    sample: Array<{
      name?: string;
      norad?: number;
      epoch?: string;
      inclination?: number;
      raan?: number;
      meanMotion?: number;
    }>;
  };
  GeomagneticModel?: {
    model?: string;
    reference?: {
      lat?: number;
      lon?: number;
      name?: string;
    };
    field?: {
      declination?: number;
      inclination?: number;
      totalIntensity?: number;
      northIntensity?: number;
      eastIntensity?: number;
      verticalIntensity?: number;
    } | null;
  };
}

interface UseSpaceCoreDataReturn {
  data: SpaceCoreData | null;
  loading: boolean;
  error: string | null;
}

export function useSpaceCoreData(refreshMs = 120000): UseSpaceCoreDataReturn {
  const [data, setData] = useState<SpaceCoreData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const response = await fetch(`/live_data.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!response.ok) {
          throw new Error(`live_data.json unavailable (${response.status})`);
        }

        const payload = (await response.json()) as SpaceCoreData;
        if (!active) return;

        setData(payload);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unknown live data error');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void load();
    const timer = window.setInterval(() => {
      void load();
    }, refreshMs);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [refreshMs]);

  return { data, loading, error };
}
