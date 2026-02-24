import { useState, useEffect } from 'react';

type JPLRecord = {
  body: string;
  x: number;
  y: number;
  z: number;
  datetime_str: string;
};

export function useJPLVectors(pollInterval: number = 60 * 60 * 1000) {
  const [vectors, setVectors] = useState<JPLRecord[]>([]);
  const [lastUpdate, setLastUpdate] = useState<number>(0);

  const fetchData = async () => {
    try {
      const res = await fetch('/jpl_vectors.json?t=' + Date.now());
      if (!res.ok) throw new Error(res.statusText);
      const data: JPLRecord[] = await res.json();
      setVectors(data);
      setLastUpdate(Date.now());
    } catch (err) {
      console.warn('failed to load JPL vectors', err);
    }
  };

  useEffect(() => {
    fetchData();
    const iv = setInterval(fetchData, pollInterval);
    return () => clearInterval(iv);
  }, [pollInterval]);

  return { vectors, lastUpdate };
}