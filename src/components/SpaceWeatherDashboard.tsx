import React, { useEffect, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface FluxPoint { time: string; flux: number; }

export function SpaceWeatherDashboard() {
  const [data, setData] = useState<FluxPoint[]>([]);

  const fetchFlux = async () => {
    try {
      const resp = await fetch('/api/noaa/json/goes/primary/xray-1-day.json');
      if (!resp.ok) throw new Error('fetch failed');
      const arr = await resp.json();
      const points: FluxPoint[] = arr.map((d: any) => ({
        time: new Date(d.time_tag).toLocaleTimeString('en-US', {hour: '2-digit', minute: '2-digit'}),
        flux: parseFloat(d.flux)
      }));
      setData(points);
    } catch (err) {
      console.warn('space weather fetch failed', err);
    }
  };

  useEffect(() => {
    fetchFlux();
    const iv = setInterval(fetchFlux, 5 * 60 * 1000);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="w-full h-40 bg-black/70 p-2 rounded">
      <h4 className="text-sm text-cyan-300 mb-1">X-ray Flux (24h)</h4>
      <ResponsiveContainer width="100%" height="80%">
        <LineChart data={data} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#333" />
          <XAxis dataKey="time" tick={{ fill: '#ccc' }} />
          <YAxis tick={{ fill: '#ccc' }} />
          <Tooltip contentStyle={{ backgroundColor: '#222', borderColor: '#444' }} />
          <Line type="monotone" dataKey="flux" stroke="#ff0" dot={false} strokeWidth={2} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}