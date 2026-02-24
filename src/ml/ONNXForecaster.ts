import { useMemo } from 'react';
import type { FeatureVector } from './types';

export interface ONNXForecastResult {
  kp: number[];
  uncertainty: number[];
}

export function useONNXForecast(features: FeatureVector | null): ONNXForecastResult | null {
  return useMemo(() => {
    if (!features) return null;

    const recentKp = features.kpIndex.at(-1) ?? 3;
    const recentBz = features.magneticFieldBz.at(-1) ?? 0;
    const trend = (features.kpIndex.at(-1) ?? recentKp) - (features.kpIndex.at(-6) ?? recentKp);
    const bzEffect = Math.max(0, -recentBz) * 0.08;

    const kp = [6, 12, 24].map((hours, i) => {
      const decay = Math.exp(-hours / 18);
      const projected = recentKp + trend * decay + bzEffect * (1 - i * 0.2);
      return Math.max(0, Math.min(9, projected));
    });

    const uncertainty = [0.35, 0.5, 0.75].map((base, i) => base + i * 0.12);

    return { kp, uncertainty };
  }, [features]);
}
