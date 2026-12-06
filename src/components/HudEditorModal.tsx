import React, { useState, useRef, useEffect } from 'react';
import { Move, RotateCcw, Save, X, Sliders, AlertTriangle } from 'lucide-react';

export type HudClusterId = 'topBar' | 'minimap' | 'joystick' | 'actionPad' | 'hotbar' | 'radio';

export interface HudClusterLayout {
  offsetX: number;
  offsetY: number;
  scale: number;
}

export type HudLayoutConfig = Record<HudClusterId, HudClusterLayout>;

export type CustomActionButtonId = 'jump' | 'slide' | 'crouch' | 'prone' | 'fire';
export type HudButtonSizes = Record<CustomActionButtonId, number>;

export const HUD_LAYOUT_STORAGE_KEY = 'tpm_hud_layout_v1';
export const HUD_OPACITY_STORAGE_KEY = 'tpm_hud_opacity';
export const HUD_BUTTON_SIZES_STORAGE_KEY = 'tpm_hud_button_sizes_v1';

export const DEFAULT_HUD_LAYOUT: HudLayoutConfig = {
  topBar: { offsetX: 0, offsetY: 0, scale: 1 },
  minimap: { offsetX: 0, offsetY: 0, scale: 1 },
  joystick: { offsetX: 0, offsetY: 0, scale: 1 },
  actionPad: { offsetX: 0, offsetY: 0, scale: 1 },
  hotbar: { offsetX: 0, offsetY: 0, scale: 1 },
  radio: { offsetX: 0, offsetY: 0, scale: 1 },
};

export const DEFAULT_HUD_BUTTON_SIZES: HudButtonSizes = {
  jump: 1,
  slide: 1,
  crouch: 1,
  prone: 1,
  fire: 1,
};

const BUTTON_SIZE_META: Array<{ id: CustomActionButtonId; label: string; short: string }> = [
  { id: 'jump', label: 'Jump', short: 'JMP' },
  { id: 'slide', label: 'Slide', short: 'SLD' },
  { id: 'crouch', label: 'Crouch', short: 'CRH' },
  { id: 'prone', label: 'Prone', short: 'PRN' },
  { id: 'fire', label: 'Fire', short: 'FIRE' },
];

const CLUSTER_META: Array<{
  id: HudClusterId;
  label: string;
  baseClass: string;
  sizeClass: string;
  description: string;
}> = [
  {
    id: 'topBar',
    label: 'Match Timer & Stats',
    baseClass: 'top-3 left-1/2 -translate-x-1/2',
    sizeClass: 'w-48 h-10',
    description: 'Top match clock, score, and connection latency readout.',
  },
  {
    id: 'minimap',
    label: 'Tactical Radar',
    baseClass: 'top-3 left-3',
    sizeClass: 'w-24 h-24',
    description: 'Live 2D sector radar showing terrain, contacts, and vault location.',
  },
  {
    id: 'radio',
    label: 'Radio Comms',
    baseClass: 'top-3 right-3',
    sizeClass: 'w-32 h-11',
    description: 'Squad text radio toggle, quick tactical pings, and mute controls.',
  },
  {
    id: 'joystick',
    label: 'Move Stick (Touch)',
    baseClass: 'bottom-6 left-5',
    sizeClass: 'w-24 h-24 rounded-full',
    description: 'Virtual movement stick & auto-sprint ring on touch screens.',
  },
  {
    id: 'hotbar',
    label: 'Loadout & Health',
    baseClass: 'bottom-3 left-1/2 -translate-x-1/2',
    sizeClass: 'w-56 h-14',
    description: '4-slot weapon selector, ammunition counter, and vitals bar.',
  },
  {
    id: 'actionPad',
    label: 'Combat & Stance',
    baseClass: 'bottom-5 right-5',
    sizeClass: 'w-32 h-28',
    description: 'Jump, Slide, Crouch & Prone above Fire, plus ADS, reload & tacticals.',
  },
];

function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

