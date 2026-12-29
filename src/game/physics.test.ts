import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAR_RADIUS,
  checkMatchOutcome,
  computeAIInput,
  createInitialCars,
  normalizeAngle,
  resolveArenaBounds,
  resolveCarCollisions,
  stepCarMovement,
} from './physics';
import { assignUniqueCarPaints, PAINT_PRESETS } from './presets';

test('createInitialCars spawns 6 spaced cars facing inward', () => {
  const cars = createInitialCars(21);
  assert.equal(cars.length, 6);
  assert.equal(cars[0].isPlayer, true);
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const dist = Math.hypot(cars[i].x - cars[j].x, cars[i].z - cars[j].z);
      assert.ok(dist > CAR_RADIUS * 3, `Cars ${i} and ${j} spawned too close`);
    }
  }
});

test('stepCarMovement accelerates forward and consumes boost', () => {
  const [player] = createInitialCars(20);
  player.heading = 0; // faces -Z
  player.vx = 0;
  player.vz = 0;

  stepCarMovement(
    player,
    { forward: true, backward: false, left: false, right: false, boost: true },
    0.2
  );

  assert.ok(player.vz < -5, 'Player should accelerate forward along -Z');
  assert.ok(player.boost < 100, 'Boost should drain while active');
  assert.equal(player.isBoosting, true);
});

test('resolveCarCollisions transfers knockback and awards points to faster rammer', () => {
  const cars = createInitialCars(20);
  const a = cars[0];
  const b = cars[1];

  a.x = 0;
  a.z = 0;
  a.vx = 18;
  a.vz = 0;
  a.isBoosting = true;

  b.x = CAR_RADIUS * 1.8;
  b.z = 0;
  b.vx = 0;
  b.vz = 0;

  const events = resolveCarCollisions([a, b], 'brawl');
  assert.equal(events.length, 1);
  assert.ok(b.vx > 12, 'Defender should receive strong positive X knockback');
  assert.ok(a.score > 0, 'Ramming player should gain score');
  assert.ok(b.hp < b.maxHp, 'Defender HP should drop on high-speed slam');
  assert.equal(events[0].attackerId, a.id);
});

test('resolveArenaBounds bounces cars off walled rim and rings out open-edge cars', () => {
  const [walled] = createInitialCars(15);
  walled.x = 16;
  walled.z = 0;
  walled.vx = 12;
  walled.vz = 0;

  const bounce = resolveArenaBounds(walled, 15, true);
  assert.ok(walled.x <= 15 - walled.radius + 0.01);
  assert.ok(walled.vx < 0, 'Car velocity should bounce inward');
  assert.ok(bounce.wallBounce !== null);

  const [open] = createInitialCars(15);
  open.x = 16;
  open.z = 0;
  open.lastHitBy = 'player';
  open.lastHitTimer = 1.0;

  const ringOut = resolveArenaBounds(open, 15, false);
  assert.equal(open.fallingOut, true);
  assert.equal(ringOut.ringedOutBy, 'player');
});

test('computeAIInput steers toward center when close to open cliff', () => {
  const cars = createInitialCars(20);
  const ai = cars[1];
  ai.x = 16;
  ai.z = 0;
  ai.heading = -Math.PI / 2; // facing outward (+X)

  const input = computeAIInput(ai, cars, 20, false, 0.016);
  assert.equal(input.left || input.right, true, 'AI must turn away from edge');
});

test('checkMatchOutcome resolves knockout victory and brawl timeout', () => {
  const cars = createInitialCars(20);
  for (let i = 1; i < cars.length; i++) {
    cars[i].eliminated = true;
  }

  const koWin = checkMatchOutcome({
    mode: 'knockout',
    cars,
    timeRemaining: 40,
    elapsedSeconds: 32,
    arenaName: 'Sunburst Canyon Bowl',
    bestScore: 100,
    hits: 9,
  });
  assert.ok(koWin !== null);
  assert.equal(koWin.won, true);
  assert.equal(koWin.placement, 1);

  const brawlCars = createInitialCars(20);
  brawlCars[0].score = 800;
  brawlCars[1].score = 400;
  const brawlWin = checkMatchOutcome({
    mode: 'brawl',
    cars: brawlCars,
    timeRemaining: 0,
    elapsedSeconds: 90,
    arenaName: 'Starlight Fairground',
    bestScore: 500,
    hits: 14,
  });
  assert.ok(brawlWin !== null);
  assert.equal(brawlWin.won, true);
  assert.equal(brawlWin.bestScore, 800);
});

test('normalizeAngle wraps angles cleanly into [-pi, pi]', () => {
  assert.ok(Math.abs(normalizeAngle(Math.PI * 3) - Math.PI) < 0.001);
  assert.ok(Math.abs(normalizeAngle(-Math.PI * 3) + Math.PI) < 0.001);
});

test('two-player mode spawns P1 and P2 opposite and declares higher scorer winner', () => {
  const cars = createInitialCars(21, 2);
  const p1 = cars.find((c) => c.isPlayer);
  const p2 = cars.find((c) => c.isPlayer2);
  assert.ok(p1 && p2, 'Both P1 and P2 must exist');
  assert.ok(Math.hypot(p1.x - p2.x, p1.z - p2.z) > 18, 'P1 and P2 should spawn opposite each other');

  p1.score = 320;
  p2.score = 540;
  const snap = checkMatchOutcome({
    mode: 'brawl',
    playerCount: 2,
    cars,
    timeRemaining: 0,
    elapsedSeconds: 90,
    arenaName: 'Starlight Fairground',
    bestScore: 200,
    hits: 10,
  });
  assert.ok(snap !== null);
  assert.equal(snap.playerCount, 2);
  assert.equal(snap.winnerLabel, 'PLAYER 2 WINS');
  assert.equal(snap.p2Score, 540);
});

test('assignUniqueCarPaints guarantees no duplicate car colors in 1P, 2P, or custom picks', () => {
  for (const playerCount of [1, 2] as const) {
    const cars = createInitialCars(21, playerCount);
    for (const playerPaint of PAINT_PRESETS) {
      const assigned = assignUniqueCarPaints(playerPaint, cars);
      assert.equal(assigned.size, cars.length);
      const bodies = cars.map((c) => assigned.get(c.id)?.body.toLowerCase());
      assert.equal(
        new Set(bodies).size,
        cars.length,
        `Duplicate car colors found for ${playerCount}P with P1 paint ${playerPaint.name}: ${bodies.join(', ')}`
      );
    }
  }
});
