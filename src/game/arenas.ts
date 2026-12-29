import * as THREE from 'three';
import type { ArenaPreset, BoostPad, BumperPillar } from './types';
import {
  createArenaFloorTextures,
  createAwningStripeTexture,
  createContactShadowTexture,
  createLightGlowTexture,
  createRubberBumperTextures,
  createSkyGradientTexture,
} from './textures';

export interface BuiltArena {
  group: THREE.Group;
  boostPads: BoostPad[];
  pillars: BumperPillar[];
  skyTexture: THREE.CanvasTexture;
  disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture>;
  animatedLights: THREE.Mesh[];
}

function addBoostPadMesh(
  group: THREE.Group,
  pad: BoostPad,
  accentHex: string,
  disposables: BuiltArena['disposables']
): void {
  const angle = Math.atan2(pad.dirX, pad.dirZ);
  const padGroup = new THREE.Group();
  padGroup.position.set(pad.x, 0.04, pad.z);
  padGroup.rotation.y = angle;

  const baseGeo = new THREE.BoxGeometry(2.6, 0.05, 3.8);
  const baseMat = new THREE.MeshStandardMaterial({
    color: '#1e222e',
    roughness: 0.45,
    metalness: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const base = new THREE.Mesh(baseGeo, baseMat);
  padGroup.add(base);

  const chevShape = new THREE.Shape();
  chevShape.moveTo(-0.85, -0.45);
  chevShape.lineTo(0, 0.45);
  chevShape.lineTo(0.85, -0.45);
  chevShape.lineTo(0.55, -0.45);
  chevShape.lineTo(0, 0.14);
  chevShape.lineTo(-0.55, -0.45);
  chevShape.closePath();

  const chevGeo = new THREE.ShapeGeometry(chevShape);
  chevGeo.rotateX(-Math.PI / 2);
  const chevMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.15,
    roughness: 0.2,
    metalness: 0.2,
  });

  for (const dz of [-0.95, 0, 0.95]) {
    const chev = new THREE.Mesh(chevGeo, chevMat);
    chev.position.set(0, 0.04, dz);
    padGroup.add(chev);
  }

  group.add(padGroup);
  disposables.push(baseGeo, baseMat, chevGeo, chevMat);
}

