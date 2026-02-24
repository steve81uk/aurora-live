import { useEffect, useState } from 'react';

interface JPLRecord { body: string; x: number; y: number; z: number; datetime_str: string; }

export interface Anomaly {
  body: string;
  delta: number;
}

export function useAnomalyDetector(jplVectors: JPLRecord[] = []) {
  const [anomaly, setAnomaly] = useState<Anomaly | null>(null);

  useEffect(() => {
    if (!jplVectors.length) return;
    const latest = jplVectors[jplVectors.length - 1];
    const same = jplVectors.filter(r => r.body === latest.body);
    if (same.length >= 2) {
      const prev = same[same.length - 2];
      const r1 = Math.hypot(prev.x, prev.y, prev.z);
      const r2 = Math.hypot(latest.x, latest.y, latest.z);
      const diff = Math.abs(r2 - r1);
      // threshold of 0.0005 AU ~ 75k km
      if (diff > 0.0005) {
        setAnomaly({ body: latest.body, delta: diff });
      } else {
        setAnomaly(null);
      }
    }
  }, [jplVectors]);

  return anomaly;
}