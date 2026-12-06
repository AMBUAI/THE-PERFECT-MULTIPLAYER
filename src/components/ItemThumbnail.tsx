import React, { useEffect, useState } from 'react';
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

const VectorItemArt: React.FC<{ itemId: string }> = ({ itemId }) => {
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
    if (itemId === 'tactical_hatchet' || itemId === 'tomahawk' || itemId === 'tactical_axe') {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path d="M16 50 42 24" stroke={itemId === 'tactical_axe' ? '#475569' : '#92400e'} strokeWidth="5.5" strokeLinecap="round" />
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
    if (itemId === 'katana' || itemId === 'wakizashi') {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path d="M12 52 22 42" stroke="#991b1b" strokeWidth="5" strokeLinecap="round" />
          <path d="M20 38 26 44" stroke="#fbbf24" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M23 41Q40 26 53 11l-3 9Q39 33 26 43Z" fill="#e2e8f0" stroke="#f8fafc" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      );
    }
    if (itemId === 'karambit') {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <circle cx="19" cy="44" r="5" stroke="#fbbf24" strokeWidth="3" />
          <path d="M23 40c5-7 13-16 26-18-5 10-11 17-21 21Z" fill="#cbd5e1" stroke="#38bdf8" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    }
    if (itemId === 'kukri' || itemId === 'kora' || itemId === 'khadga' || itemId === 'machete') {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
          <path d="M14 50 24 40" stroke="#78350f" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M23 39c8-9 18-22 28-23-1 11-9 21-22 27Z" fill="#d6d3d1" stroke="#f5f5f4" strokeWidth="1.8" strokeLinejoin="round" />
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
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <rect x="9" y="27" width="42" height="10" rx="2" fill="#4d6b43" stroke="#d9f99d" strokeWidth="2" />
        <path d="M51 25 60 32l-9 7V25Z" fill="#ef4444" stroke="#fecaca" strokeWidth="1.6" />
        <rect x="23" y="37" width="5" height="9" fill="#a8a29e" />
        <rect x="35" y="37" width="4" height="7" fill="#a8a29e" />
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
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path d="M8 33h11l3-4h33v5H36l-3 10H24l1-10H8v-1Z" fill="#9ca3af" stroke="#f8fafc" strokeWidth="1.8" strokeLinejoin="round" />
        <rect x="26" y="35" width="11" height="11" rx="2" fill="#4d6b43" stroke="#bbf7d0" strokeWidth="1.5" />
      </svg>
    );
  }

  if (cat === 'smg') {
    const isCompactGrip = itemId === 'uzi' || itemId === 'mac10' || itemId === 'mp7';
    const isP90 = itemId === 'p90';
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow" fill="none">
        <path
          d={isP90 ? 'M14 31h28l6 4v6H20l-4 7h-6l4-17Z' : 'M14 33l8-5h24v5H34l2 12h-5l-2-12h-5l-2 9h-5l1-9h-4Z'}
          fill="#94a3b8"
          stroke="#e2e8f0"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <rect x={isCompactGrip ? '26' : '30'} y="34" width="4" height="11" rx="1" fill="#38bdf8" />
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
