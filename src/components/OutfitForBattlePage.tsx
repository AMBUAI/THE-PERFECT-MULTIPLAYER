import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  Focus,
  RotateCcw,
  Search,
  Shield,
  Shirt,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  CamoPattern,
  CosmeticCategory,
  CosmeticLoadout,
  LootRarity,
  PlayerProfile,
} from '../../shared/types.ts';
import {
  COSMETIC_CATEGORIES,
  COSMETIC_ITEMS_BY_CATEGORY,
  CosmeticItemDef,
  countEquippedCosmetics,
  sanitizeCosmeticLoadout,
} from '../../shared/cosmetics.ts';
import { getRarityTheme } from '../game/ItemIconRegistry.ts';
import { soundEngine } from '../audio/SoundSystem.ts';
import { OperatorPreview } from './OperatorPreview.tsx';
import { ItemThumbnail } from './ItemThumbnail.tsx';
import { LandscapeFitContainer } from './LandscapeFitContainer.tsx';

interface OutfitForBattlePageProps {
  profile: PlayerProfile;
  onSelectOutfit: (outfit: CamoPattern) => void;
  onUpdateCosmetics: (loadout: CosmeticLoadout) => void;
  onBack: () => void;
  backLabel?: string;
}

const CAMO_OUTFITS: Array<{
  id: CamoPattern;
  name: string;
  swatch: string;
  accent: string;
}> = [
  { id: 'woodland', name: 'Woodland', swatch: '#3d4f3b', accent: '#637a58' },
  { id: 'desert', name: 'Desert', swatch: '#c2a677', accent: '#9c7e4e' },
  { id: 'arctic', name: 'Arctic', swatch: '#dee5eb', accent: '#9bb1c4' },
  { id: 'urban', name: 'Urban', swatch: '#4f5459', accent: '#7c848d' },
  { id: 'black_ops', name: 'Black Ops', swatch: '#1c1e21', accent: '#3b4048' },
];

const RARITY_FILTERS: Array<{ id: LootRarity | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'common', label: 'Common' },
  { id: 'uncommon', label: 'Uncommon' },
  { id: 'rare', label: 'Rare' },
  { id: 'epic', label: 'Epic' },
  { id: 'legendary', label: 'Legendary' },
];

const EMPTY_COSMETIC_LOADOUT: CosmeticLoadout = {
  upper: null,
  lower: null,
  backpack: null,
  gloves: null,
  boots: null,
  headwear: null,
  goggles: null,
  mask: null,
};

