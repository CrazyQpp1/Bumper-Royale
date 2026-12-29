import type {
  AIArchetype,
  BoostPad,
  BumperPillar,
  CarPhysicsState,
  CollisionEvent,
  GameMode,
  InputState,
  MatchSnapshot,
  PlayerCount,
  WallBounceEvent,
} from './types';
import { RIVAL_NAMES } from './presets';

export const CAR_RADIUS = 1.48;
export const BRAWL_DURATION_SECONDS = 90;
export const MAX_ACCEL = 32;
export const BOOST_ACCEL = 58;
export const REVERSE_ACCEL = 18;
export const TURN_RATE = 2.9;
export const MAX_SPEED = 20;
export const BOOST_MAX_SPEED = 31;
export const LINEAR_DRAG = 1.85;
export const LATERAL_GRIP = 5.4;
export const BOOST_DRAIN_RATE = 52; // per second
export const BOOST_REGEN_RATE = 22; // per second

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function createInitialCars(arenaRadius: number, playerCount: PlayerCount = 1): CarPhysicsState[] {
  const spawnRing = Math.max(7, arenaRadius * 0.56);
  const archetypes: AIArchetype[] = ['charger', 'flanker', 'opportunist', 'charger', 'flanker'];
  const total = 6;
  const cars: CarPhysicsState[] = [];

  for (let i = 0; i < total; i++) {
    const isPlayer = i === 0;
    const isPlayer2 = playerCount === 2 && i === 3; // Spawn directly opposite P1 facing each other!
    const angle = (i / total) * Math.PI * 2 + Math.PI * 0.5;
    const x = Math.cos(angle) * spawnRing;
    const z = Math.sin(angle) * spawnRing;
    // Face inward toward the center landmark (forward is (-sin h, -cos h))
    const heading = Math.atan2(x, z);

    cars.push({
      id: isPlayer ? 'player' : isPlayer2 ? 'player-2' : `rival-${i}`,
      isPlayer,
      isPlayer2,
      name: isPlayer ? 'P1' : isPlayer2 ? 'P2' : RIVAL_NAMES[(i - 1) % RIVAL_NAMES.length],
      archetype: isPlayer || isPlayer2 ? undefined : archetypes[(i - 1) % archetypes.length],
      x,
      y: 0,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      heading,
      angularVel: 0,
      radius: CAR_RADIUS,
      mass: isPlayer || isPlayer2 ? 1.12 : 1.0,
      boost: 100,
      isBoosting: false,
      hp: 100,
      maxHp: 100,
      eliminated: false,
      fallingOut: false,
      fallTimer: 0,
      hitFlash: 0,
      lastHitBy: null,
      lastHitTimer: 99,
      aiDecisionTimer: 0.4 + i * 0.25,
      aiTargetId: null,
      aiStrafeDir: i % 2 === 0 ? 1 : -1,
      score: 0,
      kos: 0,
    });
  }

  return cars;
}

