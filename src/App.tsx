import { useCallback, useEffect, useRef, useState } from 'react';
import { BumperGameEngine } from './game/engine';
import { soundEngine } from './game/audio';
import {
  initPoki,
  isPokiAdActive,
  pokiCommercialBreak,
  pokiGameLoadingFinished,
  pokiSyncGameplay,
} from './game/poki';
import { BUILTIN_ARENAS, PAINT_PRESETS } from './game/presets';
import type {
  CarPaint,
  GameMode,
  GamePhase,
  HudState,
  InputState,
  MatchSnapshot,
  PlayerCount,
} from './game/types';
import { TitleScreen } from './components/TitleScreen';
import { HudOverlay } from './components/HudOverlay';
import { GarageModal } from './components/GarageModal';
import { GameOverModal, PauseModal } from './components/StatusModal';

const INITIAL_HUD: HudState = {
  playerCount: 1,
  score: 0,
  bestScore: 0,
  combo: 0,
  kos: 0,
  hp: 100,
  maxHp: 100,
  boost: 100,
  speedKmh: 0,
  p2Score: 0,
  p2Combo: 0,
  p2Kos: 0,
  p2Hp: 100,
  p2MaxHp: 100,
  p2Boost: 100,
  p2SpeedKmh: 0,
  p2Alive: true,
  timeRemaining: 90,
  aliveCount: 6,
  totalCount: 6,
  bannerText: '',
  bannerTone: 'spark',
  bannerSeq: 0,
  muted: false,
  cameraMode: 'chase',
  activeArenaName: BUILTIN_ARENAS[0].name,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BumperGameEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [garageOpen, setGarageOpen] = useState(false);
  const [mode, setMode] = useState<GameMode>('brawl');
  const [playerCount, setPlayerCount] = useState<PlayerCount>(1);
  const [paint, setPaint] = useState<CarPaint>(PAINT_PRESETS[0]);
  const [activeArenaId, setActiveArenaId] = useState<string>(BUILTIN_ARENAS[0].id);
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(null);

  const preAdMutedRef = useRef(false);

  const startGame = useCallback(() => {
    setGarageOpen(false);
    setSnapshot(null);
    engineRef.current?.setGarageOpen(false);
    engineRef.current?.startNewMatch();
    setPhase('playing');
    document.body.dataset.state = 'playing';
  }, []);

  const runWithAdBreak = useCallback(async (action: () => void) => {
    if (isPokiAdActive()) return;
    await pokiCommercialBreak(
      () => {
        preAdMutedRef.current = soundEngine.isMuted();
        soundEngine.setMuted(true);
        engineRef.current?.setPhase('paused');
      },
      () => {
        soundEngine.setMuted(preAdMutedRef.current);
        setHud((prev) => ({ ...prev, muted: preAdMutedRef.current }));
      }
    );
    action();
  }, []);

  const handlePlayAgain = useCallback(() => {
    void runWithAdBreak(startGame);
  }, [runWithAdBreak, startGame]);

  const pauseGame = useCallback(() => {
    if (phase !== 'playing') return;
    engineRef.current?.setPhase('paused');
    setPhase('paused');
  }, [phase]);

  const resumeGame = useCallback(() => {
    setGarageOpen(false);
    engineRef.current?.setGarageOpen(false);
    engineRef.current?.setPhase('playing');
    setPhase('playing');
  }, []);

  const returnToTitle = useCallback(() => {
    setGarageOpen(false);
    setSnapshot(null);
    engineRef.current?.setGarageOpen(false);
    engineRef.current?.resetMatchState();
    engineRef.current?.setPhase('title');
    setPhase('title');
  }, []);

  const toggleMute = useCallback(() => {
    const next = soundEngine.toggleMute();
    setHud((prev) => ({ ...prev, muted: next }));
  }, []);

  const openGarage = useCallback(() => {
    setGarageOpen(true);
    engineRef.current?.setGarageOpen(true);
  }, []);

  const closeGarage = useCallback(() => {
    setGarageOpen(false);
    engineRef.current?.setGarageOpen(false);
  }, []);

  // Mount Three.js engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new BumperGameEngine(container, BUILTIN_ARENAS[0], PAINT_PRESETS[0], {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onMatchEnd: (endSnap) => {
        setSnapshot(endSnap);
        setPhase('gameover');
      },
    });
    engineRef.current = engine;

    // Support ?autostart=1 and ?players=2 for instant gameplay boot
    const params = new URLSearchParams(window.location.search);
    if (params.get('players') === '2') {
      setPlayerCount(2);
      engine.setPlayerCount(2);
    }
    if (params.get('autostart') === '1') {
      engine.startNewMatch();
      setPhase('playing');
    } else {
      document.body.dataset.state = 'title';
    }

    void initPoki().finally(() => {
      pokiGameLoadingFinished();
    });

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keep Poki gameplayStart / gameplayStop strictly synchronized with live play state
  useEffect(() => {
    pokiSyncGameplay(phase, garageOpen);
  }, [phase, garageOpen]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isPokiAdActive()) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'KeyM') {
        toggleMute();
        return;
      }

      if (e.code === 'KeyG' && !garageOpen) {
        openGarage();
        return;
      }

      if (garageOpen) {
        if (e.code === 'Escape') closeGarage();
        return;
      }

      if (phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        startGame();
      } else if (phase === 'playing' && (e.code === 'Escape' || e.code === 'KeyP')) {
        e.preventDefault();
        pauseGame();
      } else if (phase === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) {
        e.preventDefault();
        resumeGame();
      } else if (phase === 'gameover' && e.code === 'Enter') {
        e.preventDefault();
        startGame();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, garageOpen, startGame, pauseGame, resumeGame, toggleMute, openGarage, closeGarage]);

  const handlePaintChange = useCallback((next: CarPaint) => {
    setPaint(next);
    engineRef.current?.setPlayerPaint(next);
  }, []);

  const handleSelectMode = useCallback((next: GameMode) => {
    setMode(next);
    engineRef.current?.setMode(next);
  }, []);

  const handleSelectPlayerCount = useCallback((next: PlayerCount) => {
    setPlayerCount(next);
    engineRef.current?.setPlayerCount(next);
  }, []);

  const handleSelectArena = useCallback((id: string) => {
    setActiveArenaId(id);
    const builtin = BUILTIN_ARENAS.find((a) => a.id === id);
    if (builtin) {
      engineRef.current?.setArena(builtin);
    }
  }, []);

  const handleNextArena = useCallback(() => {
    const idx = BUILTIN_ARENAS.findIndex((a) => a.id === activeArenaId);
    const next = BUILTIN_ARENAS[(idx + 1) % BUILTIN_ARENAS.length];
    if (next) {
      void runWithAdBreak(() => {
        handleSelectArena(next.id);
        startGame();
      });
    }
  }, [activeArenaId, handleSelectArena, runWithAdBreak, startGame]);

  const handleTouchInput = useCallback((input: Partial<InputState>) => {
    engineRef.current?.setTouchInput(input);
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#161822]">
      {/* Dedicated WebGL canvas mount isolated from React HUD reconciliation */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {phase === 'title' && !garageOpen && (
        <TitleScreen
          arenas={BUILTIN_ARENAS}
          activeArenaId={activeArenaId}
          mode={mode}
          playerCount={playerCount}
          onSelectArena={handleSelectArena}
          onSelectMode={handleSelectMode}
          onSelectPlayerCount={handleSelectPlayerCount}
          onStart={startGame}
          onOpenGarage={openGarage}
        />
      )}

      {phase === 'playing' && !garageOpen && (
        <HudOverlay
          hud={hud}
          mode={mode}
          onPause={pauseGame}
          onToggleMute={toggleMute}
          onCycleCamera={() => engineRef.current?.cycleCameraMode()}
          onOpenGarage={openGarage}
          onTouchInput={handleTouchInput}
        />
      )}

      {phase === 'paused' && !garageOpen && (
        <PauseModal
          onResume={resumeGame}
          onRestart={handlePlayAgain}
          onOpenGarage={openGarage}
          onReturnTitle={returnToTitle}
        />
      )}

      {phase === 'gameover' && snapshot && !garageOpen && (
        <GameOverModal
          snapshot={snapshot}
          onPlayAgain={handlePlayAgain}
          onNextArena={handleNextArena}
          onOpenGarage={openGarage}
        />
      )}

      <GarageModal
        open={garageOpen}
        paint={paint}
        builtinArenas={BUILTIN_ARENAS}
        activeArenaId={activeArenaId}
        mode={mode}
        onClose={closeGarage}
        onPaintChange={handlePaintChange}
        onSelectArena={handleSelectArena}
        onSelectMode={handleSelectMode}
      />
    </div>
  );
}
