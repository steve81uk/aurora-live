import { useMemo } from 'react';
import { useLiveSpaceWeather } from '../hooks/useLiveSpaceWeather';

export interface AuroraWindow {
  city: {
    name: string;
    lat: number;
    lon: number;
  };
  label: string;
}

const CITIES = [
  { name: 'Reykjavík', lat: 64.1466, lon: -21.9426 },
  { name: 'Tromsø', lat: 69.6496, lon: 18.956 },
  { name: 'Fairbanks', lat: 64.8378, lon: -147.7164 },
  { name: 'Aberdeen', lat: 57.1497, lon: -2.0943 },
  { name: 'Duluth', lat: 46.7867, lon: -92.1005 },
];

function visibilityLabel(kp: number): string {
  if (kp >= 7) return 'High confidence · now';
  if (kp >= 5) return 'Likely in 1–3h';
  if (kp >= 4) return 'Possible near magnetic midnight';
  return 'Low probability';
}

export function useAuroraWindows(): AuroraWindow[] {
  const { data } = useLiveSpaceWeather();

  return useMemo(() => {
    const kp = data?.kpIndex ?? 2;
    const minLat = Math.max(45, 67 - kp * 2.7);
    const label = visibilityLabel(kp);

    return CITIES
      .filter((city) => city.lat >= minLat)
      .map((city) => ({ city, label }));
  }, [data]);
}
