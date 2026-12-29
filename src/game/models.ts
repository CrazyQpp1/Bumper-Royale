import * as THREE from 'three';
import type { CarPaint, PaintFinish } from './types';
import {
  createCarPaintFlakeTexture,
  createFabricSuitTexture,
  createHeadlightPoolTexture,
  createLeatherSeatTexture,
  createLightGlowTexture,
  createRubberBumperTextures,
} from './textures';

export interface CarVisualRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  driverHead: THREE.Object3D | null;
  sparkTip: THREE.Mesh;
  sparkGlow: THREE.PointLight | null;
  contactShadow: THREE.Mesh;
  headlightPool: THREE.Mesh | null;
  bodyMats: THREE.MeshStandardMaterial[];
  bumperMats: THREE.MeshStandardMaterial[];
  accentMats: THREE.MeshStandardMaterial[];
  emissiveFlashMats: THREE.MeshStandardMaterial[];
  baseEmissiveColors: THREE.Color[];
  hpBarFill: THREE.Mesh | null;
}

// Lazily initialized shared procedural PBR textures for carts & drivers (reused across all 6 cars)
let sharedCarTextures: {
  rubberBump: THREE.CanvasTexture;
  rubberRough: THREE.CanvasTexture;
  leatherMap: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
  suitBump: THREE.CanvasTexture;
  suitRough: THREE.CanvasTexture;
  paintFlake: THREE.CanvasTexture;
  headlightGlow: THREE.CanvasTexture;
  taillightGlow: THREE.CanvasTexture;
  headlightPool: THREE.CanvasTexture;
} | null = null;

function getSharedCarTextures() {
  if (!sharedCarTextures) {
    const rubber = createRubberBumperTextures();
    const leather = createLeatherSeatTexture();
    const suit = createFabricSuitTexture();
    sharedCarTextures = {
      rubberBump: rubber.bumpMap,
      rubberRough: rubber.roughnessMap,
      leatherMap: leather.map,
      leatherBump: leather.bumpMap,
      suitBump: suit.bumpMap,
      suitRough: suit.roughnessMap,
      paintFlake: createCarPaintFlakeTexture(),
      headlightGlow: createLightGlowTexture('rgba(255,248,220,0.95)', 'rgba(255,205,110,0.28)'),
      taillightGlow: createLightGlowTexture('rgba(255,95,70,0.9)', 'rgba(220,30,20,0.25)'),
      headlightPool: createHeadlightPoolTexture(),
    };
  }
  return sharedCarTextures;
}

function finishToPbr(finish: PaintFinish): {
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
} {
  if (finish === 'metallic') {
    return { roughness: 0.24, metalness: 0.84, clearcoat: 1.0, clearcoatRoughness: 0.08 };
  }
  if (finish === 'matte') {
    return { roughness: 0.68, metalness: 0.12, clearcoat: 0.14, clearcoatRoughness: 0.45 };
  }
  return { roughness: 0.2, metalness: 0.34, clearcoat: 1.0, clearcoatRoughness: 0.05 };
}

export function applyPaintToCarRig(rig: CarVisualRig, paint: CarPaint): void {
  const { roughness, metalness, clearcoat, clearcoatRoughness } = finishToPbr(paint.finish);

  for (const m of rig.bodyMats) {
    m.color.set(paint.body);
    m.roughness = roughness;
    m.metalness = metalness;
    if (m instanceof THREE.MeshPhysicalMaterial) {
      m.clearcoat = clearcoat;
      m.clearcoatRoughness = clearcoatRoughness;
    }
    m.needsUpdate = true;
  }
  for (const m of rig.bumperMats) {
    m.color.set(paint.bumper);
    m.roughness = 0.88;
    m.metalness = 0.06;
    m.needsUpdate = true;
  }
  for (const m of rig.accentMats) {
    m.color.set(paint.accent);
    m.roughness = Math.max(0.14, roughness - 0.06);
    m.metalness = Math.min(0.95, metalness + 0.32);
    if (m instanceof THREE.MeshPhysicalMaterial) {
      m.clearcoat = 0.85;
      m.clearcoatRoughness = 0.08;
    }
    m.needsUpdate = true;
  }
}

