import * as THREE from 'three';
import type {
  ArenaPreset,
  CameraMode,
  CarPaint,
  CarPhysicsState,
  GameMode,
  GamePhase,
  HudState,
  InputState,
  MatchSnapshot,
  PlayerCount,
} from './types';
import {
  BRAWL_DURATION_SECONDS,
  applyBoostPads,
  checkMatchOutcome,
  computeAIInput,
  createInitialCars,
  resolveArenaBounds,
  resolveCarCollisions,
  respawnBrawlCar,
  stepCarMovement,
} from './physics';
import { assignUniqueCarPaints } from './presets';
import { createContactShadowTexture, createGoldenHourEnvTexture } from './textures';
import {
  applyPaintToCarRig,
  createProceduralBumperCar,
  setCarHitFlash,
  type CarVisualRig,
} from './models';
import { buildBuiltinArena, type BuiltArena } from './arenas';
import { soundEngine } from './audio';

export interface EngineCallbacks {
  onHudUpdate: (hud: HudState) => void;
  onMatchEnd: (snapshot: MatchSnapshot) => void;
}

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

interface ShockRing {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  maxLife: number;
}

const SPARK_COUNT = 120;
const RING_COUNT = 8;

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _dummy = new THREE.Object3D();
const _camTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _lookAtPos = new THREE.Vector3();
const _sparkColorGold = new THREE.Color('#ffd34d');
const _sparkColorWhite = new THREE.Color('#fff9de');
const _sparkColorCyan = new THREE.Color('#66e3ff');
const _sparkColorOrange = new THREE.Color('#ff7b29');

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class BumperGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private cameraP2: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private centerLight: THREE.PointLight;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private shadowTex: THREE.CanvasTexture;

  private builtArena: BuiltArena | null = null;
  private activeArena: ArenaPreset;

  private cars: CarPhysicsState[] = [];
  private rigs: Map<string, CarVisualRig> = new Map();
  private playerPaint: CarPaint;

  private phase: GamePhase = 'title';
  private garageOpen = false;
  private mode: GameMode = 'brawl';
  private playerCount: PlayerCount = 1;
  private cameraMode: CameraMode = 'chase';

  private keysPressed = new Set<string>();
  private touchInput: InputState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    boost: false,
  };

  private sparks: SparkParticle[] = [];
  private sparkMesh: THREE.InstancedMesh;
  private sparkCursor = 0;

  private shockRings: ShockRing[] = [];
  private ringCursor = 0;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private clockTime = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private traumaP2 = 0;
  private elapsedMatch = 0;
  private timeRemaining = BRAWL_DURATION_SECONDS;
  private hits = 0;
  private combo = 0;
  private comboTimer = 0;
  private p2Combo = 0;
  private p2ComboTimer = 0;
  private bestScore = 0;
  private bannerText = '';
  private bannerTone: 'spark' | 'ko' | 'warn' = 'spark';
  private bannerSeq = 0;
  private lastHudEmit = 0;
  private wasBoosting = false;
  private wasBoostingP2 = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    initialArena: ArenaPreset,
    initialPaint: CarPaint,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.activeArena = initialArena;
    this.playerPaint = initialPaint;
    this.isSoftwareGl = detectSoftwareGl();

    try {
      const savedBest = localStorage.getItem('bumper_royale_best');
      if (savedBest) this.bestScore = Number(savedBest) || 0;
    } catch {
      // Ignore storage failures
    }

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    // Handle WebGL context recovery safely
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(initialArena.skyHorizon);
    this.scene.fog = new THREE.FogExp2(initialArena.fogColor, 0.0085);

    // Golden-hour equirectangular reflection map for photorealistic car clearcoat, chrome & steel floor
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremGenerator.compileEquirectangularShader();
    this.applyArenaEnvironment(initialArena);

    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.2, 420);
    this.camera.position.set(16.8, 6.2, 6.0);
    this.camera.lookAt(0, 1.0, 0);

    this.cameraP2 = new THREE.PerspectiveCamera(58, Math.max(width * 0.5, 1) / height, 0.2, 420);
    this.cameraP2.position.set(-16.8, 6.2, -6.0);
    this.cameraP2.lookAt(0, 1.0, 0);

    // Rich cinematic lighting: cool twilight sky fill, warm ground bounce, low-angle sun shadows, rim & tungsten pool
    this.hemiLight = new THREE.HemisphereLight('#a8cef5', '#5a402e', 0.92);
    this.scene.add(this.hemiLight);

    const bounceAmbient = new THREE.AmbientLight('#ffdcb8', 0.28);
    this.scene.add(bounceAmbient);

    this.keyLight = new THREE.DirectionalLight('#ffe4b5', 2.05);
    this.keyLight.position.set(26, 22, 18);
    this.keyLight.castShadow = true;
    const shadowSize = this.isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 4;
    this.keyLight.shadow.camera.far = 96;
    const d = 26;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.035;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#7aa8e8', 0.92);
    this.rimLight.position.set(-24, 15, -24);
    this.scene.add(this.rimLight);

    this.centerLight = new THREE.PointLight('#ffbf6b', 22, 38, 1.5);
    this.centerLight.position.set(0, 10.5, 0);
    this.scene.add(this.centerLight);

    this.shadowTex = createContactShadowTexture();

    // Pooled InstancedMesh spark particle system
    const sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.42);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_COUNT);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < SPARK_COUNT; i++) {
      this.sparks.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.35,
        scale: 0,
        color: _sparkColorGold.clone(),
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
      this.sparkMesh.setColorAt(i, _sparkColorGold);
    }
    this.scene.add(this.sparkMesh);

    // Pooled impact shockwave rings
    const ringGeo = new THREE.RingGeometry(0.65, 1.0, 24);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < RING_COUNT; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#ffd566',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.position.y = -30;
      this.scene.add(mesh);
      this.shockRings.push({ mesh, active: false, life: 0, maxLife: 0.38 });
    }

    // Spawn initial cars & built-in arena synchronously so frame 0 is never blank
    this.cars = createInitialCars(initialArena.radius);
    this.rebuildCars();
    const built = buildBuiltinArena(initialArena, this.renderer.capabilities.getMaxAnisotropy());
    this.builtArena = built;
    this.scene.add(built.group);
    this.scene.background = built.skyTexture;
    this.scene.fog = new THREE.FogExp2(initialArena.fogColor, 0.0076);

    // Input & resize bindings
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearInputs);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.tick();
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleContextRestored = (): void => {
    this.handleResize();
  };

  private handleResize(): void {
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = this.isSplitScreenActive() ? (w * 0.5) / h : w / h;
    this.camera.updateProjectionMatrix();
    this.cameraP2.aspect = (w * 0.5) / h;
    this.cameraP2.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private isSplitScreenActive(): boolean {
    return this.playerCount === 2 && this.phase === 'playing' && !this.garageOpen;
  }

  private clearInputs = (): void => {
    this.keysPressed.clear();
    this.touchInput = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      boost: false,
    };
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) this.clearInputs();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const code = e.code;
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)
    ) {
      e.preventDefault();
    }
    soundEngine.unlock();
    this.keysPressed.add(code);

    if (code === 'KeyC' && this.phase === 'playing') {
      this.cycleCameraMode();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysPressed.delete(e.code);
  };

  setTouchInput(next: Partial<InputState>): void {
    soundEngine.unlock();
    this.touchInput = { ...this.touchInput, ...next };
  }

  setPhase(next: GamePhase): void {
    this.phase = next;
    document.body.dataset.state = next;
    if (next === 'playing') {
      this.clearInputs();
      soundEngine.unlock();
      (document.activeElement as HTMLElement | null)?.blur?.();
    } else if (next === 'paused' || next === 'gameover') {
      this.clearInputs();
      soundEngine.updateMotorHum(0, false, false);
    }
    this.emitHud(true);
  }

  setGarageOpen(open: boolean): void {
    this.garageOpen = open;
    if (open) {
      this.clearInputs();
      soundEngine.updateMotorHum(0, false, false);
    }
  }

  setMode(mode: GameMode): void {
    this.mode = mode;
    this.resetMatchState();
  }

  setPlayerCount(count: PlayerCount): void {
    this.playerCount = count;
    this.resetMatchState();
    void this.rebuildCars();
    this.handleResize();
  }

  cycleCameraMode(): CameraMode {
    const order: CameraMode[] = ['chase', 'high', 'hood'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.emitHud(true);
    return this.cameraMode;
  }

  setPlayerPaint(paint: CarPaint): void {
    this.playerPaint = paint;
    const paintMap = assignUniqueCarPaints(this.playerPaint, this.cars);
    for (const car of this.cars) {
      const rig = this.rigs.get(car.id);
      const assigned = paintMap.get(car.id);
      if (rig && assigned) {
        applyPaintToCarRig(rig, assigned);
      }
    }
  }

  setArena(arena: ArenaPreset): void {
    this.activeArena = arena;

    if (this.builtArena) {
      this.scene.remove(this.builtArena.group);
      for (const d of this.builtArena.disposables) {
        d.dispose();
      }
      this.builtArena = null;
    }

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const built = buildBuiltinArena(arena, maxAniso);

    this.builtArena = built;
    this.scene.add(built.group);
    this.scene.background = built.skyTexture;
    this.scene.fog = new THREE.FogExp2(arena.fogColor, arena.id === 'desert' ? 0.0062 : 0.0076);
    this.applyArenaEnvironment(arena);

    this.resetMatchState();
    this.emitHud(true);
  }

  private applyArenaEnvironment(arena: ArenaPreset): void {
    const envTex = createGoldenHourEnvTexture(arena.skyTop, arena.skyHorizon, arena.floorPrimary);
    const nextRT = this.pmremGenerator.fromEquirectangular(envTex);
    envTex.dispose();
    if (this.envRT) {
      this.envRT.dispose();
    }
    this.envRT = nextRT;
    this.scene.environment = nextRT.texture;
  }

  startNewMatch(): void {
    soundEngine.unlock();
    this.resetMatchState();
    this.setPhase('playing');
  }

  resetMatchState(): void {
    this.cars = createInitialCars(this.activeArena.radius, this.playerCount);
    this.elapsedMatch = 0;
    this.timeRemaining = BRAWL_DURATION_SECONDS;
    this.hits = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.p2Combo = 0;
    this.p2ComboTimer = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.traumaP2 = 0;
    this.bannerText = '';
    this.syncCarsToRigs(0);
    this.emitHud(true);
  }

  private rebuildCars(): void {
    for (const rig of this.rigs.values()) {
      this.scene.remove(rig.root);
    }
    this.rigs.clear();

    const paintMap = assignUniqueCarPaints(this.playerPaint, this.cars);

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      const paint = paintMap.get(car.id) ?? this.playerPaint;
      const rig = createProceduralBumperCar(
        paint,
        this.shadowTex,
        Boolean(car.isPlayer || car.isPlayer2)
      );

      this.rigs.set(car.id, rig);
      this.scene.add(rig.root);
    }
    this.syncCarsToRigs(0);
  }

  private spawnSparks(x: number, y: number, z: number, nx: number, nz: number, count: number, boostTone = false): void {
    for (let i = 0; i < count; i++) {
      const p = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % SPARK_COUNT;

      const spread = 5.5 + Math.random() * 9.5;
      const angle = (Math.random() - 0.5) * Math.PI * 1.4;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const dirX = nx * cos - nz * sin;
      const dirZ = nx * sin + nz * cos;

      p.active = true;
      p.x = x;
      p.y = y + Math.random() * 0.4;
      p.z = z;
      p.vx = dirX * spread + (Math.random() - 0.5) * 4;
      p.vy = 3.5 + Math.random() * 7.5;
      p.vz = dirZ * spread + (Math.random() - 0.5) * 4;
      p.life = 0;
      p.maxLife = 0.24 + Math.random() * 0.26;
      p.scale = 0.75 + Math.random() * 0.9;

      const pick = Math.random();
      if (boostTone && pick < 0.4) p.color.copy(_sparkColorCyan);
      else if (pick < 0.35) p.color.copy(_sparkColorWhite);
      else if (pick < 0.72) p.color.copy(_sparkColorGold);
      else p.color.copy(_sparkColorOrange);

      this.sparkMesh.setColorAt(this.sparkCursor === 0 ? SPARK_COUNT - 1 : this.sparkCursor - 1, p.color);
    }
    if (this.sparkMesh.instanceColor) {
      this.sparkMesh.instanceColor.needsUpdate = true;
    }
  }

  private spawnShockRing(x: number, y: number, z: number, colorHex: string): void {
    const ring = this.shockRings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % RING_COUNT;
    ring.active = true;
    ring.life = 0;
    ring.maxLife = 0.36;
    ring.mesh.position.set(x, y + 0.35, z);
    ring.mesh.scale.setScalar(0.5);
    const mat = ring.mesh.material as THREE.MeshBasicMaterial;
    mat.color.set(colorHex);
    mat.opacity = 0.88;
  }

  private triggerBanner(text: string, tone: 'spark' | 'ko' | 'warn'): void {
    this.bannerText = text;
    this.bannerTone = tone;
    this.bannerSeq += 1;
    this.emitHud(true);
  }

  private getPlayer1Input(): InputState {
    if (this.phase !== 'playing' || this.garageOpen) {
      return { forward: false, backward: false, left: false, right: false, boost: false };
    }
    if (this.playerCount === 2) {
      return {
        forward: this.keysPressed.has('KeyW') || this.touchInput.forward,
        backward: this.keysPressed.has('KeyS') || this.touchInput.backward,
        left: this.keysPressed.has('KeyA') || this.touchInput.left,
        right: this.keysPressed.has('KeyD') || this.touchInput.right,
        boost:
          this.keysPressed.has('ShiftLeft') ||
          this.keysPressed.has('KeyF') ||
          this.keysPressed.has('Space') ||
          this.touchInput.boost,
      };
    }
    return {
      forward:
        this.keysPressed.has('KeyW') ||
        this.keysPressed.has('ArrowUp') ||
        this.touchInput.forward,
      backward:
        this.keysPressed.has('KeyS') ||
        this.keysPressed.has('ArrowDown') ||
        this.touchInput.backward,
      left:
        this.keysPressed.has('KeyA') ||
        this.keysPressed.has('ArrowLeft') ||
        this.touchInput.left,
      right:
        this.keysPressed.has('KeyD') ||
        this.keysPressed.has('ArrowRight') ||
        this.touchInput.right,
      boost:
        this.keysPressed.has('ShiftLeft') ||
        this.keysPressed.has('ShiftRight') ||
        this.keysPressed.has('Space') ||
        this.touchInput.boost,
    };
  }

  private getPlayer2Input(): InputState {
    if (this.phase !== 'playing' || this.garageOpen) {
      return { forward: false, backward: false, left: false, right: false, boost: false };
    }
    return {
      forward: this.keysPressed.has('ArrowUp'),
      backward: this.keysPressed.has('ArrowDown'),
      left: this.keysPressed.has('ArrowLeft'),
      right: this.keysPressed.has('ArrowRight'),
      boost:
        this.keysPressed.has('ShiftRight') ||
        this.keysPressed.has('Slash') ||
        this.keysPressed.has('Enter'),
    };
  }

  private stepSimulation(dt: number): void {
    const isLivePlay = this.phase === 'playing' && !this.garageOpen;
    const isTitleDemo = this.phase === 'title' && !this.garageOpen;
    if (!isLivePlay && !isTitleDemo) return;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    const r = this.activeArena.radius;
    const hasWalls = this.activeArena.hasWalls;
    const pads = this.builtArena?.boostPads ?? [];
    const pillars = this.builtArena?.pillars ?? [];

    if (isLivePlay) {
      this.elapsedMatch += dt;
      if (this.mode === 'brawl') {
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      }
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 0;
      }
      if (this.p2ComboTimer > 0) {
        this.p2ComboTimer -= dt;
        if (this.p2ComboTimer <= 0) this.p2Combo = 0;
      }
    }

    // Step movement
    for (const car of this.cars) {
      if (car.eliminated && isTitleDemo) {
        respawnBrawlCar(car, r, Math.floor(Math.random() * 6));
      }
      const input =
        car.isPlayer && isLivePlay
          ? this.getPlayer1Input()
          : car.isPlayer2 && isLivePlay
          ? this.getPlayer2Input()
          : computeAIInput(car, this.cars, r, hasWalls, dt);

      stepCarMovement(car, input, dt);
      applyBoostPads(car, pads, dt);

      // Update motor hum & boost trigger for players
      if (car.isPlayer && isLivePlay) {
        const speedRatio = Math.min(1, Math.hypot(car.vx, car.vz) / 26);
        soundEngine.updateMotorHum(speedRatio, car.isBoosting, true);
        if (car.isBoosting && !this.wasBoosting) {
          soundEngine.playBoost();
        }
        this.wasBoosting = car.isBoosting;
      } else if (car.isPlayer2 && isLivePlay) {
        if (car.isBoosting && !this.wasBoostingP2) {
          soundEngine.playBoost();
        }
        this.wasBoostingP2 = car.isBoosting;
      }

      // Ground settle on flat built-in arenas
      if (!car.fallingOut) {
        car.y = THREE.MathUtils.damp(car.y, 0, 16, dt);
      }

      // Arena rim / pillars / ring-out
      const { wallBounce, ringedOutBy } = resolveArenaBounds(car, r, hasWalls, pillars);
      if (wallBounce) {
        this.spawnSparks(wallBounce.x, car.y + 0.55, wallBounce.z, wallBounce.nx, wallBounce.nz, 8);
        if (isLivePlay && (wallBounce.carId === 'player' || wallBounce.carId === 'player-2' || wallBounce.intensity > 0.5)) {
          soundEngine.playBump(wallBounce.intensity * 0.75, true);
        }
      }
      if (ringedOutBy && isLivePlay) {
        const killer = this.cars.find((c) => c.id === ringedOutBy);
        if (killer) {
          killer.kos += 1;
          killer.score += 350;
          if (killer.isPlayer || killer.isPlayer2) {
            soundEngine.playKO();
            this.triggerBanner(
              killer.isPlayer2 ? 'P2 RING OUT! +350' : 'RING OUT! +350',
              'ko'
            );
          }
        }
      }

      // Respawn fallen/eliminated cars in Brawl mode so action stays non-stop
      if (car.eliminated && (this.mode === 'brawl' || isTitleDemo)) {
        const idx = this.cars.indexOf(car);
        respawnBrawlCar(car, r, idx);
      }
    }

    // Car-to-car collisions
    const collisions = resolveCarCollisions(this.cars, isTitleDemo ? 'knockout' : this.mode);
    for (const col of collisions) {
      const carA = this.cars.find((c) => c.id === col.aId);
      const carB = this.cars.find((c) => c.id === col.bId);
      const sparkCount = Math.round(10 + col.intensity * 20);
      const hitY = ((carA?.y ?? 0) + (carB?.y ?? 0)) * 0.5 + 0.65;
      const boostInvolved = Boolean(carA?.isBoosting || carB?.isBoosting);

      this.spawnSparks(col.x, hitY, col.z, col.nx, col.nz, sparkCount, boostInvolved);
      this.spawnShockRing(col.x, hitY - 0.15, col.z, boostInvolved ? '#66e3ff' : '#ffd566');

      if (isLivePlay) {
        const involvesP1 = col.aId === 'player' || col.bId === 'player';
        const involvesP2 = col.aId === 'player-2' || col.bId === 'player-2';
        if (involvesP1 || involvesP2) {
          soundEngine.playBump(col.intensity, false);
          if (involvesP1) this.trauma = Math.min(1, this.trauma + 0.28 + col.intensity * 0.45);
          if (involvesP2) this.traumaP2 = Math.min(1, this.traumaP2 + 0.28 + col.intensity * 0.45);
          if (col.intensity > 0.62) {
            this.hitstopTimer = 0.04;
          }
          if (col.attackerId === 'player') {
            this.hits += 1;
            this.combo += 1;
            this.comboTimer = 3.2;
            const koHappened =
              (col.aId !== 'player' && carA?.fallingOut) ||
              (col.bId !== 'player' && carB?.fallingOut);
            if (koHappened) {
              soundEngine.playKO();
              this.triggerBanner(this.playerCount === 2 ? 'P1 KNOCKOUT!' : 'KNOCKOUT! +300', 'ko');
            } else if (col.intensity > 0.68) {
              this.triggerBanner(
                this.playerCount === 2
                  ? 'P1 MEGA SLAM!'
                  : this.combo >= 3
                  ? `${this.combo}X SLAM!`
                  : 'MEGA SLAM!',
                'spark'
              );
            }
          } else if (col.attackerId === 'player-2') {
            this.p2Combo += 1;
            this.p2ComboTimer = 3.2;
            const koHappened =
              (col.aId !== 'player-2' && carA?.fallingOut) ||
              (col.bId !== 'player-2' && carB?.fallingOut);
            if (koHappened) {
              soundEngine.playKO();
              this.triggerBanner('P2 KNOCKOUT!', 'ko');
            } else if (col.intensity > 0.68) {
              this.triggerBanner('P2 MEGA SLAM!', 'spark');
            }
          }
        }
      }
    }

    // Match end check
    if (isLivePlay) {
      const outcome = checkMatchOutcome({
        mode: this.mode,
        playerCount: this.playerCount,
        cars: this.cars,
        timeRemaining: this.timeRemaining,
        elapsedSeconds: this.elapsedMatch,
        arenaName: this.activeArena.name,
        bestScore: this.bestScore,
        hits: this.hits,
      });
      if (outcome) {
        this.bestScore = outcome.bestScore;
        try {
          localStorage.setItem('bumper_royale_best', String(this.bestScore));
        } catch {
          // Ignore storage error
        }
        soundEngine.playMatchEnd(outcome.won);
        this.setPhase('gameover');
        this.callbacks.onMatchEnd(outcome);
      }
    }
  }

  private syncCarsToRigs(dt: number): void {
    for (const car of this.cars) {
      const rig = this.rigs.get(car.id);
      if (!rig) continue;

      rig.root.visible = !car.eliminated;
      rig.root.position.set(car.x, car.y, car.z);
      rig.root.rotation.y = car.heading;

      // Subtle tilt on steering & acceleration
      const speed = Math.hypot(car.vx, car.vz);
      const targetRoll = THREE.MathUtils.clamp(car.angularVel * 0.045, -0.14, 0.14);
      const targetPitch = car.fallingOut
        ? 0.45
        : car.isBoosting
        ? -0.06
        : THREE.MathUtils.clamp(-speed * 0.002, -0.05, 0.05);

      if (dt > 0) {
        rig.bodyGroup.rotation.z = THREE.MathUtils.damp(rig.bodyGroup.rotation.z, targetRoll, 12, dt);
        rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, targetPitch, 10, dt);
        if (rig.driverHead) {
          rig.driverHead.rotation.z = THREE.MathUtils.damp(
            rig.driverHead.rotation.z,
            -targetRoll * 1.4,
            10,
            dt
          );
          rig.driverHead.rotation.y = THREE.MathUtils.damp(
            rig.driverHead.rotation.y,
            THREE.MathUtils.clamp(car.angularVel * 0.14, -0.35, 0.35),
            10,
            dt
          );
        }
      }

      // Electric pole spark tip flicker
      const tipMat = rig.sparkTip.material as THREE.MeshStandardMaterial;
      tipMat.emissiveIntensity = car.isBoosting ? 2.8 : 1.0 + Math.sin(this.clockTime * 16 + car.x) * 0.45;
      rig.sparkTip.scale.setScalar(car.isBoosting ? 1.45 : 1.0);

      // Hide contact shadow & headlight pool when falling far off ledge
      rig.contactShadow.visible = !car.fallingOut;
      if (rig.headlightPool) {
        rig.headlightPool.visible = !car.fallingOut;
      }

      // Hit flash
      setCarHitFlash(rig, Math.min(1, car.hitFlash / 0.09));

      // Rival HP bar faces camera (fill is a child of barBg so it always stays in front)
      if (rig.hpBarFill) {
        const showBars = this.phase === 'playing' && !this.garageOpen && !car.fallingOut;
        const barParent = rig.root.getObjectByName('hpBarBg');
        if (barParent) {
          barParent.visible = showBars;
          barParent.lookAt(this.camera.position);
        }
        rig.hpBarFill.visible = showBars;
        const hpRatio = Math.max(0.01, car.hp / car.maxHp);
        rig.hpBarFill.scale.x = hpRatio;
        rig.hpBarFill.position.x = -(1 - hpRatio) * 0.66;
      }

      // Emit boost sparks trailing from antenna tip
      if (car.isBoosting && Math.random() < 0.45 && this.phase === 'playing') {
        this.spawnSparks(
          car.x,
          car.y + 3.1,
          car.z,
          Math.sin(car.heading),
          Math.cos(car.heading),
          1,
          true
        );
      }
    }
  }

  private updateParticles(dt: number): void {
    let anyActive = false;
    for (let i = 0; i < SPARK_COUNT; i++) {
      const p = this.sparks[i];
      if (!p.active) continue;
      anyActive = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= 18 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy *= -0.4;
      }

      const ratio = 1 - p.life / p.maxLife;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      _dummy.scale.set(ratio * p.scale, ratio * p.scale, ratio * p.scale * 1.6);
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (anyActive) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }

    for (const ring of this.shockRings) {
      if (!ring.active) continue;
      ring.life += dt;
      if (ring.life >= ring.maxLife) {
        ring.active = false;
        ring.mesh.position.y = -30;
        (ring.mesh.material as THREE.MeshBasicMaterial).opacity = 0;
        continue;
      }
      const t = ring.life / ring.maxLife;
      ring.mesh.scale.setScalar(0.6 + t * 3.8);
      (ring.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    }
  }

  private updateCameraForCar(
    cam: THREE.PerspectiveCamera,
    car: CarPhysicsState,
    dt: number,
    isTraumaP2: boolean
  ): void {
    const damp = (val: number, target: number, lambda: number) =>
      dt > 0 ? THREE.MathUtils.damp(val, target, lambda, dt) : target;

    const fwdX = -Math.sin(car.heading);
    const fwdZ = -Math.cos(car.heading);
    const speed = Math.hypot(car.vx, car.vz);
    const targetFov =
      this.cameraMode === 'hood' ? 68 : 56 + (car.isBoosting ? 8 : Math.min(speed * 0.25, 4));
    cam.fov = damp(cam.fov, targetFov, 8);

    if (this.cameraMode === 'high') {
      _camPos.set(car.x - fwdX * 13, car.y + 16.5, car.z - fwdZ * 13);
      _lookAtPos.set(car.x + fwdX * 3.5, car.y + 0.8, car.z + fwdZ * 3.5);
    } else if (this.cameraMode === 'hood') {
      _camPos.set(car.x + fwdX * 0.35, car.y + 2.35, car.z + fwdZ * 0.35);
      _lookAtPos.set(car.x + fwdX * 16, car.y + 1.2, car.z + fwdZ * 16);
    } else {
      const dist = this.isSplitScreenActive() ? 10.8 : 10.6;
      const height = this.isSplitScreenActive() ? 5.9 : 6.4;
      _camPos.set(car.x - fwdX * dist, car.y + height, car.z - fwdZ * dist);
      _lookAtPos.set(car.x + fwdX * 4.2, car.y + 1.2, car.z + fwdZ * 4.2);
    }

    cam.updateProjectionMatrix();

    const followLambda = this.cameraMode === 'hood' ? 18 : 7.5;
    cam.position.x = damp(cam.position.x, _camPos.x, followLambda);
    cam.position.y = damp(cam.position.y, _camPos.y, followLambda);
    cam.position.z = damp(cam.position.z, _camPos.z, followLambda);

    const t = isTraumaP2 ? this.traumaP2 : this.trauma;
    if (t > 0) {
      const shake = t * t * 0.65;
      cam.position.x += (Math.random() - 0.5) * shake;
      cam.position.y += (Math.random() - 0.5) * shake * 0.7;
      if (isTraumaP2) {
        this.traumaP2 = Math.max(0, this.traumaP2 - dt * 2.2);
      } else {
        this.trauma = Math.max(0, this.trauma - dt * 2.2);
      }
    }

    _camTarget.copy(_lookAtPos);
    cam.lookAt(_camTarget);
  }

  private updateCamera(dt: number): void {
    const player = this.cars[0];
    if (!player) return;

    const damp = (val: number, target: number, lambda: number) =>
      dt > 0 ? THREE.MathUtils.damp(val, target, lambda, dt) : target;

    if (this.garageOpen) {
      const orbitAngle = this.clockTime * 0.42 + player.heading + 0.65;
      _camPos.set(
        player.x + Math.sin(orbitAngle) * 6.4,
        player.y + 3.1,
        player.z + Math.cos(orbitAngle) * 6.4
      );
      _lookAtPos.set(player.x, player.y + 0.9, player.z);
      this.camera.fov = damp(this.camera.fov, 46, 7);
      this.camera.updateProjectionMatrix();
      this.camera.position.x = damp(this.camera.position.x, _camPos.x, 7.5);
      this.camera.position.y = damp(this.camera.position.y, _camPos.y, 7.5);
      this.camera.position.z = damp(this.camera.position.z, _camPos.z, 7.5);
      _camTarget.copy(_lookAtPos);
      this.camera.lookAt(_camTarget);
      return;
    }

    if (this.phase === 'title') {
      const r = this.activeArena.radius * 0.86;
      const a = this.clockTime * 0.14 + 0.35;
      _camPos.set(Math.cos(a) * r, 6.2, Math.sin(a) * r);
      _lookAtPos.set(0, 1.0, 0);
      this.camera.fov = damp(this.camera.fov, 58, 5);
      this.camera.updateProjectionMatrix();
      this.camera.position.x = damp(this.camera.position.x, _camPos.x, 7.5);
      this.camera.position.y = damp(this.camera.position.y, _camPos.y, 7.5);
      this.camera.position.z = damp(this.camera.position.z, _camPos.z, 7.5);
      _camTarget.copy(_lookAtPos);
      this.camera.lookAt(_camTarget);
      return;
    }

    this.updateCameraForCar(this.camera, player, dt, false);

    if (this.playerCount === 2) {
      const player2 = this.cars.find((c) => c.isPlayer2);
      if (player2) {
        this.updateCameraForCar(this.cameraP2, player2, dt, true);
      }
    }
  }

  private emitHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 100) return;
    this.lastHudEmit = now;

    const player = this.cars[0];
    if (!player) return;
    const player2 = this.cars.find((c) => c.isPlayer2) ?? null;

    const aliveCount = this.cars.filter((c) => !c.eliminated && !c.fallingOut).length;
    const speedKmh = Math.round(Math.hypot(player.vx, player.vz) * 3.1);
    const p2SpeedKmh = player2 ? Math.round(Math.hypot(player2.vx, player2.vz) * 3.1) : 0;

    this.callbacks.onHudUpdate({
      playerCount: this.playerCount,
      score: Math.round(player.score),
      bestScore: Math.round(Math.max(this.bestScore, player.score, player2?.score ?? 0)),
      combo: this.combo,
      kos: player.kos,
      hp: Math.round(player.hp),
      maxHp: player.maxHp,
      boost: Math.round(player.boost),
      speedKmh,
      p2Score: Math.round(player2?.score ?? 0),
      p2Combo: this.p2Combo,
      p2Kos: player2?.kos ?? 0,
      p2Hp: Math.round(player2?.hp ?? 100),
      p2MaxHp: player2?.maxHp ?? 100,
      p2Boost: Math.round(player2?.boost ?? 100),
      p2SpeedKmh,
      p2Alive: Boolean(player2 && !player2.eliminated && !player2.fallingOut),
      timeRemaining: Math.ceil(this.timeRemaining),
      aliveCount,
      totalCount: this.cars.length,
      bannerText: this.bannerText,
      bannerTone: this.bannerTone,
      bannerSeq: this.bannerSeq,
      muted: soundEngine.isMuted(),
      cameraMode: this.cameraMode,
      activeArenaName: this.activeArena.name,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private orientHealthBarsToward(camPos: THREE.Vector3): void {
    for (const car of this.cars) {
      const rig = this.rigs.get(car.id);
      if (!rig || !rig.hpBarFill) continue;
      const barParent = rig.root.getObjectByName('hpBarBg');
      if (barParent && barParent.visible) {
        barParent.lookAt(camPos);
      }
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.clockTime += dt;

    this.stepSimulation(dt);
    this.updateParticles(dt);
    this.syncCarsToRigs(dt);
    this.updateCamera(dt);

    // Subtle carnival bulb pulse
    if (this.builtArena && this.builtArena.animatedLights.length > 0) {
      for (let i = 0; i < this.builtArena.animatedLights.length; i++) {
        const bulb = this.builtArena.animatedLights[i];
        const s = 0.92 + Math.sin(this.clockTime * 4 + i * 0.9) * 0.12;
        bulb.scale.setScalar(s);
      }
    }

    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);

    if (this.isSplitScreenActive()) {
      const bottomH = Math.floor(h * 0.5);
      const topH = h - bottomH;
      this.renderer.setScissorTest(true);

      // Top half — Player 1 (WebGL y=0 is bottom, so top half starts at y=bottomH)
      this.orientHealthBarsToward(this.camera.position);
      this.camera.aspect = w / topH;
      this.camera.updateProjectionMatrix();
      this.renderer.setViewport(0, bottomH, w, topH);
      this.renderer.setScissor(0, bottomH, w, topH);
      this.renderer.render(this.scene, this.camera);

      // Bottom half — Player 2
      this.orientHealthBarsToward(this.cameraP2.position);
      this.cameraP2.aspect = w / bottomH;
      this.cameraP2.updateProjectionMatrix();
      this.renderer.setViewport(0, 0, w, bottomH);
      this.renderer.setScissor(0, 0, w, bottomH);
      this.renderer.render(this.scene, this.cameraP2);

      this.renderer.setScissorTest(false);
    } else {
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, w, h);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.render(this.scene, this.camera);
    }

    this.emitHud(false);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver?.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clearInputs);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    if (this.builtArena) {
      for (const d of this.builtArena.disposables) d.dispose();
    }
    this.shadowTex.dispose();
    this.sparkMesh.geometry.dispose();
    (this.sparkMesh.material as THREE.Material).dispose();
    for (const ring of this.shockRings) {
      (ring.mesh.material as THREE.Material).dispose();
    }
    if (this.shockRings[0]) {
      this.shockRings[0].mesh.geometry.dispose();
    }
    if (this.envRT) {
      this.envRT.dispose();
    }
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
