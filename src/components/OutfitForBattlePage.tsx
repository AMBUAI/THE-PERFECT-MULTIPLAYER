import React from 'react';
import { ArrowLeft, Check, Shield, Crosshair, Sparkles } from 'lucide-react';
import { CamoPattern, PlayerProfile } from '../../shared/types.ts';
import { soundEngine } from '../audio/SoundSystem.ts';
import { OperatorPreview } from './OperatorPreview.tsx';

interface OutfitForBattlePageProps {
  profile: PlayerProfile;
  onSelectOutfit: (outfit: CamoPattern) => void;
  onBack: () => void;
  backLabel?: string;
}

const CAMO_OUTFITS: Array<{
  id: CamoPattern;
  name: string;
  swatch: string;
  accent: string;
  terrain: string;
  desc: string;
}> = [
  {
    id: 'woodland',
    name: 'Woodland Standard',
    swatch: '#3d4f3b',
    accent: '#637a58',
    terrain: 'Forest & Compound',
    desc: 'Olive-drab and timber disruptive pattern for dense foliage and perimeter concealment.',
  },
  {
    id: 'desert',
    name: 'Desert Tan Khaki',
    swatch: '#c2a677',
    accent: '#9c7e4e',
    terrain: 'Arid Outpost & Dunes',
    desc: 'Sun-bleached sandstone weave built for open desert sightlines and dusty alleys.',
  },
  {
    id: 'arctic',
    name: 'Arctic Snowdrifts',
    swatch: '#dee5eb',
    accent: '#9bb1c4',
    terrain: 'Snow Base & Alpine',
    desc: 'High-albedo winter frost shell that breaks operator silhouette against snow ridges.',
  },
  {
    id: 'urban',
    name: 'Urban Slate Gray',
    swatch: '#4f5459',
    accent: '#7c848d',
    terrain: 'Warehouse & Bunker',
    desc: 'Concrete-toned tactical rig tailored for industrial corridors and bunker vaults.',
  },
  {
    id: 'black_ops',
    name: 'Black Ops Night',
    swatch: '#1c1e21',
    accent: '#3b4048',
    terrain: 'Close-Quarters Stealth',
    desc: 'Matte carbon assault kit designed for interior breaches and shadow flanking.',
  },
];

export const OutfitForBattlePage: React.FC<OutfitForBattlePageProps> = ({
  profile,
  onSelectOutfit,
  onBack,
  backLabel = 'Back to Dashboard',
}) => {
  const activeOutfit = CAMO_OUTFITS.find((c) => c.id === profile.outfit) || CAMO_OUTFITS[0];

  return (
    <div
      className="fixed inset-0 w-[100dvw] h-[100dvh] flex flex-col bg-neutral-950 text-white overflow-hidden select-none font-sans"
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
      }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(245,158,11,0.08),rgba(255,255,255,0))] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:32px_32px] opacity-[0.03] pointer-events-none" />

      {/* TOP BAR */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-4 sm:px-7 py-2.5 sm:py-3.5 border-b border-white/10 bg-neutral-950/90 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUIClick();
              onBack();
            }}
            className="min-h-[44px] flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 hover:border-amber-400/50 text-xs sm:text-sm font-bold text-white transition active:scale-95 touch-manipulation whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{backLabel}</span>
          </button>

          <div className="min-w-0">
            <h1 className="text-base sm:text-xl font-black tracking-wide uppercase truncate">
              Outfit for the Battle
            </h1>
            <p className="hidden md:block text-xs font-mono text-neutral-400 truncate">
              3D Operator Turntable · Drag Model to Rotate 360°
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 text-xs font-mono">
          <div className="hidden sm:flex items-center gap-2 text-neutral-300">
            <span
              className="w-3.5 h-3.5 rounded-sm border border-white/30 shrink-0"
              style={{ backgroundColor: activeOutfit.swatch }}
            />
            <span className="text-amber-300 font-bold">{activeOutfit.name}</span>
          </div>

          <div className="hidden md:flex items-center gap-1.5 text-neutral-300">
            <Shield className="w-4 h-4 text-amber-400" />
            <span>{profile.nickname}</span>
          </div>
        </div>
      </header>

      {/* SCROLLABLE CONTENT */}
      <main className="relative z-10 flex-1 overflow-y-auto touch-pan-y px-4 sm:px-7 lg:px-10 py-5 sm:py-7">
        <div className="max-w-6xl mx-auto w-full grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Left: 3D Operator Showcase */}
          <div className="md:col-span-6 lg:col-span-7 rounded-3xl bg-gradient-to-b from-neutral-900/85 to-neutral-950 border border-white/10 p-4 sm:p-6 shadow-2xl flex flex-col gap-3.5">
            <div className="flex items-center justify-between text-xs font-mono border-b border-white/10 pb-2.5">
              <span className="text-amber-400 font-bold uppercase tracking-wider flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                <span>3D Operator Preview</span>
              </span>
              <span className="text-neutral-400">Drag Left / Right</span>
            </div>

            <OperatorPreview camo={profile.outfit} className="h-[240px] sm:h-[300px] lg:h-[370px]" />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-xs font-mono text-neutral-400">
              <span className="flex items-center gap-1.5 text-neutral-200">
                <Crosshair className="w-3.5 h-3.5 text-amber-400" />
                <span>{activeOutfit.terrain}</span>
              </span>
              <span>M4A1 5.56 · G17 9mm</span>
            </div>
          </div>

          {/* Right: Camouflage Uniform Options */}
          <div className="md:col-span-6 lg:col-span-5 rounded-3xl bg-neutral-900/85 border border-white/10 p-4 sm:p-6 shadow-2xl flex flex-col gap-4">
            <div className="border-b border-white/10 pb-3">
              <span className="text-xs font-mono font-bold uppercase tracking-widest text-amber-400 block">
                Combat Uniform Selection
              </span>
              <span className="text-xs text-neutral-400 mt-0.5 block">
                Tap an outfit to equip it for all matches
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              {CAMO_OUTFITS.map((outfit) => {
                const isSelected = profile.outfit === outfit.id;
                return (
                  <button
                    type="button"
                    key={outfit.id}
                    onClick={() => {
                      soundEngine.playUIClick();
                      onSelectOutfit(outfit.id);
                    }}
                    className={`min-h-[60px] p-3.5 rounded-2xl border text-left flex items-center gap-3.5 transition active:scale-[0.99] touch-manipulation ${
                      isSelected
                        ? 'bg-amber-500/15 border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.18)]'
                        : 'bg-neutral-950/70 border-neutral-800 hover:border-neutral-600'
                    }`}
                  >
                    <div
                      className="w-11 h-11 rounded-xl border border-white/25 shadow-inner shrink-0 relative overflow-hidden"
                      style={{ backgroundColor: outfit.swatch }}
                    >
                      <div
                        className="absolute inset-x-0 bottom-0 h-3 opacity-80"
                        style={{ backgroundColor: outfit.accent }}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white truncate">{outfit.name}</span>
                        {isSelected && (
                          <span className="text-xs font-mono font-black text-amber-400 flex items-center gap-1 shrink-0">
                            <Check className="w-4 h-4" />
                            <span>Equipped</span>
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-neutral-400 truncate mt-0.5">{outfit.terrain}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                onBack();
              }}
              className="min-h-[52px] w-full py-3.5 px-5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-black font-black text-sm uppercase tracking-wider transition shadow-lg active:scale-[0.98] touch-manipulation"
            >
              Confirm Outfit &amp; Return
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
