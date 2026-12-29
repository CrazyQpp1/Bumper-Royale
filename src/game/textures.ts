import * as THREE from 'three';
import type { ArenaPreset } from './types';

function makeCanvas(size = 512): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

/** Deterministic PRNG so procedural textures are consistent and crisp */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createArenaFloorTextures(
  arena: ArenaPreset,
  maxAnisotropy: number
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 1024;
  const { canvas, ctx } = makeCanvas(size);
  const bump = makeCanvas(size);
  const rough = makeCanvas(size);
  const rand = mulberry32(arena.id === 'fairground' ? 101 : arena.id === 'desert' ? 202 : 303);

  if (arena.id === 'fairground') {
    // High-detail brushed steel diamond-plate bumper car floor with realistic wear & tire scuffs
    const tile = size / 4;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const isAlt = (x + y) % 2 === 0;
        const baseColor = isAlt ? '#2f3545' : '#3d4457';
        ctx.fillStyle = baseColor;
        ctx.fillRect(x * tile, y * tile, tile, tile);

        // Directional brushed steel grain across each plate
        const grad = ctx.createLinearGradient(x * tile, y * tile, (x + 1) * tile, (y + 1) * tile);
        grad.addColorStop(0, 'rgba(255,255,255,0.06)');
        grad.addColorStop(0.5, 'rgba(0,0,0,0.05)');
        grad.addColorStop(1, 'rgba(255,255,255,0.05)');
        ctx.fillStyle = grad;
        ctx.fillRect(x * tile, y * tile, tile, tile);

        // Fine brush lines in diffuse + roughness
        bump.ctx.fillStyle = '#808080';
        bump.ctx.fillRect(x * tile, y * tile, tile, tile);
        rough.ctx.fillStyle = isAlt ? '#7a7a7a' : '#8e8e8e';
        rough.ctx.fillRect(x * tile, y * tile, tile, tile);

        const horiz = (x + y) % 2 === 0;
        for (let s = 0; s < 26; s++) {
          const off = (s / 26) * tile + rand() * 5;
          ctx.strokeStyle = rand() > 0.5 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.04)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          if (horiz) {
            ctx.moveTo(x * tile + 4, y * tile + off);
            ctx.lineTo((x + 1) * tile - 4, y * tile + off);
          } else {
            ctx.moveTo(x * tile + off, y * tile + 4);
            ctx.lineTo(x * tile + off, (y + 1) * tile - 4);
          }
          ctx.stroke();

          rough.ctx.strokeStyle = rand() > 0.5 ? '#606060' : '#a8a8a8';
          rough.ctx.lineWidth = 1.5;
          rough.ctx.beginPath();
          if (horiz) {
            rough.ctx.moveTo(x * tile + 4, y * tile + off);
            rough.ctx.lineTo((x + 1) * tile - 4, y * tile + off);
          } else {
            rough.ctx.moveTo(x * tile + off, y * tile + 4);
            rough.ctx.lineTo(x * tile + off, (y + 1) * tile - 4);
          }
          rough.ctx.stroke();
        }

        // Recessed bolted steel seam border
        ctx.strokeStyle = 'rgba(12,14,20,0.72)';
        ctx.lineWidth = 5;
        ctx.strokeRect(x * tile + 2.5, y * tile + 2.5, tile - 5, tile - 5);

        ctx.strokeStyle = 'rgba(255,255,255,0.11)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x * tile + 7, y * tile + 7, tile - 14, tile - 14);

        bump.ctx.strokeStyle = '#202020';
        bump.ctx.lineWidth = 6;
        bump.ctx.strokeRect(x * tile + 2.5, y * tile + 2.5, tile - 5, tile - 5);

        rough.ctx.strokeStyle = '#e0e0e0';
        rough.ctx.lineWidth = 6;
        rough.ctx.strokeRect(x * tile + 2.5, y * tile + 2.5, tile - 5, tile - 5);

        // Corner rivets
        for (const [rx, ry] of [
          [16, 16],
          [tile - 16, 16],
          [16, tile - 16],
          [tile - 16, tile - 16],
        ]) {
          ctx.fillStyle = 'rgba(220,230,245,0.22)';
          ctx.beginPath();
          ctx.arc(x * tile + rx, y * tile + ry, 3.2, 0, Math.PI * 2);
          ctx.fill();

          bump.ctx.fillStyle = '#dcdcdc';
          bump.ctx.beginPath();
          bump.ctx.arc(x * tile + rx, y * tile + ry, 3.8, 0, Math.PI * 2);
          bump.ctx.fill();

          rough.ctx.fillStyle = '#484848';
          rough.ctx.beginPath();
          rough.ctx.arc(x * tile + rx, y * tile + ry, 3.6, 0, Math.PI * 2);
          rough.ctx.fill();
        }

        // Raised diamond-plate tread pattern
        for (let dy = 34; dy < tile - 20; dy += 36) {
          for (let dx = 34; dx < tile - 20; dx += 36) {
            const ang = (dx + dy) % 72 === 0 ? Math.PI / 4 : -Math.PI / 4;
            ctx.fillStyle = 'rgba(255,255,255,0.05)';
            ctx.beginPath();
            ctx.ellipse(x * tile + dx, y * tile + dy, 8, 2.8, ang, 0, Math.PI * 2);
            ctx.fill();

            bump.ctx.fillStyle = '#cfcfcf';
            bump.ctx.beginPath();
            bump.ctx.ellipse(x * tile + dx, y * tile + dy, 8, 2.8, ang, 0, Math.PI * 2);
            bump.ctx.fill();

            rough.ctx.fillStyle = '#565656';
            rough.ctx.beginPath();
            rough.ctx.ellipse(x * tile + dx, y * tile + dy, 8, 2.8, ang, 0, Math.PI * 2);
            rough.ctx.fill();
          }
        }
      }
    }

    // Polished golden wear patches reflecting carnival overhead lights
    for (let i = 0; i < 14; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rad = 60 + rand() * 110;
      const rg = rough.ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      rg.addColorStop(0, 'rgba(65,65,65,0.55)');
      rg.addColorStop(1, 'rgba(130,130,130,0)');
      rough.ctx.fillStyle = rg;
      rough.ctx.beginPath();
      rough.ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      rough.ctx.fill();
    }

    // Rubber tire drift scuffs (matte streaks across steel!)
    for (let i = 0; i < 36; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      const rad = 38 + rand() * 140;
      const a0 = rand() * Math.PI * 2;
      const a1 = a0 + 0.4 + rand() * 1.1;
      const lw = 3 + rand() * 5;

      ctx.strokeStyle = `rgba(12,13,18,${0.09 + rand() * 0.14})`;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(sx, sy, rad, a0, a1);
      ctx.stroke();

      rough.ctx.strokeStyle = 'rgba(235,235,235,0.7)';
      rough.ctx.lineWidth = lw + 1;
      rough.ctx.beginPath();
      rough.ctx.arc(sx, sy, rad, a0, a1);
      rough.ctx.stroke();
    }
  } else if (arena.id === 'desert') {
    ctx.fillStyle = arena.floorPrimary;
    ctx.fillRect(0, 0, size, size);
    bump.ctx.fillStyle = '#7e7e7e';
    bump.ctx.fillRect(0, 0, size, size);
    rough.ctx.fillStyle = '#d8d8d8';
    rough.ctx.fillRect(0, 0, size, size);

    // Sedimentary sandstone strata & dusty grit
    for (let i = 0; i < 650; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const r = 6 + rand() * 32;
      ctx.fillStyle = rand() > 0.48 ? 'rgba(245,208,162,0.12)' : 'rgba(90,48,24,0.11)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();

      bump.ctx.fillStyle = rand() > 0.5 ? '#9e9e9e' : '#5e5e5e';
      bump.ctx.beginPath();
      bump.ctx.arc(px, py, r * 0.65, 0, Math.PI * 2);
      bump.ctx.fill();

      rough.ctx.fillStyle = rand() > 0.5 ? '#ebebeb' : '#bcbcbc';
      rough.ctx.beginPath();
      rough.ctx.arc(px, py, r * 0.7, 0, Math.PI * 2);
      rough.ctx.fill();
    }

    // Fine pebble grain
    for (let i = 0; i < 2400; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const s = 1 + rand() * 2.5;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,235,200,0.08)' : 'rgba(65,34,18,0.1)';
      ctx.fillRect(px, py, s, s);
      bump.ctx.fillStyle = rand() > 0.5 ? '#c6c6c6' : '#424242';
      bump.ctx.fillRect(px, py, s, s);
    }

    // Flagstone joints
    ctx.strokeStyle = 'rgba(72,38,18,0.34)';
    ctx.lineWidth = 4;
    bump.ctx.strokeStyle = '#262626';
    bump.ctx.lineWidth = 6;
    for (let k = 0; k < 4; k++) {
      const pos = (k * size) / 4;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
      ctx.stroke();

      bump.ctx.beginPath();
      bump.ctx.moveTo(pos, 0);
      bump.ctx.lineTo(pos, size);
      bump.ctx.stroke();
      bump.ctx.beginPath();
      bump.ctx.moveTo(0, pos);
      bump.ctx.lineTo(size, pos);
      bump.ctx.stroke();
    }
  } else {
    // Weathered coastal rooftop concrete with realistic aggregate + subtle damp sheen patches
    ctx.fillStyle = arena.floorPrimary;
    ctx.fillRect(0, 0, size, size);
    bump.ctx.fillStyle = '#808080';
    bump.ctx.fillRect(0, 0, size, size);
    rough.ctx.fillStyle = '#c8c8c8';
    rough.ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 3600; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const v = rand() > 0.5 ? 255 : 0;
      const sz = 1 + rand() * 3;
      ctx.fillStyle = `rgba(${v},${v},${v},${0.02 + rand() * 0.035})`;
      ctx.fillRect(px, py, sz, sz);
      bump.ctx.fillStyle = rand() > 0.5 ? '#9e9e9e' : '#626262';
      bump.ctx.fillRect(px, py, sz, sz);
    }

    // Damp coastal concrete gloss patches
    for (let i = 0; i < 10; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rad = 55 + rand() * 120;
      const rg = rough.ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      rg.addColorStop(0, 'rgba(60,60,60,0.6)');
      rg.addColorStop(1, 'rgba(180,180,180,0)');
      rough.ctx.fillStyle = rg;
      rough.ctx.beginPath();
      rough.ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      rough.ctx.fill();
    }

    // Concrete expansion joints
    ctx.strokeStyle = 'rgba(18,22,30,0.38)';
    ctx.lineWidth = 5;
    bump.ctx.strokeStyle = '#242424';
    bump.ctx.lineWidth = 6;
    for (let k = 0; k < 2; k++) {
      const pos = (k * size) / 2;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
      ctx.stroke();

      bump.ctx.beginPath();
      bump.ctx.moveTo(pos, 0);
      bump.ctx.lineTo(pos, size);
      bump.ctx.stroke();
      bump.ctx.beginPath();
      bump.ctx.moveTo(0, pos);
      bump.ctx.lineTo(size, pos);
      bump.ctx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 6);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bump.canvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 6);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(6, 6);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, roughnessMap };
}

