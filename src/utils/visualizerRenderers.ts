import type { VisualizerPalette } from './visualizerCatalog';

export interface StarNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

export interface RippleItem {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  speed: number;
  colorIdx: number;
}

export interface ShockRing {
  r: number;
  alpha: number;
  width: number;
  speed: number;
  colorIdx: number;
}

export interface VortexParticle {
  angle: number;
  radius: number;
  speed: number;
  size: number;
  arm: number;
  colorIdx: number;
}

export interface EmberParticle {
  x: number;
  y: number;
  vy: number;
  sway: number;
  phase: number;
  size: number;
  life: number;
  colorIdx: number;
}

export interface VisualizerScratch {
  peaks: number[];
  stars: StarNode[];
  ripples: RippleItem[];
  shockRings: ShockRing[];
  vortex: VortexParticle[];
  embers: EmberParticle[];
  lastBeatSpawn: number;
  lastRippleSpawn: number;
  spinAngle: number;
  terrainOffset: number;
  smoothedBins: number[];
  rawBins: number[];
  prevBass: number;
  beatDecay: number;
}

export interface VisualizerFrameState {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  t: number; // seconds elapsed
  dt: number; // delta seconds (clamped <= 0.05)
  bins: number[]; // smoothed 0..1 array (64)
  bass: number; // 0..1
  mid: number; // 0..1
  treble: number; // 0..1
  energy: number; // 0..1
  vibeEnergy: number; // 0.25..1
  beat: number; // 0..1 transient impulse
  isPlaying: boolean;
  compact: boolean;
  palette: VisualizerPalette;
  reducedMotion: boolean;
  scratch: VisualizerScratch;
}

type VisualizerRenderer = (s: VisualizerFrameState) => void;

const rgbaCache = new Map<string, string>();
function rgba(hex: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, Math.round(alpha * 100) / 100));
  const key = `${hex}:${a}`;
  const hit = rgbaCache.get(key);
  if (hit) return hit;
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const out = `rgba(${r},${g},${b},${a})`;
  if (rgbaCache.size < 1600) rgbaCache.set(key, out);
  return out;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function pickPaletteColor(p: VisualizerPalette, idx: number): string {
  const arr = [p.primary, p.secondary, p.accent, p.highlight];
  return arr[((idx % arr.length) + arr.length) % arr.length];
}

function sampleBin(bins: number[], u: number): number {
  const len = bins.length;
  if (len === 0) return 0;
  const pos = Math.max(0, Math.min(len - 1, u * (len - 1)));
  const i0 = Math.floor(pos);
  const i1 = Math.min(len - 1, i0 + 1);
  const f = pos - i0;
  return bins[i0] + (bins[i1] - bins[i0]) * f;
}

export function createVisualizerScratch(binCount = 64): VisualizerScratch {
  const rand = seededRand(6062026);
  const stars: StarNode[] = Array.from({ length: 48 }, () => ({
    x: rand(),
    y: rand(),
    vx: (rand() - 0.5) * 0.04,
    vy: (rand() - 0.5) * 0.04,
    size: 1.2 + rand() * 2.2,
    phase: rand() * Math.PI * 2,
  }));
  const ripples: RippleItem[] = Array.from({ length: 6 }, (_, i) => ({
    x: 0.2 + rand() * 0.6,
    y: 0.2 + rand() * 0.6,
    r: 0.06 + i * 0.075,
    maxR: 0.35 + rand() * 0.28,
    alpha: Math.max(0.15, 0.75 - i * 0.11),
    speed: 0.14 + rand() * 0.08,
    colorIdx: i % 3,
  }));
  const shockRings: ShockRing[] = Array.from({ length: 4 }, (_, i) => ({
    r: 0.18 + i * 0.16,
    alpha: Math.max(0.1, 0.7 - i * 0.16),
    width: 2.2,
    speed: 0.42,
    colorIdx: i % 3,
  }));
  const vortex: VortexParticle[] = Array.from({ length: 136 }, (_, i) => ({
    angle: rand() * Math.PI * 2,
    radius: 0.06 + Math.pow(rand(), 0.75) * 0.92,
    speed: 0.25 + rand() * 0.75,
    size: 1 + rand() * 2.4,
    arm: i % 4,
    colorIdx: i % 4,
  }));
  const embers: EmberParticle[] = Array.from({ length: 88 }, (_, i) => ({
    x: rand(),
    y: rand(),
    vy: 0.08 + rand() * 0.22,
    sway: 0.015 + rand() * 0.04,
    phase: rand() * Math.PI * 2,
    size: 1.1 + rand() * 2.8,
    life: rand(),
    colorIdx: i % 3,
  }));

  return {
    peaks: new Array<number>(binCount).fill(0.12),
    stars,
    ripples,
    shockRings,
    vortex,
    embers,
    lastBeatSpawn: 0,
    lastRippleSpawn: 0,
    spinAngle: 0,
    terrainOffset: 0,
    smoothedBins: new Array<number>(binCount).fill(0.12),
    rawBins: new Array<number>(binCount).fill(0.12),
    prevBass: 0.15,
    beatDecay: 0,
  };
}

