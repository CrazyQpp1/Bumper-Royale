import { useState } from 'react';
import { Map, Paintbrush, X } from 'lucide-react';
import type { ArenaPreset, CarPaint, GameMode, PaintFinish } from '../game/types';
import { PAINT_PRESETS } from '../game/presets';

interface GarageModalProps {
  open: boolean;
  paint: CarPaint;
  builtinArenas: ArenaPreset[];
  activeArenaId: string;
  mode: GameMode;
  onClose: () => void;
  onPaintChange: (paint: CarPaint) => void;
  onSelectArena: (id: string) => void;
  onSelectMode: (mode: GameMode) => void;
}

type GarageTab = 'paint' | 'arenas';

export function GarageModal({
  open,
  paint,
  builtinArenas,
  activeArenaId,
  mode,
  onClose,
  onPaintChange,
  onSelectArena,
  onSelectMode,
}: GarageModalProps) {
  const [tab, setTab] = useState<GarageTab>('paint');

  if (!open) return null;

  return (
    <div
      className="fixed inset-y-0 right-0 z-30 w-full max-w-[400px] flex flex-col text-[#f4efe4]"
      style={{
        backgroundColor: 'rgba(18, 21, 32, 0.96)',
        borderLeft: '1px solid rgba(255,255,255,0.14)',
        boxShadow: '-12px 0 36px rgba(0,0,0,0.45)',
      }}
      role="dialog"
      aria-label="Garage and Arenas"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
        <div>
          <h2
            className="text-2xl font-bold tracking-wide leading-none"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            GARAGE &amp; ARENAS
          </h2>
          <p className="text-xs text-[#f4e8d1]/65 mt-1">
            Live paint colors, finishes &amp; arena selection
          </p>
        </div>
        <button
          type="button"
          aria-label="Close garage"
          onClick={onClose}
          className="w-9 h-9 rounded-md flex items-center justify-center text-[#f4efe4]/80 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-1.5 p-2 border-b border-white/10 bg-[#121520]">
        <button
          type="button"
          onClick={() => setTab('paint')}
          className={`flex items-center justify-center gap-1.5 py-2 rounded text-xs font-semibold cursor-pointer transition-colors ${
            tab === 'paint' ? 'bg-[#f5b82e] text-[#14161e]' : 'text-[#f4efe4]/75 hover:text-white'
          }`}
        >
          <Paintbrush className="w-3.5 h-3.5" aria-hidden="true" />
          Paint
        </button>
        <button
          type="button"
          onClick={() => setTab('arenas')}
          className={`flex items-center justify-center gap-1.5 py-2 rounded text-xs font-semibold cursor-pointer transition-colors ${
            tab === 'arenas' ? 'bg-[#f5b82e] text-[#14161e]' : 'text-[#f4efe4]/75 hover:text-white'
          }`}
        >
          <Map className="w-3.5 h-3.5" aria-hidden="true" />
          Arenas
        </button>
      </div>

      {/* Scrollable panel body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {tab === 'paint' && (
          <>
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#f4e8d1]/70">
                Color Presets
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {PAINT_PRESETS.map((preset) => {
                  const active =
                    preset.body.toLowerCase() === paint.body.toLowerCase() &&
                    preset.accent.toLowerCase() === paint.accent.toLowerCase();
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => onPaintChange(preset)}
                      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-md text-left cursor-pointer transition-colors ${
                        active
                          ? 'bg-white/15 border border-[#f5b82e]'
                          : 'bg-white/5 border border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-sm shrink-0 border border-white/25"
                        style={{
                          background: `linear-gradient(135deg, ${preset.body} 55%, ${preset.accent} 55%)`,
                        }}
                      />
                      <span className="text-xs font-medium truncate">{preset.name}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#f4e8d1]/70">
                Custom Colors
              </h3>
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>Body Shell</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-[#f4e8d1]/65">{paint.body}</span>
                  <input
                    type="color"
                    value={paint.body}
                    onChange={(e) => onPaintChange({ ...paint, name: 'Custom', body: e.target.value })}
                    aria-label="Body shell color"
                  />
                </div>
              </label>

              <label className="flex items-center justify-between gap-3 text-sm">
                <span>Rubber Bumper</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-[#f4e8d1]/65">{paint.bumper}</span>
                  <input
                    type="color"
                    value={paint.bumper}
                    onChange={(e) => onPaintChange({ ...paint, name: 'Custom', bumper: e.target.value })}
                    aria-label="Rubber bumper color"
                  />
                </div>
              </label>

              <label className="flex items-center justify-between gap-3 text-sm">
                <span>Trim &amp; Stripe</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-[#f4e8d1]/65">{paint.accent}</span>
                  <input
                    type="color"
                    value={paint.accent}
                    onChange={(e) => onPaintChange({ ...paint, name: 'Custom', accent: e.target.value })}
                    aria-label="Trim and stripe color"
                  />
                </div>
              </label>
            </section>

            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#f4e8d1]/70">
                Paint Finish
              </h3>
              <div className="grid grid-cols-3 gap-2">
                {(['gloss', 'metallic', 'matte'] as PaintFinish[]).map((finish) => (
                  <button
                    key={finish}
                    type="button"
                    onClick={() => onPaintChange({ ...paint, finish })}
                    className={`py-2 rounded-md text-xs font-semibold capitalize cursor-pointer transition-colors ${
                      paint.finish === finish
                        ? 'bg-[#f5b82e] text-[#14161e]'
                        : 'bg-white/5 border border-white/10 text-[#f4efe4]/80 hover:bg-white/10'
                    }`}
                  >
                    {finish}
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {tab === 'arenas' && (
          <>
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#f4e8d1]/70">
                Match Mode
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onSelectMode('brawl')}
                  className={`py-2 rounded-md text-xs font-semibold cursor-pointer ${
                    mode === 'brawl'
                      ? 'bg-[#f5b82e] text-[#14161e]'
                      : 'bg-white/5 border border-white/10 text-[#f4efe4]/80 hover:bg-white/10'
                  }`}
                >
                  Brawl (90s Points)
                </button>
                <button
                  type="button"
                  onClick={() => onSelectMode('knockout')}
                  className={`py-2 rounded-md text-xs font-semibold cursor-pointer ${
                    mode === 'knockout'
                      ? 'bg-[#f5b82e] text-[#14161e]'
                      : 'bg-white/5 border border-white/10 text-[#f4efe4]/80 hover:bg-white/10'
                  }`}
                >
                  Knockout (Ring Out)
                </button>
              </div>
            </section>

            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#f4e8d1]/70">
                Arenas
              </h3>
              <div className="space-y-2">
                {builtinArenas.map((arena) => {
                  const active = activeArenaId === arena.id;
                  return (
                    <button
                      key={arena.id}
                      type="button"
                      onClick={() => onSelectArena(arena.id)}
                      className={`w-full text-left px-3.5 py-3 rounded-md cursor-pointer transition-colors ${
                        active
                          ? 'bg-white/15 border border-[#f5b82e]'
                          : 'bg-white/5 border border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{arena.name}</span>
                        <span
                          className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/25"
                          style={{ backgroundColor: arena.rimColor }}
                        />
                      </div>
                      <p className="text-[11px] text-[#f4e8d1]/65 mt-0.5">{arena.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-white/10">
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-md bg-[#f5b82e] hover:bg-[#ffca4d] text-[#14161e] text-sm font-bold cursor-pointer transition-colors"
        >
          Done &amp; Return to Arena
        </button>
      </div>
    </div>
  );
}
