import React from 'react';
import { Backpack } from 'lucide-react';
import { PlayerNetworkState } from '../../shared/types.ts';
import {
  FOOD_CATALOG,
  getWeaponHotbarShortLabel,
  STARTER_WEAPON_ID,
  WEAPON_CATALOG,
} from '../../shared/weapons.ts';
import { ItemThumbnail } from './ItemThumbnail.tsx';
import { getRarityTheme } from '../game/ItemIconRegistry.ts';

interface MinecraftHotbarProps {
  playerState: PlayerNetworkState | null;
  activeWeaponId: string;
  onSwitchSlot: (slot: number) => void;
  onGrenade: () => void;
  onMedkit: () => void;
  onFood?: () => void;
  onOpenBackpack: (focusCategory?: 'gun' | 'melee' | 'grenade' | 'medkit' | 'food' | 'card' | 'cipher') => void;
  compact?: boolean;
  opacity?: number;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
  highContrast?: boolean;
  leftHandFire?: boolean;
}

export const MinecraftHotbar: React.FC<MinecraftHotbarProps> = ({
  playerState,
  activeWeaponId,
  onSwitchSlot,
  onGrenade,
  onMedkit,
  onFood,
  onOpenBackpack,
  compact = false,
  opacity = 1,
  offsetX = 0,
  offsetY = 0,
  scale = 1,
  highContrast = false,
  leftHandFire = false,
}) => {
  const hasServerLoadout = Array.isArray(playerState?.loadoutSlots) && playerState.loadoutSlots.length === 4;
  const activeSlot = playerState?.weaponSlot ?? 0;
  const slotWepIds = hasServerLoadout
    ? [
        playerState!.loadoutSlots![0] || '',
        playerState!.loadoutSlots![1] || '',
        playerState!.loadoutSlots![2] || '',
        playerState!.loadoutSlots![3] || '',
      ]
    : [0, 1, 2, 3].map((idx) => (idx === activeSlot ? activeWeaponId : ''));

  const activeWep = WEAPON_CATALOG[activeWeaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
  const grenadesCount = playerState?.grenades ?? 0;
  const medkitsCount = playerState?.medkits ?? 0;
  const foodQueue = playerState?.foodQueue || [];
  const foodCount = playerState?.foodCount ?? foodQueue.length ?? 0;
  const nextFoodId = playerState?.nextFoodId || foodQueue[0] || 'mre_ration';
  const nextFoodDef = FOOD_CATALOG[nextFoodId];
  const hasKeycard = !!playerState?.hasKeycard;
  const discoveredCode = playerState?.discoveredCode;

  const slotSizeClass = compact ? 'w-7 h-8' : 'w-9 h-10 sm:w-11 sm:h-11';
  const weaponSlotSizeClass = compact ? 'w-8 h-8' : 'w-10 h-10 sm:w-12 sm:h-12';
  const slotBaseClass =
    `relative ${slotSizeClass} rounded-[4px] flex items-center justify-center shrink-0 transition duration-100 touch-manipulation select-none active:scale-95 border-2 shadow-[inset_2px_2px_0_rgba(0,0,0,0.78),inset_-2px_-2px_0_rgba(255,255,255,0.08)]`;
  const weaponSlotBaseClass =
    `relative ${weaponSlotSizeClass} rounded-[4px] flex items-center justify-center shrink-0 transition duration-100 touch-manipulation select-none active:scale-95 border-2 shadow-[inset_2px_2px_0_rgba(0,0,0,0.78),inset_-2px_-2px_0_rgba(255,255,255,0.08)]`;

  const totalCarriedGear =
    grenadesCount +
    medkitsCount +
    foodCount +
    (hasKeycard ? 1 : 0) +
    (discoveredCode ? 1 : 0);

  return (
    <div
      className={
        compact
          ? leftHandFire
            ? 'absolute bottom-1.5 left-[176px] right-[216px] flex flex-col items-center gap-0.5 pointer-events-none z-30'
            : 'absolute bottom-1.5 left-[104px] right-[290px] flex flex-col items-center gap-0.5 pointer-events-none z-30'
          : leftHandFire
          ? 'absolute bottom-2.5 sm:bottom-4 left-[196px] right-[236px] lg:left-1/2 lg:right-auto lg:-translate-x-1/2 flex flex-col items-center gap-1 pointer-events-none z-30'
          : 'absolute bottom-2.5 sm:bottom-4 left-[126px] right-[316px] lg:left-1/2 lg:right-auto lg:-translate-x-1/2 flex flex-col items-center gap-1 pointer-events-none z-30'
      }
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div
        className="flex flex-col items-center gap-1 max-w-full origin-bottom"
        style={{
          opacity,
          transform:
            offsetX !== 0 || offsetY !== 0 || scale !== 1
              ? `translate(${offsetX}px, ${offsetY}px) scale(${scale})`
              : undefined,
        }}
      >
      {/* Active Item Caption (Hidden in compact landscape so center sightline stays wide open) */}
      {!compact && (
        <div className={`flex items-center gap-2 px-2.5 py-0.5 rounded bg-neutral-950/85 border text-[10px] font-mono text-neutral-200 shadow-md whitespace-nowrap ${highContrast ? 'border-white/60' : 'border-white/10'}`}>
          <span className={`font-bold ${getRarityTheme(activeWep.rarity).textClass}`}>{activeWep.name}</span>
          {activeWep.category !== 'melee' && (
            <span className="text-neutral-400 tabular-nums">
              {playerState?.ammo ?? activeWep.magazineSize}/{playerState?.reserveAmmo ?? activeWep.reserveAmmo}
            </span>
          )}
        </div>
      )}

      {/* Minecraft-Style Segmented Slot Strip */}
      <div className={`pointer-events-auto max-w-full overflow-x-auto bg-neutral-900/95 backdrop-blur-md border-2 shadow-[0_8px_24px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)] rounded-md ${compact ? 'p-0.5 gap-0.5' : 'p-1 gap-1'} flex items-center ${highContrast ? 'border-white/75' : 'border-neutral-600/80'}`}>
        {/* GUNS (Slots 1-3) + MELEE (Slot 4) */}
        {[
          { slot: 0, key: '1', role: 'PRI', id: slotWepIds[0], empty: !slotWepIds[0] },
          { slot: 1, key: '2', role: 'SEC', id: slotWepIds[1], empty: !slotWepIds[1] },
          { slot: 2, key: '3', role: 'PISTOL', id: slotWepIds[2], empty: !slotWepIds[2] },
          { slot: 3, key: '4', role: 'MELEE', id: slotWepIds[3], empty: !slotWepIds[3] },
        ].map((item) => {
          const isSelected = activeSlot === item.slot;
          const wep = item.id ? WEAPON_CATALOG[item.id] : undefined;
          const rarity = wep ? getRarityTheme(wep.rarity) : null;
          const shortTag = item.id ? getWeaponHotbarShortLabel(item.id) : item.role;

          return (
            <button
              key={item.slot}
              type="button"
              disabled={item.empty}
              onClick={() => onSwitchSlot(item.slot)}
              title={wep ? `[${item.key}] ${wep.name} (${item.role})` : `[${item.key}] Empty`}
              className={`${weaponSlotBaseClass} ${
                isSelected
                  ? 'bg-neutral-700 border-amber-300 shadow-[0_0_0_1px_#fbbf24,inset_2px_2px_0_rgba(255,255,255,0.15)]'
                  : item.empty
                  ? 'bg-neutral-950/90 border-neutral-800 cursor-default'
                  : `bg-neutral-800/95 ${rarity?.borderClass || 'border-neutral-600'} ${rarity?.glowClass || ''} hover:border-neutral-300`
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 text-[7px] sm:text-[8px] font-mono font-black leading-none z-10 ${
                  isSelected ? 'text-amber-300' : 'text-neutral-400'
                }`}
              >
                {item.key}
              </span>
              {rarity && !item.empty && (
                <span
                  className={`absolute top-0.5 right-0.5 text-[7px] font-mono font-black leading-none z-10 ${rarity.textClass}`}
                  title={rarity.label}
                >
                  {rarity.symbol}
                </span>
              )}
              {item.id ? (
                <>
                  <ItemThumbnail itemId={item.id} size="md" className="p-0.5 -mt-1.5" />
                  <span
                    className={`absolute bottom-0 inset-x-0 text-center px-0.5 bg-black/80 text-[6px] sm:text-[7px] font-mono font-black tracking-tighter leading-tight truncate ${
                      isSelected ? 'text-amber-200' : rarity?.textClass || 'text-neutral-200'
                    }`}
                  >
                    {shortTag}
                  </span>
                </>
              ) : (
                <span className="text-[7px] font-mono text-neutral-600 uppercase">{item.role}</span>
              )}
              <span className="sr-only">{wep?.name || item.role}</span>
            </button>
          );
        })}

        <div className="w-[2px] h-7 sm:h-8 bg-neutral-700/80 mx-0.5 shrink-0" />

        {/* GRENADES SLOT */}
        <button
          type="button"
          onClick={onGrenade}
          disabled={grenadesCount <= 0}
          title={grenadesCount > 0 ? `[G] M67 Frag Grenade (x${grenadesCount})` : '[G] No Grenades'}
          className={`${slotBaseClass} ${
            grenadesCount > 0
              ? 'bg-neutral-800/95 border-neutral-600 hover:border-amber-400'
              : 'bg-neutral-950/90 border-neutral-800 cursor-default'
          }`}
        >
          <span className="absolute top-0.5 left-1 text-[8px] font-mono font-black text-neutral-400 leading-none">
            G
          </span>
          <ItemThumbnail itemId="frag_grenade" size="sm" dimmed={grenadesCount <= 0} />
          <span
            className={`absolute bottom-0.5 right-1 text-[9px] font-mono font-black tabular-nums leading-none drop-shadow ${
              grenadesCount > 0 ? 'text-white' : 'text-neutral-600'
            }`}
          >
            {grenadesCount}
          </span>
        </button>

        {/* MEDKIT SLOT */}
        <button
          type="button"
          onClick={onMedkit}
          disabled={medkitsCount <= 0}
          title={medkitsCount > 0 ? `[H] Field Trauma Medkit (x${medkitsCount})` : '[H] No Medkits'}
          className={`${slotBaseClass} ${
            medkitsCount > 0
              ? 'bg-neutral-800/95 border-neutral-600 hover:border-emerald-400'
              : 'bg-neutral-950/90 border-neutral-800 cursor-default'
          }`}
        >
          <span className="absolute top-0.5 left-1 text-[8px] font-mono font-black text-neutral-400 leading-none">
            H
          </span>
          <ItemThumbnail itemId="medkit" size="sm" dimmed={medkitsCount <= 0} />
          <span
            className={`absolute bottom-0.5 right-1 text-[9px] font-mono font-black tabular-nums leading-none drop-shadow ${
              medkitsCount > 0 ? 'text-emerald-300' : 'text-neutral-600'
            }`}
          >
            {medkitsCount}
          </span>
        </button>

        {/* FOOD / DRINK SLOT */}
        <button
          type="button"
          onClick={() => onFood?.()}
          disabled={foodCount <= 0}
          title={
            foodCount > 0 && nextFoodDef
              ? `[X] ${nextFoodDef.name} (+${nextFoodDef.healAmount} HP) (x${foodCount})`
              : '[X] No Rations'
          }
          className={`${slotBaseClass} ${
            foodCount > 0
              ? 'bg-neutral-800/95 border-neutral-600 hover:border-lime-400'
              : 'bg-neutral-950/90 border-neutral-800 cursor-default'
          }`}
        >
          <span className="absolute top-0.5 left-1 text-[8px] font-mono font-black text-neutral-400 leading-none">
            X
          </span>
          <ItemThumbnail itemId={nextFoodId} size="sm" dimmed={foodCount <= 0} />
          <span
            className={`absolute bottom-0.5 right-1 text-[9px] font-mono font-black tabular-nums leading-none drop-shadow ${
              foodCount > 0 ? 'text-lime-300' : 'text-neutral-600'
            }`}
          >
            {foodCount}
          </span>
        </button>

        {/* VAULT KEYCARD SLOT */}
        <button
          type="button"
          onClick={() => onOpenBackpack('card')}
          title={hasKeycard ? 'B-3 Security Keycard (In Backpack)' : 'No Vault Keycard'}
          className={`${slotBaseClass} ${
            hasKeycard
              ? 'bg-emerald-950/80 border-emerald-400/80 hover:border-emerald-300'
              : 'bg-neutral-950/90 border-neutral-800 hover:border-neutral-600'
          }`}
        >
          <span className="absolute top-0.5 left-0.5 text-[7px] font-mono font-black text-neutral-400 leading-none">
            ID
          </span>
          <ItemThumbnail itemId="keycard" size="sm" dimmed={!hasKeycard} />
          <span
            className={`absolute bottom-0.5 right-1 text-[8px] font-mono font-black leading-none ${
              hasKeycard ? 'text-emerald-300' : 'text-neutral-600'
            }`}
          >
            {hasKeycard ? '1' : '0'}
          </span>
        </button>

        {/* CIPHER PAPER SLOT */}
        <button
          type="button"
          onClick={() => onOpenBackpack('cipher')}
          title={discoveredCode ? `Cipher Paper: Code ${discoveredCode}` : 'No Cipher Paper'}
          className={`${slotBaseClass} ${
            discoveredCode
              ? 'bg-amber-950/80 border-amber-400/80 hover:border-amber-300'
              : 'bg-neutral-950/90 border-neutral-800 hover:border-neutral-600'
          }`}
        >
          <span className="absolute top-0.5 left-0.5 text-[7px] font-mono font-black text-neutral-400 leading-none">
            CD
          </span>
          <ItemThumbnail itemId="cipher_paper" size="sm" dimmed={!discoveredCode} />
          {discoveredCode && (
            <span className="absolute bottom-0.5 inset-x-0.5 text-center text-[7px] font-mono font-black text-amber-200 bg-black/75 rounded-[2px] tabular-nums leading-tight">
              {discoveredCode}
            </span>
          )}
        </button>

        <div className="w-[2px] h-7 sm:h-8 bg-neutral-700/80 mx-0.5 shrink-0" />

        {/* VIRTUAL BACKPACK TOGGLE SLOT */}
        <button
          type="button"
          onClick={() => onOpenBackpack()}
          title="Open Virtual Backpack [B / I]"
          className={`${slotBaseClass} bg-amber-950/75 border-amber-500/70 hover:border-amber-300 text-amber-300`}
        >
          <span className="absolute top-0.5 left-1 text-[8px] font-mono font-black text-amber-400 leading-none">
            B
          </span>
          <Backpack className="w-4 h-4 sm:w-5 sm:h-5" />
          <span className="absolute bottom-0.5 right-1 text-[8px] font-mono font-black text-white tabular-nums leading-none">
            {totalCarriedGear}
          </span>
        </button>
      </div>
      </div>
    </div>
  );
};
