import { useEffect, useRef } from 'react';

export function useCMEAudio(active: boolean) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio('/sounds/cme_alert.mp3');
      audioRef.current.loop = true;
    }
    if (active) {
      audioRef.current.play().catch(() => {});
    } else {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [active]);
  return null;
}