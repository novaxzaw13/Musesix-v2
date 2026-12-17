import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Track } from '../types';
import {
  CASSETTE_DIMENSIONS,
  createInitialCassetteOrbit,
  detectSoftwareWebGLRenderer,
  stepCassetteOrbit,
  stepTapeSpoolAngle,
} from '../utils/cassette3dMath';

interface Cassette3DStageProps {
  track: Track;
  isPlaying: boolean;
  blurred?: boolean;
  blurMobileOnly?: boolean;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fitTextWithEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 2 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped.trimEnd()}…`;
}

import { buildStarburstArmEndpoints } from '../utils/brandTheme';

function createCassetteFoilTexture(track: Track, side: 'A' | 'B'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const p = track.artworkPalette || ['#090A14', '#6E71D8', '#C7C9FC'];
    const c1 = p[1] || '#6E71D8';
    const c2 = p[2] || '#A4A7FA';

    // Brushed obsidian-iris metallic foil background
    const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    bg.addColorStop(0, '#070810');
    bg.addColorStop(0.5, '#121324');
    bg.addColorStop(1, '#05060C');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle luminous luxury foil sweep matching track palette
    const sweep = ctx.createLinearGradient(0, 0, canvas.width, 0);
    sweep.addColorStop(0, `${c1}42`);
    sweep.addColorStop(0.5, 'rgba(199, 201, 252, 0.2)');
    sweep.addColorStop(1, `${c2}38`);
    ctx.fillStyle = sweep;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Iris-periwinkle & platinum accent ribbon band across very top edge
    const band = ctx.createLinearGradient(0, 0, canvas.width, 0);
    band.addColorStop(0, '#6E71D8');
    band.addColorStop(0.42, '#A4A7FA');
    band.addColorStop(0.75, '#EEF0FF');
    band.addColorStop(1, '#6E71D8');
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, canvas.width, 12);

    // Inner hairline luxury border around outer label perimeter
    ctx.strokeStyle = 'rgba(164, 167, 250, 0.38)';
    ctx.lineWidth = 2;
    drawRoundedRectPath(ctx, 12, 20, canvas.width - 24, canvas.height - 30, 12);
    ctx.stroke();

    // TOP UNOBSTRUCTED BAND: 8-point starburst + MuseSIX emblem + side indicator
    ctx.save();
    ctx.strokeStyle = '#6E71D8';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    for (const seg of buildStarburstArmEndpoints(40, 38, 9.5, 8)) {
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 20px "Outfit", sans-serif';
    ctx.fillText('Muse', 56, 45);
    ctx.font = '300 20px "Outfit", sans-serif';
    ctx.fillStyle = '#A4A7FA';
    ctx.fillText('SIX', 110, 45);

    ctx.fillStyle = '#C7C9FC';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(side === 'A' ? 'SIDE A · HI-RES AUDIO' : 'SIDE B · STUDIO MASTER', canvas.width - 32, 45);
    ctx.textAlign = 'left';

    // Horizontal iris divider above track title
    ctx.fillStyle = 'rgba(164, 167, 250, 0.24)';
    ctx.fillRect(32, 56, canvas.width - 64, 1.5);

    // Track Title & Artist strictly inside upper band (baseline 86px & 111px -> zero cutout clipping)
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 26px "Manrope", sans-serif';
    const fittedTitle = fitTextWithEllipsis(ctx, track.title || 'MuseSIX Track', canvas.width - 68);
    ctx.fillText(fittedTitle, 32, 86);

    ctx.fillStyle = 'rgba(224, 226, 252, 0.88)';
    ctx.font = '500 16px "Manrope", sans-serif';
    const fittedArtist = fitTextWithEllipsis(ctx, track.artist || 'Studio Artist', canvas.width - 68);
    ctx.fillText(fittedArtist, 32, 111);

    // BOTTOM UNOBSTRUCTED BAND
    ctx.fillStyle = 'rgba(199, 201, 252, 0.9)';
    ctx.font = '500 13px "JetBrains Mono", monospace';
    const metaRight = `${track.bpm ? `${track.bpm} BPM · ` : ''}${track.bitrateLabel || '24-BIT / 96KHZ'}`;
    ctx.fillText(side === 'A' ? 'TYPE IV CHROME EDITION' : 'MUSIC MAKE ME MOVE', 32, 297);
    ctx.textAlign = 'right';
    ctx.fillText(fitTextWithEllipsis(ctx, metaRight, 260), canvas.width - 32, 297);
    ctx.textAlign = 'left';
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBrushedMetalBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) {
      const shade = 112 + Math.floor(Math.sin(y * 0.7) * 18 + (y % 6) * 4);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, 256, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

function buildRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function buildRoundedRectPath(w: number, h: number, r: number, offsetY = 0): THREE.Path {
  const p = new THREE.Path();
  const x = -w / 2;
  const y = -h / 2 + offsetY;
  p.moveTo(x + r, y);
  p.lineTo(x + w - r, y);
  p.quadraticCurveTo(x + w, y, x + w, y + r);
  p.lineTo(x + w, y + h - r);
  p.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  p.lineTo(x + r, y + h);
  p.quadraticCurveTo(x, y + h, x, y + h - r);
  p.lineTo(x, y + r);
  p.quadraticCurveTo(x, y, x + r, y);
  return p;
}

function buildCassetteTapeSpool(
  chromeMat: THREE.Material,
  darkHubMat: THREE.Material,
  tapeCoilMat: THREE.Material,
  coilRadius: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const group = new THREE.Group();

  // Dark wound magnetic oxide tape coil
  const coilGeo = new THREE.CylinderGeometry(coilRadius, coilRadius, 0.24, 32);
  coilGeo.rotateX(Math.PI / 2);
  disposables.push(coilGeo);
  const coilMesh = new THREE.Mesh(coilGeo, tapeCoilMat);
  group.add(coilMesh);

  // Outer brushed chrome flange ring (front & back rings via open-ended cylinder + collar)
  const flangeGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.26, 28, 1, true);
  flangeGeo.rotateX(Math.PI / 2);
  disposables.push(flangeGeo);
  const flangeMesh = new THREE.Mesh(flangeGeo, chromeMat);
  group.add(flangeMesh);

  // Inner dark spindle bore
  const boreGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.28, 24);
  boreGeo.rotateX(Math.PI / 2);
  disposables.push(boreGeo);
  const boreMesh = new THREE.Mesh(boreGeo, darkHubMat);
  group.add(boreMesh);

  // 6 precision toothed drive spokes radiating from center so rotation is crisp and unmistakable
  const spokeGeo = new THREE.BoxGeometry(0.052, 0.27, 0.27);
  disposables.push(spokeGeo);
  for (let i = 0; i < 6; i += 1) {
    const spoke = new THREE.Mesh(spokeGeo, chromeMat);
    const angle = (i / 6) * Math.PI * 2;
    spoke.position.set(Math.cos(angle) * 0.17, Math.sin(angle) * 0.17, 0);
    spoke.rotation.z = angle + Math.PI / 2;
    group.add(spoke);
  }

  return group;
}

/**
 * True volumetric 360-degree rotating Three.js 3D Cassette Player.
 * Features an extruded hollow smoked-titanium & glass shell, brushed platinum edge trim,
 * front & back metallic foil labels, spinning 6-spoke chrome tape spools, magnetic ribbon,
 * sculpted lower tape bridge, and studio PMREM lighting.
 */
export function Cassette3DStage({
  track,
  isPlaying,
  blurred = false,
  blurMobileOnly = false,
}: Cassette3DStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const livePropsRef = useRef({ track, isPlaying });
  livePropsRef.current = { track, isPlaying };

  const labelTexturesRef = useRef<{
    frontMat: THREE.MeshStandardMaterial | null;
    backMat: THREE.MeshStandardMaterial | null;
    frontTex: THREE.CanvasTexture | null;
    backTex: THREE.CanvasTexture | null;
    maxAnisotropy: number;
  }>({
    frontMat: null,
    backMat: null,
    frontTex: null,
    backTex: null,
    maxAnisotropy: 1,
  });

  // Update dynamic track foil labels smoothly without rebuilding WebGL context
  useEffect(() => {
    const refs = labelTexturesRef.current;
    if (!refs.frontMat || !refs.backMat) return;
    const nextFront = createCassetteFoilTexture(track, 'A');
    const nextBack = createCassetteFoilTexture(track, 'B');
    nextFront.anisotropy = refs.maxAnisotropy;
    nextBack.anisotropy = refs.maxAnisotropy;

    const prevFront = refs.frontTex;
    const prevBack = refs.backTex;

    refs.frontTex = nextFront;
    refs.backTex = nextBack;
    refs.frontMat.map = nextFront;
    refs.frontMat.needsUpdate = true;
    refs.backMat.map = nextBack;
    refs.backMat.needsUpdate = true;

    prevFront?.dispose();
    prevBack?.dispose();
  }, [track]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let disposed = false;
    let rafId = 0;
    let softTimerId = 0;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const gl = renderer.getContext();
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const glRendererString = debugExt
      ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    const isSoftwareGl = detectSoftwareWebGLRenderer(glRendererString);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.setClearColor(0x000000, 0);

    const maxAnisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy() || 1);
    labelTexturesRef.current.maxAnisotropy = maxAnisotropy;

    const rect = mount.getBoundingClientRect();
    const initW = Math.max(120, Math.round(rect.width || 320));
    const initH = Math.max(120, Math.round(rect.height || 320));
    renderer.setSize(initW, initH, false);

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.dataset.testid = 'cassette-3d-canvas';
    mount.innerHTML = '';
    mount.appendChild(canvas);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      if (rafId) window.cancelAnimationFrame(rafId);
      if (softTimerId) window.clearTimeout(softTimerId);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost, false);

    // Scene & Camera
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, initW / initH, 0.1, 40);
    camera.position.set(0, 0.25, 6.15);
    camera.lookAt(0, 0, 0);

    // Studio IBL reflections via RoomEnvironment (identical on GPU & software GL)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;

    // Three-point luxury lighting with warm champagne key + cool sapphire fill + rim
    const hemiLight = new THREE.HemisphereLight(0xf1f5f9, 0x0b1020, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.35);
    keyLight.position.set(4.2, 5.2, 5.4);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xa4a7fa, 1.45);
    fillLight.position.set(-4.5, -2.0, 3.6);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xc7c9fc, 1.9);
    rimLight.position.set(0, 3.2, -5.2);
    scene.add(rimLight);

    const disposables: Array<{ dispose: () => void }> = [];
    const bumpTex = createBrushedMetalBumpTexture();
    disposables.push(bumpTex);

    // Materials across distinct roughness tiers for authentic volumetric depth
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0x0e0f1c,
      roughness: 0.34,
      metalness: 0.4,
      clearcoat: 0.88,
      clearcoatRoughness: 0.14,
      bumpMap: bumpTex,
      bumpScale: 0.004,
      envMapIntensity: 1.25,
    });
    const trimChromeMat = new THREE.MeshStandardMaterial({
      color: 0xe8eaf6,
      roughness: 0.16,
      metalness: 0.92,
      bumpMap: bumpTex,
      bumpScale: 0.003,
      envMapIntensity: 1.5,
    });
    const bridgeBodyMat = new THREE.MeshStandardMaterial({
      color: 0x080912,
      roughness: 0.45,
      metalness: 0.25,
    });
    const glassWindowMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9dbff,
      roughness: 0.08,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const tapeCoilMat = new THREE.MeshStandardMaterial({
      color: 0x261a14,
      roughness: 0.5,
      metalness: 0.2,
    });
    const darkHubMat = new THREE.MeshStandardMaterial({
      color: 0x070810,
      roughness: 0.68,
      metalness: 0.15,
    });
    const copperPadMat = new THREE.MeshStandardMaterial({
      color: 0xd99b52,
      roughness: 0.26,
      metalness: 0.86,
    });
    const frontTex = createCassetteFoilTexture(livePropsRef.current.track, 'A');
    const backTex = createCassetteFoilTexture(livePropsRef.current.track, 'B');
    frontTex.anisotropy = maxAnisotropy;
    backTex.anisotropy = maxAnisotropy;

    const frontLabelMat = new THREE.MeshStandardMaterial({
      map: frontTex,
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.45,
      envMapIntensity: 1.15,
    });
    const backLabelMat = new THREE.MeshStandardMaterial({
      map: backTex,
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.45,
      envMapIntensity: 1.15,
    });

    labelTexturesRef.current.frontMat = frontLabelMat;
    labelTexturesRef.current.backMat = backLabelMat;
    labelTexturesRef.current.frontTex = frontTex;
    labelTexturesRef.current.backTex = backTex;

    disposables.push(
      shellMat,
      trimChromeMat,
      bridgeBodyMat,
      glassWindowMat,
      tapeCoilMat,
      darkHubMat,
      copperPadMat,
      frontLabelMat,
      backLabelMat,
    );

    // Master 3D Cassette Group
    const cassetteGroup = new THREE.Group();
    scene.add(cassetteGroup);

    const { width, height, shellDepth, bridgeDepth, reelSpacingX, reelOffsetY } = CASSETTE_DIMENSIONS;

    // 1. Hollow Beveled Main Extruded Shell (with real cut-out central tape window!)
    const shellShape = buildRoundedRectShape(width, height, 0.16);
    const windowHole = buildRoundedRectPath(1.94, 0.58, 0.085, reelOffsetY);
    shellShape.holes.push(windowHole);

    const shellGeo = new THREE.ExtrudeGeometry(shellShape, {
      steps: 1,
      depth: shellDepth - 0.08,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.035,
      bevelSegments: 2,
      curveSegments: 10,
    });
    shellGeo.center();
    disposables.push(shellGeo);
    const shellMesh = new THREE.Mesh(shellGeo, shellMat);
    cassetteGroup.add(shellMesh);

    // 2. Brushed Platinum Perimeter Rim Band (catches specular light along the thick side edges!)
    const rimOuter = buildRoundedRectShape(width + 0.085, height + 0.085, 0.18);
    const rimInner = buildRoundedRectPath(width + 0.015, height + 0.015, 0.165, 0);
    rimOuter.holes.push(rimInner);
    const rimGeo = new THREE.ExtrudeGeometry(rimOuter, {
      steps: 1,
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
      curveSegments: 10,
    });
    rimGeo.center();
    disposables.push(rimGeo);
    const rimMesh = new THREE.Mesh(rimGeo, trimChromeMat);
    cassetteGroup.add(rimMesh);

    // 3 & 4. Front & Back Metallic Foil Label Plates (generous upper band clear of window hole)
    const labelW = 2.8;
    const labelH = 1.38;
    const labelCenterY = 0.16;
    const labelShape = buildRoundedRectShape(labelW, labelH, 0.08);
    const labelHole = buildRoundedRectPath(1.98, 0.6, 0.09, reelOffsetY - labelCenterY);
    labelShape.holes.push(labelHole);

    // UV-mapped ShapeGeometry gives crisp full-bleed track artwork & typography around the window
    const labelGeo = new THREE.ShapeGeometry(labelShape, 10);
    // Normalize UVs cleanly into [0, 1] across the label bounds
    const posAttr = labelGeo.attributes.position;
    const uvArray = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i += 1) {
      const px = posAttr.getX(i);
      const py = posAttr.getY(i);
      uvArray[i * 2] = (px + labelW / 2) / labelW;
      uvArray[i * 2 + 1] = (py + labelH / 2) / labelH;
    }
    labelGeo.setAttribute('uv', new THREE.BufferAttribute(uvArray, 2));
    disposables.push(labelGeo);

    const frontLabelMesh = new THREE.Mesh(labelGeo, frontLabelMat);
    frontLabelMesh.position.set(0, labelCenterY, shellDepth / 2 + 0.008);
    cassetteGroup.add(frontLabelMesh);

    const backLabelMesh = new THREE.Mesh(labelGeo, backLabelMat);
    backLabelMesh.position.set(0, labelCenterY, -(shellDepth / 2 + 0.008));
    backLabelMesh.rotation.y = Math.PI;
    cassetteGroup.add(backLabelMesh);

    // 5. Recessed Front & Back Crystal Tape Window Panes
    const paneGeo = new THREE.PlaneGeometry(1.94, 0.58);
    disposables.push(paneGeo);
    const frontPane = new THREE.Mesh(paneGeo, glassWindowMat);
    frontPane.position.set(0, reelOffsetY, 0.165);
    frontPane.renderOrder = 4;
    cassetteGroup.add(frontPane);

    const backPane = new THREE.Mesh(paneGeo, glassWindowMat);
    backPane.position.set(0, reelOffsetY, -0.165);
    backPane.renderOrder = 4;
    cassetteGroup.add(backPane);

    // 6 & 7. Dual 6-Spoke Chrome Tape Reels + Wound Magnetic Oxide Coils
    const leftSpool = buildCassetteTapeSpool(trimChromeMat, darkHubMat, tapeCoilMat, 0.54, disposables);
    leftSpool.position.set(-reelSpacingX, reelOffsetY, 0);
    cassetteGroup.add(leftSpool);

    const rightSpool = buildCassetteTapeSpool(trimChromeMat, darkHubMat, tapeCoilMat, 0.42, disposables);
    rightSpool.position.set(reelSpacingX, reelOffsetY, 0);
    cassetteGroup.add(rightSpool);

    // 8. Sculpted Bottom Trapezoidal Tape Bridge (extra depth for authentic tactile volume)
    const bridgeShape = new THREE.Shape();
    bridgeShape.moveTo(-1.12, -1.04);
    bridgeShape.lineTo(1.12, -1.04);
    bridgeShape.lineTo(0.98, -0.58);
    bridgeShape.lineTo(-0.98, -0.58);
    bridgeShape.closePath();

    const bridgeGeo = new THREE.ExtrudeGeometry(bridgeShape, {
      steps: 1,
      depth: bridgeDepth,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    bridgeGeo.translate(0, 0, -bridgeDepth / 2);
    disposables.push(bridgeGeo);
    const bridgeMesh = new THREE.Mesh(bridgeGeo, bridgeBodyMat);
    cassetteGroup.add(bridgeMesh);

    // Brushed chrome head plate strip + copper pressure pad + stainless capstan guide rollers
    const shieldGeo = new THREE.BoxGeometry(1.56, 0.14, bridgeDepth + 0.055);
    disposables.push(shieldGeo);
    const shieldMesh = new THREE.Mesh(shieldGeo, trimChromeMat);
    shieldMesh.position.set(0, -0.84, 0);
    cassetteGroup.add(shieldMesh);

    const padGeo = new THREE.BoxGeometry(0.26, 0.06, 0.12);
    disposables.push(padGeo);
    const padMesh = new THREE.Mesh(padGeo, copperPadMat);
    padMesh.position.set(0, -1.03, 0);
    cassetteGroup.add(padMesh);

    const rollerGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.24, 18);
    rollerGeo.rotateX(Math.PI / 2);
    disposables.push(rollerGeo);
    [-1.18, 1.18].forEach((rx) => {
      const roller = new THREE.Mesh(rollerGeo, trimChromeMat);
      roller.position.set(rx, -0.8, 0);
      cassetteGroup.add(roller);
    });

    // Magnetic tape ribbon passing behind bridge & rollers
    const ribbonGeo = new THREE.BoxGeometry(2.36, 0.18, 0.012);
    disposables.push(ribbonGeo);
    const ribbonMesh = new THREE.Mesh(ribbonGeo, tapeCoilMat);
    ribbonMesh.position.set(0, -0.78, 0);
    cassetteGroup.add(ribbonMesh);

    // 9. Precision Corner Chrome Fasteners (front + back)
    const screwGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.04, 16);
    screwGeo.rotateX(Math.PI / 2);
    disposables.push(screwGeo);
    const screwCoords: Array<[number, number]> = [
      [-1.46, 0.86],
      [1.46, 0.86],
      [-1.46, -0.86],
      [1.46, -0.86],
      [0, -0.74],
    ];
    for (const [sx, sy] of screwCoords) {
      const fScrew = new THREE.Mesh(screwGeo, trimChromeMat);
      fScrew.position.set(sx, sy, shellDepth / 2 + 0.005);
      cassetteGroup.add(fScrew);

      const bScrew = new THREE.Mesh(screwGeo, trimChromeMat);
      bScrew.position.set(sx, sy, -(shellDepth / 2 + 0.005));
      cassetteGroup.add(bScrew);
    }

    // 10. Soft grounded spatial shadow halo beneath cassette
    const shadowGeo = new THREE.CircleGeometry(1.75, 48);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    disposables.push(shadowGeo, shadowMat);
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.position.set(0, -1.38, 0);
    shadowDisc.scale.set(1.25, 1, 0.65);
    scene.add(shadowDisc);

    // Pre-compile shaders once on hardware GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Interactive 360-degree pointer drag
    let isDragging = false;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let orbitState = createInitialCassetteOrbit();
    let spoolAngle = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      orbitState = {
        ...orbitState,
        yaw: (orbitState.yaw + dx * 0.012 + Math.PI * 2) % (Math.PI * 2),
        dragYawVel: Math.max(-4, Math.min(4, dx * 0.14)),
        dragPitchOffset: Math.max(-0.55, Math.min(0.55, orbitState.dragPitchOffset + dy * 0.007)),
      };
    };
    const onPointerUp = (e: PointerEvent) => {
      isDragging = false;
      canvas.releasePointerCapture?.(e.pointerId);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });

    // Responsive ResizeObserver
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (disposed) return;
            const r = mount.getBoundingClientRect();
            const w = Math.max(120, Math.round(r.width));
            const h = Math.max(120, Math.round(r.height));
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h, false);
          })
        : null;
    ro?.observe(mount);

    // Software WebGL GPU-fence pacing helper
    const afterDraw = (cb: () => void) => {
      const glCtx = renderer.getContext();
      if (glCtx instanceof WebGL2RenderingContext) {
        const sync = glCtx.fenceSync(glCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          glCtx.flush();
          const poll = () => {
            if (disposed) {
              glCtx.deleteSync(sync);
              return;
            }
            const status = glCtx.clientWaitSync(sync, 0, 0);
            if (status === glCtx.TIMEOUT_EXPIRED) {
              softTimerId = window.setTimeout(poll, 16);
            } else {
              glCtx.deleteSync(sync);
              softTimerId = window.setTimeout(cb, 85);
            }
          };
          softTimerId = window.setTimeout(poll, 16);
          return;
        }
      }
      softTimerId = window.setTimeout(cb, 110);
    };

    const reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const startMs = performance.now();
    let prevMs = startMs;

    const tick = () => {
      if (disposed) return;
      const nowMs = performance.now();
      const dtSec = Math.min(0.5, Math.max(0.004, (nowMs - prevMs) / 1000));
      prevMs = nowMs;
      const elapsedSec = (nowMs - startMs) / 1000;

      const playing = livePropsRef.current.isPlaying;
      if (!reducedMotion) {
        orbitState = stepCassetteOrbit(orbitState, elapsedSec, dtSec, playing, isDragging);
        spoolAngle = stepTapeSpoolAngle(spoolAngle, dtSec, playing);
      }

      cassetteGroup.rotation.set(orbitState.pitch, orbitState.yaw, orbitState.roll, 'YXZ');
      cassetteGroup.position.y = reducedMotion ? 0.04 : 0.04 + Math.sin(elapsedSec * 1.35) * 0.045;
      leftSpool.rotation.z = -spoolAngle;
      rightSpool.rotation.z = -spoolAngle * 1.18;

      renderer.render(scene, camera);

      if (reducedMotion) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (softTimerId) window.clearTimeout(softTimerId);
      ro?.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);

      labelTexturesRef.current.frontMat = null;
      labelTexturesRef.current.backMat = null;
      labelTexturesRef.current.frontTex?.dispose();
      labelTexturesRef.current.backTex?.dispose();
      labelTexturesRef.current.frontTex = null;
      labelTexturesRef.current.backTex = null;

      for (const item of disposables) {
        item.dispose();
      }
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, []);

  const stageBlurClass = blurred
    ? blurMobileOnly
      ? 'max-lg:blur-md max-lg:opacity-30 max-lg:scale-95 lg:opacity-100 lg:scale-100'
      : 'blur-md opacity-35 scale-95'
    : 'opacity-100 scale-100';

  if (webglFailed) {
    return (
      <div
        data-testid="cassette-3d-fallback"
        className={`w-full h-full flex flex-col items-center justify-center rounded-2xl border border-white/20 bg-white/[0.06] p-6 text-center transition-all duration-500 ${stageBlurClass}`}
      >
        <p className="font-display text-lg font-bold text-white uppercase tracking-wider">{track.title}</p>
        <p className="text-xs text-slate-300 mt-1">{track.artist}</p>
      </div>
    );
  }

  return (
    <div
      data-testid="cassette-3d-stage"
      className={`relative w-full h-full flex items-center justify-center transition-all duration-500 cursor-grab active:cursor-grabbing ${stageBlurClass}`}
      title="Drag to inspect 360° 3D cassette"
    >
      {/* Dedicated unobstructed WebGL mount (zero CSS backdrop-filter over canvas) */}
      <div ref={mountRef} className="w-full h-full" />
    </div>
  );
}
