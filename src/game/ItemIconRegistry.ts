import { LootRarity, WeaponCategory } from '../../shared/types.ts';
import { FOOD_CATALOG, WEAPON_CATALOG } from '../../shared/weapons.ts';
import { COSMETIC_CATALOG, COSMETIC_CATEGORIES } from '../../shared/cosmetics.ts';

export type BackpackSlotCategory =
  | 'gun'
  | 'melee'
  | 'grenade'
  | 'medkit'
  | 'food'
  | 'card'
  | 'cipher'
  | 'ammo'
  | 'cosmetic';

export type ModelRenderSource = 'glb' | 'procedural_3d' | 'custom_image' | 'svg_icon';

export interface ItemVisualMeta {
  id: string;
  name: string;
  shortName: string;
  slotCategory: BackpackSlotCategory;
  categoryLabel: string;
  rarity: LootRarity;
  accentColor: string;
  modelSource: ModelRenderSource;
  weaponCategory?: WeaponCategory;
  healAmount?: number;
  speedBoostMultiplier?: number;
  speedBoostSeconds?: number;
  description: string;
  suggestedImagePath: string;
}

/**
 * Drop your custom 2D PNG/WebP renders of 3D models into `public/images/items/`
 * and register `<itemId>: '/images/items/<filename>.png'` here.
 * Any registered path takes top priority over 3D snapshots and SVG fallbacks.
 */
export const USER_PROVIDED_ITEM_IMAGES: Record<string, string> = {};

const STATIC_ITEM_META: Record<string, Omit<ItemVisualMeta, 'suggestedImagePath'>> = {
  medkit: {
    id: 'medkit',
    name: 'Field Trauma Medkit',
    shortName: 'MEDKIT',
    slotCategory: 'medkit',
    categoryLabel: 'Medical Pouch',
    rarity: 'rare',
    accentColor: '#10b981',
    modelSource: 'glb',
    healAmount: 55,
    description: 'Pressurized trauma pouch restoring +55 HP in the field (max carry 3).',
  },
  ammo_box: {
    id: 'ammo_box',
    name: 'Munitions Ammo Box',
    shortName: 'AMMO',
    slotCategory: 'ammo',
    categoryLabel: 'Munitions',
    rarity: 'uncommon',
    accentColor: '#f59e0b',
    modelSource: 'glb',
    description: 'Caliber-matched reserve ammunition pack feeding your equipped firearm.',
  },
  keycard: {
    id: 'keycard',
    name: 'B-3 Security Keycard',
    shortName: 'KEYCARD',
    slotCategory: 'card',
    categoryLabel: 'Vault Card',
    rarity: 'legendary',
    accentColor: '#34d399',
    modelSource: 'glb',
    description: 'Encrypted Sector B-3 magnetic clearance card. Swipe at the bunker keypad terminal to open the armory vault.',
  },
  cipher_paper: {
    id: 'cipher_paper',
    name: 'Encrypted Cipher Paper',
    shortName: 'CIPHER',
    slotCategory: 'cipher',
    categoryLabel: 'Vault Intel',
    rarity: 'epic',
    accentColor: '#fbbf24',
    modelSource: 'svg_icon',
    description: 'Hand-stamped recon cipher slip containing the 4-digit Sector B-3 vault door override code.',
  },
};

export function getSuggestedImagePath(itemId: string): string {
  return `/images/items/${itemId}.png`;
}

export function getUserProvidedImage(itemId: string): string | undefined {
  return USER_PROVIDED_ITEM_IMAGES[itemId];
}