export function setCarHitFlash(rig: CarVisualRig, activeRatio: number): void {
  for (let i = 0; i < rig.emissiveFlashMats.length; i++) {
    const mat = rig.emissiveFlashMats[i];
    const base = rig.baseEmissiveColors[i];
    if (activeRatio > 0.01) {
      mat.emissive.setRGB(
        THREE.MathUtils.lerp(base.r, 1.0, activeRatio),
        THREE.MathUtils.lerp(base.g, 0.92, activeRatio),
        THREE.MathUtils.lerp(base.b, 0.72, activeRatio)
      );
      mat.emissiveIntensity = 0.22 + activeRatio * 1.35;
    } else {
      mat.emissive.copy(base);
      mat.emissiveIntensity = base.r + base.g + base.b > 0.01 ? 1.0 : 0;
    }
  }
}

export function createProceduralBumperCar(
  paint: CarPaint,
  shadowTex: THREE.Texture,
  isPlayer: boolean
): CarVisualRig {
  const tex = getSharedCarTextures();
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const pbr = finishToPbr(paint.finish);

  // Automotive clearcoat enamel / metallic flake finish
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: paint.body,
    roughness: pbr.roughness,
    metalness: pbr.metalness,
    clearcoat: pbr.clearcoat,
    clearcoatRoughness: pbr.clearcoatRoughness,
    reflectivity: 1.0,
    roughnessMap: tex.paintFlake,
    envMapIntensity: 0.95,
  });

  // Molded vulcanized rubber bumper ring with grain & scuff variation
  const bumperMat = new THREE.MeshStandardMaterial({
    color: paint.bumper,
    roughness: 0.92,
    metalness: 0.05,
    bumpMap: tex.rubberBump,
    bumpScale: 0.04,
    roughnessMap: tex.rubberRough,
    envMapIntensity: 0.65,
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: paint.accent,
    roughness: Math.max(0.14, pbr.roughness - 0.05),
    metalness: Math.min(0.95, pbr.metalness + 0.35),
    clearcoat: 0.9,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.25,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e5ebf4',
    roughness: 0.1,
    metalness: 0.98,
    envMapIntensity: 1.55,
  });

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: '#d49a48',
    roughness: 0.25,
    metalness: 0.9,
    envMapIntensity: 1.35,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#1b1e26',
    roughness: 0.62,
    metalness: 0.25,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: tex.leatherMap,
    bumpMap: tex.leatherBump,
    bumpScale: 0.05,
    roughness: 0.72,
    metalness: 0.04,
  });

  const suitMat = new THREE.MeshStandardMaterial({
    color: isPlayer ? '#ebe7df' : '#282d3a',
    bumpMap: tex.suitBump,
    bumpScale: 0.032,
    roughnessMap: tex.suitRough,
    roughness: 1.0,
    metalness: 0.05,
  });

  const gloveMat = new THREE.MeshStandardMaterial({
    color: '#1a1d24',
    roughness: 0.56,
    metalness: 0.1,
  });

  const strapMat = new THREE.MeshStandardMaterial({
    color: '#1e222b',
    roughness: 0.78,
    metalness: 0.04,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#fff9e6',
    emissive: '#ffdf8e',
    emissiveIntensity: 2.1,
    roughness: 0.08,
    metalness: 0.05,
  });

  const tailLightMat = new THREE.MeshStandardMaterial({
    color: '#ff4f3d',
    emissive: '#e02418',
    emissiveIntensity: 1.9,
    roughness: 0.14,
    metalness: 0.1,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#b8ddf5',
    roughness: 0.06,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    transparent: true,
    opacity: 0.44,
    envMapIntensity: 1.45,
  });

  // 1. Thick wrap-around vulcanized rubber bumper ring
  const rx = 1.22;
  const rz = 1.56;
  const bumperShape = new THREE.Shape();
  bumperShape.absellipse(0, 0, rx, rz, 0, Math.PI * 2, false, 0);
  const bumperGeo = new THREE.ExtrudeGeometry(bumperShape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.15,
    bevelSegments: 4,
    curveSegments: 32,
  });
  bumperGeo.rotateX(Math.PI / 2);
  const bumperMesh = new THREE.Mesh(bumperGeo, bumperMat);
  bumperMesh.position.y = 0.52;
  bumperMesh.castShadow = true;
  bumperMesh.receiveShadow = true;
  bodyGroup.add(bumperMesh);

  // 2. Chrome/accent trim belt cleanly outside rubber bumper bevel + bolted rivets
  const beltShape = new THREE.Shape();
  beltShape.absellipse(0, 0, rx + 0.17, rz + 0.17, 0, Math.PI * 2, false, 0);
  const beltHole = new THREE.Path();
  beltHole.absellipse(0, 0, rx + 0.115, rz + 0.115, 0, Math.PI * 2, true, 0);
  beltShape.holes.push(beltHole);
  const beltGeo = new THREE.ExtrudeGeometry(beltShape, {
    depth: 0.085,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 32,
  });
  beltGeo.rotateX(Math.PI / 2);
  const beltMesh = new THREE.Mesh(beltGeo, accentMat);
  beltMesh.position.y = 0.43;
  beltMesh.castShadow = true;
  bodyGroup.add(beltMesh);

  const rivetGeo = new THREE.SphereGeometry(0.032, 6, 6);
  const rivetCount = 14;
  for (let i = 0; i < rivetCount; i++) {
    const a = (i / rivetCount) * Math.PI * 2;
    const rivet = new THREE.Mesh(rivetGeo, chromeMat);
    rivet.position.set(
      Math.cos(a) * (rx + 0.175),
      0.388,
      Math.sin(a) * (rz + 0.175)
    );
    bodyGroup.add(rivet);
  }

  // 3. Lower chassis tub sitting inside bumper
  const hullShape = new THREE.Shape();
  hullShape.absellipse(0, 0, 1.0, 1.32, 0, Math.PI * 2, false, 0);
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.52,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.09,
    bevelSegments: 3,
    curveSegments: 28,
  });
  hullGeo.rotateX(Math.PI / 2);
  const hullMesh = new THREE.Mesh(hullGeo, bodyMat);
  hullMesh.position.y = 1.03;
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyGroup.add(hullMesh);

  // Flared side haunches + recessed cooling intake louvers + chrome skirt rails
  const skirtGeo = new THREE.BoxGeometry(0.06, 0.075, 1.56);
  const intakeGeo = new THREE.BoxGeometry(0.08, 0.16, 0.44);
  const louverGeo = new THREE.BoxGeometry(0.09, 0.02, 0.36);
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(skirtGeo, chromeMat);
    skirt.position.set(side * 1.05, 0.67, 0.04);
    bodyGroup.add(skirt);

    const intake = new THREE.Mesh(intakeGeo, darkTrimMat);
    intake.position.set(side * 1.03, 0.88, 0.34);
    bodyGroup.add(intake);

    for (const dy of [-0.04, 0, 0.04]) {
      const lv = new THREE.Mesh(louverGeo, chromeMat);
      lv.position.set(side * 1.035, 0.88 + dy, 0.34);
      bodyGroup.add(lv);
    }
  }

  // 4. Sculpted front hood cowl, dual air vents, chrome nose emblem & racing stripe (-Z is forward)
  const hoodGeo = new THREE.CylinderGeometry(0.64, 0.88, 0.42, 24, 1, false, 0, Math.PI);
  hoodGeo.rotateZ(Math.PI / 2);
  hoodGeo.scale(1.0, 0.46, 0.98);
  const hoodMesh = new THREE.Mesh(hoodGeo, bodyMat);
  hoodMesh.position.set(0, 0.95, -0.62);
  hoodMesh.castShadow = true;
  hoodMesh.receiveShadow = true;
  bodyGroup.add(hoodMesh);

  const stripeGeo = new THREE.BoxGeometry(0.24, 0.07, 0.98);
  const stripeMesh = new THREE.Mesh(stripeGeo, accentMat);
  stripeMesh.position.set(0, 1.13, -0.66);
  stripeMesh.rotation.x = 0.14;
  bodyGroup.add(stripeMesh);

  const badgeGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.03, 14);
  const badge = new THREE.Mesh(badgeGeo, chromeMat);
  badge.position.set(0, 1.065, -1.11);
  badge.rotation.x = 0.32;
  bodyGroup.add(badge);

  const ventGeo = new THREE.BoxGeometry(0.16, 0.035, 0.32);
  for (const side of [-1, 1]) {
    const vent = new THREE.Mesh(ventGeo, darkTrimMat);
    vent.position.set(side * 0.36, 1.09, -0.68);
    vent.rotation.x = 0.15;
    vent.rotation.z = side * -0.18;
    bodyGroup.add(vent);
  }

  // 5. Recessed quilted leather racing bucket seat with bolsters, headrest & harness anchor bar
  const wellGeo = new THREE.BoxGeometry(1.12, 0.22, 1.08);
  const wellMesh = new THREE.Mesh(wellGeo, leatherMat);
  wellMesh.position.set(0, 1.04, 0.28);
  wellMesh.receiveShadow = true;
  bodyGroup.add(wellMesh);

  const backrestGeo = new THREE.BoxGeometry(0.92, 0.56, 0.22);
  const backrest = new THREE.Mesh(backrestGeo, leatherMat);
  backrest.position.set(0, 1.32, 0.72);
  backrest.rotation.x = -0.2;
  backrest.castShadow = true;
  backrest.receiveShadow = true;
  bodyGroup.add(backrest);

  const bolsterGeo = new THREE.BoxGeometry(0.16, 0.48, 0.38);
  for (const side of [-1, 1]) {
    const bolster = new THREE.Mesh(bolsterGeo, leatherMat);
    bolster.position.set(side * 0.46, 1.26, 0.56);
    bolster.rotation.y = side * -0.18;
    bolster.castShadow = true;
    bodyGroup.add(bolster);
  }

  const headrestGeo = new THREE.BoxGeometry(0.46, 0.18, 0.18);
  const headrest = new THREE.Mesh(headrestGeo, leatherMat);
  headrest.position.set(0, 1.66, 0.78);
  headrest.castShadow = true;
  bodyGroup.add(headrest);

  // Chrome roll-bar hoop with twin diagonal rear brace struts
  const rollGeo = new THREE.TorusGeometry(0.48, 0.044, 10, 22, Math.PI);
  const rollBar = new THREE.Mesh(rollGeo, chromeMat);
  rollBar.position.set(0, 1.32, 0.88);
  rollBar.rotation.x = -0.12;
  rollBar.castShadow = true;
  bodyGroup.add(rollBar);

  const braceGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.56, 8);
  for (const side of [-1, 1]) {
    const brace = new THREE.Mesh(braceGeo, chromeMat);
    brace.position.set(side * 0.26, 1.48, 1.04);
    brace.rotation.x = 0.65;
    brace.rotation.z = side * 0.22;
    brace.castShadow = true;
    bodyGroup.add(brace);
  }

  // Dashboard cowling + twin chrome gauge rings + amber warning indicator
  const dashGeo = new THREE.BoxGeometry(0.94, 0.19, 0.24);
  const dash = new THREE.Mesh(dashGeo, darkTrimMat);
  dash.position.set(0, 1.15, -0.28);
  dash.rotation.x = 0.2;
  bodyGroup.add(dash);

  const dialGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.045, 12);
  dialGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const dial = new THREE.Mesh(dialGeo, chromeMat);
    dial.position.set(side * 0.22, 1.19, -0.16);
    bodyGroup.add(dial);
  }

  // 6. Front chrome tubular nerf bar, slatted nose grille, headlights, taillights & twin exhausts
  const nerfCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.78, 0.66, -1.32),
    new THREE.Vector3(-0.46, 0.66, -1.52),
    new THREE.Vector3(0.46, 0.66, -1.52),
    new THREE.Vector3(0.78, 0.66, -1.32),
  ]);
  const nerfGeo = new THREE.TubeGeometry(nerfCurve, 16, 0.032, 8, false);
  const nerfBar = new THREE.Mesh(nerfGeo, chromeMat);
  nerfBar.castShadow = true;
  bodyGroup.add(nerfBar);

  const grilleFrameGeo = new THREE.BoxGeometry(0.66, 0.24, 0.13);
  const grilleFrame = new THREE.Mesh(grilleFrameGeo, chromeMat);
  grilleFrame.position.set(0, 0.8, -1.36);
  grilleFrame.castShadow = true;
  bodyGroup.add(grilleFrame);

  const grilleCoreGeo = new THREE.BoxGeometry(0.56, 0.16, 0.15);
  const grilleCore = new THREE.Mesh(grilleCoreGeo, darkTrimMat);
  grilleCore.position.set(0, 0.8, -1.365);
  bodyGroup.add(grilleCore);

  const barGeo = new THREE.BoxGeometry(0.54, 0.025, 0.17);
  for (const dy of [-0.04, 0.0, 0.04]) {
    const slat = new THREE.Mesh(barGeo, chromeMat);
    slat.position.set(0, 0.8 + dy, -1.368);
    bodyGroup.add(slat);
  }

  for (const side of [-1, 1]) {
    const bezelGeo = new THREE.CylinderGeometry(0.17, 0.19, 0.18, 16);
    bezelGeo.rotateX(Math.PI / 2);
    const bezel = new THREE.Mesh(bezelGeo, chromeMat);
    bezel.position.set(side * 0.54, 0.92, -1.21);
    bezel.castShadow = true;
    bodyGroup.add(bezel);

    const lensGeo = new THREE.SphereGeometry(0.138, 14, 12);
    const lens = new THREE.Mesh(lensGeo, headlightMat);
    lens.position.set(side * 0.54, 0.92, -1.29);
    lens.scale.set(1, 1, 0.42);
    bodyGroup.add(lens);

    const hlGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.headlightGlow,
        color: '#ffeab5',
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    hlGlow.position.set(side * 0.54, 0.92, -1.39);
    hlGlow.scale.set(0.9, 0.9, 1);
    bodyGroup.add(hlGlow);

    const tailBezelGeo = new THREE.CylinderGeometry(0.13, 0.14, 0.11, 14);
    tailBezelGeo.rotateX(Math.PI / 2);
    const tailBezel = new THREE.Mesh(tailBezelGeo, chromeMat);
    tailBezel.position.set(side * 0.52, 0.92, 1.35);
    bodyGroup.add(tailBezel);

    const tailGeo = new THREE.CylinderGeometry(0.1, 0.11, 0.12, 14);
    tailGeo.rotateX(Math.PI / 2);
    const tail = new THREE.Mesh(tailGeo, tailLightMat);
    tail.position.set(side * 0.52, 0.92, 1.36);
    bodyGroup.add(tail);

    const tlGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.taillightGlow,
        color: '#ff5238',
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.62,
      })
    );
    tlGlow.position.set(side * 0.52, 0.92, 1.46);
    tlGlow.scale.set(0.75, 0.75, 1);
    bodyGroup.add(tlGlow);

    const pipeGeo = new THREE.CylinderGeometry(0.068, 0.072, 0.34, 12);
    pipeGeo.rotateX(Math.PI / 2);
    const pipe = new THREE.Mesh(pipeGeo, chromeMat);
    pipe.position.set(side * 0.34, 0.62, 1.42);
    pipe.castShadow = true;
    bodyGroup.add(pipe);

    const boreGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.35, 10);
    boreGeo.rotateX(Math.PI / 2);
    const bore = new THREE.Mesh(boreGeo, darkTrimMat);
    bore.position.set(side * 0.34, 0.62, 1.425);
    bodyGroup.add(bore);
  }

  // 7. Rear spoiler / sculpted tailfin + rear diffuser strakes
  const finGeo = new THREE.BoxGeometry(0.14, 0.36, 0.66);
  const fin = new THREE.Mesh(finGeo, accentMat);
  fin.position.set(0, 1.24, 1.12);
  fin.rotation.x = 0.22;
  fin.castShadow = true;
  bodyGroup.add(fin);

  const diffuserGeo = new THREE.BoxGeometry(0.56, 0.14, 0.18);
  const diffuser = new THREE.Mesh(diffuserGeo, darkTrimMat);
  diffuser.position.set(0, 0.62, 1.38);
  bodyGroup.add(diffuser);

  // 8. Curved physical glass windshield visor with chrome bottom trim strip
  const visorGeo = new THREE.CylinderGeometry(0.68, 0.72, 0.32, 24, 1, true, Math.PI * 0.64, Math.PI * 0.72);
  const visor = new THREE.Mesh(visorGeo, glassMat);
  visor.position.set(0, 1.26, -0.18);
  visor.rotation.x = -0.35;
  bodyGroup.add(visor);

  // 9. Steering column + 3-spoke sport wheel with brushed aluminum center hub
  const colGeo = new THREE.CylinderGeometry(0.044, 0.054, 0.42, 10);
  const col = new THREE.Mesh(colGeo, chromeMat);
  col.position.set(0, 1.16, -0.22);
  col.rotation.x = 0.5;
  bodyGroup.add(col);

  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(0, 1.34, -0.05);
  wheelGroup.rotation.x = -0.72;
  bodyGroup.add(wheelGroup);

  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.032, 10, 20), gloveMat);
  wheelGroup.add(wheelRim);
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 12), chromeMat);
  wheelHub.rotation.x = Math.PI / 2;
  wheelGroup.add(wheelHub);
  for (let s = 0; s < 3; s++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.02), chromeMat);
    const a = (s * Math.PI * 2) / 3 - Math.PI / 2;
    spoke.position.set(Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0);
    spoke.rotation.z = a + Math.PI / 2;
    wheelGroup.add(spoke);
  }

  // 10. Photorealistic articulated racing driver character
  const driverGroup = new THREE.Group();
  driverGroup.position.set(0, 1.14, 0.36);
  bodyGroup.add(driverGroup);

  // Contoured racing suit torso + broad shoulders + collar + neck
  const chestGeo = new THREE.BoxGeometry(0.48, 0.46, 0.3);
  const chest = new THREE.Mesh(chestGeo, suitMat);
  chest.position.set(0, 0.25, 0.02);
  chest.rotation.x = 0.08;
  chest.castShadow = true;
  chest.receiveShadow = true;
  driverGroup.add(chest);

  const shoulderGeo = new THREE.CapsuleGeometry(0.11, 0.34, 6, 12);
  shoulderGeo.rotateZ(Math.PI / 2);
  const shoulders = new THREE.Mesh(shoulderGeo, suitMat);
  shoulders.position.set(0, 0.46, 0.0);
  shoulders.castShadow = true;
  driverGroup.add(shoulders);

  // Accent shoulder epaulets & vertical chest suit stripe
  const epauletGeo = new THREE.BoxGeometry(0.16, 0.05, 0.18);
  for (const side of [-1, 1]) {
    const ep = new THREE.Mesh(epauletGeo, accentMat);
    ep.position.set(side * 0.2, 0.56, 0.0);
    driverGroup.add(ep);
  }

  // 4-point racing harness straps + chrome chest buckle
  const strapGeo = new THREE.BoxGeometry(0.065, 0.44, 0.035);
  for (const side of [-1, 1]) {
    const strap = new THREE.Mesh(strapGeo, strapMat);
    strap.position.set(side * 0.125, 0.29, -0.132);
    strap.rotation.x = 0.08;
    strap.rotation.z = side * -0.12;
    driverGroup.add(strap);
  }
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.045), chromeMat);
  buckle.position.set(0, 0.18, -0.145);
  driverGroup.add(buckle);

  // Padded racing neck collar + neck cylinder (connects head cleanly to torso)
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.042, 8, 16), strapMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.54, 0.0);
  driverGroup.add(collar);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.16, 12), gloveMat);
  neck.position.set(0, 0.58, 0.0);
  driverGroup.add(neck);

  // Articulated left & right arms + elbow joints + leather racing gloves gripping the wheel!
  const upperArmGeo = new THREE.CapsuleGeometry(0.072, 0.22, 6, 10);
  const foreArmGeo = new THREE.CapsuleGeometry(0.062, 0.22, 6, 10);
  const gloveGeo = new THREE.SphereGeometry(0.068, 10, 10);
  for (const side of [-1, 1]) {
    // Upper arm angling down and slightly forward from shoulder
    const upperArm = new THREE.Mesh(upperArmGeo, suitMat);
    upperArm.position.set(side * 0.28, 0.36, -0.09);
    upperArm.rotation.x = 0.92;
    upperArm.rotation.z = side * 0.24;
    upperArm.castShadow = true;
    driverGroup.add(upperArm);

    // Forearm extending straight into steering wheel rim
    const foreArm = new THREE.Mesh(foreArmGeo, suitMat);
    foreArm.position.set(side * 0.23, 0.25, -0.28);
    foreArm.rotation.x = 1.28;
    foreArm.rotation.z = side * -0.22;
    foreArm.castShadow = true;
    driverGroup.add(foreArm);

    // Gloved racing hand gripping steering wheel
    const hand = new THREE.Mesh(gloveGeo, gloveMat);
    hand.position.set(side * 0.175, 0.22, -0.4);
    hand.scale.set(0.95, 0.85, 1.15);
    hand.castShadow = true;
    driverGroup.add(hand);
  }

  // Sculpted motorsport full-face helmet (pivots subtly on steering!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.72, -0.01);
  driverGroup.add(headPivot);

  const helmetGeo = new THREE.SphereGeometry(0.245, 22, 18);
  const helmet = new THREE.Mesh(helmetGeo, bodyMat);
  helmet.scale.set(0.98, 1.02, 1.1);
  helmet.castShadow = true;
  helmet.receiveShadow = true;
  headPivot.add(helmet);

  // Sleek rounded chin guard bar wrapping seamlessly under the visor
  const chinGeo = new THREE.CapsuleGeometry(0.068, 0.14, 6, 12);
  chinGeo.rotateZ(Math.PI / 2);
  const chin = new THREE.Mesh(chinGeo, bodyMat);
  chin.position.set(0, -0.075, -0.18);
  chin.scale.set(1.0, 0.9, 1.05);
  chin.castShadow = true;
  headPivot.add(chin);

  // Top aero vent scoop
  const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.22), accentMat);
  scoop.position.set(0, 0.235, 0.01);
  headPivot.add(scoop);

  // Helmet racing stripe
  const helmetStripeGeo = new THREE.TorusGeometry(0.248, 0.032, 8, 20, Math.PI);
  helmetStripeGeo.rotateY(Math.PI / 2);
  const helmetStripe = new THREE.Mesh(helmetStripeGeo, accentMat);
  helmetStripe.scale.set(1, 1.02, 1.1);
  headPivot.add(helmetStripe);

  // Curved iridium tinted visor + chrome side pivot bolts
  const faceVisorGeo = new THREE.SphereGeometry(
    0.232,
    18,
    14,
    Math.PI * 0.62,
    Math.PI * 0.76,
    Math.PI * 0.34,
    Math.PI * 0.3
  );
  const faceVisorMat = new THREE.MeshPhysicalMaterial({
    color: '#152236',
    roughness: 0.05,
    metalness: 0.94,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.85,
  });
  const faceVisor = new THREE.Mesh(faceVisorGeo, faceVisorMat);
  faceVisor.rotation.y = Math.PI / 2;
  faceVisor.position.z = -0.07;
  faceVisor.scale.set(1, 1, 1.08);
  headPivot.add(faceVisor);

  for (const side of [-1, 1]) {
    const pivotBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.04, 8), chromeMat);
    pivotBolt.rotation.z = Math.PI / 2;
    pivotBolt.position.set(side * 0.24, 0.03, -0.05);
    headPivot.add(pivotBolt);
  }

  // 11. Arched rear chrome power pole with coil spring mount & bronze contact pulley
  const springGroup = new THREE.Group();
  springGroup.position.set(0, 0.98, 1.18);
  bodyGroup.add(springGroup);
  for (let i = 0; i < 4; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 6, 12), chromeMat);
    coil.rotation.x = Math.PI / 2;
    coil.position.y = i * 0.048;
    springGroup.add(coil);
  }

  const poleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.12, 1.18),
    new THREE.Vector3(0, 2.02, 1.25),
    new THREE.Vector3(0, 2.9, 0.98),
    new THREE.Vector3(0, 3.38, 0.56),
  ]);
  const poleGeo = new THREE.TubeGeometry(poleCurve, 18, 0.038, 8, false);
  const poleMesh = new THREE.Mesh(poleGeo, chromeMat);
  poleMesh.castShadow = true;
  bodyGroup.add(poleMesh);

  // Bronze contact pulley wheel + glowing electric spark tip
  const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 14), bronzeMat);
  pulley.rotation.z = Math.PI / 2;
  pulley.position.set(0, 3.38, 0.56);
  bodyGroup.add(pulley);

  const sparkTipGeo = new THREE.SphereGeometry(0.095, 12, 12);
  const sparkTipMat = new THREE.MeshStandardMaterial({
    color: '#ffe088',
    emissive: '#ffaa2b',
    emissiveIntensity: 1.75,
    roughness: 0.15,
    metalness: 0.7,
  });
  const sparkTip = new THREE.Mesh(sparkTipGeo, sparkTipMat);
  sparkTip.position.set(0, 3.44, 0.54);
  bodyGroup.add(sparkTip);

  const sparkHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex.headlightGlow,
      color: '#ffd166',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.45,
    })
  );
  sparkHalo.position.set(0, 3.44, 0.54);
  sparkHalo.scale.set(0.68, 0.68, 1);
  bodyGroup.add(sparkHalo);

  // 12. Inner corner wheels for grounded contact read
  const wheelTireGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 14);
  wheelTireGeo.rotateZ(Math.PI / 2);
  for (const sx of [-0.74, 0.74]) {
    for (const sz of [-0.72, 0.72]) {
      const tire = new THREE.Mesh(wheelTireGeo, bumperMat);
      tire.position.set(sx, 0.24, sz);
      tire.castShadow = true;
      bodyGroup.add(tire);
    }
  }

  // Deep multi-stage ambient occlusion contact shadow disc
  const shadowGeo = new THREE.PlaneGeometry(3.85, 4.6);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  // Subtle warm headlight light-pool projected forward onto arena floor
  const poolGeo = new THREE.PlaneGeometry(3.4, 5.2);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({
    map: tex.headlightPool,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.46,
  });
  const headlightPool = new THREE.Mesh(poolGeo, poolMat);
  headlightPool.position.set(0, 0.032, -3.55);
  root.add(headlightPool);

  // Floating subtle HP bar for rivals (fill is child of bg so it always faces camera in front)
  let hpBarFill: THREE.Mesh | null = null;
  if (!isPlayer) {
    const barBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 0.16),
      new THREE.MeshBasicMaterial({ color: '#14171f', side: THREE.DoubleSide })
    );
    barBg.position.set(0, 2.65, 0);
    barBg.name = 'hpBarBg';
    root.add(barBg);

    hpBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.32, 0.095),
      new THREE.MeshBasicMaterial({ color: '#f5b82e', side: THREE.DoubleSide })
    );
    hpBarFill.position.set(0, 0, 0.02);
    hpBarFill.name = 'hpBarFill';
    barBg.add(hpBarFill);
  }

  const emissiveFlashMats = [bodyMat, bumperMat, accentMat];
  const baseEmissiveColors = emissiveFlashMats.map((m) => m.emissive.clone());

  return {
    root,
    bodyGroup,
    driverHead: headPivot,
    sparkTip,
    sparkGlow: null,
    contactShadow,
    headlightPool,
    bodyMats: [bodyMat],
    bumperMats: [bumperMat],
    accentMats: [accentMat],
    emissiveFlashMats,
    baseEmissiveColors,
    hpBarFill,
  };
}
