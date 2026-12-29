export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'brawl' | 'knockout';

export type PaintFinish = 'gloss' | 'metallic' | 'matte';

export type AIArchetype = 'charger' | 'flanker' | 'opportunist';

export type CameraMode = 'chase' | 'high' | 'hood';

export interface CarPaint {
  name: string;
  body: string;
  bumper: string;
  accent: string;
  finish: PaintFinish;
}

export interface ArenaPreset {
  id: string;
  name: string;
  subtitle: string;
  radius: number;
  hasWalls: boolean;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  floorPrimary: string;
  floorSecondary: string;
  rimColor: string;
  accentColor: string;
}

export type PlayerCount = 1 | 2;

export interface CarPhysicsState {
  id: string;
  isPlayer: boolean;
  isPlayer2?: boolean;
  name: string;
  archetype?: AIArchetype;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number; // radians, 0 faces -Z
  angularVel: number;
  radius: number;
  mass: number;
  boost: number; // 0..100
  isBoosting: boolean;
  hp: number; // 0..100 (for brawl hitpoints / knockback vulnerability)
  maxHp: number;
  eliminated: boolean;
  fallingOut: boolean;
  fallTimer: number;
  hitFlash: number; // seconds
  lastHitBy: string | null;
  lastHitTimer: number; // seconds since last hit by another car
  aiDecisionTimer: number;
  aiTargetId: string | null;
  aiStrafeDir: number;
  score: number;
  kos: number;
}

export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  boost: boolean;
}

export interface CollisionEvent {
  aId: string;
  bId: string;
  x: number;
  z: number;
  nx: number;
  nz: number;
  intensity: number; // 0..1
  relativeSpeed: number;
  attackerId: string | null;
  pointsAwarded: number;
}

export interface WallBounceEvent {
  carId: string;
  x: number;
  z: number;
  nx: number;
  nz: number;
  intensity: number;
}

export interface BoostPad {
  x: number;
  z: number;
  radius: number;
  dirX: number;
  dirZ: number;
}

export interface BumperPillar {
  x: number;
  z: number;
  radius: number;
}

export interface MatchSnapshot {
  won: boolean;
  winnerLabel?: string;
  playerCount: PlayerCount;
  reason: string;
  mode: GameMode;
  arenaName: string;
  score: number;
  bestScore: number;
  kos: number;
  hits: number;
  p2Score?: number;
  p2Kos?: number;
  remainingRivals: number;
  elapsedSeconds: number;
  placement: number;
  totalCars: number;
}

export interface HudState {
  playerCount: PlayerCount;
  score: number;
  bestScore: number;
  combo: number;
  kos: number;
  hp: number;
  maxHp: number;
  boost: number;
  speedKmh: number;
  p2Score: number;
  p2Combo: number;
  p2Kos: number;
  p2Hp: number;
  p2MaxHp: number;
  p2Boost: number;
  p2SpeedKmh: number;
  p2Alive: boolean;
  timeRemaining: number;
  aliveCount: number;
  totalCount: number;
  bannerText: string;
  bannerTone: 'spark' | 'ko' | 'warn';
  bannerSeq: number;
  muted: boolean;
  cameraMode: CameraMode;
  activeArenaName: string;
}
