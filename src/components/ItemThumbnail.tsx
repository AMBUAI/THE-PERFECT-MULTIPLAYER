import React, { useEffect, useState } from 'react';
import { COSMETIC_CATALOG, CosmeticItemDef } from '../../shared/cosmetics.ts';
import { getItemVisualMeta, getUserProvidedImage } from '../game/ItemIconRegistry.ts';
import {
  getCachedItemThumbnail,
  requestItemThumbnail,
  subscribeItemThumbnails,
} from '../game/ItemThumbnailRenderer.ts';

interface ItemThumbnailProps {
  itemId: string;
  customImageUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  dimmed?: boolean;
  className?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<NonNullable<ItemThumbnailProps['size']>, string> = {
  xs: 'w-5 h-5',
  sm: 'w-6 h-6',
  md: 'w-8 h-8',
  lg: 'w-12 h-12',
  xl: 'w-24 h-24',
};

const CosmeticVectorArt: React.FC<{ item: CosmeticItemDef }> = ({ item }) => {
  const { primary, secondary, accent, lens, emissive } = item.colors;
  const stroke = accent || '#e2e8f0';

  if (item.category === 'upper') {
    const isVest = item.archetype.includes('vest') || item.archetype.includes('armor') || item.archetype === 'rig' || item.archetype === 'ghillie_top';
    const isHoodie = item.archetype.includes('hoodie') || item.archetype === 'poncho';
    const isApron = item.archetype === 'apron';
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        {isHoodie && <path d="M24 10c0-3 16-3 16 0l3 7H21l3-7Z" fill={secondary} stroke={stroke} strokeWidth="1.6" />}
        {isApron ? (
          <path d="M22 14h20l3 40H19l3-40Z" fill={primary} stroke={stroke} strokeWidth="2" />
        ) : (
          <path
            d="M19 15l7-4h12l7 4 9 11-7 7-4-4v25H21V29l-4 4-7-7 9-11Z"
            fill={primary}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        )}
        {isVest ? (
          <rect x="24" y="23" width="16" height="17" rx="2" fill={secondary} stroke={accent} strokeWidth="1.6" />
        ) : (
          <path d="M32 14v38" stroke={secondary} strokeWidth="2" />
        )}
        <rect x="26" y="27" width="12" height="4" rx="1" fill={accent} opacity="0.85" />
      </svg>
    );
  }