function drawBackdrop(s: VisualizerFrameState, intensity = 1) {
  const { ctx, w, h, palette, energy, beat, compact } = s;
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = compact ? h * 0.85 : h * 0.5;
  const rad = Math.max(w, h) * (0.52 + energy * 0.22 + beat * 0.08);
  const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
  g.addColorStop(0, rgba(palette.primary, (0.2 + beat * 0.12) * intensity));
  g.addColorStop(0.45, rgba(palette.secondary, 0.09 * intensity));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// 1. Solar Eclipse — obsidian disc ringed by luminous plasma corona arcs
const renderEclipseCorona: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, bins, bass, beat, palette, compact } = s;
  const cx = w * 0.5;
  const cy = compact ? h * 0.56 : h * 0.5;
  const baseR = Math.min(w, h) * (compact ? 0.34 : 0.25) * (1 + bass * 0.14 + beat * 0.08);

  // Outer luminous halo
  const halo = ctx.createRadialGradient(cx, cy, baseR * 0.78, cx, cy, baseR * 2.35);
  halo.addColorStop(0, rgba(palette.highlight, 0.36 + beat * 0.22));
  halo.addColorStop(0.28, rgba(palette.primary, 0.28 + bass * 0.18));
  halo.addColorStop(0.65, rgba(palette.secondary, 0.08));
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, baseR * 2.35, 0, Math.PI * 2);
  ctx.fill();

  // Radial corona flare spikes
  const count = compact ? 72 : 120;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let layer = 0; layer < 2; layer += 1) {
    ctx.beginPath();
    for (let i = 0; i <= count; i += 1) {
      const a = (i / count) * Math.PI * 2 + t * (layer === 0 ? 0.12 : -0.08);
      const u = Math.abs(((i % (count / 2)) / (count / 2)) * 2 - 1);
      const val = sampleBin(bins, u * 0.85);
      const wave = Math.sin(a * (layer === 0 ? 7 : 11) + t * 2.2) * 0.18;
      const r = baseR * (1.03 + (val * (layer === 0 ? 0.72 : 0.44) + Math.max(0, wave)) * (0.7 + bass * 0.5));
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = layer === 0 ? rgba(palette.accent, 0.65) : rgba(palette.secondary, 0.45);
    ctx.lineWidth = layer === 0 ? 2 : 1.4;
    ctx.stroke();
  }

  // Orbiting plasma arcs
  for (let k = 0; k < 4; k += 1) {
    const start = t * (0.4 + k * 0.16) * (k % 2 === 0 ? 1 : -1) + k * 1.6;
    const span = 0.8 + sampleBin(bins, k * 0.22) * 1.1;
    ctx.beginPath();
    ctx.arc(cx, cy, baseR * (1.28 + k * 0.16), start, start + span);
    ctx.strokeStyle = rgba(pickPaletteColor(palette, k), 0.55);
    ctx.lineWidth = 2.2 - k * 0.35;
    ctx.stroke();
  }
  ctx.restore();

  // Dark eclipse core
  ctx.fillStyle = palette.bg;
  ctx.beginPath();
  ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba(palette.highlight, 0.85);
  ctx.lineWidth = 2;
  ctx.stroke();
};

// 2. Velvet Ribbons — layered translucent sinusoidal silk waves
const renderSilkRibbons: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, bins, bass, mid, palette, compact } = s;
  const layers = compact ? 4 : 6;
  const cy = h * 0.52;
  const pts = 72;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let l = 0; l < layers; l += 1) {
    const ratio = l / (layers - 1);
    const amp = h * (compact ? 0.26 : 0.22) * (0.55 + bass * 0.85) * (1 - ratio * 0.28);
    const freq = 1.6 + l * 0.48;
    const speed = 0.9 + l * 0.24;
    const yOff = (ratio - 0.5) * h * 0.26;
    const color = pickPaletteColor(palette, l);

    ctx.beginPath();
    for (let i = 0; i <= pts; i += 1) {
      const u = i / pts;
      const x = u * w;
      const env = Math.sin(u * Math.PI);
      const binVal = sampleBin(bins, u * 0.75 + ratio * 0.2);
      const y =
        cy +
        yOff +
        (Math.sin(u * Math.PI * 2 * freq + t * speed + l) * 0.65 +
          Math.sin(u * Math.PI * 4 - t * (speed * 0.7) + l * 2) * 0.35) *
          amp *
          env *
          (0.6 + binVal * 0.9 + mid * 0.3);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(color, 0.75 - ratio * 0.25);
    ctx.lineWidth = 2.6 - ratio * 0.9;
    ctx.stroke();

    // Soft translucent ribbon fill down to baseline
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, cy - amp, 0, h);
    grad.addColorStop(0, rgba(color, 0.16 - ratio * 0.02));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fill();
  }
  ctx.restore();
};

// 3. Midnight Rain — concentric water ripples triggered by beats
const renderRainRipples: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, dt, bass, beat, palette, scratch, isPlaying, reducedMotion } = s;
  const minDim = Math.min(w, h);

  if (!reducedMotion && (beat > 0.32 || t - scratch.lastRippleSpawn > (isPlaying ? 0.58 : 1.4))) {
    scratch.lastRippleSpawn = t;
    const slot = scratch.ripples.find((r) => r.alpha <= 0.03) || scratch.ripples[0];
    const seed = Math.abs(Math.sin(t * 12.9898) * 43758.5453) % 1;
    const seed2 = Math.abs(Math.sin(t * 78.233 + 1.3) * 43758.5453) % 1;
    slot.x = 0.12 + seed * 0.76;
    slot.y = 0.16 + seed2 * 0.68;
    slot.r = 0.015;
    slot.maxR = 0.28 + bass * 0.34;
    slot.alpha = 0.78 + beat * 0.2;
    slot.speed = 0.18 + bass * 0.22;
    slot.colorIdx = Math.floor(t * 3) % 4;
  }

  // Subtle horizontal glass reflections
  ctx.save();
  for (let i = 0; i < 18; i += 1) {
    const ry = ((i + 0.5) / 18) * h;
    ctx.fillStyle = rgba(palette.accent, 0.02 + (i % 2) * 0.015);
    ctx.fillRect(0, ry, w, 1);
  }

  ctx.globalCompositeOperation = 'lighter';
  for (const r of scratch.ripples) {
    if (!reducedMotion) {
      r.r += r.speed * dt;
      r.alpha = Math.max(0, 1 - r.r / r.maxR);
    }
    if (r.alpha <= 0.02) continue;
    const cx = r.x * w;
    const cy = r.y * h;
    const col = pickPaletteColor(palette, r.colorIdx);
    for (let ring = 0; ring < 3; ring += 1) {
      const rr = (r.r - ring * 0.032) * minDim * 1.45;
      if (rr <= 1) continue;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rr * 1.15, rr * 0.82, 0, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(col, r.alpha * (0.75 - ring * 0.22));
      ctx.lineWidth = Math.max(0.8, (2.4 - ring * 0.6) * r.alpha);
      ctx.stroke();
    }
  }
  ctx.restore();
};

