export const CASSETTE_DIMENSIONS = {
  width: 3.3,
  height: 2.08,
  shellDepth: 0.44,
  bridgeDepth: 0.5,
  reelSpacingX: 0.72,
  reelOffsetY: -0.02,
} as const;

export interface CassetteOrbitState {
  yaw: number; // Continuous 360-deg Y rotation (radians)
  pitch: number; // X tilt (radians)
  roll: number; // Z subtle tilt (radians)
  dragYawVel: number;
  dragPitchOffset: number;
}

export function createInitialCassetteOrbit(): CassetteOrbitState {
  return {
    yaw: 0.42, // Starts angled slightly to immediately reveal 3D shell volume & depth
    pitch: 0.22,
    roll: -0.04,
    dragYawVel: 0,
    dragPitchOffset: 0,
  };
}

/**
 * Advances continuous 360-degree 3D cassette showcase rotation and spring-damped pitch.
 * Preserves full 2*PI orbital rotation when playing and supports manual pointer drag spin.
 */
export function stepCassetteOrbit(
  state: CassetteOrbitState,
  elapsedSec: number,
  dtSec: number,
  isPlaying: boolean,
  isDragging: boolean,
): CassetteOrbitState {
  const dt = Math.max(0.001, Math.min(0.5, Number.isFinite(dtSec) ? dtSec : 0.016));
  const t = Number.isFinite(elapsedSec) ? elapsedSec : 0;

  let nextYaw = state.yaw;
  let nextVel = state.dragYawVel;
  let nextPitchOffset = state.dragPitchOffset;

  if (!isDragging) {
    // 360-degree smooth showcase orbit (~7.1s per full revolution when playing, gentle drift when paused)
    const autoYawSpeed = isPlaying ? 0.88 : 0.22;
    nextYaw += (autoYawSpeed + nextVel) * dt;
    const damp = Math.exp(-dt * 4.5);
    nextVel *= damp;
    nextPitchOffset *= Math.exp(-dt * 3.8);
  }

  // Keep yaw bounded cleanly in [0, 2*PI)
  const twoPi = Math.PI * 2;
  nextYaw = ((nextYaw % twoPi) + twoPi) % twoPi;

  const basePitch = isPlaying ? 0.22 + Math.sin(t * 0.75) * 0.14 : 0.2;
  const targetPitch = Math.max(-0.65, Math.min(0.65, basePitch + nextPitchOffset));
  const pitchLerp = 1 - Math.exp(-dt * 8);
  const nextPitch = state.pitch + (targetPitch - state.pitch) * pitchLerp;

  const targetRoll = isPlaying ? Math.sin(t * 0.55) * 0.055 : -0.03;
  const nextRoll = state.roll + (targetRoll - state.roll) * pitchLerp;

  return {
    yaw: nextYaw,
    pitch: nextPitch,
    roll: nextRoll,
    dragYawVel: nextVel,
    dragPitchOffset: nextPitchOffset,
  };
}

/**
 * Advances tape reel rotation smoothly in radians.
 */
export function stepTapeSpoolAngle(currentRad: number, dtSec: number, isPlaying: boolean): number {
  if (!isPlaying) return currentRad;
  const dt = Math.max(0.001, Math.min(0.5, Number.isFinite(dtSec) ? dtSec : 0.016));
  return (currentRad + dt * 2.1) % (Math.PI * 2);
}

/**
 * Detects CPU-backed software WebGL renderers (SwiftShader, llvmpipe, softpipe)
 * so rendering stays crisp without blowing software frame budgets.
 */
export function detectSoftwareWebGLRenderer(rendererName: string | null | undefined): boolean {
  if (!rendererName) return false;
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererName);
}
