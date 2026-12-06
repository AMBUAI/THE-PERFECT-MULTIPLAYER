import React, { useState } from 'react';
import {
  X,
  Sliders,
  Volume2,
  Monitor,
  Crosshair,
  Eye,
  Keyboard,
  RotateCcw,
  Move,
  Copy,
  Check,
  MicOff,
  BookOpen,
  User,
  Users,
  Shirt,
} from 'lucide-react';
import { soundEngine } from '../audio/SoundSystem.ts';
import {
  HUD_BUTTON_SIZES_STORAGE_KEY,
  HUD_LAYOUT_STORAGE_KEY,
  HUD_OPACITY_STORAGE_KEY,
} from './HudEditorModal.tsx';

interface SettingsModalProps {
  onClose: () => void;
  onSettingsChanged?: () => void;
  onOpenHudEditor?: () => void;
  onOpenHelp?: () => void;
  onOpenProfile?: () => void;
  onOpenOutfit?: () => void;
  onOpenFriends?: () => void;
  playerPublicCode?: string;
}

type SettingsTab = 'graphics' | 'audio' | 'gameplay' | 'hud' | 'controls' | 'manual';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  onClose,
  onSettingsChanged,
  onOpenHudEditor,
  onOpenHelp,
  onOpenProfile,
  onOpenOutfit,
  onOpenFriends,
  playerPublicCode,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('graphics');

  const [graphicsPreset, setGraphicsPreset] = useState<'auto' | 'low' | 'medium' | 'high' | 'ultra'>(() => {
    return (localStorage.getItem('tpm_graphics_preset') as any) || 'auto';
  });
  const [targetFps, setTargetFps] = useState<number>(() => {
    return parseInt(localStorage.getItem('tpm_target_fps') || '60', 10);
  });

  const [masterVol, setMasterVol] = useState<number>(() => {
    return parseInt(localStorage.getItem('tpm_master_vol') || '80', 10);
  });
  const [sfxVol, setSfxVol] = useState<number>(() => {
    return parseInt(localStorage.getItem('tpm_sfx_vol') || '90', 10);
  });
  const [musicVol, setMusicVol] = useState<number>(() => {
    return parseInt(localStorage.getItem('tpm_music_vol') || '35', 10);
  });
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    return localStorage.getItem('tpm_muted') === 'true';
  });

  const [camSens, setCamSens] = useState<number>(() => {
    return parseInt(localStorage.getItem('tpm_cam_sens') || '100', 10);
  });
  const [adsSens, setAdsSens] = useState<number>(() => {
    return parseInt(localStorage.getItem('tpm_ads_sens') || '80', 10);
  });
  const [sniperSens, setSniperSens] = useState<number>(() => {
    return parseInt(localStorage.getItem('tpm_sniper_sens') || '65', 10);
  });
  const [invertY, setInvertY] = useState<boolean>(() => {
    return localStorage.getItem('tpm_invert_y') === 'true';
  });
  const [aimAssist, setAimAssist] = useState<boolean>(() => {
    return localStorage.getItem('tpm_aim_assist') !== 'false';
  });
  const [reducedShake, setReducedShake] = useState<boolean>(() => {
    return localStorage.getItem('tpm_reduced_shake') === 'true';
  });

  const [rotateMinimap, setRotateMinimap] = useState<boolean>(() => {
    return localStorage.getItem('tpm_minimap_rotate') === 'true';
  });
  const [subtitles, setSubtitles] = useState<boolean>(() => {
    return localStorage.getItem('tpm_subtitles') !== 'false';
  });
  const [hudScale, setHudScale] = useState<'85' | '100' | '115'>(() => {
    return (localStorage.getItem('tpm_hud_scale') as any) || '100';
  });
  const [colorblind, setColorblind] = useState<'none' | 'deuteranopia' | 'protanopia' | 'tritanopia'>(() => {
    return (localStorage.getItem('tpm_colorblind') as any) || 'none';
  });
  const [leftHandFire, setLeftHandFire] = useState<boolean>(() => {
    return localStorage.getItem('tpm_hud_left_fire') === 'true';
  });
  const [hudOpacity, setHudOpacity] = useState<number>(() => {
    const v = parseInt(localStorage.getItem(HUD_OPACITY_STORAGE_KEY) || '100', 10);
    return Number.isNaN(v) ? 100 : Math.max(35, Math.min(100, v));
  });
  const [highContrast, setHighContrast] = useState<boolean>(() => {
    return localStorage.getItem('tpm_high_contrast') === 'true';
  });
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    return localStorage.getItem('tpm_reduced_motion') === 'true';
  });
  const [diagCopied, setDiagCopied] = useState(false);

  const notifyChange = () => {
    onSettingsChanged?.();
  };

  const handleResetDefaults = () => {
    soundEngine.playUIClick();
    setGraphicsPreset('auto');
    setTargetFps(60);
    setMasterVol(80);
    setSfxVol(90);
    setMusicVol(35);
    setIsMuted(false);
    setCamSens(100);
    setAdsSens(80);
    setSniperSens(65);
    setInvertY(false);
    setAimAssist(true);
    setReducedShake(false);
    setRotateMinimap(false);
    setSubtitles(true);
    setHudScale('100');
    setColorblind('none');
    setLeftHandFire(false);
    setHudOpacity(100);
    setHighContrast(false);
    setReducedMotion(false);

    localStorage.setItem('tpm_graphics_preset', 'auto');
    localStorage.setItem('tpm_target_fps', '60');
    localStorage.setItem('tpm_master_vol', '80');
    localStorage.setItem('tpm_sfx_vol', '90');
    localStorage.setItem('tpm_music_vol', '35');
    localStorage.setItem('tpm_muted', 'false');
    localStorage.setItem('tpm_cam_sens', '100');
    localStorage.setItem('tpm_ads_sens', '80');
    localStorage.setItem('tpm_sniper_sens', '65');
    localStorage.setItem('tpm_invert_y', 'false');
    localStorage.setItem('tpm_aim_assist', 'true');
    localStorage.setItem('tpm_reduced_shake', 'false');
    localStorage.setItem('tpm_minimap_rotate', 'false');
    localStorage.setItem('tpm_subtitles', 'true');
    localStorage.setItem('tpm_hud_scale', '100');
    localStorage.setItem('tpm_colorblind', 'none');
    localStorage.setItem('tpm_hud_left_fire', 'false');
    localStorage.setItem(HUD_OPACITY_STORAGE_KEY, '100');
    localStorage.setItem('tpm_high_contrast', 'false');
    localStorage.setItem('tpm_reduced_motion', 'false');
    localStorage.removeItem(HUD_LAYOUT_STORAGE_KEY);
    localStorage.removeItem(HUD_BUTTON_SIZES_STORAGE_KEY);

    soundEngine.setMasterVolume(0.8);
    soundEngine.setSfxVolume(0.9);
    soundEngine.setMusicVolume(0.35);
    soundEngine.setMuted(false);
    notifyChange();
  };

  const handleCopyDiagnostics = () => {
    const payload = [
      `Operator ID: ${playerPublicCode || 'Local'}`,
      `Graphics: ${graphicsPreset} @ ${targetFps} FPS`,
      `HUD: scale=${hudScale}%, opacity=${hudOpacity}%, contrast=${highContrast}, reducedMotion=${reducedMotion}, colorblind=${colorblind}`,
      `Audio: muted=${isMuted}, master=${masterVol}%, sfx=${sfxVol}%, music=${musicVol}%`,
      `Viewport: ${window.innerWidth}x${window.innerHeight} (DPR ${window.devicePixelRatio || 1})`,
    ].join('\n');
    navigator.clipboard?.writeText(payload).catch(() => {});
    setDiagCopied(true);
    setTimeout(() => setDiagCopied(false), 1800);
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: 'graphics', label: 'Graphics & FPS', icon: <Monitor className="w-3.5 h-3.5" /> },
    { id: 'audio', label: 'Audio', icon: <Volume2 className="w-3.5 h-3.5" /> },
    { id: 'gameplay', label: 'Gameplay & Aim', icon: <Crosshair className="w-3.5 h-3.5" /> },
    { id: 'hud', label: 'HUD & Access', icon: <Eye className="w-3.5 h-3.5" /> },
    { id: 'controls', label: 'Controls', icon: <Keyboard className="w-3.5 h-3.5" /> },
    { id: 'manual', label: 'Field Manual', icon: <BookOpen className="w-3.5 h-3.5" /> },
  ];

  const showDashboardLinks = !!(onOpenProfile || onOpenOutfit || onOpenFriends);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-5 animate-fade-in font-sans"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0px))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right, 0px))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left, 0px))',
      }}
    >
      <div className="bg-neutral-950/95 border border-white/10 rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[96dvh] flex flex-col overflow-hidden shadow-2xl text-white">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-2.5 sm:py-3.5 border-b border-neutral-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black tracking-wider uppercase truncate">Operational Settings</h2>
              <p className="text-[11px] sm:text-xs font-mono text-neutral-400 truncate">
                Performance, Audio, Accessibility &amp; Field Manual
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUIClick();
              onClose();
            }}
            aria-label="Close Settings"
            className="min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white transition flex items-center justify-center touch-manipulation shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Inner Content */}
        <div className="flex-1 overflow-y-auto touch-pan-y px-4 sm:px-6 py-3 sm:py-4 flex flex-col gap-3">
          {/* Dashboard Hub Shortcuts (Profile, Outfit for the Battle, Friend List) */}
          {showDashboardLinks && (
            <div className="grid grid-cols-3 gap-2">
              {onOpenProfile && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onOpenProfile();
                  }}
                  className="min-h-[46px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 hover:border-amber-400/50 text-xs sm:text-sm font-bold text-white transition active:scale-95 touch-manipulation"
                >
                  <User className="w-4 h-4 text-amber-400" />
                  <span>Profile</span>
                </button>
              )}
              {onOpenOutfit && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onOpenOutfit();
                  }}
                  className="min-h-[46px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 hover:border-amber-400/50 text-xs sm:text-sm font-bold text-amber-300 transition active:scale-95 touch-manipulation"
                >
                  <Shirt className="w-4 h-4 text-amber-400" />
                  <span>Outfit for the Battle</span>
                </button>
              )}
              {onOpenFriends && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onOpenFriends();
                  }}
                  className="min-h-[46px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 hover:border-sky-400/50 text-xs sm:text-sm font-bold text-sky-300 transition active:scale-95 touch-manipulation"
                >
                  <Users className="w-4 h-4 text-sky-400" />
                  <span>Friend List</span>
                </button>
              )}
            </div>
          )}

          {/* Tab Navigation (Compact 3-col / 6-col Grid on Landscape Phones) */}
          <div className="grid grid-cols-3 md:grid-cols-6 gap-1.5 bg-neutral-900/90 p-1.5 rounded-2xl border border-white/5 shrink-0">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundEngine.playUIClick();
                  setActiveTab(tab.id);
                }}
                className={`min-h-[40px] py-1.5 px-2.5 rounded-xl text-[11px] sm:text-xs font-mono font-bold uppercase flex items-center justify-center gap-1.5 transition whitespace-nowrap touch-manipulation ${
                  activeTab === tab.id
                    ? 'bg-amber-500 text-black shadow'
                    : 'text-neutral-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Tab Panel Content */}
          <div className="flex-1 flex flex-col justify-between gap-5">
            {activeTab === 'graphics' && (
              <div className="flex flex-col gap-5">
                <div>
                  <label className="text-xs font-mono text-neutral-400 uppercase mb-2.5 block">
                    RENDER QUALITY PRESET
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                    {(['auto', 'low', 'medium', 'high', 'ultra'] as const).map((preset) => (
                      <button
                        type="button"
                        key={preset}
                        onClick={() => {
                          soundEngine.playUIClick();
                          setGraphicsPreset(preset);
                          localStorage.setItem('tpm_graphics_preset', preset);
                          notifyChange();
                        }}
                        className={`min-h-[46px] py-2.5 px-2 rounded-xl text-xs font-mono font-bold uppercase border transition touch-manipulation ${
                          graphicsPreset === preset
                            ? 'bg-amber-500 text-black border-amber-400 shadow'
                            : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-600'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-mono text-neutral-400 uppercase mb-2.5 block">
                    FRAME RATE CAP (FPS)
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                    {[30, 45, 60, 90, 120].map((fps) => (
                      <button
                        type="button"
                        key={fps}
                        onClick={() => {
                          soundEngine.playUIClick();
                          setTargetFps(fps);
                          localStorage.setItem('tpm_target_fps', fps.toString());
                          notifyChange();
                        }}
                        className={`min-h-[46px] py-2.5 px-2 rounded-xl text-xs font-mono font-bold uppercase border transition touch-manipulation whitespace-nowrap ${
                          targetFps === fps
                            ? 'bg-amber-500 text-black border-amber-400 shadow'
                            : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-600'
                        }`}
                      >
                        {fps} FPS
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'audio' && (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-mono text-neutral-400 uppercase">AUDIO CHANNELS & SPATIAL MIX</span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !isMuted;
                      setIsMuted(next);
                      localStorage.setItem('tpm_muted', String(next));
                      soundEngine.setMuted(next);
                    }}
                    className={`min-h-[44px] text-xs font-mono font-bold px-4 py-2 rounded-xl border touch-manipulation whitespace-nowrap ${
                      isMuted ? 'bg-red-500/20 text-red-400 border-red-500/40' : 'bg-neutral-900 text-neutral-200 border-neutral-700'
                    }`}
                  >
                    {isMuted ? 'UNMUTE ALL' : 'MUTE ALL'}
                  </button>
                </div>

                <div className="p-3.5 rounded-2xl bg-neutral-900/60 border border-neutral-800">
                  <div className="flex justify-between text-xs font-mono text-neutral-300 uppercase mb-2">
                    <span>MASTER VOLUME</span>
                    <span className="text-white font-bold tabular-nums">{masterVol}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={masterVol}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10);
                      setMasterVol(v);
                      localStorage.setItem('tpm_master_vol', v.toString());
                      soundEngine.setMasterVolume(v / 100);
                    }}
                    className="w-full h-7 accent-amber-500 cursor-pointer"
                  />
                </div>

                <div className="p-3.5 rounded-2xl bg-neutral-900/60 border border-neutral-800">
                  <div className="flex justify-between text-xs font-mono text-neutral-300 uppercase mb-2">
                    <span>SFX & SPATIAL GUNFIRE</span>
                    <span className="text-white font-bold tabular-nums">{sfxVol}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={sfxVol}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10);
                      setSfxVol(v);
                      localStorage.setItem('tpm_sfx_vol', v.toString());
                      soundEngine.setSfxVolume(v / 100);
                    }}
                    className="w-full h-7 accent-amber-500 cursor-pointer"
                  />
                </div>

                <div className="p-3.5 rounded-2xl bg-neutral-900/60 border border-neutral-800">
                  <div className="flex justify-between text-xs font-mono text-neutral-300 uppercase mb-2">
                    <span>AMBIENCE & MUSIC VOLUME</span>
                    <span className="text-white font-bold tabular-nums">{musicVol}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={musicVol}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10);
                      setMusicVol(v);
                      localStorage.setItem('tpm_music_vol', v.toString());
                      soundEngine.setMusicVolume(v / 100);
                    }}
                    className="w-full h-7 accent-amber-500 cursor-pointer"
                  />
                </div>

                {/* Honest Voice Chat Status */}
                <div className="mt-1 p-3.5 rounded-2xl bg-neutral-900/90 border border-neutral-800 flex items-start gap-2.5">
                  <MicOff className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs font-mono leading-snug">
                    <div className="text-white font-bold uppercase">Voice Chat Status: Text Radio Active</div>
                    <div className="text-neutral-400 mt-1">
                      Live microphone voice chat is not enabled — Tactical Radio Chat &amp; 1-Tap Quick Messages are active with zero mic permissions required.
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'gameplay' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="flex flex-col gap-3.5">
                  <div className="p-3.5 rounded-2xl bg-neutral-900/60 border border-neutral-800">
                    <div className="flex justify-between text-xs font-mono text-neutral-300 uppercase mb-2">
                      <span>FREE-LOOK SENSITIVITY</span>
                      <span className="text-white font-bold tabular-nums">{camSens}%</span>
                    </div>
                    <input
                      type="range"
                      min="20"
                      max="200"
                      value={camSens}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        setCamSens(v);
                        localStorage.setItem('tpm_cam_sens', v.toString());
                      }}
                      className="w-full h-7 accent-amber-500 cursor-pointer"
                    />
                  </div>

                  <div className="p-3.5 rounded-2xl bg-neutral-900/60 border border-neutral-800">
                    <div className="flex justify-between text-xs font-mono text-neutral-300 uppercase mb-2">
                      <span>ADS SCOPE SENSITIVITY</span>
                      <span className="text-white font-bold tabular-nums">{adsSens}%</span>
                    </div>
                    <input
                      type="range"
                      min="20"
                      max="200"
                      value={adsSens}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        setAdsSens(v);
                        localStorage.setItem('tpm_ads_sens', v.toString());
                      }}
                      className="w-full h-7 accent-amber-500 cursor-pointer"
                    />
                  </div>

                  <div className="p-3.5 rounded-2xl bg-neutral-900/60 border border-neutral-800">
                    <div className="flex justify-between text-xs font-mono text-neutral-300 uppercase mb-2">
                      <span>8X SNIPER OPTIC SENS</span>
                      <span className="text-white font-bold tabular-nums">{sniperSens}%</span>
                    </div>
                    <input
                      type="range"
                      min="20"
                      max="160"
                      value={sniperSens}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        setSniperSens(v);
                        localStorage.setItem('tpm_sniper_sens', v.toString());
                        notifyChange();
                      }}
                      className="w-full h-7 accent-amber-500 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  {[
                    {
                      label: 'Invert Y-Axis Pitch',
                      checked: invertY,
                      onChange: (v: boolean) => {
                        setInvertY(v);
                        localStorage.setItem('tpm_invert_y', String(v));
                        notifyChange();
                      },
                    },
                    {
                      label: 'Mobile Touch Aim Assist',
                      checked: aimAssist,
                      onChange: (v: boolean) => {
                        setAimAssist(v);
                        localStorage.setItem('tpm_aim_assist', String(v));
                        notifyChange();
                      },
                    },
                    {
                      label: 'Reduced Explosion Shake',
                      checked: reducedShake,
                      onChange: (v: boolean) => {
                        setReducedShake(v);
                        localStorage.setItem('tpm_reduced_shake', String(v));
                        notifyChange();
                      },
                    },
                  ].map((item) => (
                    <label
                      key={item.label}
                      className="min-h-[52px] flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 cursor-pointer touch-manipulation"
                    >
                      <span className="text-xs sm:text-sm font-mono text-neutral-200">{item.label}</span>
                      <input
                        type="checkbox"
                        checked={item.checked}
                        onChange={(e) => {
                          soundEngine.playUIClick();
                          item.onChange(e.target.checked);
                        }}
                        className="w-5 h-5 accent-amber-500 shrink-0"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'hud' && (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="flex flex-col gap-3.5">
                    <div>
                      <label className="text-xs font-mono text-neutral-400 uppercase mb-2 block">
                        HUD INTERFACE SCALE
                      </label>
                      <div className="grid grid-cols-3 gap-2.5">
                        {(['85', '100', '115'] as const).map((sc) => (
                          <button
                            key={sc}
                            type="button"
                            onClick={() => {
                              soundEngine.playUIClick();
                              setHudScale(sc);
                              localStorage.setItem('tpm_hud_scale', sc);
                              notifyChange();
                            }}
                            className={`min-h-[46px] py-2 rounded-xl text-xs font-mono font-bold border transition touch-manipulation ${
                              hudScale === sc
                                ? 'bg-amber-500 text-black border-amber-400'
                                : 'bg-neutral-900 border-neutral-800 text-neutral-300'
                            }`}
                          >
                            {sc}%
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-neutral-900/60 border border-neutral-800">
                      <div className="flex justify-between text-xs font-mono text-neutral-300 uppercase mb-2">
                        <span>HUD OPACITY</span>
                        <span className="text-white font-bold tabular-nums">{hudOpacity}%</span>
                      </div>
                      <input
                        type="range"
                        min="35"
                        max="100"
                        step="5"
                        value={hudOpacity}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          setHudOpacity(val);
                          localStorage.setItem(HUD_OPACITY_STORAGE_KEY, String(val));
                          notifyChange();
                        }}
                        className="w-full h-7 accent-amber-500 cursor-pointer"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-mono text-neutral-400 uppercase mb-2 block">
                        COLORBLIND PRESET
                      </label>
                      <select
                        value={colorblind}
                        onChange={(e) => {
                          const val = e.target.value as any;
                          setColorblind(val);
                          localStorage.setItem('tpm_colorblind', val);
                          notifyChange();
                        }}
                        className="w-full min-h-[46px] bg-neutral-900 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-amber-400"
                      >
                        <option value="none">Standard (Off)</option>
                        <option value="deuteranopia">Deuteranopia (Red-Green Safe)</option>
                        <option value="protanopia">Protanopia (High-Contrast Gold/Blue)</option>
                        <option value="tritanopia">Tritanopia (Cyan/Magenta Safe)</option>
                      </select>
                    </div>

                    {onOpenHudEditor && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUIClick();
                          onOpenHudEditor();
                        }}
                        className="w-full min-h-[48px] py-2.5 px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-300 font-mono font-bold text-xs uppercase flex items-center justify-center gap-2 transition active:scale-95 touch-manipulation"
                      >
                        <Move className="w-4 h-4" />
                        <span>Customize HUD &amp; Button Sizes</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col gap-2.5">
                    {[
                      {
                        label: 'Rotating Heading-Up Minimap',
                        checked: rotateMinimap,
                        onChange: (v: boolean) => {
                          setRotateMinimap(v);
                          localStorage.setItem('tpm_minimap_rotate', String(v));
                          notifyChange();
                        },
                      },
                      {
                        label: 'Combat Event Subtitles',
                        checked: subtitles,
                        onChange: (v: boolean) => {
                          setSubtitles(v);
                          localStorage.setItem('tpm_subtitles', String(v));
                          notifyChange();
                        },
                      },
                      {
                        label: 'Swap Fire Button to Left Side',
                        checked: leftHandFire,
                        onChange: (v: boolean) => {
                          setLeftHandFire(v);
                          localStorage.setItem('tpm_hud_left_fire', String(v));
                          notifyChange();
                        },
                      },
                      {
                        label: 'High Contrast UI Borders',
                        checked: highContrast,
                        onChange: (v: boolean) => {
                          setHighContrast(v);
                          localStorage.setItem('tpm_high_contrast', String(v));
                          notifyChange();
                        },
                      },
                      {
                        label: 'Reduced Motion (Calmer FX)',
                        checked: reducedMotion,
                        onChange: (v: boolean) => {
                          setReducedMotion(v);
                          localStorage.setItem('tpm_reduced_motion', String(v));
                          notifyChange();
                        },
                      },
                    ].map((item) => (
                      <label
                        key={item.label}
                        className="min-h-[48px] flex items-center justify-between gap-3 p-3 rounded-2xl bg-neutral-900 border border-neutral-800 cursor-pointer touch-manipulation"
                      >
                        <span className="text-xs sm:text-sm font-mono text-neutral-200">{item.label}</span>
                        <input
                          type="checkbox"
                          checked={item.checked}
                          onChange={(e) => {
                            soundEngine.playUIClick();
                            item.onChange(e.target.checked);
                          }}
                          className="w-5 h-5 accent-amber-500 shrink-0"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Network & Privacy Diagnostics Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-neutral-900/90 border border-neutral-800 text-xs font-mono">
                  <div className="text-neutral-400">
                    Operator ID: <span className="text-amber-300 font-bold">{playerPublicCode || 'Offline'}</span>
                    <span className="mx-2 text-neutral-600">·</span>
                    <span>Authoritative WebSocket Room Sync</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyDiagnostics}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 flex items-center gap-2 text-xs font-bold uppercase cursor-pointer touch-manipulation whitespace-nowrap"
                  >
                    {diagCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{diagCopied ? 'Copied' : 'Copy Diagnostics'}</span>
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'controls' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs font-mono">
                {[
                  ['WASD / Stick', 'Move / Ladder Climb'],
                  ['Shift / Hold W', 'Tactical Sprint'],
                  ['C (Sprint) / C', 'Power Slide / Crouch'],
                  ['Z', 'Go Prone'],
                  ['Space', 'Jump / Low-Wall Mantle'],
                  ['LMB / RMB', 'Fire / ADS Scope'],
                  ['1 – 4', 'Primary / Sec / Pistol / Melee'],
                  ['R / F', 'Reload / Quick Melee'],
                  ['Q / G', 'Cycle / Throw Frag·Smoke·Flash·Molotov'],
                  ['H / X', 'Use Medkit / Consume Ration'],
                  ['E', 'Interact / Toggle Hinged Door / Vault'],
                  ['Y / V / B', 'Inspect Weapon / FPP-TPP / Backpack'],
                ].map(([key, action]) => (
                  <div key={key} className="p-3 rounded-xl bg-neutral-900 border border-neutral-800 flex flex-col gap-1">
                    <span className="text-amber-400 font-bold text-xs">{key}</span>
                    <span className="text-neutral-300 text-[11px]">{action}</span>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'manual' && (
              <div className="flex flex-col gap-4 text-xs font-mono">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-1.5">
                    <div className="text-amber-400 font-bold uppercase">Combat &amp; Instant Respawn</div>
                    <p className="text-xs text-neutral-300 leading-relaxed">
                      Eliminations trigger instant 0ms respawn at an occluded random spawn across the arena with a randomized 4-slot weapon loadout. Matches automatically end and tally final rankings when the timer reaches 00:00.
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-1.5">
                    <div className="text-amber-400 font-bold uppercase">Bunker Vault-07 &amp; Supply Caches</div>
                    <p className="text-xs text-neutral-300 leading-relaxed">
                      Search Recon Supply Boxes to collect the B-3 Keycard or 4-digit Cipher Paper, then interact [E] at the fortified Vault door for high-tier weapons, attachments, medkits, and throwables.
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-1.5">
                    <div className="text-sky-400 font-bold uppercase">Identity, Friends &amp; Recovery</div>
                    <p className="text-xs text-neutral-300 leading-relaxed">
                      Open Profile to copy your 15-digit code, reveal/restore your Recovery Key, customize your uniform in Outfit for the Battle, and add squadmates in your Friend List.
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-1.5">
                    <div className="text-emerald-400 font-bold uppercase">HUD, Scopes &amp; Backpack</div>
                    <p className="text-xs text-neutral-300 leading-relaxed">
                      Hold Right-Click / ADS to aim, press [V] for First/Third-Person camera, and press [B] or [I] to open Backpack and toggle attachments mid-match.
                    </p>
                  </div>
                </div>

                {onOpenHelp && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUIClick();
                      onOpenHelp();
                    }}
                    className="w-full min-h-[50px] py-3 px-4 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/50 text-sky-300 font-bold text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition active:scale-[0.98] touch-manipulation"
                  >
                    <BookOpen className="w-4 h-4 text-sky-400" />
                    <span>Open Full Operator Field Manual</span>
                  </button>
                )}
              </div>
            )}

          </div>
        </div>

        {/* Fixed Footer Action Bar */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-2.5 sm:py-3 border-t border-neutral-800 bg-neutral-950 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="min-h-[40px] sm:min-h-[44px] py-2 px-3.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-white text-xs font-mono font-bold flex items-center gap-2 transition active:scale-95 touch-manipulation"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUIClick();
              onClose();
            }}
            className="min-h-[40px] sm:min-h-[44px] py-2 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs sm:text-sm uppercase tracking-wider transition shadow active:scale-95 touch-manipulation"
          >
            Save &amp; Apply
          </button>
        </div>
      </div>
    </div>
  );
};

