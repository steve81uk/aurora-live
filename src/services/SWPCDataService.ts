import { useMemo } from 'react';
import { useLiveSpaceWeather } from '../hooks/useLiveSpaceWeather';

export interface SWPCData {
  xray: {
    classification: string;
  };
  proton: {
    flux_10MeV: number;
    sstormLevel: string;
  };
}

function toSStormLevel(flux: number): string {
  if (flux >= 10000) return 'S5';
  if (flux >= 1000) return 'S4';
  if (flux >= 100) return 'S3';
  if (flux >= 10) return 'S2';
  if (flux >= 1) return 'S1';
  return 'S0';
}

export function useSWPC(): { data: SWPCData | null; isLoading: boolean; error: Error | null } {
  const { data, isLoading } = useLiveSpaceWeather();

  const mapped = useMemo<SWPCData | null>(() => {
    if (!data) return null;
    const flux = Math.max(0, (data.kpIndex ?? 0) * 2 + Math.max(0, -data.solarWind.bz) * 0.5);

    return {
      xray: {
        classification: data.solar.xrayFlux ?? 'B1.0',
      },
      proton: {
        flux_10MeV: flux,
        sstormLevel: toSStormLevel(flux),
      },
    };
  }, [data]);

  return { data: mapped, isLoading, error: null };
}