export function computeAIInput(
  car: CarPhysicsState,
  cars: CarPhysicsState[],
  arenaRadius: number,
  hasWalls: boolean,
  dt: number,
  rng: () => number = Math.random
): InputState {
  if (car.eliminated || car.fallingOut) {
    return { forward: false, backward: false, left: false, right: false, boost: false };
  }

  car.aiDecisionTimer -= dt;
  const distFromCenter = Math.hypot(car.x, car.z);

  // Stay safe near open ledges in knockout arenas
  if (!hasWalls && distFromCenter > arenaRadius * 0.72) {
    const toCenterAngle = Math.atan2(car.x, car.z);
    const diff = normalizeAngle(toCenterAngle - car.heading);
    return {
      forward: Math.abs(diff) < Math.PI * 0.65,
      backward: Math.abs(diff) >= Math.PI * 0.78,
      left: diff > 0.12,
      right: diff < -0.12,
      boost: distFromCenter > arenaRadius * 0.85 && Math.abs(diff) < 0.5 && car.boost > 25,
    };
  }

  const activeTargets = cars.filter((c) => c.id !== car.id && !c.eliminated && !c.fallingOut);
  if (activeTargets.length === 0) {
    return { forward: false, backward: false, left: false, right: false, boost: false };
  }

  let target = activeTargets.find((c) => c.id === car.aiTargetId) ?? null;
  if (!target || car.aiDecisionTimer <= 0) {
    car.aiDecisionTimer = 1.2 + rng() * 1.4;
    if (car.archetype === 'opportunist') {
      // Target lowest HP or closest to rim
      target = activeTargets.reduce((best, curr) => {
        const bestScore = best.hp - Math.hypot(best.x, best.z) * 1.8;
        const currScore = curr.hp - Math.hypot(curr.x, curr.z) * 1.8;
        return currScore < bestScore ? curr : best;
      });
    } else if (car.archetype === 'flanker') {
      target = activeTargets[Math.floor(rng() * activeTargets.length)];
      car.aiStrafeDir = rng() > 0.5 ? 1 : -1;
    } else {
      // Charger picks closest car
      target = activeTargets.reduce((best, curr) => {
        const bd = Math.hypot(best.x - car.x, best.z - car.z);
        const cd = Math.hypot(curr.x - car.x, curr.z - car.z);
        return cd < bd ? curr : best;
      });
    }
    car.aiTargetId = target.id;
  }

  let tx = target.x + target.vx * 0.35;
  let tz = target.z + target.vz * 0.35;
  const distToTarget = Math.hypot(tx - car.x, tz - car.z);

  if (car.archetype === 'flanker' && distToTarget > 6.5) {
    const px = -(tz - car.z) / Math.max(distToTarget, 0.01);
    const pz = (tx - car.x) / Math.max(distToTarget, 0.01);
    tx += px * car.aiStrafeDir * 4.5;
    tz += pz * car.aiStrafeDir * 4.5;
  }

  const desiredAngle = Math.atan2(car.x - tx, car.z - tz);
  const diff = normalizeAngle(desiredAngle - car.heading);

  const aligned = Math.abs(diff) < 0.32;
  const wantBoost =
    car.boost > 45 &&
    aligned &&
    distToTarget > 4 &&
    distToTarget < 16 &&
    (hasWalls || distFromCenter < arenaRadius * 0.65);

  return {
    forward: Math.abs(diff) < 1.35 || distToTarget > 5,
    backward: Math.abs(diff) > 2.15 && distToTarget < 5,
    left: diff > 0.1,
    right: diff < -0.1,
    boost: wantBoost,
  };
}

export function stepCarMovement(car: CarPhysicsState, input: InputState, dt: number): void {
  if (car.eliminated) return;

  car.hitFlash = Math.max(0, car.hitFlash - dt);
  car.lastHitTimer += dt;

  if (car.fallingOut) {
    car.fallTimer += dt;
    car.vy -= 26 * dt;
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.z += car.vz * dt;
    car.heading += car.angularVel * dt;
    if (car.fallTimer > 1.25 || car.y < -14) {
      car.eliminated = true;
    }
    return;
  }

  const fwdX = -Math.sin(car.heading);
  const fwdZ = -Math.cos(car.heading);
  const rightX = Math.cos(car.heading);
  const rightZ = -Math.sin(car.heading);

  // Steering (works smoothly even from low speed for punchy bumper-car spin feel)
  const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  const currentSpeed = Math.hypot(car.vx, car.vz);
  const turnScale = input.backward && !input.forward ? -0.85 : 1.0;
  const responsiveness = 0.72 + Math.min(currentSpeed / 12, 0.38);
  car.angularVel = steerInput * TURN_RATE * turnScale * responsiveness;
  car.heading = normalizeAngle(car.heading + car.angularVel * dt);

  // Boost
  const wantsBoost = input.boost && input.forward && car.boost > (car.isBoosting ? 2 : 14);
  car.isBoosting = wantsBoost;
  if (car.isBoosting) {
    car.boost = Math.max(0, car.boost - BOOST_DRAIN_RATE * dt);
  } else {
    car.boost = Math.min(100, car.boost + BOOST_REGEN_RATE * dt);
  }

  // Forward / Reverse thrust
  if (input.forward) {
    const accel = car.isBoosting ? BOOST_ACCEL : MAX_ACCEL;
    car.vx += fwdX * accel * dt;
    car.vz += fwdZ * accel * dt;
  } else if (input.backward) {
    car.vx -= fwdX * REVERSE_ACCEL * dt;
    car.vz -= fwdZ * REVERSE_ACCEL * dt;
  }

  // Split into forward and lateral components to give arcade drift grip
  const vFwd = car.vx * fwdX + car.vz * fwdZ;
  const vLat = car.vx * rightX + car.vz * rightZ;
  const dampLat = Math.exp(-LATERAL_GRIP * dt);
  const dampFwd = Math.exp(-LINEAR_DRAG * dt);

  const newFwd = vFwd * (input.forward || input.backward ? Math.exp(-LINEAR_DRAG * 0.45 * dt) : dampFwd);
  const newLat = vLat * dampLat;

  car.vx = fwdX * newFwd + rightX * newLat;
  car.vz = fwdZ * newFwd + rightZ * newLat;

  // Cap top speed smoothly so knockback impulses still feel snappy
  const maxAllowed = car.isBoosting ? BOOST_MAX_SPEED : MAX_SPEED;
  const speedAfter = Math.hypot(car.vx, car.vz);
  if (speedAfter > maxAllowed + 8) {
    const scale = (maxAllowed + 8) / speedAfter;
    car.vx *= scale;
    car.vz *= scale;
  }

  car.x += car.vx * dt;
  car.z += car.vz * dt;
}