// 4. Starlight Mesh — constellation nodes linked by reactive filaments
const renderConstellation: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, dt, bins, mid, treble, palette, scratch, reducedMotion } = s;
  const maxDist = Math.min(w, h) * 0.28 * (0.9 + mid * 0.35);
  const stars = scratch.stars;

  for (let i = 0; i < stars.length; i += 1) {
    const st = stars[i];
    if (!reducedMotion) {
      const speedMult = 0.65 + sampleBin(bins, i / stars.length) * 1.4;
      st.x += st.vx * dt * speedMult;
      st.y += st.vy * dt * speedMult;
      if (st.x < 0.02 || st.x > 0.98) st.vx *= -1;
      if (st.y < 0.02 || st.y > 0.98) st.vy *= -1;
      st.x = Math.max(0.02, Math.min(0.98, st.x));
      st.y = Math.max(0.02, Math.min(0.98, st.y));
    }
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < stars.length; i += 1) {
    const a = stars[i];
    const ax = a.x * w;
    const ay = a.y * h;
    for (let j = i + 1; j < stars.length; j += 1) {
      const b = stars[j];
      const dx = b.x * w - ax;
      const dy = b.y * h - ay;
      const dist = Math.hypot(dx, dy);
      if (dist < maxDist) {
        const alpha = (1 - dist / maxDist) * (0.38 + treble * 0.42);
        ctx.strokeStyle = rgba(pickPaletteColor(palette, (i + j) % 3), alpha);
        ctx.lineWidth = 0.9 + (1 - dist / maxDist) * 0.9;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(b.x * w, b.y * h);
        ctx.stroke();
      }
    }
  }

  for (let i = 0; i < stars.length; i += 1) {
    const st = stars[i];
    const v = sampleBin(bins, i / stars.length);
    const pulse = 0.75 + 0.25 * Math.sin(t * 2.8 + st.phase) + v * 0.9;
    ctx.fillStyle = rgba(pickPaletteColor(palette, i % 4), 0.7 + v * 0.3);
    ctx.beginPath();
    ctx.arc(st.x * w, st.y * h, st.size * pulse, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
};

// 5. Cobalt Corridor — infinite 3D perspective frames rushing forward
const renderNeonTunnel: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, bins, bass, beat, palette, compact } = s;
  const cx = w * 0.5 + Math.sin(t * 0.8) * w * 0.04;
  const cy = h * 0.5 + Math.cos(t * 0.6) * h * 0.04;
  const count = compact ? 12 : 18;
  const sides = 6;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i += 1) {
    const z = ((i / count - (t * (0.38 + bass * 0.42)) % 1) + 1) % 1;
    const depth = Math.max(0.04, z);
    const scale = Math.pow(depth, 1.85);
    const r = Math.max(w, h) * 0.72 * scale * (1 + sampleBin(bins, 1 - depth) * 0.22 + beat * 0.08);
    const rot = (1 - depth) * 1.15 + Math.sin(t * 0.5) * 0.35;
    const alpha = Math.sin(depth * Math.PI) * (0.85 - depth * 0.15);
    const col = pickPaletteColor(palette, i % 3);

    ctx.beginPath();
    for (let k = 0; k <= sides; k += 1) {
      const a = rot + (k / sides) * Math.PI * 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r * (compact ? 0.45 : 0.78);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = rgba(col, alpha);
    ctx.lineWidth = 1 + depth * 2.8;
    ctx.stroke();
  }
  ctx.restore();
};

// 6. Shockwave Core — pulsing faceted reactor launching beat shockwaves
const renderShockwaveCore: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, dt, bins, bass, beat, palette, scratch, compact, reducedMotion } = s;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const minDim = Math.min(w, h);

  if (!reducedMotion && beat > 0.28 && t - scratch.lastBeatSpawn > 0.24) {
    scratch.lastBeatSpawn = t;
    const slot = scratch.shockRings.find((r) => r.alpha <= 0.04) || scratch.shockRings[0];
    slot.r = 0.14;
    slot.alpha = 0.92;
    slot.width = 2.4 + beat * 2.6;
    slot.speed = 0.55 + bass * 0.65;
    slot.colorIdx = Math.floor(t * 4) % 3;
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const ring of scratch.shockRings) {
    if (!reducedMotion) {
      ring.r += ring.speed * dt;
      ring.alpha = Math.max(0, 1 - ring.r / 1.05);
    }
    if (ring.alpha <= 0.02) continue;
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r * minDim * 0.78, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(pickPaletteColor(palette, ring.colorIdx), ring.alpha);
    ctx.lineWidth = ring.width * ring.alpha;
    ctx.stroke();
  }

  // Faceted reactive core polygon
  const sides = compact ? 16 : 32;
  const baseR = minDim * (compact ? 0.28 : 0.2) * (1 + bass * 0.22 + beat * 0.16);
  ctx.beginPath();
  for (let i = 0; i <= sides; i += 1) {
    const a = (i / sides) * Math.PI * 2 + t * 0.7;
    const v = sampleBin(bins, (i % (sides / 2)) / (sides / 2));
    const spike = i % 2 === 0 ? 1 + v * 0.52 : 0.88 + v * 0.24;
    const x = cx + Math.cos(a) * baseR * spike;
    const y = cy + Math.sin(a) * baseR * spike;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, baseR * 1.4);
  grad.addColorStop(0, rgba(palette.highlight, 0.9));
  grad.addColorStop(0.45, rgba(palette.primary, 0.65));
  grad.addColorStop(1, rgba(palette.secondary, 0.12));
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = rgba(palette.highlight, 0.85);
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();
};