export const OutfitForBattlePage: React.FC<OutfitForBattlePageProps> = ({
  profile,
  onSelectOutfit,
  onUpdateCosmetics,
  onBack,
  backLabel = 'Back to Dashboard',
}) => {
  const [activeCategory, setActiveCategory] = useState<CosmeticCategory>('upper');
  const [previewItemId, setPreviewItemId] = useState<string | null | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [rarityFilter, setRarityFilter] = useState<LootRarity | 'all'>('all');
  const [cameraFocusMode, setCameraFocusMode] = useState<'full' | 'part'>('full');

  const equippedLoadout = useMemo<CosmeticLoadout>(
    () => sanitizeCosmeticLoadout(profile.cosmeticLoadout ?? null, !profile.cosmeticLoadout),
    [profile.cosmeticLoadout]
  );

  const effectivePreviewLoadout = useMemo<CosmeticLoadout>(() => {
    if (previewItemId === undefined) return equippedLoadout;
    return {
      ...equippedLoadout,
      [activeCategory]: previewItemId,
    };
  }, [equippedLoadout, activeCategory, previewItemId]);

  const activeCategoryMeta =
    COSMETIC_CATEGORIES.find((c) => c.id === activeCategory) || COSMETIC_CATEGORIES[0];
  const categoryItems = COSMETIC_ITEMS_BY_CATEGORY[activeCategory] || [];
  const equippedInActiveSlot = equippedLoadout[activeCategory] ?? null;
  const activeOutfit = CAMO_OUTFITS.find((c) => c.id === profile.outfit) || CAMO_OUTFITS[0];
  const equippedCount = countEquippedCosmetics(equippedLoadout);

  const filteredItems = useMemo<CosmeticItemDef[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    return categoryItems.filter((item) => {
      if (rarityFilter !== 'all' && item.rarity !== rarityFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.archetype.replace(/_/g, ' ').toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [categoryItems, rarityFilter, searchQuery]);

  const handleSelectCategory = (cat: CosmeticCategory) => {
    soundEngine.playUIClick();
    setActiveCategory(cat);
    setPreviewItemId(undefined);
    setSearchQuery('');
    setRarityFilter('all');
  };

  const handleEquipItem = (itemId: string) => {
    soundEngine.playUIClick();
    onUpdateCosmetics({
      ...equippedLoadout,
      [activeCategory]: itemId,
    });
    setPreviewItemId(undefined);
  };

  const handleUnequipSlot = (cat: CosmeticCategory) => {
    soundEngine.playUIClick();
    onUpdateCosmetics({
      ...equippedLoadout,
      [cat]: null,
    });
    if (cat === activeCategory) {
      setPreviewItemId(undefined);
    }
  };

  const handleResetAll = () => {
    soundEngine.playUIClick();
    onUpdateCosmetics({ ...EMPTY_COSMETIC_LOADOUT });
    setPreviewItemId(undefined);
  };

  return (
    <LandscapeFitContainer minWidth={1000} minHeight={460} className="bg-neutral-950">
      <div className="relative w-full h-full flex flex-col bg-neutral-950 text-white overflow-hidden select-none font-sans">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(245,158,11,0.08),rgba(255,255,255,0))] pointer-events-none" />

        {/* TOP BAR */}
        <header className="relative z-10 border-b border-white/10 bg-neutral-950 shrink-0">
          <div className="w-full max-w-6xl mx-auto flex items-center justify-between gap-4 px-5 py-2">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUIClick();
                  onBack();
                }}
                className="min-h-[38px] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 hover:border-amber-400/50 text-xs font-bold text-white transition active:scale-95 touch-manipulation whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{backLabel}</span>
              </button>

              <div className="min-w-0">
                <h1 className="text-base font-black tracking-wide uppercase truncate leading-tight">
                  Operator Outfit &amp; Modular Armory
                </h1>
                <p className="text-[11px] font-mono text-neutral-400 truncate mt-0.5">
                  381 Modular Items Across 8 Categories · 5 Base Camos · Drag 3D Soldier to Inspect 360°
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0 text-xs font-mono">
              <div className="text-neutral-300">
                <span className="text-neutral-500 uppercase mr-1.5">Custom:</span>
                <span className="text-amber-300 font-bold tabular-nums">{equippedCount} / 8 Slots</span>
              </div>

              <div className="flex items-center gap-2 text-neutral-300">
                <span
                  className="w-3.5 h-3.5 rounded-sm border border-white/30 shrink-0"
                  style={{ backgroundColor: activeOutfit.swatch }}
                />
                <span className="text-neutral-200 font-bold">{activeOutfit.name}</span>
              </div>

              <div className="flex items-center gap-1.5 text-neutral-300">
                <Shield className="w-4 h-4 text-amber-400" />
                <span>{profile.nickname}</span>
              </div>
            </div>
          </div>
        </header>

        {/* TWO-COLUMN STAGE */}
        <main className="relative z-10 flex-1 min-h-0 w-full max-w-6xl mx-auto px-5 py-2.5 overflow-hidden">
          <div className="w-full h-full grid grid-cols-12 gap-3.5 items-stretch">
            {/* LEFT COLUMN: 3D Unarmed Soldier Preview & Equipped Slots Dock (5 cols) */}
            <div className="col-span-5 rounded-2xl bg-neutral-900 border border-white/10 p-3 shadow-2xl flex flex-col gap-2 min-h-0">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5 shrink-0">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUIClick();
                      setCameraFocusMode('full');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-mono font-bold uppercase flex items-center gap-1 transition touch-manipulation ${
                      cameraFocusMode === 'full'
                        ? 'bg-amber-500 text-black'
                        : 'bg-neutral-800 text-neutral-300 hover:text-white'
                    }`}
                  >
                    <User className="w-3 h-3" />
                    <span>Full Body</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUIClick();
                      setCameraFocusMode('part');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-mono font-bold uppercase flex items-center gap-1 transition touch-manipulation ${
                      cameraFocusMode === 'part'
                        ? 'bg-amber-500 text-black'
                        : 'bg-neutral-800 text-neutral-300 hover:text-white'
                    }`}
                  >
                    <Focus className="w-3 h-3" />
                    <span>Focus {activeCategoryMeta.shortLabel}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleResetAll}
                    title="Reset all modular slots back to Base Camo"
                    className="px-2.5 py-1 rounded-lg bg-red-950/60 hover:bg-red-900/70 border border-red-500/40 text-[10px] font-mono font-bold uppercase text-red-200 flex items-center gap-1 transition touch-manipulation"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              {/* 3D Soldier Viewport */}
              <div className="flex-1 min-h-0 flex">
                <OperatorPreview
                  camo={profile.outfit}
                  cosmeticLoadout={effectivePreviewLoadout}
                  focusCategory={cameraFocusMode === 'part' ? activeCategory : 'full'}
                  className="w-full h-full"
                />
              </div>

              {/* Base Uniform Camo Swatches */}
              <div className="flex items-center justify-between gap-2 px-1 pt-1 border-t border-white/10 shrink-0">
                <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                  Base Camo
                </span>
                <div className="flex items-center gap-1.5">
                  {CAMO_OUTFITS.map((c) => {
                    const selected = profile.outfit === c.id;
                    return (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => {
                          soundEngine.playUIClick();
                          onSelectOutfit(c.id);
                        }}
                        title={c.name}
                        className={`px-2 py-1 rounded-lg border text-[10px] font-mono font-bold flex items-center gap-1.5 transition touch-manipulation ${
                          selected
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-sm border border-white/30"
                          style={{ backgroundColor: c.swatch }}
                        />
                        <span>{c.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: 8-Category Modular Cosmetic Catalog (7 cols) */}
            <div className="col-span-7 rounded-2xl bg-neutral-900 border border-white/10 p-3 shadow-2xl flex flex-col gap-2 min-h-0">
              {/* 8 Category Tabs */}
              <div className="grid grid-cols-4 gap-1.5 border-b border-white/10 pb-2 shrink-0">
                {COSMETIC_CATEGORIES.map((cat) => {
                  const isActive = activeCategory === cat.id;
                  const count = COSMETIC_ITEMS_BY_CATEGORY[cat.id]?.length || 0;
                  const hasEquipped = !!equippedLoadout[cat.id];
                  return (
                    <button
                      type="button"
                      key={cat.id}
                      onClick={() => handleSelectCategory(cat.id)}
                      className={`px-1.5 py-1.5 rounded-xl border text-center flex flex-col items-center justify-center transition touch-manipulation active:scale-[0.98] ${
                        isActive
                          ? 'bg-amber-500 text-black border-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.25)]'
                          : 'bg-neutral-950/80 border-neutral-800 text-neutral-300 hover:border-neutral-600 hover:text-white'
                      }`}
                    >
                      <span className="text-[10.5px] font-black uppercase tracking-tight leading-tight truncate w-full">
                        {cat.shortLabel}
                      </span>
                      <span
                        className={`text-[9.5px] font-mono leading-tight mt-0.5 ${
                          isActive
                            ? 'text-neutral-900 font-bold'
                            : hasEquipped
                            ? 'text-amber-400'
                            : 'text-neutral-500'
                        }`}
                      >
                        {count} items
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Search, Rarity Filters & Unequip Slot */}
              <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Search ${categoryItems.length} ${activeCategoryMeta.label}...`}
                    className="w-full min-h-[34px] bg-neutral-950 border border-neutral-800 rounded-xl pl-8 pr-7 py-1 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-amber-400"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white"
                      aria-label="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  {RARITY_FILTERS.map((rf) => {
                    const active = rarityFilter === rf.id;
                    return (
                      <button
                        type="button"
                        key={rf.id}
                        onClick={() => {
                          soundEngine.playUIClick();
                          setRarityFilter(rf.id);
                        }}
                        className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold uppercase border transition touch-manipulation ${
                          active
                            ? 'bg-white/15 border-amber-400 text-amber-300'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                        }`}
                      >
                        {rf.label}
                      </button>
                    );
                  })}
                </div>

                {equippedInActiveSlot && (
                  <button
                    type="button"
                    onClick={() => handleUnequipSlot(activeCategory)}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-neutral-950 hover:bg-red-950/70 border border-neutral-700 hover:border-red-500/50 text-[10px] font-mono font-bold uppercase text-neutral-300 hover:text-red-200 transition touch-manipulation"
                  >
                    Unequip Slot
                  </button>
                )}
              </div>

              {/* Scrollable Modular Item Grid (invisible scrollbar) */}
              <div className="flex-1 min-h-0 overflow-y-auto touch-pan-y">
                {filteredItems.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-neutral-500 font-mono text-xs gap-2">
                    <Sparkles className="w-5 h-5 text-neutral-600" />
                    <span>No cosmetics match your current search or rarity filter.</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2 pb-1">
                    {filteredItems.map((item) => {
                      const isEquipped = equippedInActiveSlot === item.id;
                      const isPreviewing = previewItemId === item.id && !isEquipped;
                      const rarityTheme = getRarityTheme(item.rarity);

                      return (
                        <div
                          key={item.id}
                          onClick={() => {
                            soundEngine.playUIClick();
                            setPreviewItemId(item.id);
                          }}
                          onDoubleClick={() => handleEquipItem(item.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleEquipItem(item.id);
                            }
                          }}
                          className={`group rounded-xl border p-2 flex flex-col justify-between gap-1.5 cursor-pointer transition touch-manipulation ${
                            isEquipped
                              ? 'bg-amber-500/12 border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.16)]'
                              : isPreviewing
                              ? 'bg-sky-500/10 border-sky-400'
                              : 'bg-neutral-950/85 border-neutral-800 hover:border-neutral-600'
                          }`}
                        >
                          <div className="flex items-start gap-2 min-w-0">
                            <div className="w-12 h-12 rounded-lg bg-neutral-900 border border-white/10 flex items-center justify-center shrink-0 p-1">
                              <ItemThumbnail itemId={item.id} size="lg" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-[11.5px] font-bold text-white leading-snug line-clamp-2">
                                {item.name}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[9.5px] font-mono uppercase">
                                <span className={rarityTheme.textClass}>{item.rarity}</span>
                                <span className="text-neutral-600">·</span>
                                <span className="text-neutral-400 truncate">
                                  {item.pattern.replace(/_/g, ' ')}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/5">
                            <span className="text-[9.5px] font-mono text-neutral-500 flex items-center gap-1 truncate">
                              {isEquipped ? (
                                <span className="text-amber-400 font-bold flex items-center gap-1">
                                  <Check className="w-3 h-3" /> Equipped
                                </span>
                              ) : isPreviewing ? (
                                <span className="text-sky-300 font-bold flex items-center gap-1">
                                  <Eye className="w-3 h-3" /> Previewing
                                </span>
                              ) : (
                                <span className="truncate">{item.archetype.replace(/_/g, ' ')}</span>
                              )}
                            </span>

                            {isEquipped ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleUnequipSlot(activeCategory);
                                }}
                                className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-red-900/70 border border-white/10 text-[10px] font-mono font-bold uppercase text-neutral-200 hover:text-white transition touch-manipulation shrink-0"
                              >
                                Unequip
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleEquipItem(item.id);
                                }}
                                className="px-2.5 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-black font-black text-[10px] uppercase transition touch-manipulation shrink-0"
                              >
                                Equip
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bottom Action Bar */}
              <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-white/10 shrink-0">
                <div className="text-[11px] font-mono text-neutral-400 flex items-center gap-2 truncate">
                  <Shirt className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="truncate">
                    Click any item to preview in 3D · Equip saves automatically across matches
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onBack();
                  }}
                  className="min-h-[38px] px-5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs uppercase tracking-wider transition shadow-lg active:scale-[0.98] touch-manipulation whitespace-nowrap shrink-0"
                >
                  Save Outfit &amp; Return
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    </LandscapeFitContainer>
  );
};

