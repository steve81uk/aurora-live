import { useMemo } from 'react';
import { useSpaceState } from '../services/DataBridge';

export function ExoPhysicsPanel() {
  const { spaceState } = useSpaceState();

  const metrics = useMemo(() => {
    const speed = spaceState?.solar?.solarWind?.speed ?? 400;
    const bz = spaceState?.solar?.solarWind?.bz ?? 0;
    const kp = spaceState?.solar?.kpIndex ?? 3;

    const dragIndex = Math.max(0, Math.min(100, ((speed - 300) / 5) + kp * 4));
    const magnetopauseRE = Math.max(6, 12 - kp * 0.6 + Math.max(0, bz) * 0.1);
    const chargingRisk = Math.max(0, Math.min(100, kp * 9 + Math.max(0, -bz) * 3));

    return {
      dragIndex,
      magnetopauseRE,
      chargingRisk,
    };
  }, [spaceState]);

  return (
    <div className="rounded-lg border border-purple-500/20 bg-black/30 p-3 font-mono">
      <div className="text-[10px] text-purple-300 uppercase tracking-widest mb-2">Exo-Physics Engine</div>
      <div className="space-y-1.5 text-[11px]">
        <div className="flex justify-between"><span className="text-gray-500">Drag Index</span><span>{metrics.dragIndex.toFixed(0)}%</span></div>
        <div className="flex justify-between"><span className="text-gray-500">Magnetopause</span><span>{metrics.magnetopauseRE.toFixed(1)} RE</span></div>
        <div className="flex justify-between"><span className="text-gray-500">Charging Risk</span><span>{metrics.chargingRisk.toFixed(0)}%</span></div>
      </div>
    </div>
  );
}