export function resolveCarCollisions(cars: CarPhysicsState[], mode: GameMode): CollisionEvent[] {
  const events: CollisionEvent[] = [];

  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    if (a.eliminated || a.fallingOut) continue;

    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j];
      if (b.eliminated || b.fallingOut) continue;

      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const minDist = a.radius + b.radius;

      if (dist >= minDist) continue;

      const nx = dist > 0.0001 ? dx / dist : 1;
      const nz = dist > 0.0001 ? dz / dist : 0;
      const overlap = minDist - dist;

      // Positional separation proportional to inverse mass
      const totalInvMass = 1 / a.mass + 1 / b.mass;
      const sepA = overlap * (1 / a.mass / totalInvMass);
      const sepB = overlap * (1 / b.mass / totalInvMass);
      a.x -= nx * sepA;
      a.z -= nz * sepA;
      b.x += nx * sepB;
      b.z += nz * sepB;

      // Relative velocity along collision normal
      const rvx = b.vx - a.vx;
      const rvz = b.vz - a.vz;
      const velAlongNormal = rvx * nx + rvz * nz;
      const relativeSpeed = Math.abs(velAlongNormal);

      if (velAlongNormal > 0) continue;

      // Elastic bumper restitution boosted for joyous pinball-like slams
      const restitution = a.isBoosting || b.isBoosting ? 1.18 : 0.96;
      const impulseMag = (-(1 + restitution) * velAlongNormal) / totalInvMass;

      // Give boosting attacker extra punch
      const aBoostMult = a.isBoosting ? 1.38 : 1.0;
      const bBoostMult = b.isBoosting ? 1.38 : 1.0;

      a.vx -= (impulseMag * nx * bBoostMult) / a.mass;
      a.vz -= (impulseMag * nz * bBoostMult) / a.mass;
      b.vx += (impulseMag * nx * aBoostMult) / b.mass;
      b.vz += (impulseMag * nz * aBoostMult) / b.mass;

      // Ensure crisp separation kick on light bumps
      if (relativeSpeed < 6) {
        const minKick = 3.2;
        a.vx -= nx * minKick;
        a.vz -= nz * minKick;
        b.vx += nx * minKick;
        b.vz += nz * minKick;
      }

      const intensity = clamp(relativeSpeed / 22, 0.15, 1.0);

      // Determine attacker (who drove faster along collision normal into the other)
      const aApproach = a.vx * nx + a.vz * nz;
      const bApproach = -(b.vx * nx + b.vz * nz);
      const preASpeed = Math.hypot(a.vx, a.vz) + (a.isBoosting ? 8 : 0);
      const preBSpeed = Math.hypot(b.vx, b.vz) + (b.isBoosting ? 8 : 0);

      let attacker: CarPhysicsState | null = null;
      let defender: CarPhysicsState | null = null;
      if (relativeSpeed > 4.2) {
        if (aApproach > bApproach + 1 || preASpeed > preBSpeed + 3) {
          attacker = a;
          defender = b;
        } else if (bApproach > aApproach + 1 || preBSpeed > preASpeed + 3) {
          attacker = b;
          defender = a;
        }
      }

      let pointsAwarded = 0;
      if (attacker && defender) {
        const dmg = Math.round(intensity * (attacker.isBoosting ? 24 : 15));
        defender.hitFlash = 0.09;
        defender.lastHitBy = attacker.id;
        defender.lastHitTimer = 0;
        if (mode === 'brawl') {
          defender.hp = Math.max(0, defender.hp - dmg);
          pointsAwarded = Math.round(25 + intensity * 125 + (attacker.isBoosting ? 60 : 0));
          attacker.score += pointsAwarded;
          if (defender.hp <= 0) {
            defender.fallingOut = true;
            defender.vy = 9.5;
            defender.angularVel = 9;
            attacker.kos += 1;
            attacker.score += 300;
          }
        } else {
          // Knockout mode still tracks points and slight vulnerability scaling
          pointsAwarded = Math.round(20 + intensity * 90);
          attacker.score += pointsAwarded;
          defender.hp = Math.max(20, defender.hp - Math.round(dmg * 0.45));
        }
      } else if (relativeSpeed > 2.5) {
        a.hitFlash = 0.05;
        b.hitFlash = 0.05;
        pointsAwarded = 10;
        if (a.isPlayer) a.score += pointsAwarded;
        if (b.isPlayer) b.score += pointsAwarded;
      }

      events.push({
        aId: a.id,
        bId: b.id,
        x: (a.x + b.x) * 0.5,
        z: (a.z + b.z) * 0.5,
        nx,
        nz,
        intensity,
        relativeSpeed,
        attackerId: attacker ? attacker.id : null,
        pointsAwarded,
      });
    }
  }

  return events;
}

