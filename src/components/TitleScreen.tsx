import { Paintbrush, Play, Trophy, User, Users, Zap } from 'lucide-react';
import type { ArenaPreset, GameMode, PlayerCount } from '../game/types';

interface TitleScreenProps {
  arenas: ArenaPreset[];
  activeArenaId: string;
  mode: GameMode;
  playerCount: PlayerCount;
  onSelectArena: (id: string) => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectPlayerCount: (count: PlayerCount) => void;
  onStart: () => void;
  onOpenGarage: () => void;
}

export function TitleScreen({
  arenas,
  activeArenaId,
  mode,
  playerCount,
  onSelectArena,
  onSelectMode,
  onSelectPlayerCount,
  onStart,
  onOpenGarage,
}: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 md:p-10">
      {/* Top gradient veil for crisp silhouette without covering center arena */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 h-[55%]"
        style={{
          background:
            'linear-gradient(to top, rgba(16, 18, 28, 0.86) 0%, rgba(16, 18, 28, 0.42) 55%, rgba(16, 18, 28, 0) 100%)',
        }}
      />

      {/* Top row intentionally minimal — just active arena label */}
      <div className="relative flex items-center justify-between">
        <div className="text-xs font-semibold tracking-[0.18em] uppercase text-[#f4e8d1]/85 hud-text-shadow">
          {arenas.find((a) => a.id === activeArenaId)?.name ?? 'Starlight Fairground'}
        </div>
      </div>

      {/* Lower-left anchor: custom SVG emblem + primary Play + Garage & quick switches */}
      <div className="relative flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="pointer-events-auto flex flex-col items-start gap-5 max-w-2xl">
          {/* Bespoke inline SVG title lockup */}
          <svg
            viewBox="0 0 460 118"
            className="w-[310px] sm:w-[400px] md:w-[450px] h-auto overflow-visible"
            role="img"
            aria-label="Bumper Royale"
          >
            <path
              d="M6 18 L28 18 L18 32 L38 28 L12 52 L22 36 L4 38 Z"
              fill="#f5b82e"
              stroke="#14161e"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <text
              x="44"
              y="62"
              fill="#f4efe4"
              stroke="#14161e"
              strokeWidth="9"
              paintOrder="stroke fill"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '74px',
                fontWeight: 800,
                fontStyle: 'italic',
                letterSpacing: '0.02em',
              }}
            >
              BUMPER
            </text>
            <text
              x="46"
              y="110"
              fill="#f5b82e"
              stroke="#14161e"
              strokeWidth="8"
              paintOrder="stroke fill"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '50px',
                fontWeight: 800,
                letterSpacing: '0.14em',
              }}
            >
              ROYALE
            </text>
            <rect x="48" y="67" width="194" height="4" rx="2" fill="#d93829" stroke="#14161e" strokeWidth="1.2" />
          </svg>

          {/* Compact Player Count + Mode + Arena switches */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="flex items-center p-1 rounded-md"
              style={{ backgroundColor: 'rgba(18, 21, 32, 0.88)', border: '1px solid rgba(255,255,255,0.14)' }}
              role="group"
              aria-label="Player count"
            >
              <button
                type="button"
                onClick={() => onSelectPlayerCount(1)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  playerCount === 1
                    ? 'bg-[#f5b82e] text-[#14161e]'
                    : 'text-[#f4efe4]/80 hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                1 Player
              </button>
              <button
                type="button"
                onClick={() => onSelectPlayerCount(2)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  playerCount === 2
                    ? 'bg-[#f5b82e] text-[#14161e]'
                    : 'text-[#f4efe4]/80 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                2P Split
              </button>
            </div>

            <div
              className="flex items-center p-1 rounded-md"
              style={{ backgroundColor: 'rgba(18, 21, 32, 0.88)', border: '1px solid rgba(255,255,255,0.14)' }}
              role="group"
              aria-label="Game mode"
            >
              <button
                type="button"
                onClick={() => onSelectMode('brawl')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  mode === 'brawl'
                    ? 'bg-[#f5b82e] text-[#14161e]'
                    : 'text-[#f4efe4]/80 hover:text-white'
                }`}
              >
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                Brawl
              </button>
              <button
                type="button"
                onClick={() => onSelectMode('knockout')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  mode === 'knockout'
                    ? 'bg-[#f5b82e] text-[#14161e]'
                    : 'text-[#f4efe4]/80 hover:text-white'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                Knockout
              </button>
            </div>

            <select
              aria-label="Select arena"
              value={activeArenaId}
              onChange={(e) => onSelectArena(e.target.value)}
              className="px-3 py-2 rounded-md text-xs font-semibold text-[#f4efe4] cursor-pointer"
              style={{
                backgroundColor: 'rgba(18, 21, 32, 0.88)',
                border: '1px solid rgba(255,255,255,0.14)',
              }}
            >
              {arenas.map((arena) => (
                <option key={arena.id} value={arena.id} className="bg-[#181b26] text-[#f4efe4]">
                  {arena.name}
                </option>
              ))}
            </select>
          </div>

          {/* Primary Play + Secondary Garage & Arenas */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="flex items-center gap-2.5 px-7 py-3.5 rounded-md bg-[#d93829] hover:bg-[#e84435] active:scale-[0.98] text-white font-bold text-base tracking-wide cursor-pointer transition-all whitespace-nowrap shrink-0"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '24px',
                letterSpacing: '0.06em',
                boxShadow: '0 4px 0 #7f1d14, 0 10px 24px rgba(0,0,0,0.4)',
              }}
            >
              <Play className="w-5 h-5 fill-current" aria-hidden="true" />
              {playerCount === 2 ? 'PLAY 2P SPLIT' : 'PLAY NOW'}
            </button>

            <button
              type="button"
              onClick={onOpenGarage}
              className="flex items-center gap-2 px-5 py-3 rounded-md text-sm font-semibold text-[#f4efe4] hover:text-white cursor-pointer transition-colors whitespace-nowrap shrink-0"
              style={{
                backgroundColor: 'rgba(20, 23, 34, 0.9)',
                border: '1px solid rgba(245, 184, 46, 0.45)',
              }}
            >
              <Paintbrush className="w-4 h-4 text-[#f5b82e]" aria-hidden="true" />
              Garage &amp; Arenas
            </button>
          </div>
        </div>

        {/* Single flat borderless inline control hint */}
        <p className="text-xs font-medium text-[#f4e8d1]/80 tracking-wide hud-text-shadow whitespace-nowrap">
          {playerCount === 2
            ? 'P1: WASD + L-Shift · P2: Arrows + R-Shift · C Camera · M Mute · P Pause'
            : 'WASD / Arrows Drive · Shift / Space Boost · C Camera · M Mute · P Pause'}
        </p>
      </div>
    </div>
  );
}