export function loadHudLayout(): HudLayoutConfig {
  const base: HudLayoutConfig = {
    topBar: { ...DEFAULT_HUD_LAYOUT.topBar },
    minimap: { ...DEFAULT_HUD_LAYOUT.minimap },
    joystick: { ...DEFAULT_HUD_LAYOUT.joystick },
    actionPad: { ...DEFAULT_HUD_LAYOUT.actionPad },
    hotbar: { ...DEFAULT_HUD_LAYOUT.hotbar },
    radio: { ...DEFAULT_HUD_LAYOUT.radio },
  };
  try {
    if (typeof localStorage === 'undefined') return base;
    const raw = localStorage.getItem(HUD_LAYOUT_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<Record<HudClusterId, Partial<HudClusterLayout>>>;
    for (const id of Object.keys(base) as HudClusterId[]) {
      const entry = parsed?.[id];
      if (entry && typeof entry === 'object') {
        base[id] = {
          offsetX: Math.round(clampNum(Number(entry.offsetX ?? 0), -220, 220)),
          offsetY: Math.round(clampNum(Number(entry.offsetY ?? 0), -180, 180)),
          scale: Math.round(clampNum(Number(entry.scale ?? 1), 0.75, 1.3) * 100) / 100,
        };
      }
    }
  } catch {
    // Fallback cleanly to defaults
  }
  return base;
}

export function loadHudButtonSizes(): HudButtonSizes {
  const base: HudButtonSizes = { ...DEFAULT_HUD_BUTTON_SIZES };
  try {
    if (typeof localStorage === 'undefined') return base;
    const raw = localStorage.getItem(HUD_BUTTON_SIZES_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<Record<CustomActionButtonId, unknown>>;
    for (const id of Object.keys(base) as CustomActionButtonId[]) {
      const rawVal = parsed?.[id];
      if (rawVal !== undefined && rawVal !== null) {
        const num = Number(rawVal);
        if (Number.isFinite(num)) {
          base[id] = Math.round(clampNum(num, 0.7, 1.5) * 100) / 100;
        }
      }
    }
  } catch {
    // Fallback cleanly to defaults
  }
  return base;
}

export function saveHudLayout(layout: HudLayoutConfig, opacityPercent: number): void {
  localStorage.setItem(HUD_LAYOUT_STORAGE_KEY, JSON.stringify(layout));
  localStorage.setItem(HUD_OPACITY_STORAGE_KEY, String(Math.round(clampNum(opacityPercent, 35, 100))));
  localStorage.setItem('tpm_hud_scale', String(Math.round(layout.hotbar.scale * 100)));
}

export function saveHudButtonSizes(sizes: HudButtonSizes): void {
  const sanitized: HudButtonSizes = {
    jump: Math.round(clampNum(sizes.jump, 0.7, 1.5) * 100) / 100,
    slide: Math.round(clampNum(sizes.slide, 0.7, 1.5) * 100) / 100,
    crouch: Math.round(clampNum(sizes.crouch, 0.7, 1.5) * 100) / 100,
    prone: Math.round(clampNum(sizes.prone, 0.7, 1.5) * 100) / 100,
    fire: Math.round(clampNum(sizes.fire, 0.7, 1.5) * 100) / 100,
  };
  localStorage.setItem(HUD_BUTTON_SIZES_STORAGE_KEY, JSON.stringify(sanitized));
}

interface HudEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export const HudEditorModal: React.FC<HudEditorModalProps> = ({ isOpen, onClose, onSaved }) => {
  const [layout, setLayout] = useState<HudLayoutConfig>(() => loadHudLayout());
  const [initialJson, setInitialJson] = useState<string>('');
  const [buttonSizes, setButtonSizes] = useState<HudButtonSizes>(() => loadHudButtonSizes());
  const [initialButtonSizesJson, setInitialButtonSizesJson] = useState<string>('');
  const [hudOpacity, setHudOpacity] = useState<number>(() => {
    const parsed = parseInt(localStorage.getItem(HUD_OPACITY_STORAGE_KEY) || '100', 10);
    return Number.isNaN(parsed) ? 100 : clampNum(parsed, 35, 100);
  });
  const [initialOpacity, setInitialOpacity] = useState<number>(100);
  const [selected, setSelected] = useState<HudClusterId>('actionPad');
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    id: HudClusterId;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const loaded = loadHudLayout();
    const loadedSizes = loadHudButtonSizes();
    const parsedOp = parseInt(localStorage.getItem(HUD_OPACITY_STORAGE_KEY) || '100', 10);
    const op = Number.isNaN(parsedOp) ? 100 : clampNum(parsedOp, 35, 100);
    setLayout(loaded);
    setInitialJson(JSON.stringify(loaded));
    setButtonSizes(loadedSizes);
    setInitialButtonSizesJson(JSON.stringify(loadedSizes));
    setHudOpacity(op);
    setInitialOpacity(op);
    setConfirmDiscard(false);
  }, [isOpen]);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;
      const stageWidth = stageRef.current?.clientWidth || 720;
      const ratio = 1280 / Math.max(360, stageWidth);
      const dx = Math.round((e.clientX - drag.startClientX) * ratio);
      const dy = Math.round((e.clientY - drag.startClientY) * ratio);

      setLayout((prev) => ({
        ...prev,
        [drag.id]: {
          ...prev[drag.id],
          offsetX: Math.round(clampNum(drag.origX + dx, -220, 220)),
          offsetY: Math.round(clampNum(drag.origY + dy, -180, 180)),
        },
      }));
    };

    const onPointerUp = () => {
      dragStateRef.current = null;
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  if (!isOpen) return null;

  const isDirty =
    JSON.stringify(layout) !== initialJson ||
    JSON.stringify(buttonSizes) !== initialButtonSizesJson ||
    hudOpacity !== initialOpacity;
  const activeMeta = CLUSTER_META.find((c) => c.id === selected)!;
  const activeCfg = layout[selected];

  const handleRequestClose = () => {
    if (isDirty) {
      setConfirmDiscard(true);
    } else {
      onClose();
    }
  };

  const handleSave = () => {
    saveHudLayout(layout, hudOpacity);
    saveHudButtonSizes(buttonSizes);
    onSaved?.();
    onClose();
  };

  const handleResetAll = () => {
    setLayout({
      topBar: { ...DEFAULT_HUD_LAYOUT.topBar },
      minimap: { ...DEFAULT_HUD_LAYOUT.minimap },
      joystick: { ...DEFAULT_HUD_LAYOUT.joystick },
      actionPad: { ...DEFAULT_HUD_LAYOUT.actionPad },
      hotbar: { ...DEFAULT_HUD_LAYOUT.hotbar },
      radio: { ...DEFAULT_HUD_LAYOUT.radio },
    });
    setButtonSizes({ ...DEFAULT_HUD_BUTTON_SIZES });
    setHudOpacity(100);
  };

  const updateSelected = (patch: Partial<HudClusterLayout>) => {
    setLayout((prev) => ({
      ...prev,
      [selected]: { ...prev[selected], ...patch },
    }));
  };

  const updateButtonSize = (id: CustomActionButtonId, percent: number) => {
    setButtonSizes((prev) => ({
      ...prev,
      [id]: Math.round(clampNum(percent / 100, 0.7, 1.5) * 100) / 100,
    }));
  };

  return (
    <div className="fixed inset-0 z-[125] bg-black/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-5">
      <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl w-full max-w-5xl max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 sm:py-4 bg-neutral-950/90 border-b border-neutral-800 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-black uppercase tracking-wider text-white flex items-center gap-2">
              <Move className="w-5 h-5 text-amber-400" />
              HUD Layout &amp; Button Size Customizer
            </h2>
            <p className="text-[11px] text-neutral-400">
              Drag HUD clusters within safe bounds or customize Jump, Slide, Crouch, Prone &amp; Fire sizes.
            </p>
          </div>
          <button
            onClick={handleRequestClose}
            aria-label="Close HUD Editor"
            className="w-9 h-9 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Interactive Safe-Area Preview */}
          <div className="lg:col-span-7 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-neutral-400 font-bold">
              <span>Viewport Preview (Safe-Area Clamped)</span>
              <span>Selected: {activeMeta.label}</span>
            </div>

            <div
              ref={stageRef}
              className="relative w-full aspect-video rounded-xl border-2 border-neutral-700 bg-gradient-to-b from-slate-900 via-neutral-900 to-stone-950 overflow-hidden select-none touch-none shadow-inner"
            >
              {/* Safe-Area Guide Box */}
              <div className="absolute inset-3 border border-dashed border-neutral-700/60 rounded-lg pointer-events-none" />
              {/* Center Crosshair Reference */}
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-emerald-400/50 text-xs font-mono pointer-events-none">
                +
              </div>

              {CLUSTER_META.map((cluster) => {
                const cfg = layout[cluster.id];
                const isSelected = selected === cluster.id;
                const previewX = Math.round(cfg.offsetX * 0.55);
                const previewY = Math.round(cfg.offsetY * 0.55);

                return (
                  <button
                    key={cluster.id}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      setSelected(cluster.id);
                      dragStateRef.current = {
                        id: cluster.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: cfg.offsetX,
                        origY: cfg.offsetY,
                      };
                    }}
                    style={{
                      transform: `translate(${previewX}px, ${previewY}px) scale(${cfg.scale})`,
                      opacity: hudOpacity / 100,
                    }}
                    className={`absolute ${cluster.baseClass} ${cluster.sizeClass} px-2 py-1.5 rounded-lg border-2 flex flex-col items-center justify-center text-center transition-colors cursor-grab active:cursor-grabbing ${
                      isSelected
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200 ring-2 ring-amber-400/40 z-20'
                        : 'bg-black/65 border-neutral-600/80 text-neutral-200 hover:border-neutral-400 z-10'
                    }`}
                  >
                    {cluster.id === 'actionPad' ? (
                      <div className="flex flex-col items-center justify-center gap-1 pointer-events-none">
                        <div className="grid grid-cols-2 gap-0.5 items-center justify-items-center">
                          {(['jump', 'slide', 'crouch', 'prone'] as CustomActionButtonId[]).map((btnId) => {
                            const meta = BUTTON_SIZE_META.find((b) => b.id === btnId)!;
                            const s = buttonSizes[btnId];
                            return (
                              <span
                                key={btnId}
                                style={{
                                  width: `${Math.round(28 * s)}px`,
                                  height: `${Math.round(14 * s)}px`,
                                  fontSize: `${Math.round(6 * Math.min(1.2, Math.max(0.85, s)))}px`,
                                }}
                                className="rounded bg-neutral-900/90 border border-white/25 text-white font-mono font-bold flex items-center justify-center leading-none"
                              >
                                {meta.short}
                              </span>
                            );
                          })}
                        </div>
                        <span
                          style={{
                            width: `${Math.round(26 * buttonSizes.fire)}px`,
                            height: `${Math.round(26 * buttonSizes.fire)}px`,
                            fontSize: `${Math.round(7 * Math.min(1.2, Math.max(0.85, buttonSizes.fire)))}px`,
                          }}
                          className="rounded-full bg-red-600/90 border border-red-300/80 text-white font-mono font-black flex items-center justify-center leading-none"
                        >
                          FIRE
                        </span>
                      </div>
                    ) : (
                      <>
                        <span className="text-[10px] font-black uppercase tracking-wider leading-tight">
                          {cluster.label}
                        </span>
                        <span className="text-[9px] font-mono text-neutral-300/80 mt-0.5">
                          {Math.round(cfg.scale * 100)}%
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cluster & Button Size Fine Controls */}
          <div className="lg:col-span-5 bg-neutral-950/70 border border-neutral-800 rounded-xl p-3.5 sm:p-4 flex flex-col justify-between gap-3.5">
            <div className="space-y-3.5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-amber-400 mb-1.5 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5" /> Cluster Adjustment
                </div>
                <div className="grid grid-cols-2 gap-1.5 mb-2">
                  {CLUSTER_META.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelected(c.id)}
                      className={`px-2 py-1.5 rounded text-[10px] font-bold uppercase tracking-wider border text-left truncate cursor-pointer ${
                        selected === c.id
                          ? 'bg-amber-500/20 border-amber-500 text-amber-200'
                          : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-neutral-400 leading-snug">{activeMeta.description}</p>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-neutral-300 font-bold">Cluster Scale</span>
                  <span className="text-amber-400 font-mono">{Math.round(activeCfg.scale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={75}
                  max={130}
                  step={5}
                  value={Math.round(activeCfg.scale * 100)}
                  onChange={(e) => updateSelected({ scale: Number(e.target.value) / 100 })}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] uppercase text-neutral-400 font-bold block mb-1">
                    X Offset ({activeCfg.offsetX}px)
                  </label>
                  <input
                    type="range"
                    min={-220}
                    max={220}
                    step={4}
                    value={activeCfg.offsetX}
                    onChange={(e) => updateSelected({ offsetX: Number(e.target.value) })}
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase text-neutral-400 font-bold block mb-1">
                    Y Offset ({activeCfg.offsetY}px)
                  </label>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={4}
                    value={activeCfg.offsetY}
                    onChange={(e) => updateSelected({ offsetY: Number(e.target.value) })}
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>
              </div>

              {/* Per-Button Size Customization (Jump, Slide, Crouch, Prone, Fire) */}
              <div className="pt-2.5 border-t border-neutral-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                    Action Button Sizes
                  </span>
                  <button
                    type="button"
                    onClick={() => setButtonSizes({ ...DEFAULT_HUD_BUTTON_SIZES })}
                    className="text-[10px] font-mono text-neutral-400 hover:text-white underline cursor-pointer"
                  >
                    Reset 100%
                  </button>
                </div>

                <div className="space-y-1.5">
                  {BUTTON_SIZE_META.map((btn) => {
                    const pct = Math.round(buttonSizes[btn.id] * 100);
                    return (
                      <div key={btn.id} className="flex items-center gap-2">
                        <span className="w-14 text-[11px] font-mono font-bold text-neutral-200 uppercase shrink-0">
                          {btn.label}
                        </span>
                        <input
                          type="range"
                          aria-label={`${btn.label} button size`}
                          min={70}
                          max={150}
                          step={5}
                          value={pct}
                          onChange={(e) => updateButtonSize(btn.id, Number(e.target.value))}
                          className="flex-1 accent-amber-500 cursor-pointer h-5"
                        />
                        <span className="w-10 text-right text-[11px] font-mono text-amber-400 tabular-nums shrink-0">
                          {pct}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-neutral-800">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-neutral-300 font-bold">Global HUD Opacity</span>
                  <span className="text-emerald-400 font-mono">{hudOpacity}%</span>
                </div>
                <input
                  type="range"
                  min={35}
                  max={100}
                  step={5}
                  value={hudOpacity}
                  onChange={(e) => setHudOpacity(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetAll}
              className="w-full py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset All to Default
            </button>
          </div>
        </div>

        {/* Unsaved Confirmation Banner or Footer */}
        {confirmDiscard ? (
          <div className="px-5 py-3.5 bg-red-950/60 border-t border-red-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 text-xs text-red-200 font-semibold">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              Discard unsaved HUD layout changes?
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="px-3 py-1.5 rounded bg-neutral-800 hover:bg-neutral-700 text-xs font-bold text-white cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded bg-red-600 hover:bg-red-500 text-xs font-bold text-white cursor-pointer"
              >
                Discard Changes
              </button>
            </div>
          </div>
        ) : (
          <div className="px-5 py-3.5 bg-neutral-950/90 border-t border-neutral-800 flex items-center justify-between gap-3 shrink-0">
            <span className="text-[11px] text-neutral-400">
              {isDirty ? 'Unsaved layout adjustments' : 'Layout synced with match HUD'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRequestClose}
                className="px-4 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-bold uppercase tracking-wider text-neutral-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-black uppercase tracking-wider text-black flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Save & Apply
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