export function resolveArenaBounds(
  car: CarPhysicsState,
  arenaRadius: number,
  hasWalls: boolean,
  pillars: BumperPillar[] = []
): { wallBounce: WallBounceEvent | null; ringedOutBy: string | null } {
  if (car.eliminated || car.fallingOut) {
    return { wallBounce: null, ringedOutBy: null };
  }

  let wallBounce: WallBounceEvent | null = null;

  // Check interior bumper pillars
  for (const pillar of pillars) {
    const dx = car.x - pillar.x;
    const dz = car.z - pillar.z;
    const dist = Math.hypot(dx, dz);
    const minDist = car.radius + pillar.radius;
    if (dist < minDist) {
      const nx = dist > 0.0001 ? dx / dist : 1;
      const nz = dist > 0.0001 ? dz / dist : 0;
      car.x = pillar.x + nx * minDist;
      car.z = pillar.z + nz * minDist;
      const vn = car.vx * nx + car.vz * nz;
      if (vn < 0) {
        const bounce = Math.max(8, Math.abs(vn) * 1.15);
        car.vx += nx * bounce - vn * nx;
        car.vz += nz * bounce - vn * nz;
        wallBounce = {
          carId: car.id,
          x: pillar.x + nx * pillar.radius,
          z: pillar.z + nz * pillar.radius,
          nx,
          nz,
          intensity: clamp(Math.abs(vn) / 18, 0.25, 1),
        };
      }
    }
  }

  const distFromCenter = Math.hypot(car.x, car.z);

  if (hasWalls) {
    const maxR = Math.max(4, arenaRadius - car.radius);
    if (distFromCenter > maxR) {
      const nx = -car.x / distFromCenter;
      const nz = -car.z / distFromCenter;
      car.x = -nx * maxR;
      car.z = -nz * maxR;

      const vn = car.vx * nx + car.vz * nz;
      if (vn < 0) {
        car.vx -= 1.72 * vn * nx;
        car.vz -= 1.72 * vn * nz;
        const speed = Math.abs(vn);
        if (speed > 2.2) {
          wallBounce = {
            carId: car.id,
            x: -nx * arenaRadius,
            z: -nz * arenaRadius,
            nx,
            nz,
            intensity: clamp(speed / 20, 0.15, 0.9),
          };
        }
      }
    }
  } else {
    // Open-edge knockout ring
    if (distFromCenter > arenaRadius + 0.5) {
      car.fallingOut = true;
      car.vy = 2.8;
      car.angularVel = 5.5;
      const nx = car.x / Math.max(distFromCenter, 0.01);
      const nz = car.z / Math.max(distFromCenter, 0.01);
      car.vx += nx * 4.5;
      car.vz += nz * 4.5;
      const killer = car.lastHitBy && car.lastHitTimer < 4.5 ? car.lastHitBy : null;
      return { wallBounce, ringedOutBy: killer };
    }
  }

  return { wallBounce, ringedOutBy: null };
}