export function buildBuiltinArena(
  arena: ArenaPreset,
  maxAnisotropy: number
): BuiltArena {
  const group = new THREE.Group();
  const disposables: BuiltArena['disposables'] = [];
  const animatedLights: THREE.Mesh[] = [];
  const r = arena.radius;

  const skyTexture = createSkyGradientTexture(arena.skyTop, arena.skyHorizon);
  disposables.push(skyTexture);

  const boostPads: BoostPad[] = [
    { x: 0, z: -r * 0.48, radius: 2.1, dirX: 1, dirZ: 0 },
    { x: 0, z: r * 0.48, radius: 2.1, dirX: -1, dirZ: 0 },
    { x: -r * 0.48, z: 0, radius: 2.1, dirX: 0, dirZ: -1 },
    { x: r * 0.48, z: 0, radius: 2.1, dirX: 0, dirZ: 1 },
  ];

  const pillars: BumperPillar[] = [];

  // Built-in rich outdoor arenas with full PBR diffuse + bump + roughness maps
  const { map: floorMap, bumpMap: floorBump, roughnessMap: floorRough } = createArenaFloorTextures(arena, maxAnisotropy);
  disposables.push(floorMap, floorBump, floorRough);

  const floorGeo = new THREE.CylinderGeometry(r, r + 1.4, 1.4, 64);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: floorMap,
    bumpMap: floorBump,
    bumpScale: arena.id === 'desert' ? 0.1 : 0.065,
    roughnessMap: floorRough,
    roughness: 1.0,
    metalness: arena.id === 'fairground' ? 0.52 : arena.id === 'harbor' ? 0.18 : 0.04,
    envMapIntensity: arena.id === 'fairground' ? 1.15 : 0.85,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.7;
  floor.receiveShadow = true;
  group.add(floor);
  disposables.push(floorGeo, floorMat);

  // Outer perimeter ring / hazard curb
  if (arena.hasWalls) {
    const rimGeo = new THREE.TorusGeometry(r + 0.35, 0.72, 14, 64);
    rimGeo.rotateX(Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({
      color: arena.rimColor,
      roughness: 0.45,
      metalness: 0.25,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = 0.52;
    rim.castShadow = true;
    rim.receiveShadow = true;
    group.add(rim);
    disposables.push(rimGeo, rimMat);

    // Inner dark rubber bumper strip along the arena rim
    const innerRimGeo = new THREE.TorusGeometry(r - 0.12, 0.28, 8, 64);
    innerRimGeo.rotateX(Math.PI / 2);
    const innerRimMat = new THREE.MeshStandardMaterial({
      color: '#1b1f27',
      roughness: 0.9,
      metalness: 0.05,
    });
    const innerRim = new THREE.Mesh(innerRimGeo, innerRimMat);
    innerRim.position.y = 0.44;
    group.add(innerRim);
    disposables.push(innerRimGeo, innerRimMat);
  } else {
    // Open-edge caution ring for knockout arena
    const warnGeo = new THREE.RingGeometry(r - 1.35, r, 56);
    warnGeo.rotateX(-Math.PI / 2);
    const warnMat = new THREE.MeshStandardMaterial({
      color: arena.accentColor,
      roughness: 0.65,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const warn = new THREE.Mesh(warnGeo, warnMat);
    warn.position.y = 0.02;
    group.add(warn);
    disposables.push(warnGeo, warnMat);
  }

  // Painted center medallion ring
  const medGeo = new THREE.RingGeometry(3.1, 3.65, 48);
  medGeo.rotateX(-Math.PI / 2);
  const medMat = new THREE.MeshStandardMaterial({
    color: arena.accentColor,
    roughness: 0.5,
    metalness: 0.2,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const med = new THREE.Mesh(medGeo, medMat);
  med.position.y = 0.025;
  group.add(med);
  disposables.push(medGeo, medMat);

  // Boost pads
  for (const pad of boostPads) {
    addBoostPadMesh(group, pad, arena.accentColor, disposables);
  }

  // Theme-specific architecture, landmarks, and extended outdoor horizon
  if (arena.id === 'fairground') {
    const pillarRubber = createRubberBumperTextures();
    const bulbGlowTex = createLightGlowTexture('rgba(255,244,200,0.95)', 'rgba(255,170,65,0.28)');
    const pillarAoTex = createContactShadowTexture();
    disposables.push(pillarRubber.bumpMap, pillarRubber.roughnessMap, bulbGlowTex, pillarAoTex);

    // Center bumper island pillar with rubber guard belt, brass cap, and grounded AO shadow
    const pGeo = new THREE.CylinderGeometry(1.85, 2.05, 1.15, 32);
    const pMat = new THREE.MeshPhysicalMaterial({
      color: '#c92e22',
      roughness: 0.24,
      metalness: 0.28,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.25,
    });
    const centerPillar = new THREE.Mesh(pGeo, pMat);
    centerPillar.position.y = 0.57;
    centerPillar.castShadow = true;
    centerPillar.receiveShadow = true;
    group.add(centerPillar);
    pillars.push({ x: 0, z: 0, radius: 1.98 });

    const pGuardGeo = new THREE.TorusGeometry(2.02, 0.24, 12, 48);
    pGuardGeo.rotateX(Math.PI / 2);
    const pGuardMat = new THREE.MeshStandardMaterial({
      color: '#1b1f27',
      roughness: 0.92,
      metalness: 0.05,
      bumpMap: pillarRubber.bumpMap,
      bumpScale: 0.04,
      roughnessMap: pillarRubber.roughnessMap,
    });
    const pGuard = new THREE.Mesh(pGuardGeo, pGuardMat);
    pGuard.position.y = 0.44;
    pGuard.castShadow = true;
    pGuard.receiveShadow = true;
    group.add(pGuard);

    const pAoGeo = new THREE.PlaneGeometry(6.2, 6.2);
    pAoGeo.rotateX(-Math.PI / 2);
    const pAoMat = new THREE.MeshBasicMaterial({
      map: pillarAoTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const pAo = new THREE.Mesh(pAoGeo, pAoMat);
    pAo.position.y = 0.022;
    group.add(pAo);

    const capGeo = new THREE.CylinderGeometry(1.95, 1.95, 0.22, 32);
    const capMat = new THREE.MeshStandardMaterial({
      color: '#f5be3d',
      emissive: '#f59e0b',
      emissiveIntensity: 0.24,
      roughness: 0.22,
      metalness: 0.85,
      envMapIntensity: 1.5,
    });
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = 1.24;
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);
    disposables.push(pGeo, pMat, pGuardGeo, pGuardMat, pAoGeo, pAoMat, capGeo, capMat);

    // Classic fairground pavilion columns + glowing tungsten bulbs + striped awning canopy overhead
    const numCols = 10;
    const colGeo = new THREE.CylinderGeometry(0.32, 0.42, 12.2, 16);
    const colMat = new THREE.MeshStandardMaterial({
      color: '#efe7d8',
      roughness: 0.48,
      metalness: 0.24,
      envMapIntensity: 1.1,
    });
    const bulbGeo = new THREE.SphereGeometry(0.24, 12, 10);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fff8de',
      emissive: '#ffc25c',
      emissiveIntensity: 2.2,
      roughness: 0.12,
    });
    const glowMat = new THREE.SpriteMaterial({
      map: bulbGlowTex,
      color: '#ffd07d',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.65,
    });

    for (let i = 0; i < numCols; i++) {
      const a = (i / numCols) * Math.PI * 2;
      const px = Math.cos(a) * (r + 1.4);
      const pz = Math.sin(a) * (r + 1.4);
      const col = new THREE.Mesh(colGeo, colMat);
      col.position.set(px, 6.1, pz);
      col.castShadow = true;
      col.receiveShadow = true;
      group.add(col);

      // Warm rim bulb atop bumper ring wall + glowing halo
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      const bx = Math.cos(a) * (r + 0.4);
      const bz = Math.sin(a) * (r + 0.4);
      bulb.position.set(bx, 1.9, bz);
      group.add(bulb);
      animatedLights.push(bulb);

      const rimGlow = new THREE.Sprite(glowMat);
      rimGlow.position.set(bx, 1.9, bz);
      rimGlow.scale.set(1.8, 1.8, 1);
      group.add(rimGlow);

      // Upper pavilion string bulb + halo
      const tx = Math.cos(a) * (r + 1.0);
      const tz = Math.sin(a) * (r + 1.0);
      const topBulb = new THREE.Mesh(bulbGeo, bulbMat);
      topBulb.position.set(tx, 11.2, tz);
      group.add(topBulb);
      animatedLights.push(topBulb);

      const topGlow = new THREE.Sprite(glowMat);
      topGlow.position.set(tx, 11.2, tz);
      topGlow.scale.set(2.2, 2.2, 1);
      group.add(topGlow);
    }

    // Subtle overhead steel electric ceiling grid (iconic real bumper car feature!)
    const gridGeo = new THREE.PlaneGeometry(r * 2.02, r * 2.02, 14, 14);
    gridGeo.rotateX(Math.PI / 2);
    const gridMat = new THREE.MeshBasicMaterial({
      color: '#4c5468',
      wireframe: true,
      transparent: true,
      opacity: 0.22,
    });
    const grid = new THREE.Mesh(gridGeo, gridMat);
    grid.position.y = 11.7;
    group.add(grid);

    const awningTex = createAwningStripeTexture('#b82820', '#f4ebd7', maxAnisotropy);
    const awningGeo = new THREE.ConeGeometry(r + 2.8, 3.8, 28, 1, true);
    const awningMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: awningTex,
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const awning = new THREE.Mesh(awningGeo, awningMat);
    awning.position.y = 14.1;
    group.add(awning);
    disposables.push(colGeo, colMat, bulbGeo, bulbMat, glowMat, gridGeo, gridMat, awningTex, awningGeo, awningMat);

    // Overhead carnival fascia ring
    const fasciaGeo = new THREE.TorusGeometry(r + 1.4, 0.42, 10, 64);
    fasciaGeo.rotateX(Math.PI / 2);
    const fasciaMat = new THREE.MeshStandardMaterial({
      color: '#f5b82e',
      roughness: 0.26,
      metalness: 0.72,
      envMapIntensity: 1.4,
    });
    const fascia = new THREE.Mesh(fasciaGeo, fasciaMat);
    fascia.position.y = 12.1;
    group.add(fascia);
    disposables.push(fasciaGeo, fasciaMat);

    // Extended outdoor boardwalk ground + distant Ferris wheel landmark silhouette
    const boardGeo = new THREE.CircleGeometry(140, 48);
    boardGeo.rotateX(-Math.PI / 2);
    const boardMat = new THREE.MeshStandardMaterial({
      color: '#2c303c',
      roughness: 0.92,
      metalness: 0.05,
    });
    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.y = -1.42;
    group.add(board);

    const ferrisGroup = new THREE.Group();
    ferrisGroup.position.set(-28, 18, -56);
    ferrisGroup.rotation.y = 0.4;
    const wheelRimGeo = new THREE.TorusGeometry(18, 0.65, 8, 32);
    const wheelRimMat = new THREE.MeshStandardMaterial({
      color: '#f5b82e',
      emissive: '#d97a26',
      emissiveIntensity: 0.45,
      roughness: 0.4,
      metalness: 0.6,
    });
    ferrisGroup.add(new THREE.Mesh(wheelRimGeo, wheelRimMat));
    const spokeGeo = new THREE.CylinderGeometry(0.18, 0.18, 36, 6);
    for (let s = 0; s < 6; s++) {
      const sp = new THREE.Mesh(spokeGeo, colMat);
      sp.rotation.z = (s * Math.PI) / 6;
      ferrisGroup.add(sp);
    }
    group.add(ferrisGroup);
    disposables.push(boardGeo, boardMat, wheelRimGeo, wheelRimMat, spokeGeo);
  } else if (arena.id === 'desert') {
    // Extended canyon floor & surrounding mesa rock silhouettes
    const floorExtGeo = new THREE.CircleGeometry(190, 48);
    floorExtGeo.rotateX(-Math.PI / 2);
    const floorExtMat = new THREE.MeshStandardMaterial({
      color: '#c99364',
      roughness: 0.95,
      metalness: 0.02,
    });
    const ext = new THREE.Mesh(floorExtGeo, floorExtMat);
    ext.position.y = -9.5;
    group.add(ext);

    // Tall rock pedestal under the knockout bowl
    const baseGeo = new THREE.CylinderGeometry(r + 0.8, r * 0.82, 10, 28);
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#8f5939',
      roughness: 0.92,
      metalness: 0.04,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -6.0;
    group.add(base);

    // Distant sandstone mesas using InstancedMesh (low wide canyon buttes)
    const mesaGeo = new THREE.CylinderGeometry(12, 17, 13, 8);
    const mesaMat = new THREE.MeshStandardMaterial({
      color: '#a86741',
      roughness: 0.95,
      metalness: 0.02,
    });
    const mesaCount = 12;
    const mesas = new THREE.InstancedMesh(mesaGeo, mesaMat, mesaCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < mesaCount; i++) {
      const ang = (i / mesaCount) * Math.PI * 2 + 0.25;
      const d = 68 + (i % 3) * 20;
      dummy.position.set(Math.cos(ang) * d, -5.5 + (i % 3) * 2.2, Math.sin(ang) * d);
      dummy.scale.set(0.9 + (i % 3) * 0.45, 0.65 + (i % 3) * 0.28, 0.8 + (i % 2) * 0.5);
      dummy.rotation.y = i * 1.1;
      dummy.updateMatrix();
      mesas.setMatrixAt(i, dummy.matrix);
    }
    mesas.computeBoundingSphere();
    group.add(mesas);

    // Two small desert bumper rock bollards off-center for tactical ricochets
    const bollardGeo = new THREE.DodecahedronGeometry(1.45, 0);
    const bollardMat = new THREE.MeshStandardMaterial({
      color: '#7a492c',
      roughness: 0.88,
      metalness: 0.05,
    });
    for (const [bx, bz] of [
      [-6.5, -5.5],
      [6.5, 5.5],
    ]) {
      const rock = new THREE.Mesh(bollardGeo, bollardMat);
      rock.position.set(bx, 0.72, bz);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
      pillars.push({ x: bx, z: bz, radius: 1.55 });
    }
    disposables.push(floorExtGeo, floorExtMat, baseGeo, baseMat, mesaGeo, mesaMat, bollardGeo, bollardMat);
  } else {
    // Harbor Rooftop Deck overlooking shimmering water & city skyline
    const seaGeo = new THREE.CircleGeometry(210, 48);
    seaGeo.rotateX(-Math.PI / 2);
    const seaMat = new THREE.MeshStandardMaterial({
      color: '#2e5878',
      roughness: 0.28,
      metalness: 0.42,
    });
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.position.y = -11;
    group.add(sea);

    // Building plinth underneath deck
    const plinthGeo = new THREE.CylinderGeometry(r + 1.2, r + 1.8, 12, 32);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#3f4752',
      roughness: 0.85,
      metalness: 0.1,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -6.8;
    group.add(plinth);

    // Corner light masts
    const mastGeo = new THREE.CylinderGeometry(0.18, 0.26, 8.5, 8);
    const mastMat = new THREE.MeshStandardMaterial({
      color: '#28313d',
      roughness: 0.45,
      metalness: 0.65,
    });
    const lampGeo = new THREE.BoxGeometry(1.1, 0.3, 0.6);
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#fff6da',
      emissive: '#ffd27a',
      emissiveIntensity: 1.4,
      roughness: 0.15,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const mx = Math.cos(a) * (r + 1.1);
      const mz = Math.sin(a) * (r + 1.1);
      const mast = new THREE.Mesh(mastGeo, mastMat);
      mast.position.set(mx, 4.25, mz);
      group.add(mast);
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(Math.cos(a) * (r + 0.4), 8.4, Math.sin(a) * (r + 0.4));
      lamp.lookAt(0, 8.4, 0);
      group.add(lamp);
      animatedLights.push(lamp);
    }

    // Center hazard bumper pylon
    const pylonGeo = new THREE.CylinderGeometry(1.5, 1.85, 1.35, 12);
    const pylonMat = new THREE.MeshStandardMaterial({
      color: '#e0a024',
      roughness: 0.45,
      metalness: 0.35,
    });
    const pylon = new THREE.Mesh(pylonGeo, pylonMat);
    pylon.position.y = 0.67;
    pylon.castShadow = true;
    group.add(pylon);
    pillars.push({ x: 0, z: 0, radius: 1.8 });

    // Distant skyline towers (InstancedMesh)
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const bMat = new THREE.MeshStandardMaterial({
      color: '#465669',
      roughness: 0.72,
      metalness: 0.25,
    });
    const towerCount = 22;
    const towers = new THREE.InstancedMesh(bGeo, bMat, towerCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < towerCount; i++) {
      const a = (i / towerCount) * Math.PI * 2;
      const dist = 62 + (i % 3) * 16;
      const h = 18 + (i % 5) * 9;
      dummy.position.set(Math.cos(a) * dist, h * 0.5 - 11, Math.sin(a) * dist);
      dummy.scale.set(7 + (i % 4) * 3, h, 7 + (i % 3) * 3);
      dummy.rotation.y = a;
      dummy.updateMatrix();
      towers.setMatrixAt(i, dummy.matrix);
    }
    towers.computeBoundingSphere();
    group.add(towers);

    disposables.push(seaGeo, seaMat, plinthGeo, plinthMat, mastGeo, mastMat, lampGeo, lampMat, pylonGeo, pylonMat, bGeo, bMat);
  }

  return {
    group,
    boostPads,
    pillars,
    skyTexture,
    disposables,
    animatedLights,
  };
}
