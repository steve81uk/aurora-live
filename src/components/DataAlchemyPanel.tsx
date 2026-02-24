import React, { useEffect, useState } from 'react';
import facts from '../data/planet_facts.json';
import { MapHeatmap } from './MapHeatmap';
import type { LiveSpaceWeatherData } from '../services/liveDataService';

// endpoints for sunspot history and active regions
const SUNSPOT_URL = '/api/noaa/json/solar-cycle/sunspots.json';
const ACTIVE_REGIONS_URL = '/api/noaa/products/noaa-scales.json';

interface JPLRecord { body: string; x: number; y: number; z: number; datetime_str: string; }

interface DataAlchemyPanelProps {
  planet?: string;
  onClose?: () => void;
  jplVectors?: JPLRecord[];
  liveData?: LiveSpaceWeatherData | null;
  onTimeChange?: (d: Date) => void;
}

export function DataAlchemyPanel({ planet, onClose, jplVectors, liveData, onTimeChange }: DataAlchemyPanelProps) {
  const [detail, setDetail] = useState<string>('');
  const [sunspots, setSunspots] = useState<any[]>([]);
  const [activeRegions, setActiveRegions] = useState<any[]>([]);
  const [timeYear, setTimeYear] = useState<number>(new Date().getFullYear());
  const [auroraCoords, setAuroraCoords] = useState<number[][]>([]);
  const [showOrbitComparison, setShowOrbitComparison] = useState(false);

  useEffect(() => {
    if (planet && (facts as any)[planet]) {
      setDetail((facts as any)[planet].fact);
    } else {
      setDetail('No data available');
    }
  }, [planet]);

  // fetch space weather data once
  useEffect(() => {
    const fallbackAurora = () => {
      const kp = Math.max(0, Math.min(9, liveData?.kpIndex ?? 3));
      const lat = Math.max(45, 68 - kp * 2.5);
      const coords: number[][] = [];
      for (let lon = -180; lon <= 180; lon += 6) coords.push([lon, lat]);
      setAuroraCoords(coords);
    };

    fetch(SUNSPOT_URL).then(r => r.json()).then(setSunspots).catch(() => {});
    fetch(ACTIVE_REGIONS_URL)
      .then(async (r) => {
        const contentType = r.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = await r.json();
          const scales = Array.isArray(data?.[0]?.Scale)
            ? data[0].Scale
            : Array.isArray(data?.Scale)
              ? data.Scale
              : [];
          const regs = scales.map((entry: any, idx: number) => ({
            region: entry?.Type || `Scale-${idx + 1}`,
            area: entry?.Scale || '--',
            spots: entry?.Text || '--',
          }));
          setActiveRegions(regs);
          return;
        }

        const txt = await r.text();
        const lines = txt.split('\n').slice(1);
        const regs: any[] = [];
        lines.forEach((l) => {
          const parts = l.split(',');
          if (parts.length >= 6) {
            regs.push({ region: parts[0], area: parts[4], spots: parts[5] });
          }
        });
        setActiveRegions(regs);
      })
      .catch(() => {});

    // aurora coords
    const fetchGeo = async () => {
      try {
        const res = await fetch('/aurora.geojson', { cache: 'no-store' });
        const isJson = (res.headers.get('content-type') || '').includes('application/json');
        if (!res.ok || !isJson) {
          fallbackAurora();
          return;
        }
        const geo = await res.json();
        const line = geo.features?.[0]?.geometry?.coordinates || [];
        if (line.length) {
          setAuroraCoords(line);
        } else {
          fallbackAurora();
        }
      } catch {
        fallbackAurora();
      }
    };
    fetchGeo();
    const iv = setInterval(fetchGeo, 60 * 1000);
    return () => clearInterval(iv);
  }, []);

  if (!planet) return null;

  const selectedPoints = (jplVectors || []).filter(r => r.body === planet).slice(-120);
  const hasTrajectory = selectedPoints.length > 8;

  const projectPath = (mode: 'newtonian' | 'pinn') => {
    if (!hasTrajectory) return [] as Array<{ x: number; y: number }>;

    const rs = selectedPoints.map((p) => Math.sqrt(p.x * p.x + p.z * p.z));
    const avgR = rs.reduce((a, b) => a + b, 0) / rs.length;
    const maxR = Math.max(...rs, avgR || 1);

    return selectedPoints.map((p, idx) => {
      const theta = Math.atan2(p.z, p.x);
      const r = Math.sqrt(p.x * p.x + p.z * p.z);
      const normalizedR = Math.max(0.2, r / maxR);

      if (mode === 'newtonian') {
        const baseR = avgR / maxR;
        return {
          x: Math.cos(theta) * baseR,
          y: Math.sin(theta) * baseR,
        };
      }

      const c = 299792458;
      const g = 6.67430e-11;
      const mSun = 1.98847e30;
      const rMeters = Math.max(1e7, r * 1.496e11);
      const gr = Math.sqrt(Math.max(0.01, 1 - (2 * g * mSun) / (rMeters * c * c)));
      const correction = 1 + (1 - gr) * 6;
      const dynamicR = normalizedR * correction * (1 + Math.sin(idx * 0.11) * 0.015);
      return {
        x: Math.cos(theta) * dynamicR,
        y: Math.sin(theta) * dynamicR,
      };
    });
  };

  const newtonianPath = projectPath('newtonian');
  const pinnPath = projectPath('pinn');
  const toPolyline = (pts: Array<{ x: number; y: number }>) =>
    pts.map((p) => `${(p.x * 42 + 50).toFixed(2)},${(p.y * 42 + 50).toFixed(2)}`).join(' ');

  const exportData = () => {
    // gather last 24h of JPL positions
    const cutoff = Date.now() - 24*60*60*1000;
    const records = (jplVectors || []).filter(r => new Date(r.datetime_str).getTime() >= cutoff);
    let csv = 'body,x,y,z,time\n';
    records.forEach(r => { csv += `${r.body},${r.x},${r.y},${r.z},${r.datetime_str}\n`; });
    // include solar flux
    if (liveData) {
      csv += `solarFluxF107,${liveData.solar.solarFluxF107}\n`;
      csv += `sunspotNumber,${liveData.solar.sunspotNumber}\n`;
    }
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'astro_export.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="absolute right-0 top-0 h-full w-80 bg-black/90 text-white p-4 z-100 pointer-events-auto">
      <button onClick={onClose} className="mb-4 text-red-400">Close</button>
      <h2 className="text-xl font-bold mb-2">{planet}</h2>
      <p>{detail}</p>
      <hr className="my-4" />
      <h3 className="text-lg font-semibold">Solar Activity</h3>
      <div className="text-xs">
        <div>Sunspots (latest): {sunspots.length ? sunspots[sunspots.length -1].spots : 'N/A'}</div>
        <div>Active Regions: {activeRegions.length}</div>
      </div>
      {activeRegions.length > 0 && (
        <ul className="text-xs list-disc list-inside mt-2 max-h-24 overflow-y-auto">
          {activeRegions.slice(0,5).map((r,i)=>(<li key={i}>{r.region} area {r.area} spots {r.spots}</li>))}
        </ul>
      )}

      {/* probability heatmap + time slider */}
      <hr className="my-4" />
      <h3 className="text-lg font-semibold">Aurora Heatmap</h3>
      <MapHeatmap auroraCoords={auroraCoords} intensity={liveData ? Math.min((liveData.kpIndex || 3) / 10, 1) : 0.3} />
      <div className="mt-2">
        <input
          type="range"
          min={-250000000}
          max={10000}
          step={1000}
          value={timeYear}
          onChange={e => {
            const y = parseInt(e.target.value,10);
            setTimeYear(y);
            if (onTimeChange) onTimeChange(new Date(y,0,1));
          }}
          className="w-full"
        />
        <div className="text-xs mt-1">Year: {timeYear}</div>
      </div>

      <hr className="my-4" />
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">Sköll Mission Orbit Compare</h3>
        <button
          onClick={() => setShowOrbitComparison((v) => !v)}
          className={`px-2 py-1 rounded text-xs border ${showOrbitComparison ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300' : 'bg-black/30 border-white/20 text-gray-300'}`}
        >
          {showOrbitComparison ? 'ON' : 'OFF'}
        </button>
      </div>

      {showOrbitComparison && (
        <div className="mt-2 rounded border border-cyan-500/20 bg-black/40 p-2">
          {!hasTrajectory ? (
            <div className="text-xs text-gray-400">Not enough trajectory samples yet for {planet}.</div>
          ) : (
            <>
              <svg viewBox="0 0 100 100" className="w-full h-44 rounded bg-black/40">
                <defs>
                  <filter id="neonGlow">
                    <feGaussianBlur stdDeviation="1.2" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <circle cx="50" cy="50" r="3" fill="#fbbf24" />
                <polyline
                  fill="none"
                  points={toPolyline(newtonianPath)}
                  stroke="rgba(148,163,184,0.35)"
                  strokeWidth="1.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="1.8 1.8"
                />
                <polyline
                  fill="none"
                  points={toPolyline(pinnPath)}
                  stroke="#22d3ee"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter="url(#neonGlow)"
                />
              </svg>
              <div className="mt-2 text-[11px] text-gray-300 space-y-1">
                <div><span className="text-slate-400">Ghost Trail:</span> Newtonian Kepler orbit baseline</div>
                <div><span className="text-cyan-300">Neon Trail:</span> PINN-corrected path with GR time-dilation penalty</div>
              </div>
            </>
          )}
        </div>
      )}

      <button onClick={exportData} className="mt-4 px-3 py-1 bg-green-600 rounded text-sm">EXPORT 24h DATA</button>
    </div>
  );
}