  if (item.category === 'lower') {
    const isShorts = item.archetype.includes('shorts') || item.archetype === 'swim_trunks';
    const isKilt = item.archetype === 'kilt';
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <rect x="19" y="10" width="26" height="6" rx="1.5" fill={secondary} stroke={stroke} strokeWidth="1.5" />
        {isKilt ? (
          <path d="M19 16h26l6 28H13l6-28Z" fill={primary} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
        ) : isShorts ? (
          <path d="M19 16h26l3 20H35l-3-9-3 9H16l3-20Z" fill={primary} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
        ) : (
          <path d="M19 16h26l3 38H36l-4-22-4 22H16l3-38Z" fill={primary} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
        )}
        <rect x="16" y="26" width="6" height="8" rx="1" fill={secondary} />
        <rect x="42" y="26" width="6" height="8" rx="1" fill={secondary} />
      </svg>
    );
  }

  if (item.category === 'backpack') {
    const isGuitar = item.archetype === 'guitar_case';
    const isWings = item.archetype.includes('wings');
    const isJetpack = item.archetype === 'jetpack';
    if (isWings) {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path d="M31 28C22 14 9 14 7 24c4 10 12 18 24 14 12 4 20-4 24-14-2-10-15-10-24 4Z" fill={primary} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
          <circle cx="32" cy="30" r="4" fill={accent} />
        </svg>
      );
    }
    if (isGuitar) {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path d="M27 9h10l1 16c6 3 8 10 5 17 2 7-3 14-11 14s-13-7-11-14c-3-7-1-14 5-17l1-16Z" fill={primary} stroke={stroke} strokeWidth="2" />
          <rect x="29" y="13" width="6" height="22" rx="1" fill={secondary} />
        </svg>
      );
    }
    if (isJetpack) {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <rect x="17" y="14" width="11" height="32" rx="5" fill={primary} stroke={stroke} strokeWidth="2" />
          <rect x="36" y="14" width="11" height="32" rx="5" fill={primary} stroke={stroke} strokeWidth="2" />
          <rect x="26" y="20" width="12" height="16" rx="2" fill={secondary} />
          <path d="M20 46l2.5 8 2.5-8M39 46l2.5 8 2.5-8" stroke={emissive || '#38bdf8'} strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path d="M25 14a7 7 0 0 1 14 0" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
        <rect x="16" y="16" width="32" height="38" rx="7" fill={primary} stroke={stroke} strokeWidth="2.2" />
        <rect x="21" y="26" width="22" height="17" rx="3" fill={secondary} stroke={accent} strokeWidth="1.5" />
        <path d="M24 22h16" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (item.category === 'gloves') {
    const isMitten = item.archetype === 'mittens' || item.archetype === 'oven_mitts' || item.archetype === 'boxing_gloves';
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        {isMitten ? (
          <path d="M21 26c0-9 5-14 12-14s12 5 12 14v21a4 4 0 0 1-4 4H25a4 4 0 0 1-4-4V26Zm0 10-6-5c-2-2 1-6 4-4l4 4" fill={primary} stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
        ) : (
          <path d="M20 30V18a2.5 2.5 0 0 1 5 0v9h2V14a2.5 2.5 0 0 1 5 0v13h2V15a2.5 2.5 0 0 1 5 0v12h2V19a2.5 2.5 0 0 1 5 0v25a7 7 0 0 1-7 7H27a7 7 0 0 1-7-7V30Z" fill={primary} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
        )}
        <rect x="22" y="42" width="22" height="6" rx="2" fill={secondary} />
      </svg>
    );
  }

  if (item.category === 'boots') {
    const isFin = item.archetype === 'flippers';
    if (isFin) {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path d="M24 12h16l7 38-30 2 7-40Z" fill={primary} stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
          <rect x="26" y="14" width="12" height="12" rx="4" fill={secondary} />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path d="M20 14h15v21l14 4a5 5 0 0 1 4 5v5H17V17a3 3 0 0 1 3-3Z" fill={primary} stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
        <rect x="17" y="47" width="36" height="5" rx="2" fill={secondary} stroke={accent} strokeWidth="1.2" />
        <path d="M24 22h8M24 28h8" stroke={accent} strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (item.category === 'headwear') {
    const isCrown = item.archetype === 'crown';
    const isWizard = item.archetype === 'wizard_hat' || item.archetype === 'witch_hat' || item.archetype === 'party_hat';
    const isCap = item.archetype.includes('cap') || item.archetype === 'visor_cap';
    if (isCrown) {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path d="M12 46 10 20l13 11 9-16 9 16 13-11-2 26H12Z" fill={primary} stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="32" cy="36" r="3" fill={secondary} />
        </svg>
      );
    }
    if (isWizard) {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path d="M32 8 18 42h28L32 8Z" fill={primary} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
          <ellipse cx="32" cy="44" rx="22" ry="6" fill={secondary} stroke={stroke} strokeWidth="2" />
        </svg>
      );
    }
    if (isCap) {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path d="M14 36c0-11 8-18 18-18s18 7 18 18H14Z" fill={primary} stroke={stroke} strokeWidth="2.2" />
          <path d="M32 36h22c2 0 3 3 0 4H30l2-4Z" fill={secondary} stroke={stroke} strokeWidth="1.8" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path d="M13 38c0-13 8-22 19-22s19 9 19 22v6H13v-6Z" fill={primary} stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M13 37h38" stroke={secondary} strokeWidth="3" />
      </svg>
    );
  }

  if (item.category === 'mask') {
    const isOni = item.archetype === 'oni_mask' || item.archetype === 'samurai_mempo';
    const isGas = item.archetype === 'cbrn_gas_mask' || item.archetype === 'bio_mask' || item.archetype === 'oxygen_mask';
    const isSkull = item.archetype === 'skull_balaclava';
    if (isOni) {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path d="M20 19l-5-10 9 5M44 19l5-10-9 5" stroke={accent} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M16 20c4-4 28-4 32 0l-3 24c-6 8-20 8-26 0l-3-24Z" fill={primary} stroke={stroke} strokeWidth="2.2" />
          <path d="M22 39l3 5 3-4h8l3 4 3-5" stroke="#fef3c7" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="24" cy="29" r="3" fill={secondary} />
          <circle cx="40" cy="29" r="3" fill={secondary} />
        </svg>
      );
    }
    if (isGas) {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path d="M16 18c4-5 28-5 32 0l-3 26c-6 7-20 7-26 0l-3-26Z" fill={primary} stroke={stroke} strokeWidth="2.2" />
          <circle cx="24" cy="28" r="5" fill={lens || '#38bdf8'} stroke={accent} strokeWidth="1.8" />
          <circle cx="40" cy="28" r="5" fill={lens || '#38bdf8'} stroke={accent} strokeWidth="1.8" />
          <circle cx="32" cy="41" r="6" fill={secondary} stroke={accent} strokeWidth="2" />
          <circle cx="15" cy="40" r="5" fill={secondary} stroke={accent} strokeWidth="1.8" />
          <circle cx="49" cy="40" r="5" fill={secondary} stroke={accent} strokeWidth="1.8" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path d="M16 20c2-8 30-8 32 0v21c0 9-8 14-16 14s-16-5-16-14V20Z" fill={primary} stroke={stroke} strokeWidth="2.2" />
        <rect x="20" y="23" width="24" height="7" rx="3.5" fill={secondary} stroke={accent} strokeWidth="1.4" />
        {isSkull ? (
          <path d="M23 39v6M27 38v8M32 38v8M37 38v8M41 39v6" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
        ) : (
          <rect x="24" y="38" width="16" height="8" rx="3" fill={secondary} stroke={accent} strokeWidth="1.5" />
        )}
      </svg>
    );
  }

  // Goggles / Eyewear / Facewear
  const isNvg = item.archetype.includes('nvg') || item.archetype.includes('thermal');
  const isMask = item.archetype.includes('mask') || item.archetype.includes('gaiter');
  if (isMask) {
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path d="M14 26c6-3 30-3 36 0l-3 20c-6 6-24 6-30 0l-3-20Z" fill={primary} stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
        <circle cx="24" cy="36" r="4" fill={secondary} stroke={accent} strokeWidth="1.5" />
        <circle cx="40" cy="36" r="4" fill={secondary} stroke={accent} strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
      <rect x="9" y="23" width="20" height="16" rx={isNvg ? 8 : 4} fill={lens || secondary} stroke={primary} strokeWidth="3" />
      <rect x="35" y="23" width="20" height="16" rx={isNvg ? 8 : 4} fill={lens || secondary} stroke={primary} strokeWidth="3" />
      <path d="M29 29h6" stroke={accent} strokeWidth="3" strokeLinecap="round" />
      {isNvg && (
        <>
          <circle cx="19" cy="31" r="4" fill={emissive || '#22d3ee'} />
          <circle cx="45" cy="31" r="4" fill={emissive || '#22d3ee'} />
        </>
      )}
    </svg>
  );
};