export function getItemVisualMeta(itemId: string): ItemVisualMeta {
  const customPath = USER_PROVIDED_ITEM_IMAGES[itemId];

  const staticEntry = STATIC_ITEM_META[itemId];
  if (staticEntry) {
    return {
      ...staticEntry,
      modelSource: customPath ? 'custom_image' : staticEntry.modelSource,
      suggestedImagePath: getSuggestedImagePath(itemId),
    };
  }

  const wep = WEAPON_CATALOG[itemId];
  if (wep) {
    let slotCategory: BackpackSlotCategory = 'gun';
    let categoryLabel = 'Firearm';
    if (wep.category === 'melee') {
      slotCategory = 'melee';
      categoryLabel = 'Melee Weapon';
    } else if (wep.category === 'grenade') {
      slotCategory = 'grenade';
      categoryLabel = 'Ordnance';
    } else if (wep.category === 'pistol') {
      categoryLabel = 'Sidearm';
    } else if (wep.category === 'sniper') {
      categoryLabel = 'Sniper Rifle';
    } else if (wep.category === 'shotgun') {
      categoryLabel = 'Shotgun';
    } else if (wep.category === 'smg') {
      categoryLabel = 'Submachine Gun';
    } else if (wep.category === 'lmg') {
      categoryLabel = 'Light Machine Gun';
    } else if (wep.category === 'dmr') {
      categoryLabel = 'Marksman Rifle';
    } else if (wep.category === 'rocket_launcher') {
      categoryLabel = 'Heavy Launcher';
    } else if (wep.category === 'grenade_launcher') {
      categoryLabel = 'Grenade Launcher';
    } else {
      categoryLabel = 'Assault Rifle';
    }

    return {
      id: wep.id,
      name: wep.name,
      shortName: wep.name.split(' ')[0].toUpperCase(),
      slotCategory,
      categoryLabel,
      rarity: wep.rarity,
      accentColor:
        wep.category === 'melee'
          ? '#fb923c'
          : wep.category === 'grenade' || wep.category === 'rocket_launcher' || wep.category === 'grenade_launcher'
          ? '#f87171'
          : '#fbbf24',
      modelSource: customPath ? 'custom_image' : 'procedural_3d',
      weaponCategory: wep.category,
      description: wep.description,
      suggestedImagePath: getSuggestedImagePath(wep.id),
    };
  }

  const food = FOOD_CATALOG[itemId];
  if (food) {
    return {
      id: food.id,
      name: food.name,
      shortName: food.shortName,
      slotCategory: 'food',
      categoryLabel: food.category === 'drink' ? 'Hydration Ration' : 'Field Ration',
      rarity: food.rarity,
      accentColor: food.accentColor,
      modelSource: customPath ? 'custom_image' : food.id === 'mre_ration' ? 'glb' : 'svg_icon',
      healAmount: food.healAmount,
      speedBoostMultiplier: food.speedBoostMultiplier,
      speedBoostSeconds: food.speedBoostSeconds,
      description: food.description,
      suggestedImagePath: getSuggestedImagePath(food.id),
    };
  }

  const cosmetic = COSMETIC_CATALOG[itemId];
  if (cosmetic) {
    const catMeta = COSMETIC_CATEGORIES.find((c) => c.id === cosmetic.category);
    return {
      id: cosmetic.id,
      name: cosmetic.name,
      shortName: cosmetic.name.slice(0, 8).toUpperCase(),
      slotCategory: 'cosmetic',
      categoryLabel: catMeta?.label || 'Operator Cosmetic',
      rarity: cosmetic.rarity,
      accentColor: cosmetic.colors.accent || cosmetic.colors.primary,
      modelSource: customPath ? 'custom_image' : 'procedural_3d',
      description: cosmetic.description,
      suggestedImagePath: getSuggestedImagePath(cosmetic.id),
    };
  }

  return {
    id: itemId,
    name: itemId.replace(/_/g, ' ').toUpperCase(),
    shortName: itemId.slice(0, 6).toUpperCase(),
    slotCategory: 'ammo',
    categoryLabel: 'Supply Item',
    rarity: 'common',
    accentColor: '#9ca3af',
    modelSource: customPath ? 'custom_image' : 'svg_icon',
    description: 'Tactical field supply item.',
    suggestedImagePath: getSuggestedImagePath(itemId),
  };
}

export function getRarityTheme(rarity: LootRarity): {
  label: string;
  symbol: string;
  shortTag: string;
  borderClass: string;
  textClass: string;
  accentBarClass: string;
  glowClass: string;
} {
  switch (rarity) {
    case 'legendary':
      return {
        label: 'LEGENDARY',
        symbol: '★',
        shortTag: 'L',
        borderClass: 'border-amber-400/80',
        textClass: 'text-amber-300',
        accentBarClass: 'bg-amber-400',
        glowClass: 'shadow-[inset_0_0_12px_rgba(251,191,36,0.22)]',
      };
    case 'epic':
      return {
        label: 'EPIC',
        symbol: '✦',
        shortTag: 'E',
        borderClass: 'border-purple-400/75',
        textClass: 'text-purple-300',
        accentBarClass: 'bg-purple-400',
        glowClass: 'shadow-[inset_0_0_12px_rgba(192,132,252,0.2)]',
      };
    case 'rare':
      return {
        label: 'RARE',
        symbol: '◈',
        shortTag: 'R',
        borderClass: 'border-sky-400/75',
        textClass: 'text-sky-300',
        accentBarClass: 'bg-sky-400',
        glowClass: 'shadow-[inset_0_0_12px_rgba(56,189,248,0.18)]',
      };
    case 'uncommon':
      return {
        label: 'UNCOMMON',
        symbol: '◆',
        shortTag: 'U',
        borderClass: 'border-emerald-400/70',
        textClass: 'text-emerald-300',
        accentBarClass: 'bg-emerald-400',
        glowClass: 'shadow-[inset_0_0_10px_rgba(52,211,153,0.16)]',
      };
    default:
      return {
        label: 'COMMON',
        symbol: '•',
        shortTag: 'C',
        borderClass: 'border-neutral-500/70',
        textClass: 'text-neutral-300',
        accentBarClass: 'bg-neutral-400',
        glowClass: '',
      };
  }
}
