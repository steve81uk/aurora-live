import { useRef, useEffect, useState } from 'react';
import { useSpaceState } from '../services/DataBridge';
import type { FeatureVector } from '../ml/types';

const WINDOW = 24;

function padOrSlice(arr: number[]): number[] {
  if (arr.length >= WINDOW) return arr.slice(-WINDOW);
  const padVal = arr[0] ?? 0;
  return [...Array(WINDOW - arr.length).fill(padVal), ...arr];
}

export function useLiveFeatureVector(): FeatureVector | null {
  const { spaceState } = useSpaceState();

  const speedBuf = useRef<number[]>([]);
  const densityBuf = useRef<number[]>([]);
  const bzBuf = useRef<number[]>([]);
  const btBuf = useRef<number[]>([]);
  const kpBuf = useRef<number[]>([]);
  const newellBuf = useRef<number[]>([]);
  const alfvenBuf = useRef<number[]>([]);

  const [vector, setVector] = useState<FeatureVector | null>(null);

  useEffect(() => {
    try {
      if (!spaceState) return;
      const sw = spaceState.solar?.solarWind;
      if (!sw) return;

      const kp = Number.isFinite(spaceState.solar?.kpIndex) ? Number(spaceState.solar?.kpIndex) : 3;
      const bt = Number.isFinite(sw.bt) ? sw.bt : 5;
      const bz = Number.isFinite(sw.bz) ? sw.bz : 0;
      const speed = Number.isFinite(sw.speed) ? sw.speed : 400;
      const density = Number.isFinite(sw.density) ? sw.density : 5;

      const cosTheta = bt > 0 ? bz / bt : 0;
      const sinHalf = Math.sqrt(Math.max(0, (1 - cosTheta) / 2));
      const newell = Math.pow(speed, 4 / 3) * Math.pow(bt, 2 / 3) * Math.pow(sinHalf, 8);

      const alfven = bt > 0 && density > 0
        ? (bt * 1e-9) / Math.sqrt(1.257e-6 * density * 1.67e-27 * 1e6) / 1000
        : 50;

      speedBuf.current = [...speedBuf.current, speed].slice(-WINDOW);
      densityBuf.current = [...densityBuf.current, density].slice(-WINDOW);
      bzBuf.current = [...bzBuf.current, bz].slice(-WINDOW);
      btBuf.current = [...btBuf.current, bt].slice(-WINDOW);
      kpBuf.current = [...kpBuf.current, kp].slice(-WINDOW);
      newellBuf.current = [...newellBuf.current, newell].slice(-WINDOW);
      alfvenBuf.current = [...alfvenBuf.current, alfven].slice(-WINDOW);

      const now = new Date();
      setVector({
        solarWindSpeed: padOrSlice(speedBuf.current),
        solarWindDensity: padOrSlice(densityBuf.current),
        magneticFieldBz: padOrSlice(bzBuf.current),
        magneticFieldBt: padOrSlice(btBuf.current),
        kpIndex: padOrSlice(kpBuf.current),
        newellCouplingHistory: padOrSlice(newellBuf.current),
        alfvenVelocityHistory: padOrSlice(alfvenBuf.current),
        syzygyIndex: 0.3,
        jupiterSaturnAngle: 0.5,
        solarRotationPhase: (Date.now() / (27 * 24 * 60 * 60 * 1000)) % 1,
        solarCyclePhase: 0.6,
        timeOfYear: now.getMonth() / 12,
      });
    } catch (error) {
      console.warn('Live feature vector update skipped due to malformed input', error);
    }
  }, [spaceState]);

  return vector;
}