const VectorItemArt: React.FC<{ itemId: string }> = ({ itemId }) => {
  const cosmetic = COSMETIC_CATALOG[itemId];
  if (cosmetic) {
    return <CosmeticVectorArt item={cosmetic} />;
  }

  const meta = getItemVisualMeta(itemId);

  if (itemId === 'keycard') {
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <rect x="8" y="16" width="48" height="32" rx="4" fill="#064e3b" stroke="#34d399" strokeWidth="2.5" />
        <rect x="8" y="22" width="48" height="7" fill="#022c22" />
        <rect x="14" y="33" width="11" height="8" rx="1.5" fill="#fbbf24" stroke="#fef3c7" strokeWidth="1" />
        <path d="M30 35h18M30 40h12" stroke="#6ee7b7" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="49" cy="25" r="2.2" fill="#34d399" />
      </svg>
    );
  }

  if (itemId === 'cipher_paper') {
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path
          d="M15 10h25l10 10v34a3 3 0 0 1-3 3H15a3 3 0 0 1-3-3V13a3 3 0 0 1 3-3Z"
          fill="#fef3c7"
          stroke="#d97706"
          strokeWidth="2.5"
        />
        <path d="M40 10v10h10" fill="#fde68a" stroke="#d97706" strokeWidth="2" strokeLinejoin="round" />
        <path d="M19 25h18M19 32h23M19 39h20M19 46h13" stroke="#92400e" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="34" y="42" width="11" height="7" rx="1.5" fill="#b45309" />
      </svg>
    );
  }

  if (itemId === 'medkit') {
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path d="M24 14h16v6H24z" fill="#047857" stroke="#6ee7b7" strokeWidth="2" />
        <rect x="10" y="19" width="44" height="33" rx="6" fill="#065f46" stroke="#34d399" strokeWidth="2.5" />
        <rect x="28" y="26" width="8" height="19" rx="1.5" fill="#ecfdf5" />
        <rect x="22.5" y="31.5" width="19" height="8" rx="1.5" fill="#ecfdf5" />
      </svg>
    );
  }

  if (itemId === 'ammo_box') {
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <rect x="10" y="20" width="44" height="31" rx="3" fill="#3f4d36" stroke="#a3b18a" strokeWidth="2.5" />
        <rect x="13" y="15" width="38" height="7" rx="2" fill="#526445" stroke="#a3b18a" strokeWidth="2" />
        <path d="M24 29v14M32 29v14M40 29v14" stroke="#fbbf24" strokeWidth="4" strokeLinecap="round" />
        <path d="M24 27v4M32 27v4M40 27v4" stroke="#fde68a" strokeWidth="3.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (meta.slotCategory === 'grenade') {
    const isSmoke = itemId === 'smoke_grenade';
    const isFlash = itemId === 'flash_grenade';
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <rect x="26" y="11" width="12" height="7" rx="2" fill="#9ca3af" stroke="#e5e7eb" strokeWidth="1.5" />
        <path d="M38 14h6l4 10" stroke="#d1d5db" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="22" cy="14" r="3.5" stroke="#fbbf24" strokeWidth="2" />
        {isSmoke || isFlash ? (
          <>
            <rect
              x="21"
              y="18"
              width="22"
              height="34"
              rx="4"
              fill={isFlash ? '#1e293b' : '#475569'}
              stroke={isFlash ? '#38bdf8' : '#cbd5e1'}
              strokeWidth="2.5"
            />
            <rect x="21" y="29" width="22" height="7" fill={isFlash ? '#38bdf8' : '#e2e8f0'} />
          </>
        ) : (
          <>
            <ellipse cx="32" cy="36" rx="14" ry="17" fill="#3f5236" stroke="#a3be8c" strokeWidth="2.5" />
            <path d="M19 30h26M18 37h28M20 44h24M32 19v34M25 21v30M39 21v30" stroke="#1e2919" strokeWidth="2" />
          </>
        )}
      </svg>
    );
  }

  if (meta.slotCategory === 'food') {
    if (itemId === 'energy_drink') {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <rect x="21" y="12" width="22" height="41" rx="4" fill="#0f172a" stroke="#22d3ee" strokeWidth="2.5" />
          <path d="M35 20 26 33h7l-3 12 10-14h-7l2-11Z" fill="#22d3ee" />
        </svg>
      );
    }
    if (itemId === 'water_bottle') {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <rect x="26" y="10" width="12" height="6" rx="1.5" fill="#0284c7" stroke="#bae6fd" strokeWidth="1.5" />
          <path
            d="M25 16h14l4 8v27a4 4 0 0 1-4 4H25a4 4 0 0 1-4-4V24l4-8Z"
            fill="#0c4a6e"
            stroke="#38bdf8"
            strokeWidth="2.5"
          />
          <rect x="21" y="31" width="22" height="12" fill="#38bdf8" opacity="0.7" />
        </svg>
      );
    }
    if (itemId === 'coffee_thermos') {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <rect x="24" y="10" width="16" height="8" rx="2" fill="#a16207" stroke="#fde047" strokeWidth="1.5" />
          <rect x="20" y="18" width="24" height="36" rx="4" fill="#451a03" stroke="#d97706" strokeWidth="2.5" />
          <rect x="20" y="29" width="24" height="10" fill="#78350f" />
        </svg>
      );
    }
    if (itemId === 'canned_stew') {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <rect x="17" y="17" width="30" height="33" rx="4" fill="#7f1d1d" stroke="#f87171" strokeWidth="2.5" />
          <ellipse cx="32" cy="17" rx="15" ry="4" fill="#d1d5db" stroke="#9ca3af" strokeWidth="1.5" />
          <rect x="17" y="27" width="30" height="12" fill="#dc2626" />
        </svg>
      );
    }
    if (itemId === 'instant_noodles') {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path d="M16 20h32l-4 32H20l-4-32Z" fill="#9a3412" stroke="#fb923c" strokeWidth="2.5" strokeLinejoin="round" />
          <ellipse cx="32" cy="20" rx="16" ry="4" fill="#fed7aa" stroke="#fb923c" strokeWidth="2" />
          <rect x="19" y="29" width="26" height="10" fill="#f59e0b" />
        </svg>
      );
    }
    if (itemId === 'chocolate_bar') {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <rect x="18" y="12" width="28" height="40" rx="3" fill="#451a03" stroke="#d97706" strokeWidth="2.2" />
          <path d="M18 32h28l-2 20H20l-2-20Z" fill="#991b1b" />
          <path d="M27 12v18M37 12v18M18 21h28" stroke="#78350f" strokeWidth="2" />
        </svg>
      );
    }
    // MRE & Emergency Ration Pack
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path
          d="M17 13h30l2 38H15l2-38Z"
          fill={itemId === 'ration_pack' ? '#3f5236' : '#8a6d46'}
          stroke="#e7d3ad"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path d="M17 18h30M16 46h32" stroke="#d6bc8c" strokeWidth="2" />
        <rect x="22" y="24" width="20" height="14" rx="2" fill="#292524" opacity="0.65" />
        <path d="M26 30h12M28 34h8" stroke="#fde68a" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (meta.slotCategory === 'melee') {
    if (itemId === 'tactical_hatchet') {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path d="M16 50 42 24" stroke="#92400e" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M34 14h16l-2 16-14-4 0-12Z" fill="#cbd5e1" stroke="#f8fafc" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    }
    if (itemId === 'folding_shovel') {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path d="M18 48 40 26" stroke="#78716c" strokeWidth="5" strokeLinecap="round" />
          <path d="M35 16c6-4 14-2 15 4s-5 11-11 10l-4-14Z" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="2" />
        </svg>
      );
    }
    if (itemId === 'crowbar') {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path
            d="M15 47 41 21c4-4 9-3 10 1"
            stroke="#ef4444"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <path d="M15 47l-3 5" stroke="#cbd5e1" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
    }
    if (itemId === 'katana' || itemId === 'wakizashi' || itemId === 'tanto') {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path d="M12 52 22 42" stroke="#991b1b" strokeWidth="5" strokeLinecap="round" />
          <path d="M20 38 26 44" stroke="#fbbf24" strokeWidth="3.5" strokeLinecap="round" />
          <path
            d={itemId === 'tanto' ? 'M23 41 44 20l-2 8-16 15Z' : 'M23 41Q40 26 53 11l-3 9Q39 33 26 43Z'}
            fill="#e2e8f0"
            stroke="#f8fafc"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
    }
    if (itemId === 'kukri' || itemId === 'kora' || itemId === 'khadga' || itemId === 'khunda' || itemId === 'dao' || itemId === 'machete' || itemId === 'bolo') {
      const isBroad = itemId === 'dao' || itemId === 'khunda' || itemId === 'bolo';
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path d="M14 50 24 40" stroke="#78350f" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M21 37 27 43" stroke="#fbbf24" strokeWidth="2.8" strokeLinecap="round" />
          <path
            d={isBroad ? 'M23 39c8-9 20-24 30-24 1 11-7 22-24 28Z' : 'M23 39c8-9 18-22 28-23-1 11-9 21-22 27Z'}
            fill="#d6d3d1"
            stroke="#f5f5f4"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path d="M14 50 26 38" stroke="#44403c" strokeWidth="6" strokeLinecap="round" />
        <path d="M22 34 30 42" stroke="#f59e0b" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M27 37 50 14l-2 9-16 18-5-4Z" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    );
  }

  // Firearm Silhouettes differentiated by weapon category & sub-family
  const cat = meta.weaponCategory;
  if (cat === 'pistol') {
    const isHeavy = itemId === 'desert_eagle';
    const isClassic = itemId === 'm1911' || itemId === 'tt33';
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path
          d={isHeavy ? 'M12 20h40v10H29l-4 18H16l3-18h-7v-10Z' : 'M15 22h33v9H28l-4 17H16l3-17h-4v-9Z'}
          fill={isHeavy ? '#e2e8f0' : isClassic ? '#64748b' : '#94a3b8'}
          stroke="#f8fafc"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {isClassic && <path d="M19 32h7l-2 14h-7Z" fill="#92400e" />}
        <rect x="26" y="31" width="7" height="6" rx="1" stroke="#cbd5e1" strokeWidth="1.5" />
      </svg>
    );
  }

  if (cat === 'sniper' || cat === 'dmr') {
    const isWoodStock = itemId === 'kar98k' || itemId === 'mosin_nagant' || itemId === 'sks' || itemId === 'svd';
    const isHeavy50 = itemId === 'barrett_m82';
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path
          d={isHeavy50 ? 'M5 33h13l4-4h37v5H38l-2 9h-8l1-9H5v-1Z' : 'M6 34h12l4-4h34v4H36l-4 7h-6l1-7H6v-4Z'}
          fill={isWoodStock ? '#92400e' : isHeavy50 ? '#64748b' : '#9ca3af'}
          stroke="#f8fafc"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <rect x="21" y="21" width="16" height="5" rx="2" fill={isHeavy50 ? '#f59e0b' : '#38bdf8'} stroke="#e0f2fe" strokeWidth="1.5" />
        <path d="M25 26v4M33 26v4" stroke="#cbd5e1" strokeWidth="2" />
      </svg>
    );
  }

  if (cat === 'rocket_launcher') {
    const isJavelin = itemId === 'javelin';
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <rect x="9" y="26" width="42" height={isJavelin ? 13 : 10} rx="2" fill="#4d6b43" stroke="#d9f99d" strokeWidth="2" />
        {isJavelin ? (
          <rect x="20" y="19" width="14" height="7" rx="2" fill="#334155" stroke="#38bdf8" strokeWidth="1.5" />
        ) : (
          <path d="M51 25 60 32l-9 7V25Z" fill="#ef4444" stroke="#fecaca" strokeWidth="1.6" />
        )}
        <rect x="23" y="38" width="5" height="9" fill="#a8a29e" />
        <rect x="35" y="38" width="4" height="7" fill="#a8a29e" />
      </svg>
    );
  }

  if (cat === 'grenade_launcher') {
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path d="M8 34h12l4-5h28v7H34l-3 10h-6l1-10H8v-2Z" fill="#9ca3af" stroke="#f8fafc" strokeWidth="1.8" strokeLinejoin="round" />
        <circle cx="31" cy="34" r="7" fill="#374151" stroke="#fbbf24" strokeWidth="1.8" />
        <circle cx="31" cy="34" r="2.2" fill="#f87171" />
      </svg>
    );
  }

  if (cat === 'shotgun') {
    const isTacticalMag = itemId === 'saiga12' || itemId === 'spas12' || itemId === 'keltec_ksg';
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path
          d="M8 38l11-9h35v5H27l-5 8H8v-4Z"
          fill={isTacticalMag ? '#64748b' : '#a8a29e'}
          stroke="#f5f5f4"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <rect x="30" y="33" width="14" height="4" rx="1" fill={isTacticalMag ? '#ef4444' : '#b45309'} />
        {itemId === 'saiga12' && <rect x="28" y="37" width="5" height="9" fill="#334155" />}
      </svg>
    );
  }

  if (cat === 'lmg') {
    const isDp28 = itemId === 'dp28';
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path d="M8 33h11l3-4h33v5H36l-3 10H24l1-10H8v-1Z" fill="#9ca3af" stroke="#f8fafc" strokeWidth="1.8" strokeLinejoin="round" />
        {isDp28 ? (
          <ellipse cx="32" cy="25" rx="11" ry="4" fill="#475569" stroke="#e2e8f0" strokeWidth="1.6" />
        ) : (
          <rect x="26" y="35" width="11" height="11" rx="2" fill="#4d6b43" stroke="#bbf7d0" strokeWidth="1.5" />
        )}
      </svg>
    );
  }

  if (cat === 'smg') {
    const isCompactGrip = itemId === 'uzi' || itemId === 'mac10' || itemId === 'mp7';
    const isP90 = itemId === 'p90';
    const isBizon = itemId === 'pp19_bizon';
    const isVector = itemId === 'kriss_vector';
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path
          d={isP90 ? 'M14 31h28l6 4v6H20l-4 7h-6l4-17Z' : 'M14 33l8-5h24v5H34l2 12h-5l-2-12h-5l-2 9h-5l1-9h-4Z'}
          fill="#94a3b8"
          stroke="#e2e8f0"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {isBizon ? (
          <rect x="30" y="34" width="15" height="5" rx="2" fill="#475569" stroke="#38bdf8" strokeWidth="1.4" />
        ) : isVector ? (
          <path d="M31 33h7l-2 15h-6Z" fill="#38bdf8" />
        ) : (
          <rect x={isCompactGrip ? '26' : '30'} y="34" width="4" height="11" rx="1" fill="#38bdf8" />
        )}
      </svg>
    );
  }

  // Assault Rifle sub-silhouettes (AK wood/curved mag vs Bullpup vs NATO Tactical AR)
  const isAk = itemId === 'ak103' || itemId === 'akm' || itemId === 'galil_ace32';
  const isBullpup = itemId === 'famas' || itemId === 'aug_a3' || itemId === 'qbz95';
  if (isAk) {
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path d="M8 37l11-8h33v5H37c2 5 4 9 6 12l-5 1c-3-4-4-8-6-13h-8l-3 9h-5l2-6H8Z" fill="#b45309" stroke="#fde68a" strokeWidth="1.8" strokeLinejoin="round" />
        <rect x="20" y="29" width="18" height="5" fill="#475569" />
      </svg>
    );
  }
  if (isBullpup) {
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path d="M12 31h38v5H35l-2 10h-6l1-10H19l-2 11h-6l1-16Z" fill="#9ca3af" stroke="#f8fafc" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M22 25h16v4H22Z" fill="#fbbf24" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
      <path
        d="M8 35l10-6h33v5H36l2 11h-6l-3-11h-5l-3 8h-5l2-7H8Z"
        fill="#cbd5e1"
        stroke="#f8fafc"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <rect x="24" y="24" width="9" height="4" rx="1" fill="#fbbf24" />
    </svg>
  );
};

