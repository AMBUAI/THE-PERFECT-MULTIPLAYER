import React, { useEffect, useState } from 'react';
import { Backpack, Check, Copy, Wrench, X } from 'lucide-react';
import { PlayerNetworkState, WeaponAttachmentId } from '../../shared/types.ts';
import {
  ALL_ATTACHMENT_IDS,
  ATTACHMENT_CATALOG,
  FOOD_CATALOG,
  STARTER_MELEE_ID,
  STARTER_PISTOL_ID,
  STARTER_SECONDARY_ID,
  STARTER_WEAPON_ID,
  WEAPON_CATALOG,
} from '../../shared/weapons.ts';
import { LandscapeFitContainer } from './LandscapeFitContainer.tsx';
import { ItemThumbnail } from './ItemThumbnail.tsx';
import { getItemVisualMeta, getRarityTheme } from '../game/ItemIconRegistry.ts';

export type BackpackFocusCategory =
  | 'gun'
  | 'melee'
  | 'grenade'
  | 'medkit'
  | 'food'
  | 'card'
  | 'cipher';

interface BackpackModalProps {
  playerState: PlayerNetworkState | null;
  equippedWeaponId: string;
  initialFocusCategory?: BackpackFocusCategory | null;
  onSwitchWeaponSlot: (slot: number) => void;
  onThrowGrenade: () => void;
  onUseMedkit: () => void;
  onConsumeFoodIndex: (index: number) => void;
  onToggleAttachment?: (attachmentId: WeaponAttachmentId) => void;
  onClose: () => void;
}

type SelectedSlotKey =
  | { kind: 'gun'; slotIndex: 0 | 1 | 2; itemId: string }
  | { kind: 'melee'; slotIndex: 3; itemId: string }
  | { kind: 'grenade'; itemId: 'frag_grenade' }
  | { kind: 'ammo'; itemId: 'ammo_box' }
  | { kind: 'medkit'; itemId: 'medkit' }
  | { kind: 'food'; foodIndex: number; itemId: string | null }
  | { kind: 'card'; itemId: 'keycard' }
  | { kind: 'cipher'; itemId: 'cipher_paper' };

