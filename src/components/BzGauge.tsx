import { useSpaceState } from '../services/DataBridge';

export function BzGauge() {
  const { spaceState } = useSpaceState();
  const bz = spaceState?.solar?.solarWind?.bz ?? 0;
  const pct = Math.min(100, Math.abs(bz) * 10);
  const color = bz < -5 ? 'bg-red-500' : bz < 0 ? 'bg-orange-500' : 'bg-cyan-500';

  return (
    <div className="w-24">
      <div className="text-[9px] font-mono text-gray-500 uppercase tracking-widest mb-1">Bz Gauge</div>
      <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
        <div className={`h-full ${color} rounded-full transition-all`} style={{ inlineSize: `${pct}%` }} />
      </div>
    </div>
  );
}