// 7. Synth Horizon — 3D wireframe mountain/terrain grid scrolling forward
const renderBassTerrain: VisualizerRenderer = (s) => {
  const { ctx, w, h, dt, bins, bass, energy, palette, scratch, compact, reducedMotion } = s;
  const horizon = h * (compact ? 0.34 : 0.4);
  if (!reducedMotion) {
    scratch.terrainOffset = (scratch.terrainOffset + dt * (1.8 + bass * 3.4)) % 1;
  }

  // Horizon glow band
  const hGlow = ctx.createLinearGradient(0, horizon - h * 0.18, 0, horizon + h * 0.12);
  hGlow.addColorStop(0, 'rgba(0,0,0,0)');
  hGlow.addColorStop(0.6, rgba(palette.primary, 0.32 + energy * 0.15));
  hGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hGlow;
  ctx.fillRect(0, horizon - h * 0.18, w, h * 0.3);

  const rows = compact ? 10 : 18;
  const cols = compact ? 22 : 34;

  const project = (colIdx: number, rowZ: number) => {
    const u = colIdx / (cols - 1) - 0.5; // -0.5..0.5
    const persp = 1 / (rowZ * 2.6 + 0.18);
    const x = w * 0.5 + u * w * 1.65 * persp;
    const edgeFactor = Math.min(1, Math.abs(u) * 2.1);
    const binVal = sampleBin(bins, Math.abs(u) * 1.8);
    const ridge = Math.pow(edgeFactor, 1.45) * (0.25 + binVal * 0.95) * (1 - rowZ * 0.65);
    const valley = (1 - edgeFactor) * bass * 0.14 * Math.sin(rowZ * 10);
    const elev = (ridge + valley) * h * 0.42 * persp * 0.52;
    const y = horizon + (h - horizon) * (persp * 0.24) - elev;
    return { x, y };
  };

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Horizontal scrolling contour rows
  for (let r = 0; r < rows; r += 1) {
    const z = (r + (1 - scratch.terrainOffset)) / rows;
    ctx.beginPath();
    for (let c = 0; c < cols; c += 1) {
      const pt = project(c, z);
      if (c === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = rgba(r % 3 === 0 ? palette.accent : palette.primary, Math.max(0.08, (1 - z) * 0.78));
    ctx.lineWidth = 0.8 + (1 - z) * 1.4;
    ctx.stroke();
  }
  // Longitudinal lines
  for (let c = 0; c < cols; c += 2) {
    ctx.beginPath();
    for (let r = 0; r <= rows; r += 1) {
      const z = r / rows;
      const pt = project(c, z);
      if (r === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = rgba(palette.secondary, 0.24);
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  ctx.restore();
};

// 8. Tesla Filaments — jagged electric arcs surging between twin electrodes
const renderLightningArcs: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, bins, bass, beat, treble, palette, compact } = s;
  const lx = w * 0.1;
  const rx = w * 0.9;
  const cy = h * 0.5;
  const arcs = compact ? 4 : 7;
  const segs = 36;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Twin electrode glows
  for (const ex of [lx, rx]) {
    const g = ctx.createRadialGradient(ex, cy, 2, ex, cy, Math.min(w, h) * 0.18);
    g.addColorStop(0, rgba(palette.highlight, 0.85));
    g.addColorStop(0.4, rgba(palette.primary, 0.35));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ex, cy, Math.min(w, h) * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let a = 0; a < arcs; a += 1) {
    const spread = h * (compact ? 0.34 : 0.28) * (0.45 + bass * 0.75 + beat * 0.45);
    const col = pickPaletteColor(palette, a);
    ctx.beginPath();
    for (let i = 0; i <= segs; i += 1) {
      const u = i / segs;
      const env = Math.sin(u * Math.PI);
      const x = lx + (rx - lx) * u;
      const v = sampleBin(bins, u);
      const jitter =
        Math.sin(u * 29 + t * (14 + a * 3) + a * 7.1) * 0.55 +
        Math.sin(u * 61 - t * (19 + a * 2)) * 0.45;
      const arcBias = (a - (arcs - 1) / 2) * (h * 0.045) * env;
      const y = cy + arcBias + jitter * spread * env * (0.45 + v * 0.8 + treble * 0.35);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(col, a === Math.floor(arcs / 2) ? 0.92 : 0.52);
    ctx.lineWidth = a === Math.floor(arcs / 2) ? 2.4 : 1.3;
    ctx.stroke();
  }
  ctx.restore();
};

// 9. Mirrored Monoliths — sculpted spectrum pillars with peak-hold caps
const renderMonolithPillars: VisualizerRenderer = (s) => {
  const { ctx, w, h, dt, bins, palette, scratch, compact, reducedMotion } = s;
  const count = compact ? 36 : 48;
  const padX = w * 0.06;
  const usableW = w - padX * 2;
  const gap = Math.max(2, usableW / (count * 3.4));
  const barW = Math.max(2.5, (usableW - gap * (count - 1)) / count);
  const cy = compact ? h * 0.86 : h * 0.52;
  const maxH = compact ? h * 0.74 : h * 0.4;

  for (let i = 0; i < count; i += 1) {
    // Symmetrical center-weighted frequency layout
    const symU = Math.abs((i / (count - 1)) * 2 - 1);
    const val = sampleBin(bins, Math.pow(symU, 1.15) * 0.9);
    if (!reducedMotion) {
      scratch.peaks[i] = Math.max(val, scratch.peaks[i] - dt * 0.55);
    } else {
      scratch.peaks[i] = val + 0.04;
    }

    const bh = Math.max(4, val * maxH);
    const x = padX + i * (barW + gap);

    const grad = ctx.createLinearGradient(x, cy - bh, x, cy + (compact ? 4 : bh));
    grad.addColorStop(0, palette.highlight);
    grad.addColorStop(0.28, palette.primary);
    grad.addColorStop(0.55, palette.secondary);
    grad.addColorStop(1, rgba(palette.primary, compact ? 0.1 : 0.24));
    ctx.fillStyle = grad;

    if (compact) {
      ctx.beginPath();
      ctx.roundRect(x, cy - bh, barW, bh, barW / 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.roundRect(x, cy - bh, barW, bh * 1.92, Math.min(4, barW / 2));
      ctx.fill();
    }

    // Peak-hold cap
    const py = cy - Math.max(6, scratch.peaks[i] * maxH) - 4;
    ctx.fillStyle = rgba(palette.accent, 0.9);
    ctx.fillRect(x, py, barW, 2);
  }
};

// 10. Prism Kaleidoscope — 12-fold rotational symmetric geometric shards
const renderPrismKaleidoscope: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, bins, bass, beat, palette, compact } = s;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.min(w, h) * (compact ? 0.48 : 0.42);
  const folds = 12;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';
  for (let f = 0; f < folds; f += 1) {
    ctx.save();
    ctx.rotate((f / folds) * Math.PI * 2 + t * 0.22);
    if (f % 2 === 1) ctx.scale(1, -1);

    for (let k = 0; k < 5; k += 1) {
      const v = sampleBin(bins, k * 0.18 + 0.05);
      const r1 = maxR * (0.14 + k * 0.15) * (0.85 + bass * 0.35);
      const r2 = r1 + maxR * (0.16 + v * 0.22 + beat * 0.08);
      const spread = 0.18 + v * 0.22;
      const col = pickPaletteColor(palette, k);
      ctx.beginPath();
      ctx.moveTo(r1, 0);
      ctx.lineTo(Math.cos(spread) * r2, Math.sin(spread) * r2);
      ctx.lineTo(r2 * 0.86, 0);
      ctx.closePath();
      ctx.fillStyle = rgba(col, 0.22 + v * 0.28);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.62);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
};

// 11. Harmonic Helix — twisting 3D double helix with tonal rungs
const renderDnaHelix: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, bins, bass, palette, compact } = s;
  const count = compact ? 30 : 44;
  const padX = w * 0.07;
  const span = w - padX * 2;
  const cy = h * 0.5;
  const amp = h * (compact ? 0.34 : 0.28) * (0.78 + bass * 0.42);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const strandA: Array<{ x: number; y: number; z: number }> = [];
  const strandB: Array<{ x: number; y: number; z: number }> = [];

  for (let i = 0; i < count; i += 1) {
    const u = i / (count - 1);
    const x = padX + u * span;
    const v = sampleBin(bins, u);
    const phase = u * Math.PI * 4.5 + t * 2.1;
    const r = amp * (0.72 + v * 0.52);
    const ya = cy + Math.sin(phase) * r;
    const za = Math.cos(phase);
    const yb = cy + Math.sin(phase + Math.PI) * r;
    const zb = Math.cos(phase + Math.PI);
    strandA.push({ x, y: ya, z: za });
    strandB.push({ x, y: yb, z: zb });

    // Connecting harmonic rung
    ctx.strokeStyle = rgba(palette.accent, 0.22 + v * 0.45);
    ctx.lineWidth = 1.2 + v * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, ya);
    ctx.lineTo(x, yb);
    ctx.stroke();
  }

  for (const [pts, col] of [
    [strandA, palette.primary],
    [strandB, palette.secondary],
  ] as const) {
    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = rgba(col, 0.8);
    ctx.lineWidth = 2.4;
    ctx.stroke();

    pts.forEach((p, idx) => {
      const depth = 0.55 + (p.z + 1) * 0.45;
      const v = sampleBin(bins, idx / pts.length);
      ctx.fillStyle = rgba(palette.highlight, 0.5 + depth * 0.35);
      ctx.beginPath();
      ctx.arc(p.x, p.y, (2.2 + v * 3) * depth, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  ctx.restore();
};

// 12. Festival Lasers — volumetric crisscrossing stage beams
const renderLaserFan: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, bins, bass, beat, palette, compact } = s;
  const beams = compact ? 7 : 11;
  const emitters = [
    { x: w * 0.16, y: h * 0.96, dir: 1 },
    { x: w * 0.84, y: h * 0.96, dir: -1 },
  ];

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  emitters.forEach((em, eIdx) => {
    for (let i = 0; i < beams; i += 1) {
      const u = i / (beams - 1);
      const v = sampleBin(bins, u * 0.85);
      const sweep = Math.sin(t * (1.2 + eIdx * 0.35) + i * 0.25) * 0.22;
      const baseAngle = -Math.PI * 0.5 + em.dir * (0.08 + u * 0.95) + sweep;
      const len = Math.hypot(w, h) * (0.72 + v * 0.45);
      const spread = 0.02 + v * 0.032 + beat * 0.015;
      const col = pickPaletteColor(palette, i + eIdx);

      const x1 = em.x + Math.cos(baseAngle - spread) * len;
      const y1 = em.y + Math.sin(baseAngle - spread) * len;
      const x2 = em.x + Math.cos(baseAngle + spread) * len;
      const y2 = em.y + Math.sin(baseAngle + spread) * len;

      const grad = ctx.createLinearGradient(em.x, em.y, (x1 + x2) / 2, (y1 + y2) / 2);
      grad.addColorStop(0, rgba(palette.highlight, 0.48 + bass * 0.25));
      grad.addColorStop(0.35, rgba(col, 0.22 + v * 0.24));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(em.x, em.y);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.closePath();
      ctx.fill();
    }
  });
  ctx.restore();
};

// 13. Quantum Vortex — swirling galaxy of orbiting sound particles
const renderOrbitParticles: VisualizerRenderer = (s) => {
  const { ctx, w, h, dt, bins, bass, beat, palette, scratch, compact, reducedMotion } = s;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const rx = w * (compact ? 0.46 : 0.42);
  const ry = h * (compact ? 0.44 : 0.4);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < scratch.vortex.length; i += 1) {
    const p = scratch.vortex[i];
    const v = sampleBin(bins, p.radius * 0.9);
    if (!reducedMotion) {
      p.angle += dt * (p.speed * (0.55 + bass * 1.1) / (0.28 + p.radius));
      p.radius -= dt * (0.04 + beat * 0.08);
      if (p.radius < 0.05) p.radius = 0.96;
    }
    const swirl = p.angle + p.radius * 3.8 + (p.arm * Math.PI) / 2;
    const kickPush = 1 + beat * 0.14 + v * 0.22;
    const x = cx + Math.cos(swirl) * p.radius * rx * kickPush;
    const y = cy + Math.sin(swirl) * p.radius * ry * kickPush;
    const px = cx + Math.cos(swirl - 0.12) * p.radius * rx * kickPush;
    const py = cy + Math.sin(swirl - 0.12) * p.radius * ry * kickPush;

    const col = pickPaletteColor(palette, p.colorIdx);
    const alpha = Math.sin(p.radius * Math.PI) * (0.55 + v * 0.45);
    ctx.strokeStyle = rgba(col, alpha * 0.65);
    ctx.lineWidth = p.size * 0.75;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(x, y);
    ctx.stroke();

    ctx.fillStyle = rgba(palette.highlight, alpha);
    ctx.beginPath();
    ctx.arc(x, y, p.size * (0.7 + v * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
};

// 14. Aurora Borealis — undulating vertical curtains of polar light
const renderAuroraCurtain: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, bins, mid, palette, compact } = s;
  const curtains = compact ? 3 : 4;
  const cols = compact ? 44 : 68;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let c = 0; c < curtains; c += 1) {
    const col = pickPaletteColor(palette, c);
    const baseH = h * (0.34 + c * 0.1);
    for (let i = 0; i < cols; i += 1) {
      const u = i / (cols - 1);
      const x = u * w;
      const v = sampleBin(bins, u * 0.7 + c * 0.08);
      const topY =
        baseH -
        h * 0.18 * (0.4 + v) -
        Math.sin(u * 5.5 + t * (0.55 + c * 0.15) + c) * h * 0.1;
      const botY = topY + h * (0.32 + mid * 0.25 + v * 0.26);
      const grad = ctx.createLinearGradient(x, topY, x, botY);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.28, rgba(col, 0.22 + v * 0.22));
      grad.addColorStop(0.7, rgba(palette.secondary, 0.08 + v * 0.12));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, topY, w / cols + 2, botY - topY);
    }
  }
  ctx.restore();
};

