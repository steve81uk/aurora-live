import React, { useEffect, useRef, useState } from 'react';

interface MapHeatmapProps {
  auroraCoords: number[][]; // [lon, lat]
  intensity?: number;
}

export function MapHeatmap({ auroraCoords, intensity = 0.5 }: MapHeatmapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mapImg, setMapImg] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = new Image();
    img.src = '/assets/world_map.jpg'; // ensure this exists
    img.onload = () => setMapImg(img);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas?.getContext('2d');
    if (!ctx || !mapImg) return;
    const w = canvas.width;
    const h = canvas.height;
    // draw map
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(mapImg, 0, 0, w, h);
    // draw heat polygon
    if (auroraCoords.length) {
      ctx.fillStyle = `rgba(239,68,68,${intensity})`;
      ctx.beginPath();
      auroraCoords.forEach(([lon, lat], idx) => {
        const x = ((lon + 180) / 360) * w;
        const y = ((90 - lat) / 180) * h;
        if (idx === 0) ctx.moveTo(x,y);
        else ctx.lineTo(x,y);
      });
      ctx.closePath();
      ctx.fill();
    }
  }, [auroraCoords, mapImg, intensity]);

  return <canvas ref={canvasRef} width={300} height={150} className="border-2 border-cyan-500" />;
}