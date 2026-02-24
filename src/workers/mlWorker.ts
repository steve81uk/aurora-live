// simple web worker for lightweight trajectory simulation

type PlanetConfig = {
  mass?: number;
  semi_major_axis?: number;
  eccentricity?: number;
};

const planets: PlanetConfig[] = [];

function simulate(jd: number) {
  const t = jd * 0.01720209895;
  return planets.map((planet, index) => {
    const radius = planet.semi_major_axis ?? 1 + index * 0.4;
    const ecc = planet.eccentricity ?? 0.05;
    const x = radius * Math.cos(t + index) * (1 - ecc);
    const z = radius * Math.sin(t + index);
    const y = 0;
    return { x, y, z };
  });
}

onmessage = (e: MessageEvent) => {
  const { type, payload } = e.data as { type: string; payload: any };

  if (type === 'init') {
    planets.length = 0;
    if (Array.isArray(payload?.planets)) {
      payload.planets.forEach((p: PlanetConfig) => planets.push(p));
    }
    postMessage({ type: 'ready' });
  }

  if (type === 'simulate') {
    const positions = simulate(payload?.jd ?? 0);
    postMessage({ type: 'result', positions });
  }
};