// 15. Ferrofluid Orb — morphing organic sphere with glowing inner core
const renderLiquidOrb: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, bins, bass, beat, palette, compact } = s;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const baseR = Math.min(w, h) * (compact ? 0.36 : 0.27) * (1 + bass * 0.18 + beat * 0.1);
  const pts = 96;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let layer = 2; layer >= 0; layer -= 1) {
    const scale = 1 + layer * 0.16;
    ctx.beginPath();
    for (let i = 0; i <= pts; i += 1) {
      const a = (i / pts) * Math.PI * 2;
      const u = Math.abs(Math.sin(a * 2));
      const v = sampleBin(bins, u * 0.8);
      const n =
        Math.sin(a * 3 + t * 1.4 + layer) * 0.14 +
        Math.cos(a * 5 - t * 1.9 + layer * 2) * 0.09 +
        Math.sin(a * 8 + t * 2.6) * 0.05;
      const r = baseR * scale * (1 + n + v * 0.34);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const grad = ctx.createRadialGradient(cx - baseR * 0.25, cy - baseR * 0.25, 4, cx, cy, baseR * scale * 1.3);
    grad.addColorStop(0, rgba(palette.highlight, layer === 0 ? 0.72 : 0.18));
    grad.addColorStop(0.55, rgba(pickPaletteColor(palette, layer), layer === 0 ? 0.58 : 0.2));
    grad.addColorStop(1, rgba(palette.secondary, 0.06));
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = rgba(pickPaletteColor(palette, layer + 1), 0.58 - layer * 0.14);
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.restore();
};

// 16. Lotus Mandala — breathing counter-rotating sacred-geometry petals
const renderBloomMandala: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, bins, bass, palette, compact } = s;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.min(w, h) * (compact ? 0.45 : 0.38);
  const rings = 4;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';
  for (let r = 0; r < rings; r += 1) {
    const petals = 8 + r * 4;
    const dir = r % 2 === 0 ? 1 : -1;
    const v = sampleBin(bins, r * 0.22);
    const len = maxR * (0.34 + r * 0.2) * (0.85 + bass * 0.28 + v * 0.3);
    const width = len * (0.28 - r * 0.03);
    const col = pickPaletteColor(palette, r);

    ctx.save();
    ctx.rotate(t * dir * (0.18 + r * 0.06));
    for (let p = 0; p < petals; p += 1) {
      ctx.rotate((Math.PI * 2) / petals);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(width, len * 0.52, 0, len);
      ctx.quadraticCurveTo(-width, len * 0.52, 0, 0);
      ctx.fillStyle = rgba(col, 0.14 + v * 0.16);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.58);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
};

