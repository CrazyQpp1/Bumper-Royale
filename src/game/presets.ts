import type { ArenaPreset, CarPaint } from './types';

export const PAINT_PRESETS: CarPaint[] = [
  {
    name: 'Electric Crimson',
    body: '#d93829',
    bumper: '#1f232c',
    accent: '#f5b82e',
    finish: 'gloss',
  },
  {
    name: 'Turbo Cobalt',
    body: '#2563c9',
    bumper: '#1c2029',
    accent: '#e8eef7',
    finish: 'metallic',
  },
  {
    name: 'Sunburst Gold',
    body: '#e59f1a',
    bumper: '#25211c',
    accent: '#1b1d24',
    finish: 'gloss',
  },
  {
    name: 'Acid Lime',
    body: '#6bb828',
    bumper: '#1c2420',
    accent: '#f2f4e8',
    finish: 'matte',
  },
  {
    name: 'Retro Mint',
    body: '#2da69a',
    bumper: '#262421',
    accent: '#f4e8d1',
    finish: 'gloss',
  },
  {
    name: 'Midnight Violet',
    body: '#6a48b8',
    bumper: '#1d1c24',
    accent: '#f2b705',
    finish: 'metallic',
  },
];

export const RIVAL_PAINTS: CarPaint[] = [
  { name: 'Cobalt', body: '#2563c9', bumper: '#1c2028', accent: '#f0f4fa', finish: 'gloss' },
  { name: 'Sunburst Gold', body: '#e59f1a', bumper: '#24201b', accent: '#20222a', finish: 'gloss' },
  { name: 'Mint', body: '#22a699', bumper: '#1d2424', accent: '#f4e9d6', finish: 'metallic' },
  { name: 'Berry', body: '#c23678', bumper: '#211c24', accent: '#ffd369', finish: 'gloss' },
  { name: 'Lime', body: '#65b828', bumper: '#1e241d', accent: '#f2f5eb', finish: 'matte' },
  { name: 'Violet', body: '#7c4dff', bumper: '#1d1c24', accent: '#f5b82e', finish: 'metallic' },
  { name: 'Coral Orange', body: '#f0652f', bumper: '#221d1a', accent: '#fff4de', finish: 'gloss' },
  { name: 'Crimson', body: '#d93829', bumper: '#1f232c', accent: '#f5b82e', finish: 'gloss' },
];

export const RIVAL_NAMES = ['Rico', 'Zara', 'Milo', 'Tessa', 'Kade'];

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r || 0, g || 0, b || 0];
  }
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return [128, 128, 128];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbDistance(hexA: string, hexB: string): number {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

/**
 * Assigns a guaranteed unique, visually distinct paint color to every car.
 * Player 1 always keeps `playerPaint`; Player 2 and all AI rivals are picked
 * from `RIVAL_PAINTS` without duplicating or clashing with any assigned car.
 */
export function assignUniqueCarPaints(
  playerPaint: CarPaint,
  cars: Array<{ id: string; isPlayer?: boolean; isPlayer2?: boolean }>
): Map<string, CarPaint> {
  const result = new Map<string, CarPaint>();
  const usedHexes: string[] = [];
  const usedNames = new Set<string>();

  const pickDistinct = (): CarPaint => {
    // Prefer a preset with a generous RGB distance from every car already assigned
    const minDistance = 90;
    const candidate = RIVAL_PAINTS.find(
      (p) =>
        !usedNames.has(p.name) &&
        usedHexes.every((hex) => rgbDistance(p.body, hex) >= minDistance)
    );
    if (candidate) {
      usedNames.add(candidate.name);
      usedHexes.push(candidate.body);
      return candidate;
    }

    // Fallback: pick unused color with largest minimum distance from assigned cars
    let best = RIVAL_PAINTS.find((p) => !usedNames.has(p.name)) ?? RIVAL_PAINTS[0];
    let bestDist = -1;
    for (const p of RIVAL_PAINTS) {
      if (usedNames.has(p.name)) continue;
      const dist =
        usedHexes.length === 0
          ? 999
          : Math.min(...usedHexes.map((hex) => rgbDistance(p.body, hex)));
      if (dist > bestDist) {
        bestDist = dist;
        best = p;
      }
    }
    usedNames.add(best.name);
    usedHexes.push(best.body);
    return best;
  };

  // Assign Player 1 first so custom paint is respected
  const p1 = cars.find((c) => c.isPlayer);
  if (p1) {
    result.set(p1.id, playerPaint);
    usedHexes.push(playerPaint.body);
  }

  // Assign Player 2 next so P1 & P2 have maximum color separation
  const p2 = cars.find((c) => c.isPlayer2);
  if (p2) {
    result.set(p2.id, pickDistinct());
  }

  // Assign all remaining AI rivals uniquely
  for (const car of cars) {
    if (result.has(car.id)) continue;
    result.set(car.id, pickDistinct());
  }

  return result;
}

export const BUILTIN_ARENAS: ArenaPreset[] = [
  {
    id: 'fairground',
    name: 'Starlight Fairground',
    subtitle: 'Classic bumper pavilion · Cushioned steel rim',
    radius: 21,
    hasWalls: true,
    skyTop: '#243154',
    skyHorizon: '#e89d6b',
    fogColor: '#c98e72',
    floorPrimary: '#303442',
    floorSecondary: '#3b4052',
    rimColor: '#d93829',
    accentColor: '#f5b82e',
  },
  {
    id: 'desert',
    name: 'Sunburst Canyon Bowl',
    subtitle: 'Open-edge sandstone rim · High knockouts',
    radius: 22,
    hasWalls: false,
    skyTop: '#3e77b3',
    skyHorizon: '#f0c492',
    fogColor: '#dfb488',
    floorPrimary: '#b87f52',
    floorSecondary: '#9f6a44',
    rimColor: '#d96c38',
    accentColor: '#f7d165',
  },
  {
    id: 'harbor',
    name: 'Harbor Rooftop Deck',
    subtitle: 'Golden-hour waterfront plaza · Fast collisions',
    radius: 20,
    hasWalls: true,
    skyTop: '#2f4f73',
    skyHorizon: '#e8b68c',
    fogColor: '#c7a493',
    floorPrimary: '#4d5561',
    floorSecondary: '#5b6472',
    rimColor: '#e0a024',
    accentColor: '#3ec7c1',
  },
];