export function applyBoostPads(car: CarPhysicsState, pads: BoostPad[], dt: number): boolean {
  if (car.eliminated || car.fallingOut) return false;
  for (const pad of pads) {
    const d = Math.hypot(car.x - pad.x, car.z - pad.z);
    if (d < pad.radius + car.radius * 0.65) {
      car.vx += pad.dirX * 52 * dt;
      car.vz += pad.dirZ * 52 * dt;
      car.boost = Math.min(100, car.boost + 40 * dt);
      return true;
    }
  }
  return false;
}

export function respawnBrawlCar(car: CarPhysicsState, arenaRadius: number, index: number): void {
  const angle = (index * 2.1 + Math.random()) % (Math.PI * 2);
  const r = Math.max(6, arenaRadius * 0.45);
  car.x = Math.cos(angle) * r;
  car.z = Math.sin(angle) * r;
  car.y = 0;
  car.vx = 0;
  car.vy = 0;
  car.vz = 0;
  car.heading = Math.atan2(car.x, car.z);
  car.hp = car.maxHp;
  car.boost = 100;
  car.fallingOut = false;
  car.eliminated = false;
  car.fallTimer = 0;
  car.lastHitBy = null;
  car.lastHitTimer = 99;
}

export function checkMatchOutcome(params: {
  mode: GameMode;
  playerCount?: PlayerCount;
  cars: CarPhysicsState[];
  timeRemaining: number;
  elapsedSeconds: number;
  arenaName: string;
  bestScore: number;
  hits: number;
}): MatchSnapshot | null {
  const { mode, cars, timeRemaining, elapsedSeconds, arenaName, bestScore, hits } = params;
  const playerCount: PlayerCount = params.playerCount ?? 1;
  const player = cars.find((c) => c.isPlayer);
  if (!player) return null;
  const player2 = playerCount === 2 ? cars.find((c) => c.isPlayer2) ?? null : null;

  const rivals = cars.filter((c) => !c.isPlayer && !c.isPlayer2);
  const aliveRivals = rivals.filter((c) => !c.eliminated && !c.fallingOut);

  if (mode === 'knockout') {
    if (playerCount === 2 && player2) {
      const p1Alive = !player.eliminated && !player.fallingOut;
      const p2Alive = !player2.eliminated && !player2.fallingOut;
      if (p1Alive && !p2Alive && aliveRivals.length === 0) {
        const finalScore = Math.round(player.score + 500);
        return {
          won: true,
          winnerLabel: 'PLAYER 1 WINS',
          playerCount: 2,
          reason: 'Last bumper car standing',
          mode,
          arenaName,
          score: finalScore,
          bestScore: Math.max(bestScore, finalScore),
          kos: player.kos,
          hits,
          p2Score: Math.round(player2.score),
          p2Kos: player2.kos,
          remainingRivals: 0,
          elapsedSeconds,
          placement: 1,
          totalCars: cars.length,
        };
      }
      if (!p1Alive && p2Alive && aliveRivals.length === 0) {
        const p2Final = Math.round(player2.score + 500);
        return {
          won: true,
          winnerLabel: 'PLAYER 2 WINS',
          playerCount: 2,
          reason: 'Last bumper car standing',
          mode,
          arenaName,
          score: Math.round(player.score),
          bestScore: Math.max(bestScore, p2Final, Math.round(player.score)),
          kos: player.kos,
          hits,
          p2Score: p2Final,
          p2Kos: player2.kos,
          remainingRivals: 0,
          elapsedSeconds,
          placement: 2,
          totalCars: cars.length,
        };
      }
      if (!p1Alive && !p2Alive) {
        const p1Won = player.score >= player2.score;
        return {
          won: false,
          winnerLabel: player.score === player2.score ? 'DOUBLE KO' : p1Won ? 'P1 AHEAD' : 'P2 AHEAD',
          playerCount: 2,
          reason: 'Both players knocked out',
          mode,
          arenaName,
          score: Math.round(player.score),
          bestScore: Math.max(bestScore, Math.round(player.score), Math.round(player2.score)),
          kos: player.kos,
          hits,
          p2Score: Math.round(player2.score),
          p2Kos: player2.kos,
          remainingRivals: aliveRivals.length,
          elapsedSeconds,
          placement: aliveRivals.length + 1,
          totalCars: cars.length,
        };
      }
      return null;
    }

    if (player.eliminated || player.fallingOut) {
      const placement = aliveRivals.length + 1;
      const newBest = Math.max(bestScore, player.score);
      return {
        won: false,
        playerCount: 1,
        reason: 'Knocked out of the ring',
        mode,
        arenaName,
        score: Math.round(player.score),
        bestScore: Math.round(newBest),
        kos: player.kos,
        hits,
        remainingRivals: aliveRivals.length,
        elapsedSeconds,
        placement,
        totalCars: cars.length,
      };
    }

    if (aliveRivals.length === 0) {
      const bonus = 500;
      const finalScore = Math.round(player.score + bonus);
      return {
        won: true,
        playerCount: 1,
        reason: 'Last bumper car standing',
        mode,
        arenaName,
        score: finalScore,
        bestScore: Math.max(bestScore, finalScore),
        kos: player.kos,
        hits,
        remainingRivals: 0,
        elapsedSeconds,
        placement: 1,
        totalCars: cars.length,
      };
    }
    return null;
  }

  // Brawl mode ends when time runs out
  if (timeRemaining <= 0) {
    if (playerCount === 2 && player2) {
      const p1Score = Math.round(player.score);
      const p2Score = Math.round(player2.score);
      const tie = p1Score === p2Score;
      const p1Leads = p1Score > p2Score;
      const sorted = [...cars].sort((a, b) => b.score - a.score);
      const placement = sorted.findIndex((c) => c.isPlayer) + 1;
      return {
        won: !tie,
        winnerLabel: tie ? 'DRAW MATCH' : p1Leads ? 'PLAYER 1 WINS' : 'PLAYER 2 WINS',
        playerCount: 2,
        reason: tie ? 'Equal score at the buzzer' : `Won by ${Math.abs(p1Score - p2Score)} points`,
        mode,
        arenaName,
        score: p1Score,
        bestScore: Math.max(bestScore, p1Score, p2Score),
        kos: player.kos,
        hits,
        p2Score,
        p2Kos: player2.kos,
        remainingRivals: aliveRivals.length,
        elapsedSeconds,
        placement,
        totalCars: cars.length,
      };
    }

    const sorted = [...cars].sort((a, b) => b.score - a.score);
    const placement = sorted.findIndex((c) => c.isPlayer) + 1;
    const finalScore = Math.round(player.score);
    return {
      won: placement === 1,
      playerCount: 1,
      reason: placement === 1 ? 'Arena brawl champion' : `Finished #${placement} on points`,
      mode,
      arenaName,
      score: finalScore,
      bestScore: Math.max(bestScore, finalScore),
      kos: player.kos,
      hits,
      remainingRivals: aliveRivals.length,
      elapsedSeconds,
      placement,
      totalCars: cars.length,
    };
  }

  return null;
}