// 17. Nebula Drift — volumetric cosmic clouds and twinkling starlight sparks
const renderNebulaClouds: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, bins, bass, energy, palette, scratch } = s;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i += 1) {
    const v = sampleBin(bins, i / 7);
    const cx = w * (0.5 + Math.cos(t * (0.18 + i * 0.04) + i * 1.3) * 0.28);
    const cy = h * (0.5 + Math.sin(t * (0.15 + i * 0.03) + i * 1.9) * 0.24);
    const r = Math.min(w, h) * (0.34 + (i % 3) * 0.14) * (0.85 + bass * 0.35 + v * 0.25);
    const col = pickPaletteColor(palette, i);
    const g = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    g.addColorStop(0, rgba(col, 0.26 + energy * 0.14));
    g.addColorStop(0.55, rgba(pickPaletteColor(palette, i + 1), 0.09));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Embedded twinkling stars
  for (let i = 0; i < scratch.stars.length; i += 1) {
    const st = scratch.stars[i];
    const twinkle = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * 3 + st.phase), 2);
    ctx.fillStyle = rgba(palette.highlight, twinkle * 0.85);
    ctx.beginPath();
    ctx.arc(st.x * w, st.y * h, st.size * 0.65 * twinkle, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
};

// 18. Vinyl Turntable — spinning etched vinyl with reactive outer spectrum
const renderVinylGrooves: VisualizerRenderer = (s) => {
  const { ctx, w, h, dt, bins, bass, beat, palette, scratch, isPlaying, compact, reducedMotion } = s;
  const cx = w * 0.5;
  const cy = compact ? h * 0.62 : h * 0.5;
  const r = Math.min(w, h) * (compact ? 0.38 : 0.32);

  if (!reducedMotion && isPlaying) {
    scratch.spinAngle += dt * (1.25 + bass * 0.5);
  }

  // Outer radial spectrum ring
  const bars = compact ? 64 : 96;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < bars; i += 1) {
    const a = (i / bars) * Math.PI * 2 + scratch.spinAngle * 0.25;
    const v = sampleBin(bins, Math.abs(((i % (bars / 2)) / (bars / 2)) * 2 - 1));
    const len = r * (0.08 + v * 0.42 + beat * 0.08);
    ctx.strokeStyle = rgba(i % 2 === 0 ? palette.primary : palette.accent, 0.72);
    ctx.lineWidth = Math.max(1.5, (r * Math.PI * 2) / bars * 0.45);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r + 5), cy + Math.sin(a) * (r + 5));
    ctx.lineTo(cx + Math.cos(a) * (r + 5 + len), cy + Math.sin(a) * (r + 5 + len));
    ctx.stroke();
  }
  ctx.restore();

  // Vinyl disc
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(scratch.spinAngle);
  ctx.fillStyle = '#080B12';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba(palette.accent, 0.4);
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Etched grooves
  for (let g = 0.42; g < 0.94; g += 0.065) {
    ctx.beginPath();
    ctx.arc(0, 0, r * g, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(palette.highlight, 0.08 + (g * 10 % 2) * 0.04);
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  // Specular sheen arc
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, -0.5, 0.5);
  ctx.strokeStyle = rgba(palette.highlight, 0.2);
  ctx.lineWidth = r * 0.34;
  ctx.stroke();

  // Pulsing center label
  const lr = r * (0.34 + beat * 0.03);
  const lg = ctx.createRadialGradient(0, 0, 2, 0, 0, lr);
  lg.addColorStop(0, palette.highlight);
  lg.addColorStop(0.55, palette.primary);
  lg.addColorStop(1, palette.secondary);
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.arc(0, 0, lr, 0, Math.PI * 2);
  ctx.fill();

  // Spindle hole
  ctx.fillStyle = palette.bg;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2.5, r * 0.045), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

// 19. Lissajous Scope — analog CRT oscilloscope tracing harmonic knots
const renderLissajousScope: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, bass, mid, treble, palette, compact } = s;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const rx = w * (compact ? 0.38 : 0.32) * (0.8 + bass * 0.32);
  const ry = h * (compact ? 0.4 : 0.35) * (0.8 + mid * 0.32);
  const steps = 420;
  const fx = 3 + Math.floor(bass * 2);
  const fy = 2 + Math.floor(treble * 3);

  ctx.save();
  // Subtle graticule hairline
  ctx.strokeStyle = rgba(palette.accent, 0.08);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, cy);
  ctx.lineTo(w, cy);
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, h);
  ctx.stroke();

  ctx.globalCompositeOperation = 'lighter';
  for (let layer = 0; layer < 3; layer += 1) {
    const phase = t * (0.9 + layer * 0.14) + layer * 0.45;
    ctx.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      const a = (i / steps) * Math.PI * 2;
      const x = cx + Math.sin(a * fx + phase) * rx * (1 - layer * 0.08);
      const y = cy + Math.sin(a * fy + t * 0.4) * ry * (1 - layer * 0.08);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(pickPaletteColor(palette, layer), layer === 0 ? 0.9 : 0.42);
    ctx.lineWidth = layer === 0 ? 2.6 : 1.4;
    ctx.stroke();
  }
  ctx.restore();
};

