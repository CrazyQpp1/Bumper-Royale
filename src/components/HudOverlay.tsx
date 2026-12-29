import { useEffect, useRef, useState } from 'react';
import { Camera, Paintbrush, Pause, Volume2, VolumeX, Zap } from 'lucide-react';
import type { GameMode, HudState, InputState } from '../game/types';

interface HudOverlayProps {
  hud: HudState;
  mode: GameMode;
  onPause: () => void;
  onToggleMute: () => void;
  onCycleCamera: () => void;
  onOpenGarage: () => void;
  onTouchInput: (input: Partial<InputState>) => void;
}

export function HudOverlay({
  hud,
  mode,
  onPause,
  onToggleMute,
  onCycleCamera,
  onOpenGarage,
  onTouchInput,
}: HudOverlayProps) {
  const [bannerVisible, setBannerVisible] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const goHeldRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(pointer: coarse)');
    setIsTouchDevice(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setIsTouchDevice(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (!hud.bannerText || hud.bannerSeq === 0) return;
    setBannerVisible(true);
    const t = window.setTimeout(() => setBannerVisible(false), 1350);
    return () => window.clearTimeout(t);
  }, [hud.bannerSeq, hud.bannerText]);

  const hpRatio = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const boostRatio = Math.max(0, Math.min(100, hud.boost));
  const p2HpRatio = Math.max(0, Math.min(100, (hud.p2Hp / hud.p2MaxHp) * 100));
  const p2BoostRatio = Math.max(0, Math.min(100, hud.p2Boost));
  const timerStr =
    mode === 'brawl'
      ? `${Math.floor(hud.timeRemaining / 60)}:${String(hud.timeRemaining % 60).padStart(2, '0')}`
      : `${hud.aliveCount}/${hud.totalCount}`;

  if (hud.playerCount === 2) {
    return (
      <div className="fixed inset-0 z-10 pointer-events-none flex flex-col">
        {/* Horizontal divider separating P1 top and P2 bottom screens */}
        <div
          className="fixed inset-x-0 top-1/2 -translate-y-1/2 h-[3px]"
          style={{ backgroundColor: 'rgba(15, 19, 30, 0.96)' }}
          data-testid="split-divider"
        />

        {/* Shared center Timer + utility icons riding directly on the horizontal seam */}
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex items-center gap-1.5 px-2 py-1 rounded-md pointer-events-auto"
          style={{
            backgroundColor: 'rgba(15, 19, 30, 0.94)',
            border: '1px solid rgba(255,255,255,0.2)',
          }}
        >
          <div
            className="px-2.5 py-0.5 text-2xl font-extrabold leading-none text-[#f5b82e] tabular-nums"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {timerStr}
          </div>
          <div className="w-px h-6 bg-white/15" aria-hidden="true" />
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Switch camera (${hud.cameraMode})`}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleCamera();
            }}
            className="w-8 h-8 rounded flex items-center justify-center text-[#f4efe4] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Camera className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Open garage and arenas"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenGarage();
            }}
            className="w-8 h-8 rounded flex items-center justify-center text-[#f5b82e] hover:bg-white/10 hover:text-[#ffd666] cursor-pointer"
          >
            <Paintbrush className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-8 h-8 rounded flex items-center justify-center text-[#f4efe4] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {hud.muted ? <VolumeX className="w-4 h-4" aria-hidden="true" /> : <Volume2 className="w-4 h-4" aria-hidden="true" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause game"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-8 h-8 rounded flex items-center justify-center text-[#f4efe4] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Pause className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Transient center impact callout */}
        {bannerVisible && hud.bannerText && (
          <div
            className="fixed top-[calc(50%-52px)] left-1/2 -translate-x-1/2 z-20 px-4 py-1 rounded text-xl font-extrabold tracking-wider uppercase hud-text-shadow"
            style={{
              fontFamily: 'var(--font-display)',
              color: hud.bannerTone === 'ko' ? '#f5b82e' : '#fff5d6',
              backgroundColor: hud.bannerTone === 'ko' ? 'rgba(180, 42, 30, 0.92)' : 'rgba(20, 24, 38, 0.9)',
              border: `1px solid ${hud.bannerTone === 'ko' ? '#f5b82e' : 'rgba(255,255,255,0.22)'}`,
            }}
          >
            {hud.bannerText}
          </div>
        )}

        {/* Top Half — Player 1 */}
        <div className="h-1/2 w-full flex flex-col justify-between p-4 pb-5">
          <div className="flex items-start justify-between">
            <div
              className="flex flex-col gap-1.5 px-3 py-2 rounded-md"
              style={{
                backgroundColor: 'rgba(15, 19, 30, 0.82)',
                border: '1px solid rgba(255,255,255,0.14)',
              }}
            >
              <div className="flex items-baseline gap-2.5">
                <span
                  className="text-xl font-extrabold text-[#f5b82e]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  P1
                </span>
                <span
                  className="text-4xl font-extrabold leading-none text-[#f4efe4] tabular-nums"
                  style={{ fontFamily: 'var(--font-display)' }}
                  aria-label={`Player 1 score ${hud.score}`}
                >
                  {hud.score}
                </span>
                <span className="text-xs font-bold text-[#f4e8d1]/85 tabular-nums">
                  {hud.kos} KO
                </span>
              </div>
              <div
                className="w-36 h-2 rounded-sm overflow-hidden"
                style={{ backgroundColor: 'rgba(8, 10, 16, 0.9)', border: '1px solid rgba(255,255,255,0.18)' }}
              >
                <div
                  className="h-full origin-left transition-transform duration-150"
                  style={{
                    transform: `scaleX(${hpRatio / 100})`,
                    backgroundColor: hpRatio > 45 ? '#2da69a' : hpRatio > 25 ? '#f5b82e' : '#d93829',
                  }}
                />
              </div>
            </div>

            <span
              className="px-2.5 py-1 rounded text-[11px] font-semibold text-[#f4efe4]/90"
              style={{ backgroundColor: 'rgba(15, 19, 30, 0.72)' }}
            >
              TOP · WASD · L-Shift Boost
            </span>
          </div>

          <div className="flex items-end justify-end">
            <div
              className="flex flex-col items-end gap-1 px-2.5 py-1.5 rounded-md"
              style={{ backgroundColor: 'rgba(15, 19, 30, 0.76)', border: '1px solid rgba(255,255,255,0.12)' }}
            >
              <div className="flex items-baseline gap-1">
                <span
                  className="text-3xl font-extrabold leading-none text-[#f4efe4] tabular-nums"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {hud.speedKmh}
                </span>
                <span className="text-[10px] font-bold text-[#f4e8d1]/80">KM/H</span>
              </div>
              <div
                className="w-24 h-2 rounded-sm overflow-hidden"
                style={{ backgroundColor: 'rgba(8, 10, 16, 0.9)', border: '1px solid rgba(255,255,255,0.18)' }}
              >
                <div
                  className="h-full origin-left transition-transform duration-100"
                  style={{
                    transform: `scaleX(${boostRatio / 100})`,
                    backgroundColor: boostRatio > 25 ? '#66e3ff' : '#f5b82e',
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Half — Player 2 */}
        <div className="h-1/2 w-full flex flex-col justify-between p-4 pt-5">
          <div className="flex items-start justify-between">
            <div
              className="flex flex-col gap-1.5 px-3 py-2 rounded-md"
              style={{
                backgroundColor: 'rgba(15, 19, 30, 0.82)',
                border: '1px solid rgba(255,255,255,0.14)',
              }}
            >
              <div className="flex items-baseline gap-2.5">
                <span
                  className="text-xl font-extrabold text-[#66e3ff]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  P2
                </span>
                <span
                  className="text-4xl font-extrabold leading-none text-[#f4efe4] tabular-nums"
                  style={{ fontFamily: 'var(--font-display)' }}
                  aria-label={`Player 2 score ${hud.p2Score}`}
                >
                  {hud.p2Score}
                </span>
                <span className="text-xs font-bold text-[#f4e8d1]/85 tabular-nums">
                  {hud.p2Kos} KO
                </span>
              </div>
              <div
                className="w-36 h-2 rounded-sm overflow-hidden"
                style={{ backgroundColor: 'rgba(8, 10, 16, 0.9)', border: '1px solid rgba(255,255,255,0.18)' }}
              >
                <div
                  className="h-full origin-left transition-transform duration-150"
                  style={{
                    transform: `scaleX(${p2HpRatio / 100})`,
                    backgroundColor: p2HpRatio > 45 ? '#3b82f6' : p2HpRatio > 25 ? '#f5b82e' : '#d93829',
                  }}
                />
              </div>
            </div>

            <span
              className="px-2.5 py-1 rounded text-[11px] font-semibold text-[#f4efe4]/90"
              style={{ backgroundColor: 'rgba(15, 19, 30, 0.72)' }}
            >
              BOTTOM · Arrows · R-Shift Boost
            </span>
          </div>

          <div className="flex items-end justify-end">
            <div
              className="flex flex-col items-end gap-1 px-2.5 py-1.5 rounded-md"
              style={{ backgroundColor: 'rgba(15, 19, 30, 0.76)', border: '1px solid rgba(255,255,255,0.12)' }}
            >
              <div className="flex items-baseline gap-1">
                <span
                  className="text-3xl font-extrabold leading-none text-[#f4efe4] tabular-nums"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {hud.p2SpeedKmh}
                </span>
                <span className="text-[10px] font-bold text-[#f4e8d1]/80">KM/H</span>
              </div>
              <div
                className="w-24 h-2 rounded-sm overflow-hidden"
                style={{ backgroundColor: 'rgba(8, 10, 16, 0.9)', border: '1px solid rgba(255,255,255,0.18)' }}
              >
                <div
                  className="h-full origin-left transition-transform duration-100"
                  style={{
                    transform: `scaleX(${p2BoostRatio / 100})`,
                    backgroundColor: p2BoostRatio > 25 ? '#66e3ff' : '#f5b82e',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4 md:p-6">
      {/* Top perimeter row */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-left Score + Vitality + Match Readout */}
        <div className="flex flex-col gap-1.5 sm:gap-2 min-w-0">
          <div className="flex items-baseline gap-2.5 sm:gap-4">
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#f4e8d1]/75 hud-text-shadow">
                Score
              </span>
              <span
                className="text-3xl sm:text-4xl md:text-5xl font-extrabold leading-none text-[#f4efe4] tabular-nums hud-text-shadow"
                style={{ fontFamily: 'var(--font-display)' }}
                aria-label={`Score ${hud.score}`}
              >
                {hud.score}
              </span>
            </div>

            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#f4e8d1]/75 hud-text-shadow">
                {mode === 'brawl' ? 'Time' : 'Left'}
              </span>
              <span
                className="text-3xl font-bold leading-none text-[#f5b82e] tabular-nums hud-text-shadow"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {timerStr}
              </span>
            </div>

            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#f4e8d1]/75 hud-text-shadow">
                KOs
              </span>
              <span
                className="text-3xl font-bold leading-none text-[#f4efe4] tabular-nums hud-text-shadow"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {hud.kos}
              </span>
            </div>
          </div>

          {/* Hull / stability gauge */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#f4e8d1]/80 hud-text-shadow w-7">
              HP
            </span>
            <div
              className="w-36 md:w-44 h-2.5 rounded-sm overflow-hidden"
              style={{
                backgroundColor: 'rgba(14, 17, 26, 0.85)',
                border: '1px solid rgba(255,255,255,0.2)',
              }}
            >
              <div
                className="h-full transition-transform duration-150 origin-left"
                style={{
                  transform: `scaleX(${hpRatio / 100})`,
                  backgroundColor: hpRatio > 45 ? '#2da69a' : hpRatio > 25 ? '#f5b82e' : '#d93829',
                }}
              />
            </div>
            {hud.combo >= 2 && (
              <span className="text-xs font-bold text-[#f5b82e] hud-text-shadow tabular-nums">
                {hud.combo}x
              </span>
            )}
          </div>
        </div>

        {/* Transient center impact callout */}
        {bannerVisible && hud.bannerText && (
          <div
            className="hidden sm:block px-5 py-1.5 rounded text-2xl font-extrabold tracking-wider uppercase hud-text-shadow"
            style={{
              fontFamily: 'var(--font-display)',
              color: hud.bannerTone === 'ko' ? '#f5b82e' : '#fff5d6',
              backgroundColor: hud.bannerTone === 'ko' ? 'rgba(180, 42, 30, 0.88)' : 'rgba(20, 24, 38, 0.82)',
              border: `1px solid ${hud.bannerTone === 'ko' ? '#f5b82e' : 'rgba(255,255,255,0.22)'}`,
            }}
          >
            {hud.bannerText}
          </div>
        )}

        {/* Top-right compact square utility buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Switch camera (${hud.cameraMode})`}
            title="Camera [C]"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleCamera();
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-md flex items-center justify-center text-[#f4efe4] hover:text-white cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(18, 21, 32, 0.84)', border: '1px solid rgba(255,255,255,0.16)' }}
          >
            <Camera className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Open garage and arenas"
            title="Garage & Arenas [G]"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenGarage();
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-md flex items-center justify-center text-[#f5b82e] hover:text-[#ffd666] cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(18, 21, 32, 0.84)', border: '1px solid rgba(245,184,46,0.4)' }}
          >
            <Paintbrush className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            title="Mute [M]"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-md flex items-center justify-center text-[#f4efe4] hover:text-white cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(18, 21, 32, 0.84)', border: '1px solid rgba(255,255,255,0.16)' }}
          >
            {hud.muted ? (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause game"
            title="Pause [P]"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-md flex items-center justify-center text-[#f4efe4] hover:text-white cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(18, 21, 32, 0.84)', border: '1px solid rgba(255,255,255,0.16)' }}
          >
            <Pause className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Bottom perimeter row */}
      <div className="flex items-end justify-between gap-2 sm:gap-4">
        {/* Touch driving pad (visible on mobile, narrow viewports, and touch tablets) */}
        <div className={`pointer-events-auto ${isTouchDevice ? 'flex' : 'flex md:hidden'} items-center gap-1.5 sm:gap-2 select-none touch-none shrink-0`}>
          <button
            type="button"
            aria-label="Steer left"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={() => onTouchInput({ left: true })}
            onPointerUp={() => onTouchInput({ left: false })}
            onPointerLeave={() => onTouchInput({ left: false })}
            onPointerCancel={() => onTouchInput({ left: false })}
            className="w-11 h-11 sm:w-13 sm:h-13 rounded-md text-[#f4efe4] font-bold text-lg active:scale-95 active:bg-white/15"
            style={{ backgroundColor: 'rgba(18, 21, 32, 0.82)', border: '1px solid rgba(255,255,255,0.2)' }}
          >
            &lt;
          </button>
          <div className="flex flex-col gap-1.5 sm:gap-2">
            <button
              type="button"
              aria-label="Accelerate forward"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={() => {
                goHeldRef.current = true;
                onTouchInput({ forward: true });
              }}
              onPointerUp={() => {
                goHeldRef.current = false;
                onTouchInput({ forward: false });
              }}
              onPointerLeave={() => {
                goHeldRef.current = false;
                onTouchInput({ forward: false });
              }}
              onPointerCancel={() => {
                goHeldRef.current = false;
                onTouchInput({ forward: false });
              }}
              className="w-12 h-11 sm:w-13 sm:h-12 rounded-md text-[#f4efe4] font-bold text-sm active:scale-95 active:bg-white/15"
              style={{ backgroundColor: 'rgba(18, 21, 32, 0.82)', border: '1px solid rgba(255,255,255,0.2)' }}
            >
              GO
            </button>
            <button
              type="button"
              aria-label="Reverse"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={() => onTouchInput({ backward: true })}
              onPointerUp={() => onTouchInput({ backward: false })}
              onPointerLeave={() => onTouchInput({ backward: false })}
              onPointerCancel={() => onTouchInput({ backward: false })}
              className="w-12 h-9 sm:w-13 sm:h-10 rounded-md text-[#f4efe4]/80 font-bold text-xs active:scale-95 active:bg-white/15"
              style={{ backgroundColor: 'rgba(18, 21, 32, 0.78)', border: '1px solid rgba(255,255,255,0.18)' }}
            >
              REV
            </button>
          </div>
          <button
            type="button"
            aria-label="Steer right"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={() => onTouchInput({ right: true })}
            onPointerUp={() => onTouchInput({ right: false })}
            onPointerLeave={() => onTouchInput({ right: false })}
            onPointerCancel={() => onTouchInput({ right: false })}
            className="w-11 h-11 sm:w-13 sm:h-13 rounded-md text-[#f4efe4] font-bold text-lg active:scale-95 active:bg-white/15"
            style={{ backgroundColor: 'rgba(18, 21, 32, 0.82)', border: '1px solid rgba(255,255,255,0.2)' }}
          >
            &gt;
          </button>
        </div>

        {/* Desktop quiet control hint */}
        <div className={`${isTouchDevice ? 'hidden' : 'hidden md:block'} text-[11px] font-semibold text-[#f4efe4]/90 hud-text-shadow`}>
          {hud.activeArenaName} · WASD Drive · Shift Boost
        </div>

        {/* Bottom-right Speedometer & Boost charge (Boost stacked above speed on narrow screens) */}
        <div className="flex flex-col-reverse sm:flex-row items-end gap-2 sm:gap-3 shrink-0">
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-baseline gap-1">
              <span
                className="text-3xl sm:text-4xl md:text-5xl font-extrabold leading-none text-[#f4efe4] tabular-nums hud-text-shadow"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {hud.speedKmh}
              </span>
              <span className="text-[10px] font-bold tracking-[0.14em] text-[#f4e8d1]/75 hud-text-shadow">
                KM/H
              </span>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#66e3ff] hud-text-shadow">
                Boost
              </span>
              <div
                className="w-20 sm:w-28 md:w-36 h-2.5 rounded-sm overflow-hidden"
                style={{
                  backgroundColor: 'rgba(14, 17, 26, 0.85)',
                  border: '1px solid rgba(255,255,255,0.2)',
                }}
              >
                <div
                  className="h-full origin-left transition-transform duration-100"
                  style={{
                    transform: `scaleX(${boostRatio / 100})`,
                    backgroundColor: boostRatio > 25 ? '#66e3ff' : '#f5b82e',
                  }}
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            aria-label="Turbo boost"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={() => onTouchInput({ boost: true, forward: true })}
            onPointerUp={() => onTouchInput({ boost: false, forward: goHeldRef.current })}
            onPointerLeave={() => onTouchInput({ boost: false, forward: goHeldRef.current })}
            onPointerCancel={() => onTouchInput({ boost: false, forward: goHeldRef.current })}
            className={`pointer-events-auto ${isTouchDevice ? 'flex' : 'flex md:hidden'} items-center justify-center w-13 h-13 sm:w-14 sm:h-14 rounded-md bg-[#f5b82e] text-[#14161e] font-bold select-none touch-none active:scale-95`}
          >
            <Zap className="w-6 h-6 fill-current" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
