import { Paintbrush, Play, RotateCcw, Trophy } from 'lucide-react';
import type { MatchSnapshot } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenGarage: () => void;
  onReturnTitle: () => void;
}

export function PauseModal({ onResume, onRestart, onOpenGarage, onReturnTitle }: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(10, 12, 20, 0.68)' }}
    >
      <div
        className="w-full max-w-sm rounded-lg p-6 text-[#f4efe4] space-y-5"
        style={{
          backgroundColor: 'rgba(20, 24, 36, 0.96)',
          border: '1px solid rgba(255,255,255,0.16)',
          boxShadow: '0 20px 50px rgba(0,0,0,0.55)',
        }}
        role="dialog"
        aria-label="Game paused"
      >
        <div>
          <h2
            className="text-4xl font-extrabold tracking-wide leading-none"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            PAUSED
          </h2>
          <p className="text-xs text-[#f4e8d1]/65 mt-1">Match clock frozen</p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="flex items-center justify-center gap-2 py-3 rounded-md bg-[#f5b82e] hover:bg-[#ffca4d] text-[#14161e] font-bold text-sm cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            Resume
          </button>
          <button
            type="button"
            onClick={onOpenGarage}
            className="flex items-center justify-center gap-2 py-2.5 rounded-md bg-white/10 hover:bg-white/15 text-[#f4efe4] font-semibold text-sm cursor-pointer"
          >
            <Paintbrush className="w-4 h-4 text-[#f5b82e]" aria-hidden="true" />
            Garage &amp; Arenas
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="flex items-center justify-center gap-2 py-2.5 rounded-md bg-white/10 hover:bg-white/15 text-[#f4efe4] font-semibold text-sm cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Restart Match
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="py-2 text-xs font-semibold text-[#f4e8d1]/70 hover:text-white cursor-pointer"
          >
            Back to Title
          </button>
        </div>
      </div>
    </div>
  );
}

interface GameOverModalProps {
  snapshot: MatchSnapshot;
  onPlayAgain: () => void;
  onNextArena: () => void;
  onOpenGarage: () => void;
}

export function GameOverModal({
  snapshot,
  onPlayAgain,
  onNextArena,
  onOpenGarage,
}: GameOverModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(10, 12, 20, 0.72)' }}
    >
      <div
        className="w-full max-w-md rounded-lg p-6 text-[#f4efe4] space-y-5"
        style={{
          backgroundColor: 'rgba(20, 24, 36, 0.96)',
          border: `1px solid ${snapshot.won ? 'rgba(245,184,46,0.5)' : 'rgba(217,56,41,0.5)'}`,
          boxShadow: '0 24px 60px rgba(0,0,0,0.6)',
        }}
        role="dialog"
        aria-label={snapshot.won ? 'Victory' : 'Match over'}
      >
        <div className="flex items-start justify-between">
          <div>
            <h2
              className="text-5xl font-extrabold tracking-wide leading-none"
              style={{
                fontFamily: 'var(--font-display)',
                color: snapshot.won ? '#f5b82e' : '#f4efe4',
              }}
            >
              {snapshot.winnerLabel ?? (snapshot.won ? 'VICTORY' : 'KNOCKED OUT')}
            </h2>
            <p className="text-sm text-[#f4e8d1]/75 mt-1">
              {snapshot.reason} · {snapshot.arenaName}
            </p>
          </div>
          {snapshot.won && <Trophy className="w-8 h-8 text-[#f5b82e] shrink-0" aria-hidden="true" />}
        </div>

        {snapshot.playerCount === 2 ? (
          <div className="grid grid-cols-2 gap-4 py-3 border-y border-white/10">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#f5b82e]">
                Player 1
              </div>
              <div
                className="text-4xl font-extrabold tabular-nums"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {snapshot.score}
              </div>
              <div className="text-xs text-[#f4e8d1]/70 tabular-nums">{snapshot.kos} KOs</div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#66e3ff]">
                Player 2
              </div>
              <div
                className="text-4xl font-extrabold tabular-nums"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {snapshot.p2Score ?? 0}
              </div>
              <div className="text-xs text-[#f4e8d1]/70 tabular-nums">{snapshot.p2Kos ?? 0} KOs</div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3 py-3 border-y border-white/10">
            <div>
              <div className="text-[10px] uppercase tracking-[0.16em] text-[#f4e8d1]/65">Score</div>
              <div
                className="text-3xl font-extrabold tabular-nums"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {snapshot.score}
              </div>
              <div className="text-[11px] text-[#f5b82e] tabular-nums">Best {snapshot.bestScore}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.16em] text-[#f4e8d1]/65">KOs</div>
              <div
                className="text-3xl font-extrabold tabular-nums"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {snapshot.kos}
              </div>
              <div className="text-[11px] text-[#f4e8d1]/70 tabular-nums">{snapshot.hits} hits</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.16em] text-[#f4e8d1]/65">Place</div>
              <div
                className="text-3xl font-extrabold tabular-nums"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                #{snapshot.placement}
              </div>
              <div className="text-[11px] text-[#f4e8d1]/70 tabular-nums">
                of {snapshot.totalCars}
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="flex items-center justify-center gap-2 py-3 rounded-md bg-[#d93829] hover:bg-[#e84435] text-white font-bold text-sm cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Play Again
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onNextArena}
              className="py-2.5 rounded-md bg-[#f5b82e] hover:bg-[#ffca4d] text-[#14161e] font-bold text-xs cursor-pointer"
            >
              Next Arena
            </button>
            <button
              type="button"
              onClick={onOpenGarage}
              className="py-2.5 rounded-md bg-white/10 hover:bg-white/15 text-[#f4efe4] font-semibold text-xs cursor-pointer"
            >
              Garage &amp; Arenas
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