// 20. Solstice Rays — radiant horizon sun over mirrored water bands
const renderSunburstRays: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, bins, bass, beat, palette, compact } = s;
  const cx = w * 0.5;
  const horizon = h * (compact ? 0.68 : 0.58);
  const sunR = Math.min(w, h) * (compact ? 0.34 : 0.24) * (1 + bass * 0.12 + beat * 0.06);

  ctx.save();
  // Radiating geometric rays above horizon
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, horizon);
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  const rays = 24;
  for (let i = 0; i < rays; i += 1) {
    const a = -Math.PI + ((i + 0.5) / rays) * Math.PI + Math.sin(t * 0.4) * 0.08;
    const v = sampleBin(bins, i / rays);
    const len = Math.max(w, h) * (0.48 + v * 0.52);
    const span = (Math.PI / rays) * 0.38;
    const g = ctx.createLinearGradient(cx, horizon, cx + Math.cos(a) * len, horizon + Math.sin(a) * len);
    g.addColorStop(0, rgba(palette.primary, 0.42 + v * 0.25));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx, horizon);
    ctx.lineTo(cx + Math.cos(a - span) * len, horizon + Math.sin(a - span) * len);
    ctx.lineTo(cx + Math.cos(a + span) * len, horizon + Math.sin(a + span) * len);
    ctx.closePath();
    ctx.fill();
  }

  // Sun disc with horizontal atmospheric slices
  const sg = ctx.createLinearGradient(cx, horizon - sunR, cx, horizon);
  sg.addColorStop(0, palette.highlight);
  sg.addColorStop(0.55, palette.primary);
  sg.addColorStop(1, palette.secondary);
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(cx, horizon, sunR, Math.PI, 0);
  ctx.fill();
  ctx.restore();

  // Mirrored water reflection strips below horizon
  const strips = compact ? 7 : 14;
  for (let i = 0; i < strips; i += 1) {
    const u = i / strips;
    const y = horizon + 4 + u * (h - horizon - 4);
    const v = sampleBin(bins, u * 0.8);
    const sw = sunR * (2.2 - u * 1.45) * (0.8 + v * 0.55 + Math.sin(t * 3 + i * 1.4) * 0.14);
    ctx.fillStyle = rgba(i % 2 === 0 ? palette.primary : palette.highlight, (1 - u) * 0.65);
    ctx.fillRect(cx - sw / 2, y, sw, Math.max(1.5, (1 - u) * 4.5));
  }
  ctx.restore();
};

// 21. Rising Embers — warm buoyant glowing sparks curling upward on bass
const renderEmberRise: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, dt, bass, beat, palette, scratch, reducedMotion } = s;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Bottom ember bed glow
  const bed = ctx.createLinearGradient(0, h, 0, h * 0.55);
  bed.addColorStop(0, rgba(palette.primary, 0.34 + bass * 0.25));
  bed.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bed;
  ctx.fillRect(0, h * 0.55, w, h * 0.45);

  for (const e of scratch.embers) {
    if (!reducedMotion) {
      e.y -= e.vy * dt * (0.65 + bass * 1.65 + beat * 1.2);
      if (e.y < -0.05) {
        e.y = 1.04;
        e.x = (e.x + 0.317 + bass * 0.19) % 1;
      }
    }
    const cx = (e.x + Math.sin(t * 2.1 + e.phase) * e.sway) * w;
    const cy = e.y * h;
    const fade = Math.sin(Math.max(0, Math.min(1, e.y)) * Math.PI);
    const col = pickPaletteColor(palette, e.colorIdx);
    const r = e.size * (0.7 + bass * 0.65);

    ctx.strokeStyle = rgba(col, fade * 0.48);
    ctx.lineWidth = r * 0.65;
    ctx.beginPath();
    ctx.moveTo(cx, cy + r * 4);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    ctx.fillStyle = rgba(palette.highlight, fade * 0.9);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
};

// 22. Harmonic Keys — floating translucent glass keys releasing rising light bars
const renderPianoWaterfall: VisualizerRenderer = (s) => {
  const { ctx, w, h, bins, palette, scratch, dt, compact, reducedMotion } = s;
  const keys = compact ? 28 : 36;
  const padX = w * 0.05;
  const totalW = w - padX * 2;
  const gap = 2;
  const kw = Math.max(4, (totalW - gap * (keys - 1)) / keys);
  const keyH = compact ? h * 0.28 : h * 0.14;
  const baseY = h - keyH - (compact ? 6 : 20);

  for (let i = 0; i < keys; i += 1) {
    const v = sampleBin(bins, i / (keys - 1));
    if (!reducedMotion) {
      scratch.peaks[i] = Math.max(v, scratch.peaks[i] - dt * 0.42);
    } else {
      scratch.peaks[i] = v;
    }
    const x = padX + i * (kw + gap);
    const col = pickPaletteColor(palette, i % 3);

    // Rising translucent note light bar
    const noteH = Math.max(4, scratch.peaks[i] * (baseY - 12));
    const ng = ctx.createLinearGradient(x, baseY - noteH, x, baseY);
    ng.addColorStop(0, rgba(palette.highlight, 0.05));
    ng.addColorStop(0.55, rgba(col, 0.25 + v * 0.45));
    ng.addColorStop(1, rgba(palette.highlight, 0.72 * v));
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.roundRect(x + 1, baseY - noteH, kw - 2, noteH, 3);
    ctx.fill();

    // Floating glass key
    ctx.fillStyle = v > 0.35 ? rgba(col, 0.35 + v * 0.5) : 'rgba(255,255,255,0.06)';
    ctx.strokeStyle = v > 0.35 ? rgba(palette.highlight, 0.75) : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, baseY + 4, kw, keyH, 4);
    ctx.fill();
    ctx.stroke();
  }
};