export const ItemThumbnail: React.FC<ItemThumbnailProps> = ({
  itemId,
  customImageUrl,
  size = 'md',
  dimmed = false,
  className = '',
  alt,
}) => {
  const meta = getItemVisualMeta(itemId);
  const resolvedCustomUrl = customImageUrl || getUserProvidedImage(itemId);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const [renderVersion, setRenderVersion] = useState(0);

  useEffect(() => {
    requestItemThumbnail(itemId);
    return subscribeItemThumbnails(() => {
      setRenderVersion((v) => v + 1);
    });
  }, [itemId]);

  const cached3DSnapshot = getCachedItemThumbnail(itemId);
  const activeCustomUrl = resolvedCustomUrl && !failedUrls[resolvedCustomUrl] ? resolvedCustomUrl : null;
  const displayImgUrl = activeCustomUrl || cached3DSnapshot;
  void renderVersion;

  return (
    <div
      className={`relative flex items-center justify-center select-none ${SIZE_CLASSES[size]} ${
        dimmed ? 'opacity-35 grayscale' : ''
      } ${className}`}
    >
      {displayImgUrl ? (
        <img
          src={displayImgUrl}
          alt={alt || meta.name}
          draggable={false}
          onError={() => {
            if (activeCustomUrl && displayImgUrl === activeCustomUrl) {
              setFailedUrls((prev) => ({ ...prev, [activeCustomUrl]: true }));
            }
          }}
          className="w-full h-full object-contain pointer-events-none"
        />
      ) : (
        <VectorItemArt itemId={itemId} />
      )}
    </div>
  );
};
