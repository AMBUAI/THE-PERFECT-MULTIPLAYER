import React from 'react';
import { ArrowLeft, Check, Shield, Crosshair, Sparkles } from 'lucide-react';
import { CamoPattern, PlayerProfile } from '../../shared/types.ts';
import { soundEngine } from '../audio/SoundSystem.ts';
import { LandscapeFitContainer } from './LandscapeFitContainer.tsx';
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
    desc: 'Standard olive-drab and timber disruptive pattern for dense foliage and perimeter concealment.',
  },
  {
    id: 'desert',
    name: 'Desert Tan Khaki',
    swatch: '#c2a677',
    accent: '#9c7e4e',
    terrain: 'Arid Outpost & Dunes',
    desc: 'Sun-bleached sandstone and ochre weave engineered for open desert sightlines and dusty alleys.',
  },
  {
    id: 'arctic',
    name: 'Arctic Snowdrifts',
    swatch: '#dee5eb',
    accent: '#9bb1c4',
    terrain: 'Snow Base & Alpine',
    desc: 'High-albedo winter frost shell that breaks operator silhouette against glacial ridges.',
  },
  {
    id: 'urban',
    name: 'Urban Slate Gray',
    swatch: '#4f5459',
    accent: '#7c848d',
    terrain: 'Warehouse & Bunker',
    desc: 'Concrete-toned tactical rig tailored for industrial corridors, rooftop stairwells, and vaults.',
  },
  {
    id: 'black_ops',
    name: 'Black Ops Night',
    swatch: '#1c1e21',
    accent: '#3b4048',
    terrain: 'Close-Quarters Stealth',
    desc: 'Matte carbon assault kit designed for interior breaches and low-light shadow flanking.',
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
    <LandscapeFitContainer minWidth={1180} minHeight={700} className="bg-neutral-950">
      <div className="relative w-full h-full flex flex-col justify-between px-7 py-5 select-none bg-neutral-950 text-white overflow-hidden font-sans">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(245,158,11,0.08),rgba(255,255,255,0))] pointer-events-none" />
        <div className="absolute inset-0 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:32px_32px] opacity-[0.03] pointer-events-none" />

        {/* TOP HEADER */}
        <header className="relative z-10 flex items-center justify-between border-b border-white/5 pb-3.5 shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                onBack();
              }}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-amber-400/50 text-xs font-mono font-bold text-neutral-200 hover:text-white transition active:scale-95 touch-manipulation"
            >
              <ArrowLeft className="w-4 h-4 text-amber-400" />
              <span>{backLabel}</span>
            </button>

            <div>
              <h1 className="text-xl font-black tracking-wider uppercase leading-tight flex items-center gap-2">
                <span>Outfit for the Battle</span>
              </h1>
              <p className="text-xs font-mono text-neutral-400">
                3D Operator Turntable · Drag Model to Inspect Camouflage &amp; Combat Gear
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs font-mono">
              <span
                className="w-3 h-3 rounded-sm border border-white/30 shrink-0"
                style={{ backgroundColor: activeOutfit.swatch }}
              />
              <span className="text-neutral-400 uppercase">Equipped:</span>
              <span className="text-amber-400 font-bold uppercase">{activeOutfit.name}</span>
            </div>

            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-mono">
              <Shield className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-neutral-200 font-semibold">{profile.nickname}</span>
            </div>
          </div>
        </header>

        {/* MAIN 2-COLUMN OUTFIT ARMORY */}
        <main className="relative z-10 grid grid-cols-12 gap-6 my-auto max-w-6xl mx-auto w-full items-center py-2">
          {/* Left: Full 3D Interactive Soldier Showcase */}
          <div className="col-span-7 flex flex-col gap-3">
            <div className="rounded-3xl bg-gradient-to-b from-neutral-900/85 to-neutral-950 border border-white/10 p-5 shadow-2xl backdrop-blur-xl flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs font-mono border-b border-white/5 pb-2.5">
                <span className="text-amber-400 font-bold uppercase tracking-wider flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>BATTLE READY 3D OPERATOR</span>
                </span>
                <span className="text-neutral-400 uppercase">DRAG LEFT / RIGHT TO ROTATE 360°</span>
              </div>

              <OperatorPreview camo={profile.outfit} className="h-[360px]" />

              <div className="flex items-center justify-between pt-2 border-t border-white/5 text-xs font-mono text-neutral-400">
                <span className="flex items-center gap-1.5 text-neutral-300">
                  <Crosshair className="w-3.5 h-3.5 text-amber-400" />
                  <span>Sector Suit: {activeOutfit.terrain}</span>
                </span>
                <span>Standard Showcase Arms: M4A1 5.56 + G17 9mm</span>
              </div>
            </div>
          </div>

          {/* Right: Camouflage Uniform Selector */}
          <div className="col-span-5 flex flex-col gap-3">
            <div className="rounded-3xl bg-neutral-900/80 border border-white/10 p-5 shadow-2xl backdrop-blur-xl flex flex-col gap-3">
              <div className="border-b border-white/5 pb-2.5">
                <span className="text-xs font-mono font-bold uppercase tracking-widest text-amber-400 block">
                  COMBAT UNIFORM SELECTION
                </span>
                <span className="text-[11px] font-mono text-neutral-400">
                  Selected camouflage applies instantly across lobbies &amp; live matches
                </span>
              </div>

              <div className="flex flex-col gap-2">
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
                      className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition active:scale-[0.99] touch-manipulation ${
                        isSelected
                          ? 'bg-amber-500/15 border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.18)]'
                          : 'bg-neutral-950/70 border-neutral-800 hover:border-neutral-600'
                      }`}
                    >
                      <div
                        className="w-10 h-10 rounded-xl border border-white/25 shadow-inner shrink-0 relative overflow-hidden"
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
                            <span className="px-2 py-0.5 rounded-lg bg-amber-500 text-black font-mono font-black text-[10px] uppercase flex items-center gap-1 shrink-0">
                              <Check className="w-3 h-3" />
                              Equipped
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-amber-300/80 uppercase mt-0.5">
                          {outfit.terrain}
                        </div>
                        <p className="text-[11px] text-neutral-400 truncate mt-0.5">{outfit.desc}</p>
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
                className="mt-1 w-full py-3 px-4 rounded-2xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs font-mono uppercase tracking-wider transition shadow-lg active:scale-[0.98] touch-manipulation"
              >
                Confirm Outfit &amp; Return
              </button>
            </div>
          </div>
        </main>

        {/* Clean non-button informational footer */}
        <footer className="relative z-10 flex items-center justify-between border-t border-white/5 pt-3 text-[11px] font-mono text-neutral-500 shrink-0">
          <span>Outfit applies in Third-Person View &amp; Multiplayer Sightlines</span>
          <span>Profile &amp; Settings synced automatically</span>
        </footer>
      </div>
    </LandscapeFitContainer>
  );
};
