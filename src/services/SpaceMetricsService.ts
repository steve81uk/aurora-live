export interface CoherenceInput {
  timestamp: number;
  speed: number;
  density: number;
  bz: number;
  bt: number;
}

export function coherenceIndex(input: CoherenceInput, kp: number, xrayNumeric: number, protonFlux: number): number {
  const speedScore = Math.min(1, Math.max(0, (input.speed - 300) / 500));
  const densityScore = Math.min(1, Math.max(0, input.density / 30));
  const bzScore = Math.min(1, Math.max(0, -input.bz / 20));
  const btScore = Math.min(1, Math.max(0, input.bt / 30));
  const kpScore = Math.min(1, Math.max(0, kp / 9));
  const xrayScore = Math.min(1, Math.max(0, xrayNumeric / 10));
  const protonScore = Math.min(1, Math.max(0, protonFlux / 1000));

  const weighted = (
    speedScore * 0.18 +
    densityScore * 0.12 +
    bzScore * 0.22 +
    btScore * 0.12 +
    kpScore * 0.2 +
    xrayScore * 0.08 +
    protonScore * 0.08
  );

  return Math.round(weighted * 100);
}
