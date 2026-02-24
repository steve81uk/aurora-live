import { useMemo } from 'react';
import { useLiveSpaceWeather } from '../hooks/useLiveSpaceWeather';

export interface DONKIEvent {
  id: string;
  time: string;
  message: string;
}

export function useDONKI(): { events: DONKIEvent[] } {
  const { data } = useLiveSpaceWeather();

  const events = useMemo<DONKIEvent[]>(() => {
    if (!data) return [];

    const alertEvents = data.alerts.map((a) => ({
      id: a.id,
      time: a.timestamp,
      message: `[${a.type.toUpperCase()}] ${a.message}`,
    }));

    return alertEvents.slice(0, 30);
  }, [data]);

  return { events };
}