export function createRubberBumperTextures(): { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const bump = makeCanvas(size);
  const rough = makeCanvas(size);
  const rand = mulberry32(909);

  bump.ctx.fillStyle = '#7e7e7e';
  bump.ctx.fillRect(0, 0, size, size);
  rough.ctx.fillStyle = '#cfcfcf';
  rough.ctx.fillRect(0, 0, size, size);

  // Fine vulcanized rubber grain + scuff variation
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    bump.ctx.fillStyle = rand() > 0.5 ? '#969696' : '#666666';
    bump.ctx.fillRect(x, y, 2, 2);
    rough.ctx.fillStyle = rand() > 0.5 ? '#e4e4e4' : '#b2b2b2';
    rough.ctx.fillRect(x, y, 2, 2);
  }

  // Horizontal bumper ribs
  for (let y = 0; y < size; y += 32) {
    bump.ctx.fillStyle = '#4a4a4a';
    bump.ctx.fillRect(0, y, size, 4);
    rough.ctx.fillStyle = '#999999';
    rough.ctx.fillRect(0, y + 6, size, 3);
  }

  const bumpMap = new THREE.CanvasTexture(bump.canvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 1);

  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(4, 1);

  return { bumpMap, roughnessMap };
}

export function createLeatherSeatTexture(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const diff = makeCanvas(size);
  const bump = makeCanvas(size);
  const rand = mulberry32(414);

  diff.ctx.fillStyle = '#202229';
  diff.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#808080';
  bump.ctx.fillRect(0, 0, size, size);

  // Subtle leather pebble grain
  for (let i = 0; i < 1800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    diff.ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    diff.ctx.fillRect(x, y, 2, 2);
    bump.ctx.fillStyle = rand() > 0.5 ? '#949494' : '#6c6c6c';
    bump.ctx.fillRect(x, y, 2, 2);
  }

  // Classic diamond tuck-and-roll upholstery stitching
  diff.ctx.strokeStyle = 'rgba(10,12,16,0.75)';
  diff.ctx.lineWidth = 2;
  bump.ctx.strokeStyle = '#383838';
  bump.ctx.lineWidth = 4;
  for (let i = -size; i < size * 2; i += 44) {
    diff.ctx.beginPath();
    diff.ctx.moveTo(i, 0);
    diff.ctx.lineTo(i + size, size);
    diff.ctx.stroke();
    diff.ctx.beginPath();
    diff.ctx.moveTo(i + size, 0);
    diff.ctx.lineTo(i, size);
    diff.ctx.stroke();

    bump.ctx.beginPath();
    bump.ctx.moveTo(i, 0);
    bump.ctx.lineTo(i + size, size);
    bump.ctx.stroke();
    bump.ctx.beginPath();
    bump.ctx.moveTo(i + size, 0);
    bump.ctx.lineTo(i, size);
    bump.ctx.stroke();
  }

  const map = new THREE.CanvasTexture(diff.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bump.canvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

export function createCarPaintFlakeTexture(): THREE.CanvasTexture {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size);
  const rand = mulberry32(777);
  ctx.fillStyle = '#404040';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 3200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 50 + Math.floor(rand() * 48);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export function createAwningStripeTexture(colorA: string, colorB: string, maxAnisotropy: number): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512);
  const rand = mulberry32(555);
  const stripes = 8;
  const w = 512 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * w, 0, w, 512);
    // Subtle canvas fabric shadow along seams
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(i * w, 0, 3, 512);
  }
  // Vertical canvas weave shading
  for (let y = 0; y < 512; y += 4) {
    ctx.fillStyle = `rgba(0,0,0,${rand() * 0.035})`;
    ctx.fillRect(0, y, 512, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size);
  // Dual-stage ambient occlusion: dense dark core right under bumper + soft natural penumbra
  const outer = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size / 2);
  outer.addColorStop(0, 'rgba(4, 6, 12, 0.82)');
  outer.addColorStop(0.45, 'rgba(5, 7, 14, 0.56)');
  outer.addColorStop(0.75, 'rgba(6, 8, 16, 0.2)');
  outer.addColorStop(1, 'rgba(6, 8, 16, 0)');
  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLightGlowTexture(innerRgba = 'rgba(255,230,170,0.9)', midRgba = 'rgba(255,175,75,0.3)'): THREE.CanvasTexture {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.32, midRgba);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHeadlightPoolTexture(): THREE.CanvasTexture {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size);
  const grad = ctx.createRadialGradient(size / 2, size * 0.88, 6, size / 2, size * 0.48, size * 0.52);
  grad.addColorStop(0, 'rgba(255, 240, 195, 0.34)');
  grad.addColorStop(0.45, 'rgba(255, 224, 155, 0.14)');
  grad.addColorStop(1, 'rgba(255, 210, 130, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(size * 0.32, size * 0.96);
  ctx.lineTo(size * 0.04, size * 0.05);
  ctx.lineTo(size * 0.96, size * 0.05);
  ctx.lineTo(size * 0.68, size * 0.96);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Rich equirectangular golden-hour environment reflection map.
 * Gives metallic cars, chrome trim, glass visors, and steel floors lifelike sky/sun/bulb reflections.
 */
export function createGoldenHourEnvTexture(topHex: string, horizonHex: string, groundHex = '#2a2220'): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.46, horizonHex);
  grad.addColorStop(0.54, '#f7c58a');
  grad.addColorStop(0.62, '#4a3d35');
  grad.addColorStop(1, groundHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Bright warm solar disc reflection highlight
  const sunX = width * 0.66;
  const sunY = height * 0.38;
  const sun = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 68);
  sun.addColorStop(0, 'rgba(255, 250, 225, 1.0)');
  sun.addColorStop(0.22, 'rgba(255, 210, 120, 0.85)');
  sun.addColorStop(0.6, 'rgba(255, 150, 70, 0.25)');
  sun.addColorStop(1, 'rgba(255, 140, 60, 0)');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 68, 0, Math.PI * 2);
  ctx.fill();

  // Warm overhead carnival bulb streak highlights around horizon band
  for (let i = 0; i < 12; i++) {
    const bx = (i / 12) * width + 18;
    const by = height * 0.44 + (i % 2) * 8;
    const bg = ctx.createRadialGradient(bx, by, 1, bx, by, 14);
    bg.addColorStop(0, 'rgba(255, 244, 195, 0.9)');
    bg.addColorStop(0.5, 'rgba(255, 185, 95, 0.32)');
    bg.addColorStop(1, 'rgba(255, 180, 80, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cool twilight sky bounce opposite the sun
  const cool = ctx.createRadialGradient(width * 0.2, height * 0.26, 6, width * 0.2, height * 0.26, 85);
  cool.addColorStop(0, 'rgba(180, 218, 255, 0.48)');
  cool.addColorStop(1, 'rgba(120, 160, 220, 0)');
  ctx.fillStyle = cool;
  ctx.beginPath();
  ctx.arc(width * 0.2, height * 0.26, 85, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

export function createSkyGradientTexture(topHex: string, horizonHex: string): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(313);

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.36, '#485b82');
  grad.addColorStop(0.55, horizonHex);
  grad.addColorStop(0.75, '#d69771');
  grad.addColorStop(1, horizonHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Delicate pinpoint twilight stars near zenith
  for (let i = 0; i < 90; i++) {
    const sx = rand() * width;
    const sy = rand() * (height * 0.27);
    const alpha = 0.16 + rand() * 0.42;
    const radius = 0.45 + rand() * 0.6;
    ctx.fillStyle = `rgba(255,248,232,${alpha})`;
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft sunlit cirrus clouds near the horizon
  for (let i = 0; i < 20; i++) {
    const cx = rand() * width;
    const cy = height * (0.28 + rand() * 0.23);
    const rx = 55 + rand() * 135;
    const ry = 8 + rand() * 18;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    cg.addColorStop(0, 'rgba(255, 224, 186, 0.24)');
    cg.addColorStop(1, 'rgba(255, 198, 152, 0)');
    ctx.fillStyle = cg;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFabricSuitTexture(): { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 128;
  const bump = makeCanvas(size);
  const rough = makeCanvas(size);
  bump.ctx.fillStyle = '#808080';
  bump.ctx.fillRect(0, 0, size, size);
  rough.ctx.fillStyle = '#dcdcdc';
  rough.ctx.fillRect(0, 0, size, size);

  // Fine quilted motorsport Nomex cross-weave
  for (let y = 0; y < size; y += 8) {
    for (let x = 0; x < size; x += 8) {
      bump.ctx.fillStyle = ((x + y) / 8) % 2 === 0 ? '#9b9b9b' : '#656565';
      bump.ctx.fillRect(x, y, 7, 7);
      rough.ctx.fillStyle = ((x + y) / 8) % 2 === 0 ? '#ececec' : '#c6c6c6';
      rough.ctx.fillRect(x, y, 7, 7);
    }
  }

  const bumpMap = new THREE.CanvasTexture(bump.canvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);

  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(4, 4);

  return { bumpMap, roughnessMap };
}