export const BackpackModal: React.FC<BackpackModalProps> = ({
  playerState,
  equippedWeaponId,
  initialFocusCategory,
  onSwitchWeaponSlot,
  onThrowGrenade,
  onUseMedkit,
  onConsumeFoodIndex,
  onToggleAttachment,
  onClose,
}) => {
  const slotWepIds: [string, string, string, string] = [
    playerState?.loadoutSlots?.[0] ?? (playerState?.weaponSlot === 0 ? equippedWeaponId : STARTER_WEAPON_ID),
    playerState?.loadoutSlots?.[1] ?? (playerState?.weaponSlot === 1 ? equippedWeaponId : STARTER_SECONDARY_ID),
    playerState?.loadoutSlots?.[2] ?? (playerState?.weaponSlot === 2 ? equippedWeaponId : STARTER_PISTOL_ID),
    playerState?.loadoutSlots?.[3] ?? (playerState?.weaponSlot === 3 ? equippedWeaponId : STARTER_MELEE_ID),
  ];

  const activeSlot = playerState?.weaponSlot ?? 0;
  const activeWep = WEAPON_CATALOG[equippedWeaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
  const grenadesCount = playerState?.grenades ?? 0;
  const medkitsCount = playerState?.medkits ?? 0;
  const foodQueue = playerState?.foodQueue || [];
  const hasKeycard = !!playerState?.hasKeycard;
  const discoveredCode = playerState?.discoveredCode;
  const carriedAttachments = playerState?.carriedAttachments || [];
  const activeAttachments = playerState?.activeAttachments || [];
  const health = playerState?.health ?? 100;
  const buffRemainingSec =
    playerState?.foodBuffUntil && playerState.foodBuffUntil > Date.now()
      ? Math.ceil((playerState.foodBuffUntil - Date.now()) / 1000)
      : 0;

  const getInitialSelection = (): SelectedSlotKey => {
    if (initialFocusCategory === 'card') return { kind: 'card', itemId: 'keycard' };
    if (initialFocusCategory === 'cipher') return { kind: 'cipher', itemId: 'cipher_paper' };
    if (initialFocusCategory === 'grenade') return { kind: 'grenade', itemId: 'frag_grenade' };
    if (initialFocusCategory === 'medkit') return { kind: 'medkit', itemId: 'medkit' };
    if (initialFocusCategory === 'food') return { kind: 'food', foodIndex: 0, itemId: foodQueue[0] || null };
    if (initialFocusCategory === 'melee') return { kind: 'melee', slotIndex: 3, itemId: slotWepIds[3] };
    if (activeSlot === 3) return { kind: 'melee', slotIndex: 3, itemId: slotWepIds[3] };
    const safeGunSlot = activeSlot === 0 || activeSlot === 1 || activeSlot === 2 ? activeSlot : 0;
    return { kind: 'gun', slotIndex: safeGunSlot, itemId: slotWepIds[safeGunSlot] };
  };

  const [selected, setSelected] = useState<SelectedSlotKey>(getInitialSelection);
  const [copiedCipher, setCopiedCipher] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [onClose]);

  const isSameSelected = (candidate: SelectedSlotKey): boolean => {
    if (candidate.kind !== selected.kind) return false;
    if (candidate.kind === 'gun' && selected.kind === 'gun') {
      return candidate.slotIndex === selected.slotIndex;
    }
    if (candidate.kind === 'food' && selected.kind === 'food') {
      return candidate.foodIndex === selected.foodIndex;
    }
    return true;
  };

  const mcTileBase =
    'relative w-16 h-16 rounded-[4px] border-2 flex flex-col items-center justify-center transition duration-100 select-none touch-manipulation active:scale-95 shadow-[inset_2px_2px_0_rgba(0,0,0,0.82),inset_-2px_-2px_0_rgba(255,255,255,0.08)]';

  const getTileSurface = (isSelected: boolean, empty: boolean, extraBorder?: string) => {
    if (isSelected) {
      return 'bg-neutral-700/95 border-amber-300 shadow-[0_0_0_1px_#fbbf24,inset_2px_2px_0_rgba(255,255,255,0.16)]';
    }
    if (empty) {
      return 'bg-neutral-950/90 border-neutral-800 hover:border-neutral-600';
    }
    return `bg-neutral-800/95 ${extraBorder || 'border-neutral-600 hover:border-neutral-300'}`;
  };

  // Resolve live Inspector Data from current playerState
  const inspectorItemId: string | null =
    selected.kind === 'food'
      ? foodQueue[selected.foodIndex] || null
      : selected.kind === 'gun'
      ? slotWepIds[selected.slotIndex]
      : selected.kind === 'melee'
      ? slotWepIds[3]
      : selected.itemId;
  const inspectorMeta = inspectorItemId ? getItemVisualMeta(inspectorItemId) : null;
  const inspectorRarity = inspectorMeta ? getRarityTheme(inspectorMeta.rarity) : null;
  const inspectorWeapon = inspectorItemId ? WEAPON_CATALOG[inspectorItemId] : undefined;
  const inspectorFood = inspectorItemId ? FOOD_CATALOG[inspectorItemId] : undefined;

  const isSelectedEmpty =
    (selected.kind === 'grenade' && grenadesCount <= 0) ||
    (selected.kind === 'medkit' && medkitsCount <= 0) ||
    (selected.kind === 'food' && !foodQueue[selected.foodIndex]) ||
    (selected.kind === 'card' && !hasKeycard) ||
    (selected.kind === 'cipher' && !discoveredCode);

  const handleCopyCode = () => {
    if (!discoveredCode) return;
    navigator.clipboard?.writeText(discoveredCode).catch(() => {});
    setCopiedCipher(true);
    setTimeout(() => setCopiedCipher(false), 1500);
  };

  return (
    <LandscapeFitContainer minWidth={980} minHeight={600} className="z-45 bg-neutral-950/80 backdrop-blur-sm">
      <div
        onClick={onClose}
        className="w-full h-full flex items-center justify-center p-4 animate-fade-in"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[920px] bg-neutral-900 border-2 border-neutral-600 rounded-md shadow-[0_24px_60px_rgba(0,0,0,0.9),inset_0_2px_0_rgba(255,255,255,0.14)] text-white flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-3 bg-neutral-850 border-b-2 border-neutral-700">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-[4px] bg-amber-500/15 border-2 border-amber-400/60 flex items-center justify-center text-amber-300">
                <Backpack className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-black tracking-wider uppercase font-mono text-white leading-tight">
                  VIRTUAL BACKPACK
                </h2>
                <p className="text-[11px] font-mono text-neutral-400">
                  Separate Tactical Slots · Click any slot to inspect or equip
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right font-mono text-[11px] text-neutral-300 tabular-nums">
                HP <span className={health < 35 ? 'text-red-400 font-black' : 'text-emerald-400 font-black'}>{health}/100</span>
                {buffRemainingSec > 0 && (
                  <span className="ml-2 text-cyan-300 font-bold">+{buffRemainingSec}s SPD</span>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-[4px] bg-neutral-800 hover:bg-neutral-700 border-2 border-neutral-600 text-neutral-300 hover:text-white transition active:scale-95"
                title="Close Backpack (ESC / B)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Main Grid + Inspector */}
          <div className="grid grid-cols-12 gap-4 p-5">
            {/* LEFT: Categorized Minecraft Slot Compartments */}
            <div className="col-span-7 flex flex-col gap-3.5">
              {/* Row 1: GUNS + MELEE */}
              <div className="grid grid-cols-12 gap-3">
                <div className="col-span-9 bg-neutral-950/60 border border-neutral-700/80 rounded-[4px] p-2.5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-mono font-black uppercase tracking-wider text-amber-400">
                      GUNS
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500">PRIMARY · SECONDARY · SIDEARM</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {([0, 1, 2] as const).map((slotIdx) => {
                      const itemId = slotWepIds[slotIdx];
                      const wep = WEAPON_CATALOG[itemId];
                      const rarity = wep ? getRarityTheme(wep.rarity) : null;
                      const isEquipped = activeSlot === slotIdx;
                      const isSel = isSameSelected({ kind: 'gun', slotIndex: slotIdx, itemId });

                      return (
                        <button
                          key={slotIdx}
                          type="button"
                          onClick={() => setSelected({ kind: 'gun', slotIndex: slotIdx, itemId })}
                          className={`${mcTileBase} ${getTileSurface(isSel, !itemId, rarity?.borderClass)}`}
                          title={wep?.name || 'Empty Gun Slot'}
                        >
                          <span className="absolute top-0.5 left-1 text-[9px] font-mono font-black text-neutral-400 flex items-center gap-0.5">
                            <span>{slotIdx + 1}</span>
                            {rarity && <span className={rarity.textClass}>{rarity.symbol}</span>}
                          </span>
                          {isEquipped && (
                            <span className="absolute top-0.5 right-1 text-[8px] font-mono font-black text-amber-300">
                              EQP
                            </span>
                          )}
                          <ItemThumbnail itemId={itemId} size="lg" className="p-1" />
                          <span className="absolute bottom-0.5 inset-x-1 text-[8px] font-mono font-bold text-neutral-200 truncate text-center">
                            {wep?.name.split(' ')[0] || 'GUN'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="col-span-3 bg-neutral-950/60 border border-neutral-700/80 rounded-[4px] p-2.5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-mono font-black uppercase tracking-wider text-orange-400">
                      MELEE
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500">4</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelected({ kind: 'melee', slotIndex: 3, itemId: slotWepIds[3] })}
                    className={`${mcTileBase} ${getTileSurface(
                      isSameSelected({ kind: 'melee', slotIndex: 3, itemId: slotWepIds[3] }),
                      false
                    )}`}
                    title={WEAPON_CATALOG[slotWepIds[3]]?.name || 'Combat Knife'}
                  >
                    <span className="absolute top-0.5 left-1 text-[9px] font-mono font-black text-neutral-400">4</span>
                    {activeSlot === 3 && (
                      <span className="absolute top-0.5 right-1 text-[8px] font-mono font-black text-amber-300">
                        EQP
                      </span>
                    )}
                    <ItemThumbnail itemId={slotWepIds[3]} size="lg" className="p-1" />
                    <span className="absolute bottom-0.5 inset-x-1 text-[8px] font-mono font-bold text-neutral-200 truncate text-center">
                      {WEAPON_CATALOG[slotWepIds[3]]?.name.split(' ')[0] || 'KNIFE'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Row 2: GRENADES & MUNITIONS + MEDICAL */}
              <div className="grid grid-cols-12 gap-3">
                <div className="col-span-6 bg-neutral-950/60 border border-neutral-700/80 rounded-[4px] p-2.5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-mono font-black uppercase tracking-wider text-red-400">
                      GRENADES & AMMO
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500">ORDNANCE</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelected({ kind: 'grenade', itemId: 'frag_grenade' })}
                      className={`${mcTileBase} ${getTileSurface(
                        isSameSelected({ kind: 'grenade', itemId: 'frag_grenade' }),
                        grenadesCount <= 0
                      )}`}
                      title="M67 Frag Grenades"
                    >
                      <span className="absolute top-0.5 left-1 text-[9px] font-mono font-black text-neutral-400">
                        G
                      </span>
                      <ItemThumbnail itemId="frag_grenade" size="lg" dimmed={grenadesCount <= 0} className="p-1.5" />
                      <span
                        className={`absolute bottom-0.5 right-1 text-[10px] font-mono font-black tabular-nums ${
                          grenadesCount > 0 ? 'text-white' : 'text-neutral-600'
                        }`}
                      >
                        x{grenadesCount}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelected({ kind: 'ammo', itemId: 'ammo_box' })}
                      className={`${mcTileBase} ${getTileSurface(
                        isSameSelected({ kind: 'ammo', itemId: 'ammo_box' }),
                        false
                      )}`}
                      title="Munitions Ammo Box"
                    >
                      <span className="absolute top-0.5 left-1 text-[9px] font-mono font-black text-neutral-400">
                        R
                      </span>
                      <ItemThumbnail itemId="ammo_box" size="lg" className="p-1" />
                      <span className="absolute bottom-0.5 right-1 text-[10px] font-mono font-black text-amber-300 tabular-nums">
                        {activeWep.category === 'melee'
                          ? '--'
                          : playerState?.reserveAmmo ?? activeWep.reserveAmmo}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="col-span-6 bg-neutral-950/60 border border-neutral-700/80 rounded-[4px] p-2.5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-mono font-black uppercase tracking-wider text-emerald-400">
                      MEDICAL
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500">TRAUMA POUCH</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelected({ kind: 'medkit', itemId: 'medkit' })}
                      className={`${mcTileBase} ${getTileSurface(
                        isSameSelected({ kind: 'medkit', itemId: 'medkit' }),
                        medkitsCount <= 0
                      )}`}
                      title="Field Trauma Medkit"
                    >
                      <span className="absolute top-0.5 left-1 text-[9px] font-mono font-black text-neutral-400">
                        H
                      </span>
                      <ItemThumbnail itemId="medkit" size="lg" dimmed={medkitsCount <= 0} className="p-1.5" />
                      <span
                        className={`absolute bottom-0.5 right-1 text-[10px] font-mono font-black tabular-nums ${
                          medkitsCount > 0 ? 'text-emerald-300' : 'text-neutral-600'
                        }`}
                      >
                        x{medkitsCount}
                      </span>
                    </button>
                    <div className="flex-1 text-[11px] font-mono text-neutral-400 leading-snug px-1">
                      <div>Carry: <span className="text-white font-bold tabular-nums">{medkitsCount} / 3</span></div>
                      <div>Heals: <span className="text-emerald-400 font-bold tabular-nums">+55 HP</span></div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 3: FOOD & RATION SLOTS (4 Individual Slots) */}
              <div className="bg-neutral-950/60 border border-neutral-700/80 rounded-[4px] p-2.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-mono font-black uppercase tracking-wider text-lime-400">
                    FOOD & RATIONS ({foodQueue.length}/4 SLOTS)
                  </span>
                  <span className="text-[10px] font-mono text-neutral-500">KEY [X] USES NEXT</span>
                </div>
                <div className="flex items-center gap-2">
                  {[0, 1, 2, 3].map((idx) => {
                    const foodId = foodQueue[idx] || null;
                    const foodDef = foodId ? FOOD_CATALOG[foodId] : undefined;
                    const rarity = foodDef ? getRarityTheme(foodDef.rarity) : null;
                    const isSel = isSameSelected({ kind: 'food', foodIndex: idx, itemId: foodId });

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelected({ kind: 'food', foodIndex: idx, itemId: foodId })}
                        className={`${mcTileBase} ${getTileSurface(isSel, !foodId, rarity?.borderClass)}`}
                        title={foodDef ? `${foodDef.name} (+${foodDef.healAmount} HP)` : `Empty Ration Slot ${idx + 1}`}
                      >
                        <span className="absolute top-0.5 left-1 text-[9px] font-mono font-black text-neutral-500 flex items-center gap-0.5">
                          <span>{idx + 1}</span>
                          {rarity && <span className={rarity.textClass}>{rarity.symbol}</span>}
                        </span>
                        {foodId ? (
                          <>
                            <ItemThumbnail itemId={foodId} size="lg" className="p-1.5" />
                            <span className="absolute bottom-0.5 inset-x-1 text-[8px] font-mono font-bold text-lime-200 truncate text-center">
                              {foodDef?.shortName || 'RATION'}
                            </span>
                          </>
                        ) : (
                          <span className="text-[9px] font-mono text-neutral-700 uppercase">EMPTY</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row 4: CARD & CIPHER PAPER */}
              <div className="bg-neutral-950/60 border border-neutral-700/80 rounded-[4px] p-2.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-mono font-black uppercase tracking-wider text-sky-300">
                    CARD & CIPHER PAPER
                  </span>
                  <span className="text-[10px] font-mono text-neutral-500">SECTOR B-3 VAULT CLEARANCE</span>
                </div>
                <div className="flex items-center gap-3">
                  {/* B-3 Keycard Slot */}
                  <button
                    type="button"
                    onClick={() => setSelected({ kind: 'card', itemId: 'keycard' })}
                    className={`${mcTileBase} ${getTileSurface(
                      isSameSelected({ kind: 'card', itemId: 'keycard' }),
                      !hasKeycard,
                      'border-emerald-400/75'
                    )}`}
                    title={hasKeycard ? 'B-3 Security Keycard' : 'Empty Keycard Slot'}
                  >
                    <span className="absolute top-0.5 left-1 text-[8px] font-mono font-black text-neutral-400">
                      CARD
                    </span>
                    <ItemThumbnail itemId="keycard" size="lg" dimmed={!hasKeycard} className="p-1.5" />
                    <span
                      className={`absolute bottom-0.5 inset-x-1 text-[8px] font-mono font-black text-center ${
                        hasKeycard ? 'text-emerald-300' : 'text-neutral-600'
                      }`}
                    >
                      {hasKeycard ? 'ACTIVE' : 'NONE'}
                    </span>
                  </button>

                  {/* Cipher Paper Slot */}
                  <button
                    type="button"
                    onClick={() => setSelected({ kind: 'cipher', itemId: 'cipher_paper' })}
                    className={`${mcTileBase} ${getTileSurface(
                      isSameSelected({ kind: 'cipher', itemId: 'cipher_paper' }),
                      !discoveredCode,
                      'border-amber-400/75'
                    )}`}
                    title={discoveredCode ? `Cipher Paper: ${discoveredCode}` : 'Empty Cipher Slot'}
                  >
                    <span className="absolute top-0.5 left-1 text-[8px] font-mono font-black text-neutral-400">
                      CODE
                    </span>
                    <ItemThumbnail itemId="cipher_paper" size="lg" dimmed={!discoveredCode} className="p-1.5" />
                    <span
                      className={`absolute bottom-0.5 inset-x-1 text-[9px] font-mono font-black tabular-nums text-center ${
                        discoveredCode ? 'text-amber-300' : 'text-neutral-600'
                      }`}
                    >
                      {discoveredCode || '----'}
                    </span>
                  </button>

                  <div className="flex-1 text-[11px] font-mono text-neutral-400 leading-relaxed">
                    <div>
                      Vault Card:{' '}
                      <span className={hasKeycard ? 'text-emerald-400 font-bold' : 'text-neutral-500'}>
                        {hasKeycard ? 'B-3 CLEARANCE READY' : 'Not acquired'}
                      </span>
                    </div>
                    <div>
                      Cipher Code:{' '}
                      <span className={discoveredCode ? 'text-amber-300 font-bold tabular-nums' : 'text-neutral-500'}>
                        {discoveredCode || 'Search Recon Boxes'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 5: WEAPON ATTACHMENT RACK */}
              <div className="bg-neutral-950/60 border border-neutral-700/80 rounded-[4px] p-2.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-mono font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Wrench className="w-3 h-3" /> ATTACHMENT RACK ({carriedAttachments.length}/4 COLLECTED)
                  </span>
                  <span className="text-[10px] font-mono text-neutral-500">CLICK TO ATTACH / DETACH</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {ALL_ATTACHMENT_IDS.map((attId) => {
                    const def = ATTACHMENT_CATALOG[attId];
                    const owned = carriedAttachments.includes(attId) || activeAttachments.includes(attId);
                    const attached = activeAttachments.includes(attId);
                    const statHint =
                      attId === 'suppressor'
                        ? '-55% Noise'
                        : attId === 'extended_mag'
                        ? '+35% Mag'
                        : attId === 'holo_sight'
                        ? '-15% Spread'
                        : '-22% Recoil';

                    return (
                      <button
                        key={attId}
                        type="button"
                        disabled={!owned}
                        onClick={() => onToggleAttachment?.(attId)}
                        title={owned ? `${def.name} — ${def.description}` : `${def.name} (Loot ground crates to unlock)`}
                        className={`px-2 py-1.5 rounded-[4px] border-2 text-left font-mono transition ${
                          !owned
                            ? 'bg-neutral-950/80 border-neutral-800 text-neutral-600 cursor-default'
                            : attached
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200 hover:bg-amber-500/30 cursor-pointer'
                            : 'bg-neutral-800/90 border-neutral-600 text-neutral-300 hover:border-amber-300 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[9px] font-black truncate">{def.shortName}</span>
                          <span
                            className={`text-[8px] font-black px-1 rounded ${
                              attached
                                ? 'bg-amber-400 text-black'
                                : owned
                                ? 'bg-neutral-700 text-neutral-200'
                                : 'bg-neutral-900 text-neutral-600'
                            }`}
                          >
                            {attached ? 'ON' : owned ? 'OFF' : '--'}
                          </span>
                        </div>
                        <div className="text-[8px] text-neutral-400 truncate mt-0.5">{statHint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT: Square 3D Model Image Slot & Item Inspector */}
            <div className="col-span-5 bg-neutral-950/80 border-2 border-neutral-700 rounded-[4px] p-4 flex flex-col justify-between gap-3">
              {inspectorMeta ? (
                <>
                  <div className="flex flex-col items-center text-center gap-3">
                    {/* Large Square Minecraft-Frame Preview Box */}
                    <div
                      className={`w-36 h-36 rounded-[6px] border-2 bg-neutral-900 flex items-center justify-center relative shadow-[inset_3px_3px_0_rgba(0,0,0,0.85),inset_-2px_-2px_0_rgba(255,255,255,0.08)] ${
                        isSelectedEmpty
                          ? 'border-neutral-800'
                          : inspectorRarity?.borderClass || 'border-neutral-600'
                      }`}
                    >
                      <ItemThumbnail
                        itemId={inspectorMeta.id}
                        size="xl"
                        dimmed={isSelectedEmpty}
                        className="p-2"
                      />
                      {selected.kind === 'cipher' && discoveredCode && (
                        <span className="absolute bottom-1.5 px-2 py-0.5 rounded-[3px] bg-black/85 border border-amber-400/70 text-amber-300 font-mono font-black text-xs tracking-widest tabular-nums">
                          {discoveredCode}
                        </span>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-center gap-2 text-[10px] font-mono uppercase tracking-wider">
                        <span className="text-neutral-400">{inspectorMeta.categoryLabel}</span>
                        <span className="text-neutral-600">·</span>
                        <span className={`font-black ${inspectorRarity?.textClass || 'text-neutral-300'}`}>
                          {inspectorRarity ? `${inspectorRarity.symbol} [${inspectorRarity.shortTag}] ${inspectorRarity.label}` : '• [C] COMMON'}
                        </span>
                      </div>
                      <h3 className="text-lg font-black font-mono text-white mt-0.5">
                        {inspectorMeta.name}
                      </h3>
                    </div>

                    <p className="text-xs font-mono text-neutral-400 leading-relaxed">
                      {inspectorMeta.description}
                    </p>
                  </div>

                  {/* Stats / Details */}
                  <div className="bg-neutral-900/90 border border-neutral-800 rounded-[4px] p-3 font-mono text-xs flex flex-col gap-1.5">
                    {inspectorWeapon && (
                      <>
                        <div className="flex justify-between">
                          <span className="text-neutral-400">Damage / HS</span>
                          <span className="text-white font-bold tabular-nums">
                            {inspectorWeapon.damage} ({inspectorWeapon.headshotMultiplier}x)
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-neutral-400">Fire Rate / Range</span>
                          <span className="text-white font-bold tabular-nums">
                            {inspectorWeapon.fireRate} RPM · {inspectorWeapon.range}m
                          </span>
                        </div>
                        {inspectorWeapon.category !== 'melee' && (
                          <div className="flex justify-between">
                            <span className="text-neutral-400">Magazine / Reserve</span>
                            <span className="text-amber-300 font-bold tabular-nums">
                              {inspectorWeapon.magazineSize} / {inspectorWeapon.reserveAmmo}
                            </span>
                          </div>
                        )}
                      </>
                    )}

                    {inspectorFood && (
                      <>
                        <div className="flex justify-between">
                          <span className="text-neutral-400">Health Restore</span>
                          <span className="text-emerald-400 font-bold tabular-nums">
                            +{inspectorFood.healAmount} HP
                          </span>
                        </div>
                        {inspectorFood.speedBoostSeconds && (
                          <div className="flex justify-between">
                            <span className="text-neutral-400">Stimulant Cadence</span>
                            <span className="text-cyan-300 font-bold tabular-nums">
                              +{Math.round(((inspectorFood.speedBoostMultiplier || 1.1) - 1) * 100)}% SPD · {inspectorFood.speedBoostSeconds}s
                            </span>
                          </div>
                        )}
                      </>
                    )}

                    {selected.kind === 'grenade' && (
                      <div className="flex justify-between">
                        <span className="text-neutral-400">Carried Stock</span>
                        <span className="text-white font-bold tabular-nums">{grenadesCount} / 4</span>
                      </div>
                    )}

                    {selected.kind === 'medkit' && (
                      <div className="flex justify-between">
                        <span className="text-neutral-400">Carried Stock</span>
                        <span className="text-emerald-400 font-bold tabular-nums">{medkitsCount} / 3</span>
                      </div>
                    )}

                    {selected.kind === 'ammo' && (
                      <div className="flex justify-between">
                        <span className="text-neutral-400">Active Gun Reserve</span>
                        <span className="text-amber-300 font-bold tabular-nums">
                          {activeWep.category === 'melee'
                            ? 'Melee Equipped'
                            : `${playerState?.ammo ?? 0} mag · ${playerState?.reserveAmmo ?? 0} reserve`}
                        </span>
                      </div>
                    )}

                    {selected.kind === 'card' && (
                      <div className="flex justify-between">
                        <span className="text-neutral-400">Vault Status</span>
                        <span className={hasKeycard ? 'text-emerald-400 font-bold' : 'text-neutral-500'}>
                          {hasKeycard ? 'CLEARANCE AUTHORIZED' : 'NOT IN BACKPACK'}
                        </span>
                      </div>
                    )}

                    {selected.kind === 'cipher' && (
                      <div className="flex justify-between items-center">
                        <span className="text-neutral-400">Intercepted Code</span>
                        <span className={discoveredCode ? 'text-amber-300 font-black tabular-nums' : 'text-neutral-500'}>
                          {discoveredCode || 'NOT FOUND'}
                        </span>
                      </div>
                    )}

                    <div className="pt-1.5 mt-1 border-t border-neutral-800 flex items-center justify-between text-[10px] text-neutral-500">
                      <span>3D Image Slot</span>
                      <span className="truncate max-w-[180px] text-neutral-400">{inspectorMeta.suggestedImagePath}</span>
                    </div>
                  </div>

                  {/* Primary Action Button */}
                  <div className="flex flex-col gap-2">
                    {(selected.kind === 'gun' || selected.kind === 'melee') && (
                      <button
                        type="button"
                        onClick={() => {
                          onSwitchWeaponSlot(selected.slotIndex);
                          onClose();
                        }}
                        className="w-full py-2.5 rounded-[4px] bg-amber-500 hover:bg-amber-400 text-black font-mono font-black text-xs uppercase tracking-wider transition active:scale-95"
                      >
                        {activeSlot === selected.slotIndex ? 'CURRENTLY EQUIPPED · RESUME' : 'EQUIP TO HAND & RESUME'}
                      </button>
                    )}

                    {selected.kind === 'grenade' && (
                      <button
                        type="button"
                        disabled={grenadesCount <= 0}
                        onClick={() => {
                          onThrowGrenade();
                          onClose();
                        }}
                        className="w-full py-2.5 rounded-[4px] bg-amber-500 disabled:bg-neutral-800 disabled:text-neutral-600 hover:bg-amber-400 text-black font-mono font-black text-xs uppercase tracking-wider transition active:scale-95"
                      >
                        {grenadesCount > 0 ? 'THROW FRAG GRENADE' : 'NO GRENADES IN BACKPACK'}
                      </button>
                    )}

                    {selected.kind === 'medkit' && (
                      <button
                        type="button"
                        disabled={medkitsCount <= 0 || health >= 100}
                        onClick={() => {
                          onUseMedkit();
                          onClose();
                        }}
                        className="w-full py-2.5 rounded-[4px] bg-emerald-500 disabled:bg-neutral-800 disabled:text-neutral-600 hover:bg-emerald-400 text-black font-mono font-black text-xs uppercase tracking-wider transition active:scale-95"
                      >
                        {medkitsCount <= 0
                          ? 'NO MEDKITS IN BACKPACK'
                          : health >= 100
                          ? 'HEALTH ALREADY FULL'
                          : 'APPLY MEDKIT (+55 HP)'}
                      </button>
                    )}

                    {selected.kind === 'food' && (
                      <button
                        type="button"
                        disabled={
                          !inspectorFood ||
                          (health >= 100 && !inspectorFood.speedBoostMultiplier)
                        }
                        onClick={() => {
                          onConsumeFoodIndex(selected.foodIndex);
                        }}
                        className="w-full py-2.5 rounded-[4px] bg-lime-500 disabled:bg-neutral-800 disabled:text-neutral-600 hover:bg-lime-400 text-black font-mono font-black text-xs uppercase tracking-wider transition active:scale-95"
                      >
                        {inspectorFood
                          ? health >= 100 && !inspectorFood.speedBoostMultiplier
                            ? 'HEALTH ALREADY FULL'
                            : `CONSUME ${inspectorFood.shortName} (+${inspectorFood.healAmount} HP)`
                          : 'EMPTY RATION SLOT'}
                      </button>
                    )}

                    {selected.kind === 'cipher' && discoveredCode && (
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="w-full py-2.5 rounded-[4px] bg-amber-500 hover:bg-amber-400 text-black font-mono font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition active:scale-95"
                      >
                        {copiedCipher ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        {copiedCipher ? `COPIED ${discoveredCode}` : `COPY CIPHER CODE (${discoveredCode})`}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onClose}
                      className="w-full py-2 rounded-[4px] bg-neutral-800 hover:bg-neutral-700 border border-neutral-600 text-neutral-200 font-mono font-bold text-xs uppercase tracking-wider transition active:scale-95"
                    >
                      [ESC / B] RETURN TO COMBAT
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-3">
                  <div className="w-32 h-32 rounded-[6px] border-2 border-neutral-800 bg-neutral-900 flex items-center justify-center text-neutral-600 font-mono text-xs uppercase shadow-inner">
                    EMPTY SLOT
                  </div>
                  <div className="text-sm font-black font-mono text-neutral-300 uppercase">
                    No Ration In Slot
                  </div>
                  <p className="text-xs font-mono text-neutral-500 max-w-[240px] leading-relaxed">
                    Loot Supply Crates, MRE Field Rations, or fallen operator packs across the map to fill this ration slot.
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="mt-2 px-5 py-2 rounded-[4px] bg-neutral-800 hover:bg-neutral-700 border border-neutral-600 text-neutral-200 font-mono font-bold text-xs uppercase tracking-wider transition active:scale-95"
                  >
                    RETURN TO COMBAT
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </LandscapeFitContainer>
  );
};
