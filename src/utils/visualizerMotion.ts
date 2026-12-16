export interface TiltVector {
  x: number;
  y: number;
}

export function clampTilt(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(-1, Math.min(1, v));
}

/**
 * Converts mobile gyroscope angles (gamma: left/right -90..90, beta: front/back -180..180)
 * centered around a natural ~42deg handheld viewing tilt into normalized [-1, 1] parallax axes.
 */
export function normalizeOrientationTilt(beta: number | null | undefined, gamma: number | null | undefined): TiltVector {
  const safeGamma = typeof gamma === 'number' && Number.isFinite(gamma) ? gamma : 0;
  const safeBeta = typeof beta === 'number' && Number.isFinite(beta) ? beta : 42;
  const x = clampTilt(safeGamma / 32);
  const y = clampTilt((safeBeta - 42) / 32);
  return { x, y };
}

/**
 * Converts pointer coordinates inside an element box into normalized [-1, 1] tilt axes.
 */
export function normalizePointerTilt(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): TiltVector {
  if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
  const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
  const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
  return { x: clampTilt(nx), y: clampTilt(ny) };
}

/**
 * Frame-rate-independent exponential smoothing for parallax motion.
 */
export function stepTiltSpring(current: TiltVector, target: TiltVector, dtSec: number): TiltVector {
  const dt = Math.max(0.001, Math.min(0.1, dtSec));
  const alpha = 1 - Math.exp(-dt * 8.5);
  return {
    x: clampTilt(current.x + (target.x - current.x) * alpha),
    y: clampTilt(current.y + (target.y - current.y) * alpha),
  };
}

/**
 * Maps elapsed seconds and cycle duration into a seamless [0, 2*PI) periodic phase
 * so visualizer waves loop cleanly with zero discontinuity at cycle boundaries.
 */
export function computeSmoothLoopPhase(elapsedSec: number, cycleDurationSec = 12): number {
  const dur = Math.max(0.5, Number.isFinite(cycleDurationSec) ? cycleDurationSec : 12);
  const safeElapsed = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  const wrapped = ((safeElapsed % dur) + dur) % dur;
  return (wrapped / dur) * Math.PI * 2;
}

/**
 * Applies circular multi-pass [0.25, 0.5, 0.25] spatial smoothing across spectrum bins
 * so visualizer curves stay silky and fluid with zero jagged spikes.
 */
export function smoothSpectrumBins(bins: readonly number[], passes = 2): number[] {
  const n = bins.length;
  if (n === 0) return [];
  let current = bins.map((v) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0));
  const count = Math.max(0, Math.min(6, Math.round(passes)));
  for (let p = 0; p < count; p += 1) {
    const next = new Array<number>(n);
    for (let i = 0; i < n; i += 1) {
      const prev = current[(i - 1 + n) % n];
      const curr = current[i];
      const nxt = current[(i + 1) % n];
      next[i] = prev * 0.25 + curr * 0.5 + nxt * 0.25;
    }
    current = next;
  }
  return current;
}

/**
 * Evaluates a silky low-harmonic periodic wave at normalized position u in [0, 1]
 * using integer harmonic multiples of loopPhase so u=0..1 and phase=0..2*PI close seamlessly.
 */
export function sampleChromeWaveAmplitude(
  u: number,
  loopPhase: number,
  layerIndex: number,
  energy: number,
): number {
  const clampedU = Math.max(0, Math.min(1, Number.isFinite(u) ? u : 0));
  const clampedE = Math.max(0, Math.min(1.5, Number.isFinite(energy) ? energy : 0.25));
  const phaseShift = layerIndex * 1.04719755; // pi/3 offset per glass layer
  const primary = Math.sin(clampedU * Math.PI * 2 + loopPhase + phaseShift);
  const harmonic2 = 0.36 * Math.cos(clampedU * Math.PI * 4 - loopPhase + phaseShift * 0.7);
  const harmonic3 = 0.12 * Math.sin(clampedU * Math.PI * 2 - loopPhase * 2 + phaseShift * 0.4);
  return (primary + harmonic2 + harmonic3) * (0.28 + clampedE * 0.52);
}