// 23. Acoustic Ridges — iconic stacked contour ridgelines with hidden-line occlusion
const renderTopographicLines: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, bins, bass, palette, compact } = s;
  const rows = compact ? 9 : 18;
  const cols = 64;
  const topY = h * (compact ? 0.18 : 0.14);
  const botY = h * (compact ? 0.92 : 0.88);
  const padX = w * 0.08;
  const spanW = w - padX * 2;

  for (let r = 0; r < rows; r += 1) {
    const ru = r / (rows - 1);
    const baseY = topY + ru * (botY - topY);
    ctx.beginPath();
    for (let c = 0; c < cols; c += 1) {
      const u = c / (cols - 1);
      const x = padX + u * spanW;
      const bell = Math.exp(-Math.pow((u - 0.5) * 4.2, 2));
      const v = sampleBin(bins, Math.abs(u - 0.5) * 1.9);
      const wave = 0.5 + 0.5 * Math.sin(u * 14 - t * 2.2 + r * 0.65);
      const lift = bell * (v * 0.72 + wave * 0.28) * h * (compact ? 0.36 : 0.2) * (0.7 + bass * 0.55);
      const y = baseY - lift;
      if (c === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    // Occlusion fill so ridges stack crisply like ink on obsidian
    ctx.lineTo(padX + spanW, baseY + 26);
    ctx.lineTo(padX, baseY + 26);
    ctx.closePath();
    ctx.fillStyle = rgba(palette.bg, 0.9);
    ctx.fill();

    // Crisp ridge stroke
    ctx.beginPath();
    for (let c = 0; c < cols; c += 1) {
      const u = c / (cols - 1);
      const x = padX + u * spanW;
      const bell = Math.exp(-Math.pow((u - 0.5) * 4.2, 2));
      const v = sampleBin(bins, Math.abs(u - 0.5) * 1.9);
      const wave = 0.5 + 0.5 * Math.sin(u * 14 - t * 2.2 + r * 0.65);
      const lift = bell * (v * 0.72 + wave * 0.28) * h * (compact ? 0.36 : 0.2) * (0.7 + bass * 0.55);
      const y = baseY - lift;
      if (c === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(ru > 0.65 ? palette.highlight : r % 2 === 0 ? palette.primary : palette.accent, 0.32 + ru * 0.62);
    ctx.lineWidth = 1.2 + ru * 0.6;
    ctx.stroke();
  }
};

// 24. Pendulum Wave — synchronized pendulums forming traveling interference waves
const renderInkPendulum: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, bins, bass, palette, compact } = s;
  const count = compact ? 18 : 24;
  const padX = w * 0.1;
  const span = w - padX * 2;
  const cy = h * 0.5;
  const amp = h * (compact ? 0.34 : 0.32) * (0.75 + bass * 0.35);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pts: Array<{ x: number; y: number; v: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const u = i / (count - 1);
    const x = padX + u * span;
    const v = sampleBin(bins, u);
    const freq = 1.1 + i * 0.085;
    const y = cy + Math.sin(t * freq * 1.45) * amp * (0.72 + v * 0.36);
    pts.push({ x, y, v });

    // Subtle suspension thread
    ctx.strokeStyle = rgba(palette.accent, 0.18);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, compact ? 0 : h * 0.08);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  // Connecting wave ribbon
  ctx.beginPath();
  pts.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.strokeStyle = rgba(palette.primary, 0.45);
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Luminous pendulum bobs
  pts.forEach((p, idx) => {
    const col = pickPaletteColor(palette, idx % 3);
    const r = (compact ? 4 : 6) + p.v * 5;
    const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r * 2.2);
    g.addColorStop(0, rgba(palette.highlight, 0.92));
    g.addColorStop(0.45, rgba(col, 0.6));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 2.2, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
};

// 25. Chladni Cymatics — standing-wave resonance plate geometry
const renderSoundCymatics: VisualizerRenderer = (s) => {
  const { ctx, w, h, t, bass, mid, treble, palette, compact } = s;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const size = Math.min(w, h) * (compact ? 0.44 : 0.4);
  const grid = compact ? 28 : 42;
  const n = 2 + Math.floor(bass * 3);
  const m = 3 + Math.floor(treble * 4);
  const phase = t * 0.65;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Subtle circular acoustic plate ring
  ctx.beginPath();
  ctx.arc(cx, cy, size * 1.04, 0, Math.PI * 2);
  ctx.strokeStyle = rgba(palette.accent, 0.22);
  ctx.lineWidth = 1.2;
  ctx.stroke();

  for (let iy = 0; iy < grid; iy += 1) {
    const ny = (iy / (grid - 1)) * 2 - 1;
    for (let ix = 0; ix < grid; ix += 1) {
      const nx = (ix / (grid - 1)) * 2 - 1;
      const dist = Math.hypot(nx, ny);
      if (dist > 1) continue;
      const val =
        Math.cos(n * Math.PI * nx + phase * 0.3) * Math.cos(m * Math.PI * ny) -
        Math.cos(m * Math.PI * nx) * Math.cos(n * Math.PI * ny - phase * 0.3);
      const nodal = Math.max(0, 1 - Math.abs(val) * (2.8 - mid * 0.9));
      if (nodal < 0.25) continue;
      const x = cx + nx * size;
      const y = cy + ny * size;
      const col = dist < 0.45 ? palette.highlight : dist < 0.78 ? palette.primary : palette.secondary;
      ctx.fillStyle = rgba(col, nodal * (1 - dist * 0.25) * 0.85);
      ctx.beginPath();
      ctx.arc(x, y, 1 + nodal * (compact ? 1.5 : 2.1), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
};

const RENDERERS: Record<string, VisualizerRenderer> = {
  'eclipse-corona': renderEclipseCorona,
  'silk-ribbons': renderSilkRibbons,
  'rain-ripples': renderRainRipples,
  constellation: renderConstellation,
  'neon-tunnel': renderNeonTunnel,
  'shockwave-core': renderShockwaveCore,
  'bass-terrain': renderBassTerrain,
  'lightning-arcs': renderLightningArcs,
  'monolith-pillars': renderMonolithPillars,
  'prism-kaleidoscope': renderPrismKaleidoscope,
  'dna-helix': renderDnaHelix,
  'laser-fan': renderLaserFan,
  'orbit-particles': renderOrbitParticles,
  'aurora-curtain': renderAuroraCurtain,
  'liquid-orb': renderLiquidOrb,
  'bloom-mandala': renderBloomMandala,
  'nebula-clouds': renderNebulaClouds,
  'vinyl-grooves': renderVinylGrooves,
  'lissajous-scope': renderLissajousScope,
  'sunburst-rays': renderSunburstRays,
  'ember-rise': renderEmberRise,
  'piano-waterfall': renderPianoWaterfall,
  'topographic-lines': renderTopographicLines,
  'ink-pendulum': renderInkPendulum,
  'sound-cymatics': renderSoundCymatics,
};

export const VISUALIZER_RENDERER_IDS: string[] = Object.keys(RENDERERS);

export function drawVisualizerFrame(
  presetId: string,
  state: VisualizerFrameState,
  fadeAlpha = 1,
): void {
  const { ctx, w, h } = state;
  ctx.save();
  drawBackdrop(state, state.compact ? 0.65 : 1);
  if (fadeAlpha < 0.995) {
    ctx.globalAlpha = Math.max(0, Math.min(1, fadeAlpha));
  }
  const renderer = RENDERERS[presetId] || renderEclipseCorona;
  renderer(state);
  ctx.restore();

  // Gentle edge vignette on full stage for effortless framing
  if (!state.compact) {
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(2,4,10,0.52)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }
}
