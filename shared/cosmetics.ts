/**
 * Expanded Modular Soldier Cosmetic Catalogue (366 individual items across 7 categories)
 * Purely visual customization — grants ZERO gameplay or combat advantages.
 */
import type { CosmeticCategory, CosmeticLoadout, LootRarity } from './types.ts';

export type CosmeticMaterialFinish =
  | 'matte_cloth'
  | 'camo_cloth'
  | 'leather'
  | 'neoprene'
  | 'gloss_plastic'
  | 'brushed_metal'
  | 'knit'
  | 'denim'
  | 'hi_vis'
  | 'ghillie'
  | 'sequin';

export type CosmeticPatternStyle =
  | 'solid'
  | 'woodland'
  | 'desert'
  | 'arctic'
  | 'urban'
  | 'black_ops'
  | 'plaid'
  | 'stripes'
  | 'pinstripe'
  | 'floral'
  | 'polka'
  | 'animal'
  | 'camo_digital'
  | 'hazard'
  | 'racing';

export interface CosmeticItemDef {
  id: string;
  name: string;
  category: CosmeticCategory;
  rarity: LootRarity;
  archetype: string;
  pattern: CosmeticPatternStyle;
  materialFinish: CosmeticMaterialFinish;
  colors: {
    primary: string;
    secondary: string;
    accent: string;
    lens?: string;
    emissive?: string;
  };
  description: string;
  /** Controls which built-in GLB soldier meshes are visible or hidden when worn */
  hideDefaultPlate?: boolean;
  hideDefaultPouches?: boolean;
  hideDefaultHelmet?: boolean;
  hideDefaultSunglasses?: boolean;
  hideDefaultGloves?: boolean;
  hideDefaultBoots?: boolean;
}

export interface CosmeticCategoryMeta {
  id: CosmeticCategory;
  label: string;
  shortLabel: string;
  boneFocus: string;
  cameraY: number;
  cameraDist: number;
  defaultAngle: number;
}

export const COSMETIC_CATEGORIES: CosmeticCategoryMeta[] = [
  { id: 'upper', label: 'Upper Section', shortLabel: 'Upper', boneFocus: 'spineUpper', cameraY: 1.24, cameraDist: 1.65, defaultAngle: 0.25 },
  { id: 'lower', label: 'Lower Section', shortLabel: 'Lower', boneFocus: 'hips', cameraY: 0.58, cameraDist: 1.85, defaultAngle: 0.28 },
  { id: 'backpack', label: 'Backpacks', shortLabel: 'Backpacks', boneFocus: 'spineUpper', cameraY: 1.24, cameraDist: 1.65, defaultAngle: Math.PI - 0.35 },
  { id: 'gloves', label: 'Gloves', shortLabel: 'Gloves', boneFocus: 'hands', cameraY: 1.05, cameraDist: 1.55, defaultAngle: 0.5 },
  { id: 'boots', label: 'Boots & Footwear', shortLabel: 'Boots', boneFocus: 'feet', cameraY: 0.24, cameraDist: 1.35, defaultAngle: 0.42 },
  { id: 'headwear', label: 'Caps & Hats', shortLabel: 'Caps & Hats', boneFocus: 'head', cameraY: 1.66, cameraDist: 1.05, defaultAngle: 0.28 },
  { id: 'goggles', label: 'Goggles & Eye', shortLabel: 'Goggles', boneFocus: 'eyes', cameraY: 1.63, cameraDist: 0.92, defaultAngle: 0.16 },
  { id: 'mask', label: 'Masks (Replaces Monkey Cap)', shortLabel: 'Masks', boneFocus: 'eyes', cameraY: 1.59, cameraDist: 0.9, defaultAngle: 0.14 },
];

export const DEFAULT_COSMETIC_LOADOUT: CosmeticLoadout = {
  upper: null,
  lower: null,
  backpack: null,
  gloves: null,
  boots: null,
  headwear: null,
  goggles: null,
  mask: null,
};

type ItemSpec = {
  name: string;
  archetype: string;
  primary: string;
  secondary: string;
  accent: string;
  rarity?: LootRarity;
  pattern?: CosmeticPatternStyle;
  finish?: CosmeticMaterialFinish;
  lens?: string;
  emissive?: string;
  hidePlate?: boolean;
  hidePouches?: boolean;
  desc?: string;
};

function slugifyId(prefix: string, name: string): string {
  return (
    prefix +
    '_' +
    name
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
  );
}

function buildCategoryItems(
  category: CosmeticCategory,
  idPrefix: string,
  specs: ItemSpec[],
  defaultFinish: CosmeticMaterialFinish
): CosmeticItemDef[] {
  return specs.map((s) => ({
    id: slugifyId(idPrefix, s.name),
    name: s.name,
    category,
    rarity: s.rarity || 'common',
    archetype: s.archetype,
    pattern: s.pattern || 'solid',
    materialFinish: s.finish || defaultFinish,
    colors: {
      primary: s.primary,
      secondary: s.secondary,
      accent: s.accent,
      lens: s.lens,
      emissive: s.emissive,
    },
    description: s.desc || `${s.name} — modular ${category} cosmetic.`,
    hideDefaultPlate: s.hidePlate,
    hideDefaultPouches: s.hidePouches,
  }));
}

const UPPER_SPECS: ItemSpec[] = [
  { name: 'Classic Combat Shirt', archetype: 'combat_shirt', primary: '#4a5d3e', secondary: '#34412b', accent: '#20261b', pattern: 'woodland', hidePlate: true },
  { name: 'Tactical Field Jacket', archetype: 'field_jacket', primary: '#495140', secondary: '#2f362a', accent: '#76694f', pattern: 'woodland', hidePlate: false },
  { name: 'Plate Carrier Vest', archetype: 'plate_carrier', primary: '#45513d', secondary: '#2c3328', accent: '#8c7a56', rarity: 'uncommon', hidePlate: false },
  { name: 'Lightweight Assault Vest', archetype: 'assault_vest', primary: '#394149', secondary: '#23282e', accent: '#64748b', rarity: 'uncommon', hidePlate: false },
  { name: 'Heavy Armoured Vest', archetype: 'heavy_armor', primary: '#2d3238', secondary: '#1c2024', accent: '#94a3b8', rarity: 'rare', hidePlate: false },
  { name: 'Woodland Camouflage Jacket', archetype: 'field_jacket', primary: '#445836', secondary: '#2d3b23', accent: '#5e4933', pattern: 'woodland', hidePlate: true },
  { name: 'Desert Combat Shirt', archetype: 'combat_shirt', primary: '#b59d74', secondary: '#8c7651', accent: '#544530', pattern: 'desert', hidePlate: true },
  { name: 'Arctic Insulated Jacket', archetype: 'puffer_jacket', primary: '#d8e2ec', secondary: '#9fb0c2', accent: '#475569', rarity: 'uncommon', pattern: 'arctic', hidePlate: true },
  { name: 'Urban Tactical Hoodie', archetype: 'hoodie', primary: '#3f444c', secondary: '#262a30', accent: '#9ca3af', rarity: 'uncommon', pattern: 'urban', hidePlate: true },
  { name: 'Sleeveless Combat Top', archetype: 'sleeveless', primary: '#4b5343', secondary: '#31382c', accent: '#1f2937', hidePlate: true },
  { name: 'Long-Sleeve Military Shirt', archetype: 'combat_shirt', primary: '#555d46', secondary: '#3b4130', accent: '#272b20', hidePlate: true },
  { name: 'Reinforced Breacher Jacket', archetype: 'breacher_jacket', primary: '#262b33', secondary: '#161a1f', accent: '#d97706', rarity: 'rare', hidePlate: false },
  { name: 'Reconnaissance Smock', archetype: 'utility_coat', primary: '#4d5d43', secondary: '#36412f', accent: '#78684a', pattern: 'woodland', rarity: 'uncommon', hidePlate: true },
  { name: 'Ghillie Shoulder Wrap', archetype: 'ghillie_wrap', primary: '#4a5f32', secondary: '#677c43', accent: '#3c3123', pattern: 'woodland', finish: 'ghillie', rarity: 'epic', hidePlate: false },
  { name: 'Padded Bomber Jacket', archetype: 'bomber_jacket', primary: '#3b4437', secondary: '#232820', accent: '#d97706', finish: 'leather', rarity: 'rare', hidePlate: true },
  { name: "Medic's Field Jacket", archetype: 'field_jacket', primary: '#3f4d43', secondary: '#e2e8f0', accent: '#dc2626', rarity: 'rare', hidePlate: false },
  { name: 'Tactical Chest Rig', archetype: 'chest_rig', primary: '#8c7a56', secondary: '#4d4432', accent: '#1f2421', rarity: 'uncommon', hidePlate: false },
  { name: 'Waterproof Patrol Shell', archetype: 'raincoat', primary: '#334155', secondary: '#1e293b', accent: '#38bdf8', finish: 'neoprene', rarity: 'uncommon', hidePlate: true },
  { name: 'Rolled-Sleeve Combat Shirt', archetype: 'sleeveless', primary: '#7c6f52', secondary: '#4b4432', accent: '#27272a', pattern: 'desert', hidePlate: true },
  { name: 'Heavy Utility Coat', archetype: 'utility_coat', primary: '#3c4038', secondary: '#252823', accent: '#78716c', rarity: 'uncommon', hidePlate: true },
  { name: 'Scuba Diving Wetsuit Top', archetype: 'wetsuit_top', primary: '#171c22', secondary: '#0ea5e9', accent: '#facc15', finish: 'neoprene', rarity: 'rare', hidePlate: true, hidePouches: true },
  { name: 'Full-Zip Diving Suit Jacket', archetype: 'wetsuit_top', primary: '#1e293b', secondary: '#f97316', accent: '#e2e8f0', finish: 'neoprene', rarity: 'rare', hidePlate: true, hidePouches: true },
  { name: 'Bright Lifeguard Shirt', archetype: 'lifeguard_shirt', primary: '#dc2626', secondary: '#ffffff', accent: '#facc15', rarity: 'uncommon', hidePlate: true, hidePouches: true },
  { name: "Chef's Double-Breasted Jacket", archetype: 'chef_jacket', primary: '#f8fafc', secondary: '#cbd5e1', accent: '#1e293b', rarity: 'rare', hidePlate: true, hidePouches: true },
  { name: 'White Lab Coat', archetype: 'lab_coat', primary: '#f1f5f9', secondary: '#cbd5e1', accent: '#0284c7', rarity: 'rare', hidePlate: true, hidePouches: true },
  { name: 'Firefighter Protective Jacket', archetype: 'firefighter_jacket', primary: '#a16207', secondary: '#fde047', accent: '#94a3b8', pattern: 'hazard', finish: 'hi_vis', rarity: 'epic', hidePlate: true, hidePouches: true },
  { name: 'Construction Safety Vest', archetype: 'safety_vest', primary: '#a3e635', secondary: '#1e293b', accent: '#f8fafc', pattern: 'hazard', finish: 'hi_vis', rarity: 'uncommon', hidePlate: true },
  { name: 'Police Tactical Shirt', archetype: 'police_shirt', primary: '#1e3a5f', secondary: '#0f172a', accent: '#fbbf24', rarity: 'uncommon', hidePlate: false },
  { name: 'Prison Guard Shirt', archetype: 'police_shirt', primary: '#475569', secondary: '#1e293b', accent: '#cbd5e1', rarity: 'uncommon', hidePlate: true },
  { name: 'Pilot Flight Jacket', archetype: 'flight_jacket', primary: '#4b3621', secondary: '#2c1e12', accent: '#fde68a', finish: 'leather', rarity: 'epic', hidePlate: true, hidePouches: true },
  { name: 'Racing Suit Top', archetype: 'racing_top', primary: '#dc2626', secondary: '#f8fafc', accent: '#111827', pattern: 'racing', finish: 'leather', rarity: 'epic', hidePlate: true, hidePouches: true },
  { name: 'Motorcycle Protective Jacket', archetype: 'biker_jacket', primary: '#18181b', secondary: '#71717a', accent: '#ef4444', finish: 'leather', rarity: 'rare', hidePlate: true, hidePouches: true },
  { name: 'Winter Puffer Jacket', archetype: 'puffer_jacket', primary: '#1d4ed8', secondary: '#0f172a', accent: '#e2e8f0', rarity: 'uncommon', hidePlate: true, hidePouches: true },
  { name: 'Raincoat', archetype: 'raincoat', primary: '#eab308', secondary: '#a16207', accent: '#0f172a', finish: 'gloss_plastic', rarity: 'uncommon', hidePlate: true, hidePouches: true },
  { name: 'Poncho', archetype: 'poncho', primary: '#b45309', secondary: '#f59e0b', accent: '#dc2626', pattern: 'stripes', rarity: 'rare', hidePlate: true, hidePouches: true },
  { name: 'Hawaiian Shirt', archetype: 'hawaiian_shirt', primary: '#0ea5e9', secondary: '#fb7185', accent: '#facc15', pattern: 'floral', rarity: 'rare', hidePlate: true, hidePouches: true },
  { name: 'Denim Jacket', archetype: 'denim_jacket', primary: '#2563eb', secondary: '#1e3a8a', accent: '#d97706', finish: 'denim', rarity: 'uncommon', hidePlate: true, hidePouches: true },
  { name: 'Leather Biker Jacket', archetype: 'biker_jacket', primary: '#111827', secondary: '#374151', accent: '#d1d5db', finish: 'leather', rarity: 'rare', hidePlate: true, hidePouches: true },
  { name: 'Varsity Letterman Jacket', archetype: 'letterman_jacket', primary: '#991b1b', secondary: '#f8fafc', accent: '#fbbf24', rarity: 'epic', hidePlate: true, hidePouches: true },
  { name: 'Striped Sailor Shirt', archetype: 'sailor_shirt', primary: '#f8fafc', secondary: '#1d4ed8', accent: '#dc2626', pattern: 'stripes', rarity: 'rare', hidePlate: true, hidePouches: true },
  { name: 'Tuxedo Jacket', archetype: 'tuxedo_jacket', primary: '#0f172a', secondary: '#f8fafc', accent: '#dc2626', rarity: 'legendary', hidePlate: true, hidePouches: true },
  { name: 'Formal Suit Jacket', archetype: 'suit_jacket', primary: '#1e293b', secondary: '#f1f5f9', accent: '#2563eb', pattern: 'pinstripe', rarity: 'epic', hidePlate: true, hidePouches: true },
  { name: 'Retro Tracksuit Top', archetype: 'tracksuit_top', primary: '#7c3aed', secondary: '#22d3ee', accent: '#f472b6', pattern: 'racing', rarity: 'epic', hidePlate: true, hidePouches: true },
  { name: 'Neon Sports Jersey', archetype: 'sports_jersey', primary: '#22c55e', secondary: '#052e16', accent: '#bef264', finish: 'hi_vis', rarity: 'rare', hidePlate: true, hidePouches: true },
  { name: 'Camouflage Poncho', archetype: 'poncho', primary: '#485b35', secondary: '#2f3d23', accent: '#6d583c', pattern: 'woodland', rarity: 'rare', hidePlate: true, hidePouches: true },
  { name: 'Festival Vest', archetype: 'festival_vest', primary: '#ec4899', secondary: '#a855f7', accent: '#fde047', pattern: 'floral', finish: 'sequin', rarity: 'epic', hidePlate: true, hidePouches: true },
  { name: 'Apron', archetype: 'apron', primary: '#92400e', secondary: '#451a03', accent: '#fef3c7', rarity: 'uncommon', hidePlate: true, hidePouches: true },
  { name: "Chef's Apron", archetype: 'apron', primary: '#f8fafc', secondary: '#334155', accent: '#dc2626', pattern: 'stripes', rarity: 'rare', hidePlate: true, hidePouches: true },
  { name: 'Beach Shirt', archetype: 'hawaiian_shirt', primary: '#f59e0b', secondary: '#fef08a', accent: '#06b6d4', pattern: 'floral', rarity: 'uncommon', hidePlate: true, hidePouches: true },
  { name: 'Oversized Graphic T-Shirt', archetype: 'graphic_tee', primary: '#18181b', secondary: '#f43f5e', accent: '#38bdf8', rarity: 'uncommon', hidePlate: true, hidePouches: true },
];

const LOWER_SPECS: ItemSpec[] = [
  { name: 'Standard Combat Trousers', archetype: 'combat_trousers', primary: '#4a5d3e', secondary: '#33402a', accent: '#23291d', pattern: 'woodland' },
  { name: 'Reinforced Tactical Pants', archetype: 'reinforced_pants', primary: '#394047', secondary: '#202429', accent: '#111827', rarity: 'uncommon' },
  { name: 'Cargo Field Trousers', archetype: 'cargo_pants', primary: '#6b6248', secondary: '#4b4532', accent: '#292524', pattern: 'desert' },
  { name: 'Lightweight Recon Pants', archetype: 'combat_trousers', primary: '#525f45', secondary: '#36402d', accent: '#1e293b', pattern: 'camo_digital' },
  { name: 'Heavy Knee-Pad Trousers', archetype: 'kneepad_pants', primary: '#2d333b', secondary: '#161a1f', accent: '#475569', rarity: 'uncommon' },
  { name: 'Woodland Camouflage Trousers', archetype: 'combat_trousers', primary: '#445836', secondary: '#2f3d23', accent: '#5d4a34', pattern: 'woodland' },
  { name: 'Desert Combat Trousers', archetype: 'combat_trousers', primary: '#b59d74', secondary: '#8c7651', accent: '#5e4c33', pattern: 'desert' },
  { name: 'Arctic Insulated Trousers', archetype: 'snow_pants', primary: '#dce6f0', secondary: '#9db0c4', accent: '#475569', pattern: 'arctic', rarity: 'uncommon' },
  { name: 'Urban Patrol Pants', archetype: 'combat_trousers', primary: '#3d424b', secondary: '#23262c', accent: '#94a3b8', pattern: 'urban' },
  { name: 'Ghillie Combat Trousers', archetype: 'ghillie_pants', primary: '#4a5f32', secondary: '#677c43', accent: '#3c3123', pattern: 'woodland', finish: 'ghillie', rarity: 'epic' },
  { name: 'Waterproof Field Pants', archetype: 'snow_pants', primary: '#334155', secondary: '#1e293b', accent: '#0ea5e9', finish: 'neoprene', rarity: 'uncommon' },
  { name: "Mechanic's Utility Trousers", archetype: 'work_pants', primary: '#1e3a8a', secondary: '#172554', accent: '#f59e0b', finish: 'denim' },
  { name: 'Slim-Fit Tactical Trousers', archetype: 'combat_trousers', primary: '#18181b', secondary: '#27272a', accent: '#52525b', pattern: 'black_ops', rarity: 'uncommon' },
  { name: 'Padded Assault Trousers', archetype: 'kneepad_pants', primary: '#444b3c', secondary: '#22261e', accent: '#78716c', rarity: 'rare' },
  { name: 'Paratrooper Combat Pants', archetype: 'reinforced_pants', primary: '#586246', secondary: '#363e2a', accent: '#92400e', rarity: 'rare' },
  { name: 'Scuba Diving Wetsuit Bottoms', archetype: 'wetsuit_bottoms', primary: '#171c22', secondary: '#0ea5e9', accent: '#facc15', finish: 'neoprene', rarity: 'rare', hidePouches: true },
  { name: 'Diving Suit Leggings', archetype: 'base_layer', primary: '#111827', secondary: '#f97316', accent: '#38bdf8', finish: 'neoprene', rarity: 'rare', hidePouches: true },
  { name: 'Lifeguard Shorts', archetype: 'short_shorts', primary: '#dc2626', secondary: '#facc15', accent: '#ffffff', rarity: 'uncommon', hidePouches: true },
  { name: "Chef's Work Trousers", archetype: 'pajama_pants', primary: '#1e293b', secondary: '#f8fafc', accent: '#94a3b8', pattern: 'plaid', rarity: 'rare', hidePouches: true },
  { name: 'Firefighter Protective Trousers', archetype: 'work_pants', primary: '#a16207', secondary: '#fde047', accent: '#cbd5e1', pattern: 'hazard', finish: 'hi_vis', rarity: 'epic', hidePouches: true },
  { name: 'Construction Work Pants', archetype: 'work_pants', primary: '#92400e', secondary: '#78350f', accent: '#facc15', pattern: 'hazard', rarity: 'uncommon' },
  { name: 'Police Uniform Trousers', archetype: 'suit_trousers', primary: '#172554', secondary: '#0f172a', accent: '#60a5fa', pattern: 'pinstripe', rarity: 'uncommon' },
  { name: 'Pilot Flight Suit Trousers', archetype: 'reinforced_pants', primary: '#49583e', secondary: '#2b3624', accent: '#fbbf24', rarity: 'rare' },
  { name: 'Racing Suit Bottoms', archetype: 'racing_bottoms', primary: '#dc2626', secondary: '#f8fafc', accent: '#111827', pattern: 'racing', finish: 'leather', rarity: 'epic', hidePouches: true },
  { name: 'Motorcycle Riding Pants', archetype: 'kneepad_pants', primary: '#18181b', secondary: '#3f3f46', accent: '#ef4444', finish: 'leather', rarity: 'rare', hidePouches: true },
  { name: 'Snow Pants', archetype: 'snow_pants', primary: '#0284c7', secondary: '#e2e8f0', accent: '#0f172a', rarity: 'uncommon', hidePouches: true },
  { name: 'Rainproof Overtrousers', archetype: 'snow_pants', primary: '#eab308', secondary: '#713f12', accent: '#0f172a', finish: 'gloss_plastic', rarity: 'uncommon', hidePouches: true },
  { name: 'Denim Jeans', archetype: 'jeans', primary: '#2563eb', secondary: '#1d4ed8', accent: '#d97706', finish: 'denim', hidePouches: true },
  { name: 'Distressed Jeans', archetype: 'distressed_jeans', primary: '#3b82f6', secondary: '#1e3a8a', accent: '#e2e8f0', finish: 'denim', rarity: 'uncommon', hidePouches: true },
  { name: 'Cargo Shorts', archetype: 'cargo_shorts', primary: '#8c7651', secondary: '#5c4e36', accent: '#292524', hidePouches: true },
  { name: 'Athletic Shorts', archetype: 'short_shorts', primary: '#111827', secondary: '#38bdf8', accent: '#f8fafc', pattern: 'stripes', hidePouches: true },
  { name: 'Track Pants', archetype: 'track_pants', primary: '#0f172a', secondary: '#f8fafc', accent: '#ef4444', pattern: 'racing', rarity: 'uncommon', hidePouches: true },
  { name: 'Tracksuit Bottoms', archetype: 'track_pants', primary: '#7c3aed', secondary: '#22d3ee', accent: '#f472b6', pattern: 'racing', rarity: 'epic', hidePouches: true },
  { name: 'Beach Shorts', archetype: 'cargo_shorts', primary: '#06b6d4', secondary: '#fde047', accent: '#fb7185', pattern: 'floral', rarity: 'uncommon', hidePouches: true },
  { name: 'Board Shorts', archetype: 'cargo_shorts', primary: '#f97316', secondary: '#14b8a6', accent: '#fef08a', pattern: 'stripes', rarity: 'uncommon', hidePouches: true },
  { name: 'Sailor Trousers', archetype: 'sailor_trousers', primary: '#f8fafc', secondary: '#1e3a8a', accent: '#cbd5e1', rarity: 'rare', hidePouches: true },
  { name: 'Formal Suit Trousers', archetype: 'suit_trousers', primary: '#0f172a', secondary: '#1e293b', accent: '#94a3b8', pattern: 'pinstripe', rarity: 'epic', hidePouches: true },
  { name: 'Checked Pajama Pants', archetype: 'pajama_pants', primary: '#dc2626', secondary: '#1e293b', accent: '#f8fafc', pattern: 'plaid', rarity: 'rare', hidePouches: true },
  { name: 'Striped Trousers', archetype: 'suit_trousers', primary: '#334155', secondary: '#f8fafc', accent: '#fbbf24', pattern: 'stripes', rarity: 'rare', hidePouches: true },
  { name: 'Clown Trousers', archetype: 'clown_trousers', primary: '#ec4899', secondary: '#facc15', accent: '#38bdf8', pattern: 'polka', rarity: 'legendary', hidePouches: true },
  { name: 'Traditional Harem Pants', archetype: 'harem_pants', primary: '#7e22ce', secondary: '#f59e0b', accent: '#fef08a', rarity: 'epic', hidePouches: true },
  { name: 'Utility Kilt', archetype: 'utility_kilt', primary: '#b91c1c', secondary: '#14532d', accent: '#111827', pattern: 'plaid', rarity: 'legendary', hidePouches: true },
  { name: 'Camouflage Shorts', archetype: 'cargo_shorts', primary: '#4b5f39', secondary: '#334226', accent: '#6d5a3b', pattern: 'woodland', hidePouches: true },
  { name: 'Knee-Length Workwear', archetype: 'cargo_shorts', primary: '#475569', secondary: '#1e293b', accent: '#f59e0b', hidePouches: true },
  { name: 'Ghillie Leg Wraps', archetype: 'ghillie_leg_wraps', primary: '#4f6336', secondary: '#748a4c', accent: '#3c3123', pattern: 'woodland', finish: 'ghillie', rarity: 'epic' },
  { name: 'Thermal Base-Layer Pants', archetype: 'base_layer', primary: '#27272a', secondary: '#3f3f46', accent: '#38bdf8', finish: 'knit', hidePouches: true },
];

const BACKPACK_SPECS: ItemSpec[] = [
  { name: 'Compact Daypack', archetype: 'compact_daypack', primary: '#4a5540', secondary: '#2f3628', accent: '#18181b' },
  { name: 'Standard Assault Backpack', archetype: 'assault_pack', primary: '#4c5e3e', secondary: '#34412b', accent: '#8c7a56', pattern: 'woodland' },
  { name: 'Large Rucksack', archetype: 'large_rucksack', primary: '#3d4d34', secondary: '#283322', accent: '#a16207', rarity: 'uncommon' },
  { name: 'MOLLE Tactical Pack', archetype: 'molle_pack', primary: '#374151', secondary: '#1f2937', accent: '#9ca3af', pattern: 'urban', rarity: 'uncommon' },
  { name: 'Radio Operator Backpack', archetype: 'radio_pack', primary: '#3f4a3c', secondary: '#1e293b', accent: '#38bdf8', emissive: '#22c55e', rarity: 'rare' },
  { name: 'Medic Backpack', archetype: 'medic_pack', primary: '#dc2626', secondary: '#f8fafc', accent: '#991b1b', rarity: 'rare' },
  { name: 'Hydration Pack', archetype: 'hydration_pack', primary: '#1e293b', secondary: '#0ea5e9', accent: '#94a3b8', rarity: 'uncommon' },
  { name: 'Ammunition Carrier Pack', archetype: 'ammo_pack', primary: '#4b5336', secondary: '#b45309', accent: '#fbbf24', rarity: 'rare' },
  { name: 'Recon Slimline Pack', archetype: 'hydration_pack', primary: '#363b42', secondary: '#1f2429', accent: '#64748b' },
  { name: 'Heavy Expedition Pack', archetype: 'large_rucksack', primary: '#854d0e', secondary: '#451a03', accent: '#cbd5e1', rarity: 'rare' },
  { name: 'Waterproof Roll-Top Pack', archetype: 'roll_top_pack', primary: '#0f766e', secondary: '#134e4a', accent: '#5eead4', finish: 'neoprene', rarity: 'uncommon' },
  { name: 'Paratrooper Jump Pack', archetype: 'jump_pack', primary: '#49523d', secondary: '#2f3627', accent: '#d97706', rarity: 'rare' },
  { name: 'Utility Frame Backpack', archetype: 'frame_pack', primary: '#78716c', secondary: '#44403c', accent: '#f59e0b', finish: 'brushed_metal', rarity: 'uncommon' },
  { name: 'Compact Survival Pack', archetype: 'compact_daypack', primary: '#ea580c', secondary: '#1e293b', accent: '#fef08a', rarity: 'uncommon' },
  { name: 'Breacher Equipment Pack', archetype: 'molle_pack', primary: '#18181b', secondary: '#3f3f46', accent: '#ef4444', rarity: 'rare' },
  { name: 'Scuba Air-Tank Backpack', archetype: 'scuba_tank', primary: '#eab308', secondary: '#111827', accent: '#cbd5e1', finish: 'brushed_metal', rarity: 'epic' },
  { name: 'Twin Diving Cylinder Set', archetype: 'twin_scuba_tank', primary: '#e2e8f0', secondary: '#0ea5e9', accent: '#1e293b', finish: 'brushed_metal', rarity: 'legendary' },
  { name: 'Beach Cooler Backpack', archetype: 'cooler_pack', primary: '#0284c7', secondary: '#0369a1', accent: '#38bdf8', finish: 'gloss_plastic', rarity: 'rare' },
  { name: "Chef's Ingredient Pack", archetype: 'picnic_basket', primary: '#f8fafc', secondary: '#e2e8f0', accent: '#94a3b8', rarity: 'rare' },
  { name: 'Toolbox Backpack', archetype: 'toolbox_pack', primary: '#dc2626', secondary: '#14171c', accent: '#14171c', finish: 'brushed_metal', rarity: 'rare' },
  { name: 'Firefighter Rescue Pack', archetype: 'scuba_tank', primary: '#dc2626', secondary: '#facc15', accent: '#94a3b8', finish: 'hi_vis', rarity: 'epic' },
  { name: 'Pilot Flight Pack', archetype: 'jump_pack', primary: '#3f5237', secondary: '#1e293b', accent: '#f59e0b', rarity: 'rare' },
  { name: 'Camera Gear Backpack', archetype: 'camera_pack', primary: '#1e293b', secondary: '#475569', accent: '#38bdf8', rarity: 'rare' },
  { name: 'School Backpack', archetype: 'school_pack', primary: '#2563eb', secondary: '#1e40af', accent: '#fde047', rarity: 'common' },
  { name: 'Canvas Bookbag', archetype: 'school_pack', primary: '#a16207', secondary: '#78350f', accent: '#f59e0b', rarity: 'common' },
  { name: 'Drawstring Gym Bag', archetype: 'drawstring_bag', primary: '#0f172a', secondary: '#22c55e', accent: '#f8fafc', rarity: 'common' },
  { name: 'Sports Duffel Bag', archetype: 'duffel_bag', primary: '#b91c1c', secondary: '#111827', accent: '#f8fafc', pattern: 'racing', rarity: 'uncommon' },
  { name: 'Hiking Pack', archetype: 'large_rucksack', primary: '#15803d', secondary: '#064e3b', accent: '#fb923c', rarity: 'uncommon' },
  { name: 'Roller Travel Pack', archetype: 'roller_pack', primary: '#334155', secondary: '#0f172a', accent: '#f59e0b', finish: 'gloss_plastic', rarity: 'rare' },
  { name: 'Hard-Shell Tech Backpack', archetype: 'hardshell_tech', primary: '#0f172a', secondary: '#334155', accent: '#38bdf8', finish: 'gloss_plastic', rarity: 'epic' },
  { name: 'Futuristic LED Backpack', archetype: 'led_pack', primary: '#0f172a', secondary: '#1e1b4b', accent: '#22d3ee', emissive: '#22d3ee', finish: 'gloss_plastic', rarity: 'legendary' },
  { name: 'Rocket Pack Costume', archetype: 'rocket_pack', primary: '#dc2626', secondary: '#e2e8f0', accent: '#f97316', emissive: '#fb923c', finish: 'brushed_metal', rarity: 'legendary' },
  { name: 'Jetpack Costume', archetype: 'jetpack', primary: '#94a3b8', secondary: '#1e293b', accent: '#38bdf8', emissive: '#38bdf8', finish: 'brushed_metal', rarity: 'legendary' },
  { name: 'Parachute Pack', archetype: 'parachute_pack', primary: '#f97316', secondary: '#f8fafc', accent: '#1e293b', rarity: 'epic' },
  { name: 'Sleeping-Bag Roll Pack', archetype: 'bedroll_pack', primary: '#3f5f3c', secondary: '#b45309', accent: '#e7d3ad', rarity: 'uncommon' },
  { name: 'Fishing Gear Pack', archetype: 'fishing_pack', primary: '#4d6b53', secondary: '#78350f', accent: '#38bdf8', rarity: 'rare' },
  { name: 'Picnic Basket Backpack', archetype: 'picnic_basket', primary: '#b45309', secondary: '#dc2626', accent: '#f8fafc', pattern: 'plaid', rarity: 'epic' },
  { name: 'Delivery Backpack', archetype: 'delivery_pack', primary: '#16a34a', secondary: '#f8fafc', accent: '#15803d', finish: 'gloss_plastic', rarity: 'epic' },
  { name: 'Pizza Delivery Box', archetype: 'pizza_box', primary: '#dc2626', secondary: '#fef08a', accent: '#16a34a', finish: 'gloss_plastic', rarity: 'legendary' },
  { name: 'Stuffed Animal Backpack', archetype: 'plush_pack', primary: '#d97706', secondary: '#fef3c7', accent: '#78350f', finish: 'knit', rarity: 'legendary' },
  { name: 'Miniature Pet Carrier', archetype: 'pet_carrier', primary: '#0284c7', secondary: '#f8fafc', accent: '#fb7185', finish: 'gloss_plastic', rarity: 'legendary' },
  { name: 'Treasure Chest Backpack', archetype: 'treasure_chest', primary: '#78350f', secondary: '#fbbf24', accent: '#fde047', rarity: 'legendary' },
  { name: 'Guitar Gig Bag', archetype: 'guitar_bag', primary: '#18181b', secondary: '#dc2626', accent: '#fbbf24', finish: 'leather', rarity: 'epic' },
  { name: 'Skateboard Carrier Pack', archetype: 'skateboard_pack', primary: '#1e293b', secondary: '#a855f7', accent: '#22d3ee', rarity: 'epic' },
  { name: 'Emergency Supply Pack', archetype: 'medic_pack', primary: '#f59e0b', secondary: '#f8fafc', accent: '#dc2626', finish: 'hi_vis', rarity: 'rare' },
];

const GLOVE_SPECS: ItemSpec[] = [
  { name: 'Standard Tactical Gloves', archetype: 'tactical_gloves', primary: '#22262c', secondary: '#14171a', accent: '#4b5563' },
  { name: 'Fingerless Combat Gloves', archetype: 'fingerless_gloves', primary: '#2d3138', secondary: '#181b1f', accent: '#d6a37a' },
  { name: 'Reinforced Knuckle Gloves', archetype: 'knuckle_gloves', primary: '#1f2937', secondary: '#111827', accent: '#9ca3af', rarity: 'uncommon' },
  { name: 'Heavy-Duty Assault Gloves', archetype: 'heavy_gauntlet', primary: '#374151', secondary: '#1f2937', accent: '#d97706', rarity: 'rare' },
  { name: 'Lightweight Recon Gloves', archetype: 'tactical_gloves', primary: '#49563e', secondary: '#2f3828', accent: '#1e293b' },
  { name: 'Padded Mechanic Gloves', archetype: 'knuckle_gloves', primary: '#b91c1c', secondary: '#18181b', accent: '#e2e8f0', rarity: 'uncommon' },
  { name: 'Leather Patrol Gloves', archetype: 'tactical_gloves', primary: '#3b2416', secondary: '#21130b', accent: '#a16207', finish: 'leather' },
  { name: 'Waterproof Cold-Weather Gloves', archetype: 'heavy_gauntlet', primary: '#cbd5e1', secondary: '#64748b', accent: '#0f172a', pattern: 'arctic', rarity: 'uncommon' },
  { name: 'Fire-Resistant Gloves', archetype: 'heavy_gauntlet', primary: '#a16207', secondary: '#451a03', accent: '#fde047', rarity: 'rare' },
  { name: 'Full-Finger Shooting Gloves', archetype: 'tactical_gloves', primary: '#78674c', secondary: '#4d412e', accent: '#18181b', pattern: 'desert' },
  { name: 'Wrist-Support Combat Gloves', archetype: 'wrist_support', primary: '#18181b', secondary: '#dc2626', accent: '#71717a', rarity: 'uncommon' },
  { name: 'Camouflage Field Gloves', archetype: 'tactical_gloves', primary: '#445836', secondary: '#2d3b23', accent: '#5d4933', pattern: 'woodland' },
  { name: 'Scuba Diving Neoprene Gloves', archetype: 'neoprene_gloves', primary: '#111827', secondary: '#0ea5e9', accent: '#facc15', finish: 'neoprene', rarity: 'rare' },
  { name: 'Thick Diving Gloves', archetype: 'neoprene_gloves', primary: '#1e293b', secondary: '#f97316', accent: '#cbd5e1', finish: 'neoprene', rarity: 'rare' },
  { name: "Chef's Oven Mitts", archetype: 'oven_mitts', primary: '#dc2626', secondary: '#f8fafc', accent: '#fbbf24', pattern: 'plaid', rarity: 'epic' },
  { name: "White Chef's Gloves", archetype: 'chef_gloves', primary: '#f8fafc', secondary: '#e2e8f0', accent: '#94a3b8', rarity: 'uncommon' },
  { name: 'Rubber Cleaning Gloves', archetype: 'rubber_gloves', primary: '#facc15', secondary: '#eab308', accent: '#ffffff', finish: 'gloss_plastic', rarity: 'rare' },
  { name: 'Firefighter Gauntlets', archetype: 'heavy_gauntlet', primary: '#78350f', secondary: '#fde047', accent: '#94a3b8', finish: 'hi_vis', rarity: 'epic' },
  { name: 'Construction Work Gloves', archetype: 'knuckle_gloves', primary: '#d97706', secondary: '#78350f', accent: '#334155', finish: 'leather' },
  { name: 'Boxing Gloves', archetype: 'boxing_gloves', primary: '#dc2626', secondary: '#f8fafc', accent: '#7f1d1d', finish: 'leather', rarity: 'legendary' },
  { name: 'MMA Training Gloves', archetype: 'mma_gloves', primary: '#111827', secondary: '#ef4444', accent: '#e2e8f0', finish: 'leather', rarity: 'epic' },
  { name: 'Gardening Gloves', archetype: 'rubber_gloves', primary: '#16a34a', secondary: '#fde68a', accent: '#15803d', pattern: 'floral', rarity: 'uncommon' },
  { name: 'Winter Mittens', archetype: 'winter_mittens', primary: '#b91c1c', secondary: '#f8fafc', accent: '#22c55e', finish: 'knit', pattern: 'stripes', rarity: 'rare' },
  { name: 'Knitted Wool Gloves', archetype: 'knit_gloves', primary: '#475569', secondary: '#cbd5e1', accent: '#94a3b8', finish: 'knit', rarity: 'uncommon' },
  { name: 'Fingerless Wool Mitts', archetype: 'fingerless_gloves', primary: '#7c2d12', secondary: '#d6d3d1', accent: '#d6a37a', finish: 'knit', rarity: 'uncommon' },
  { name: 'Leather Driving Gloves', archetype: 'fingerless_gloves', primary: '#5c2b16', secondary: '#36170b', accent: '#fbbf24', finish: 'leather', rarity: 'rare' },
  { name: 'Motorcycle Racing Gloves', archetype: 'racing_gloves', primary: '#18181b', secondary: '#ef4444', accent: '#f8fafc', pattern: 'racing', finish: 'leather', rarity: 'epic' },
  { name: 'Goalkeeper Gloves', archetype: 'goalkeeper_gloves', primary: '#22c55e', secondary: '#f8fafc', accent: '#0f172a', finish: 'hi_vis', rarity: 'epic' },
  { name: 'Baseball Batting Gloves', archetype: 'racing_gloves', primary: '#f8fafc', secondary: '#2563eb', accent: '#dc2626', rarity: 'rare' },
  { name: 'Bright Party Gloves', archetype: 'chef_gloves', primary: '#ec4899', secondary: '#facc15', accent: '#22d3ee', finish: 'hi_vis', rarity: 'rare' },
  { name: 'Oversized Cartoon Gloves', archetype: 'cartoon_gloves', primary: '#ffffff', secondary: '#cbd5e1', accent: '#111827', rarity: 'legendary' },
  { name: 'Shiny Sequin Gloves', archetype: 'sequin_gloves', primary: '#f59e0b', secondary: '#fef08a', accent: '#ffffff', finish: 'sequin', rarity: 'legendary' },
  { name: 'Robot Mechanical Gloves', archetype: 'robot_gloves', primary: '#94a3b8', secondary: '#334155', accent: '#38bdf8', emissive: '#38bdf8', finish: 'brushed_metal', rarity: 'legendary' },
  { name: 'Futuristic Light-Up Gloves', archetype: 'led_gloves', primary: '#0f172a', secondary: '#1e293b', accent: '#22d3ee', emissive: '#22d3ee', finish: 'gloss_plastic', rarity: 'legendary' },
  { name: 'Clown Gloves', archetype: 'clown_gloves', primary: '#facc15', secondary: '#ec4899', accent: '#38bdf8', pattern: 'polka', rarity: 'legendary' },
  { name: 'Rubber Dishwashing Gloves', archetype: 'rubber_gloves', primary: '#f43f5e', secondary: '#fda4af', accent: '#ffffff', finish: 'gloss_plastic', rarity: 'rare' },
];

const BOOT_SPECS: ItemSpec[] = [
  { name: 'Standard Combat Boots', archetype: 'combat_boots', primary: '#1e1b18', secondary: '#2b2622', accent: '#111827', finish: 'leather' },
  { name: 'Lightweight Tactical Boots', archetype: 'light_tactical_boots', primary: '#78674c', secondary: '#4d412e', accent: '#1f2937' },
  { name: 'Heavy Assault Boots', archetype: 'heavy_boots', primary: '#18181b', secondary: '#27272a', accent: '#64748b', rarity: 'uncommon', finish: 'leather' },
  { name: 'Desert Patrol Boots', archetype: 'light_tactical_boots', primary: '#c2a878', secondary: '#968058', accent: '#54452e', pattern: 'desert' },
  { name: 'Arctic Insulated Boots', archetype: 'snow_boots', primary: '#e2e8f0', secondary: '#94a3b8', accent: '#1e293b', pattern: 'arctic', rarity: 'uncommon' },
  { name: 'Jungle Combat Boots', archetype: 'combat_boots', primary: '#3f5034', secondary: '#1e2418', accent: '#111827', pattern: 'woodland' },
  { name: 'Waterproof Field Boots', archetype: 'rain_boots', primary: '#334155', secondary: '#1e293b', accent: '#0ea5e9', finish: 'neoprene' },
  { name: 'Reinforced Ankle Boots', archetype: 'armored_toe', primary: '#2d3138', secondary: '#181a1f', accent: '#94a3b8', rarity: 'uncommon' },
  { name: 'High-Leg Paratrooper Boots', archetype: 'high_paratrooper', primary: '#291d16', secondary: '#17100c', accent: '#a16207', finish: 'leather', rarity: 'rare' },
  { name: 'Stealth Operations Boots', archetype: 'light_tactical_boots', primary: '#0f172a', secondary: '#090d16', accent: '#334155', pattern: 'black_ops', rarity: 'rare' },
  { name: 'Mountain Trekking Boots', archetype: 'trekking_boots', primary: '#78350f', secondary: '#451a03', accent: '#f97316', rarity: 'uncommon' },
  { name: 'Armoured-Toe Utility Boots', archetype: 'armored_toe', primary: '#1f2937', secondary: '#0f172a', accent: '#cbd5e1', finish: 'brushed_metal', rarity: 'rare' },
  { name: 'Scuba Diving Fins', archetype: 'scuba_fins', primary: '#0ea5e9', secondary: '#0f172a', accent: '#facc15', finish: 'neoprene', rarity: 'epic' },
  { name: 'Neoprene Diving Boots', archetype: 'diving_boots', primary: '#18181b', secondary: '#0ea5e9', accent: '#facc15', finish: 'neoprene', rarity: 'rare' },
  { name: 'Beach Sandals', archetype: 'sandals', primary: '#b45309', secondary: '#d6a37a', accent: '#f59e0b', rarity: 'uncommon' },
  { name: 'Flip-Flops', archetype: 'flip_flops', primary: '#06b6d4', secondary: '#facc15', accent: '#ec4899', finish: 'gloss_plastic', rarity: 'rare' },
  { name: 'Rubber Rain Boots', archetype: 'rain_boots', primary: '#eab308', secondary: '#ca8a04', accent: '#1e293b', finish: 'gloss_plastic', rarity: 'uncommon' },
  { name: 'Firefighter Boots', archetype: 'heavy_boots', primary: '#111827', secondary: '#facc15', accent: '#94a3b8', finish: 'hi_vis', rarity: 'epic' },
  { name: 'Construction Safety Boots', archetype: 'armored_toe', primary: '#a16207', secondary: '#713f12', accent: '#18181b', finish: 'leather', rarity: 'uncommon' },
  { name: "Chef's Non-Slip Shoes", archetype: 'dress_shoes', primary: '#18181b', secondary: '#3f3f46', accent: '#f8fafc', finish: 'leather', rarity: 'uncommon' },
  { name: 'Classic Sneakers', archetype: 'sneakers', primary: '#f8fafc', secondary: '#1e293b', accent: '#dc2626', rarity: 'uncommon' },
  { name: 'High-Top Sneakers', archetype: 'high_tops', primary: '#dc2626', secondary: '#f8fafc', accent: '#111827', rarity: 'rare' },
  { name: 'Running Shoes', archetype: 'running_shoes', primary: '#2563eb', secondary: '#bef264', accent: '#f8fafc', rarity: 'uncommon' },
  { name: 'Basketball Shoes', archetype: 'high_tops', primary: '#7c3aed', secondary: '#f8fafc', accent: '#f59e0b', rarity: 'rare' },
  { name: 'Skate Shoes', archetype: 'sneakers', primary: '#18181b', secondary: '#f8fafc', accent: '#a855f7', rarity: 'uncommon' },
  { name: 'Canvas Slip-Ons', archetype: 'sneakers', primary: '#0f172a', secondary: '#f8fafc', accent: '#94a3b8', pattern: 'plaid', rarity: 'uncommon' },
  { name: 'Leather Dress Shoes', archetype: 'dress_shoes', primary: '#27170e', secondary: '#120a05', accent: '#92400e', finish: 'leather', rarity: 'rare' },
  { name: 'Polished Parade Shoes', archetype: 'dress_shoes', primary: '#090d16', secondary: '#1e293b', accent: '#e2e8f0', finish: 'gloss_plastic', rarity: 'rare' },
  { name: 'Cowboy Boots', archetype: 'cowboy_boots', primary: '#78350f', secondary: '#451a03', accent: '#fbbf24', finish: 'leather', rarity: 'epic' },
  { name: 'Motorcycle Boots', archetype: 'heavy_boots', primary: '#111827', secondary: '#374151', accent: '#d1d5db', finish: 'leather', rarity: 'rare' },
  { name: 'Snow Boots', archetype: 'snow_boots', primary: '#1d4ed8', secondary: '#f1f5f9', accent: '#0f172a', rarity: 'uncommon' },
  { name: 'Clown Shoes', archetype: 'clown_shoes', primary: '#dc2626', secondary: '#facc15', accent: '#2563eb', finish: 'gloss_plastic', rarity: 'legendary' },
  { name: 'Oversized Cartoon Shoes', archetype: 'cartoon_shoes', primary: '#facc15', secondary: '#ffffff', accent: '#111827', finish: 'gloss_plastic', rarity: 'legendary' },
  { name: 'Futuristic LED Sneakers', archetype: 'led_sneakers', primary: '#0f172a', secondary: '#e2e8f0', accent: '#22d3ee', emissive: '#22d3ee', rarity: 'legendary' },
  { name: 'Roller Skates', archetype: 'roller_skates', primary: '#ec4899', secondary: '#f8fafc', accent: '#22d3ee', finish: 'gloss_plastic', rarity: 'legendary' },
  { name: 'Ice Skates', archetype: 'ice_skates', primary: '#f8fafc', secondary: '#38bdf8', accent: '#e2e8f0', finish: 'brushed_metal', rarity: 'legendary' },
  { name: 'Wellington Boots', archetype: 'rain_boots', primary: '#15803d', secondary: '#052e16', accent: '#fde047', finish: 'gloss_plastic', rarity: 'uncommon' },
  { name: 'Hiking Sandals', archetype: 'sandals', primary: '#57534e', secondary: '#d6a37a', accent: '#f97316', rarity: 'uncommon' },
  { name: 'Traditional Wooden Clogs', archetype: 'wooden_clogs', primary: '#b45309', secondary: '#78350f', accent: '#fef3c7', rarity: 'epic' },
];

const HEADWEAR_SPECS: ItemSpec[] = [
  { name: 'Standard Military Cap', archetype: 'patrol_cap', primary: '#4a5d3e', secondary: '#33412b', accent: '#1e293b', pattern: 'woodland' },
  { name: 'Tactical Baseball Cap', archetype: 'baseball_cap', primary: '#2d333b', secondary: '#181c21', accent: '#94a3b8' },
  { name: 'Boonie Hat', archetype: 'boonie_hat', primary: '#566443', secondary: '#3a452d', accent: '#27272a', pattern: 'woodland', rarity: 'uncommon' },
  { name: 'Black Knit Beanie', archetype: 'beanie', primary: '#18181b', secondary: '#27272a', accent: '#52525b', finish: 'knit' },
  { name: 'Military Beret', archetype: 'beret', primary: '#991b1b', secondary: '#7f1d1d', accent: '#fbbf24', rarity: 'rare' },
  { name: 'MICH-Style Combat Helmet', archetype: 'mich_helmet', primary: '#49543e', secondary: '#2f3628', accent: '#1f2937' },
  { name: 'FAST-Style Tactical Helmet', archetype: 'fast_helmet', primary: '#7c6f53', secondary: '#453e2e', accent: '#111827', rarity: 'uncommon' },
  { name: 'PASGT-Style Military Helmet', archetype: 'pasgt_helmet', primary: '#445836', secondary: '#2d3b23', accent: '#1e293b', pattern: 'woodland' },
  { name: 'High-Cut Tactical Helmet', archetype: 'high_cut_helmet', primary: '#2b3038', secondary: '#181c20', accent: '#64748b', rarity: 'rare' },
  { name: 'Camouflage Patrol Cap', archetype: 'patrol_cap', primary: '#485b35', secondary: '#2d3a20', accent: '#5e4933', pattern: 'woodland' },
  { name: 'Shemagh-Wrapped Headwear', archetype: 'shemagh_wrap', primary: '#d6c7a9', secondary: '#57534e', accent: '#292524', pattern: 'plaid', rarity: 'rare' },
  { name: 'Cold-Weather Ushanka', archetype: 'ushanka', primary: '#57534e', secondary: '#d6d3d1', accent: '#dc2626', rarity: 'rare' },
  { name: 'Wide-Brim Field Hat', archetype: 'wide_brim', primary: '#6b6248', secondary: '#463f2c', accent: '#292524', pattern: 'desert', rarity: 'uncommon' },
  { name: 'Helmet with Side Rails', archetype: 'rail_helmet', primary: '#1f2937', secondary: '#0f172a', accent: '#38bdf8', emissive: '#38bdf8', rarity: 'rare' },
  { name: 'Birthday Party Cone Hat', archetype: 'party_cone', primary: '#ec4899', secondary: '#facc15', accent: '#38bdf8', pattern: 'polka', rarity: 'epic' },
  { name: 'Birthday Crown Hat', archetype: 'crown', primary: '#facc15', secondary: '#ec4899', accent: '#38bdf8', finish: 'brushed_metal', rarity: 'epic' },
  { name: 'Jester Hat', archetype: 'jester_hat', primary: '#7c3aed', secondary: '#facc15', accent: '#dc2626', rarity: 'legendary' },
  { name: 'Clown Wig and Hat', archetype: 'clown_wig_hat', primary: '#ef4444', secondary: '#38bdf8', accent: '#facc15', rarity: 'legendary' },
  { name: "Chef's Toque", archetype: 'chef_toque', primary: '#ffffff', secondary: '#e2e8f0', accent: '#cbd5e1', rarity: 'rare' },
  { name: "White Chef's Hat", archetype: 'chef_toque', primary: '#f8fafc', secondary: '#cbd5e1', accent: '#334155', rarity: 'uncommon' },
  { name: 'Pirate Tricorn Hat', archetype: 'pirate_tricorn', primary: '#18181b', secondary: '#fbbf24', accent: '#f8fafc', finish: 'leather', rarity: 'legendary' },
  { name: 'Pirate Bandana', archetype: 'bandana', primary: '#dc2626', secondary: '#0f172a', accent: '#f8fafc', pattern: 'polka', rarity: 'rare' },
  { name: 'Cowboy Hat', archetype: 'cowboy_hat', primary: '#78350f', secondary: '#451a03', accent: '#d97706', finish: 'leather', rarity: 'epic' },
  { name: 'Sheriff Hat', archetype: 'cowboy_hat', primary: '#92400e', secondary: '#fbbf24', accent: '#f8fafc', finish: 'leather', rarity: 'epic' },
  { name: 'Ranger Hat', archetype: 'wide_brim', primary: '#5c4d35', secondary: '#362d1e', accent: '#16a34a', rarity: 'rare' },
  { name: 'Safari Explorer Hat', archetype: 'pith_helmet', primary: '#d6c096', secondary: '#8c744c', accent: '#451a03', rarity: 'rare' },
  { name: 'Pith Helmet', archetype: 'pith_helmet', primary: '#e7d8b9', secondary: '#a1865e', accent: '#57534e', rarity: 'rare' },
  { name: "Fisherman's Bucket Hat", archetype: 'bucket_hat', primary: '#8c7651', secondary: '#5c4c33', accent: '#f97316', rarity: 'uncommon' },
  { name: 'Classic Bucket Hat', archetype: 'bucket_hat', primary: '#1e293b', secondary: '#0f172a', accent: '#f8fafc', rarity: 'uncommon' },
  { name: 'Straw Sun Hat', archetype: 'straw_sun_hat', primary: '#eab308', secondary: '#ca8a04', accent: '#dc2626', rarity: 'rare' },
  { name: 'Floppy Beach Hat', archetype: 'straw_sun_hat', primary: '#fde68a', secondary: '#f59e0b', accent: '#06b6d4', rarity: 'rare' },
  { name: 'Lifeguard Cap', archetype: 'baseball_cap', primary: '#dc2626', secondary: '#ffffff', accent: '#facc15', rarity: 'uncommon' },
  { name: 'Sailor Hat', archetype: 'sailor_hat', primary: '#f8fafc', secondary: '#1e3a8a', accent: '#cbd5e1', rarity: 'rare' },
  { name: "Captain's Hat", archetype: 'captain_cap', primary: '#f8fafc', secondary: '#0f172a', accent: '#fbbf24', rarity: 'epic' },
  { name: "Admiral's Cap", archetype: 'captain_cap', primary: '#0f172a', secondary: '#f8fafc', accent: '#facc15', rarity: 'legendary' },
  { name: 'Pilot Aviator Cap', archetype: 'aviator_cap', primary: '#5c3317', secondary: '#331c0c', accent: '#fbbf24', finish: 'leather', rarity: 'epic' },
  { name: 'Flight Helmet', archetype: 'flight_helmet', primary: '#49583e', secondary: '#111827', accent: '#facc15', finish: 'gloss_plastic', rarity: 'epic' },
  { name: 'Astronaut Helmet', archetype: 'astronaut_helmet', primary: '#f8fafc', secondary: '#94a3b8', accent: '#f59e0b', lens: '#fbbf24', finish: 'gloss_plastic', rarity: 'legendary' },
  { name: 'Space Suit Helmet', archetype: 'astronaut_helmet', primary: '#e2e8f0', secondary: '#0284c7', accent: '#22d3ee', lens: '#38bdf8', emissive: '#38bdf8', finish: 'gloss_plastic', rarity: 'legendary' },
  { name: 'Diving Mask and Hood', archetype: 'diving_hood_mask', primary: '#171c22', secondary: '#0ea5e9', accent: '#facc15', lens: '#7dd3fc', finish: 'neoprene', rarity: 'epic' },
  { name: 'Scuba Diving Hood', archetype: 'diving_hood', primary: '#111827', secondary: '#0284c7', accent: '#facc15', finish: 'neoprene', rarity: 'rare' },
  { name: 'Firefighter Helmet', archetype: 'firefighter_helmet', primary: '#dc2626', secondary: '#fbbf24', accent: '#cbd5e1', finish: 'gloss_plastic', rarity: 'epic' },
  { name: 'Police Officer Cap', archetype: 'captain_cap', primary: '#1e3a8a', secondary: '#0f172a', accent: '#fbbf24', rarity: 'rare' },
  { name: 'SWAT Helmet', archetype: 'swat_helmet', primary: '#0f172a', secondary: '#1e293b', accent: '#38bdf8', rarity: 'epic' },
  { name: 'Construction Hard Hat', archetype: 'hard_hat', primary: '#facc15', secondary: '#ca8a04', accent: '#1e293b', finish: 'gloss_plastic', rarity: 'uncommon' },
  { name: 'Yellow Safety Helmet', archetype: 'hard_hat', primary: '#fde047', secondary: '#a16207', accent: '#ffffff', finish: 'gloss_plastic', rarity: 'uncommon' },
  { name: 'Mining Helmet with Lamp', archetype: 'mining_lamp_hat', primary: '#ea580c', secondary: '#1e293b', accent: '#fef08a', emissive: '#fef08a', finish: 'gloss_plastic', rarity: 'epic' },
  { name: 'Motorcycle Full-Face Helmet', archetype: 'moto_full', primary: '#dc2626', secondary: '#111827', accent: '#f8fafc', lens: '#090d16', pattern: 'racing', finish: 'gloss_plastic', rarity: 'epic' },
  { name: 'Motorcycle Open-Face Helmet', archetype: 'moto_open', primary: '#18181b', secondary: '#f8fafc', accent: '#f59e0b', finish: 'gloss_plastic', rarity: 'rare' },
  { name: 'Racing Helmet', archetype: 'moto_full', primary: '#2563eb', secondary: '#f8fafc', accent: '#22d3ee', lens: '#0ea5e9', pattern: 'racing', finish: 'gloss_plastic', rarity: 'epic' },
  { name: 'American Football Helmet', archetype: 'football_helmet', primary: '#b91c1c', secondary: '#f8fafc', accent: '#cbd5e1', finish: 'gloss_plastic', rarity: 'epic' },
  { name: 'Baseball Cap', archetype: 'baseball_cap', primary: '#dc2626', secondary: '#f8fafc', accent: '#1e3a8a', rarity: 'common' },
  { name: 'Snapback Cap', archetype: 'baseball_cap', primary: '#18181b', secondary: '#a855f7', accent: '#22d3ee', rarity: 'uncommon' },
  { name: 'Trucker Cap', archetype: 'baseball_cap', primary: '#0f172a', secondary: '#f8fafc', accent: '#ef4444', rarity: 'common' },
  { name: 'Flat Cap', archetype: 'flat_cap', primary: '#57534e', secondary: '#292524', accent: '#a8a29e', pattern: 'plaid', rarity: 'uncommon' },
  { name: 'Newsboy Cap', archetype: 'flat_cap', primary: '#78350f', secondary: '#451a03', accent: '#d6d3d1', rarity: 'rare' },
  { name: 'Fedora', archetype: 'fedora', primary: '#27272a', secondary: '#18181b', accent: '#dc2626', rarity: 'rare' },
  { name: 'Bowler Hat', archetype: 'bowler_hat', primary: '#18181b', secondary: '#09090b', accent: '#d97706', rarity: 'rare' },
  { name: 'Top Hat', archetype: 'top_hat', primary: '#0f172a', secondary: '#dc2626', accent: '#fbbf24', rarity: 'epic' },
  { name: 'Wizard Hat', archetype: 'wizard_hat', primary: '#4c1d95', secondary: '#7c3aed', accent: '#facc15', emissive: '#a855f7', rarity: 'legendary' },
  { name: 'Witch Hat', archetype: 'wizard_hat', primary: '#18181b', secondary: '#7e22ce', accent: '#fb923c', rarity: 'epic' },
  { name: 'Santa Hat', archetype: 'santa_hat', primary: '#dc2626', secondary: '#ffffff', accent: '#fef2f2', finish: 'knit', rarity: 'epic' },
  { name: 'Elf Hat', archetype: 'elf_hat', primary: '#16a34a', secondary: '#dc2626', accent: '#facc15', finish: 'knit', rarity: 'rare' },
  { name: 'Reindeer Antler Headband', archetype: 'reindeer_antlers', primary: '#78350f', secondary: '#dc2626', accent: '#fde68a', rarity: 'epic' },
  { name: 'Crown', archetype: 'crown', primary: '#fbbf24', secondary: '#f59e0b', accent: '#ef4444', finish: 'brushed_metal', rarity: 'legendary' },
  { name: 'Royal King Crown', archetype: 'crown', primary: '#facc15', secondary: '#991b1b', accent: '#38bdf8', finish: 'brushed_metal', rarity: 'legendary' },
  { name: 'Queen Tiara', archetype: 'tiara', primary: '#e2e8f0', secondary: '#38bdf8', accent: '#f472b6', finish: 'brushed_metal', rarity: 'epic' },
  { name: 'Golden Party Crown', archetype: 'crown', primary: '#fde047', secondary: '#eab308', accent: '#a855f7', finish: 'sequin', rarity: 'epic' },
  { name: 'Flower Crown', archetype: 'flower_crown', primary: '#22c55e', secondary: '#fb7185', accent: '#fde047', rarity: 'rare' },
  { name: 'Flower Garland', archetype: 'flower_crown', primary: '#16a34a', secondary: '#f472b6', accent: '#38bdf8', rarity: 'rare' },
  { name: 'Animal-Ear Headband', archetype: 'cat_ear_hood', primary: '#1e293b', secondary: '#fda4af', accent: '#f8fafc', rarity: 'uncommon' },
  { name: 'Cat-Ear Hood', archetype: 'cat_ear_hood', primary: '#18181b', secondary: '#f472b6', accent: '#e2e8f0', finish: 'knit', rarity: 'epic' },
  { name: 'Bunny-Ear Headband', archetype: 'bunny_ears', primary: '#f8fafc', secondary: '#fda4af', accent: '#e2e8f0', rarity: 'epic' },
  { name: 'Bear-Ear Hat', archetype: 'bear_hat', primary: '#78350f', secondary: '#d97706', accent: '#fef3c7', finish: 'knit', rarity: 'rare' },
  { name: 'Frog Hat', archetype: 'frog_hat', primary: '#22c55e', secondary: '#bef264', accent: '#111827', finish: 'knit', rarity: 'epic' },
  { name: 'Dinosaur Hood', archetype: 'dino_hood', primary: '#15803d', secondary: '#facc15', accent: '#ffffff', rarity: 'legendary' },
  { name: 'Shark Hood', archetype: 'shark_hood', primary: '#64748b', secondary: '#f8fafc', accent: '#ef4444', rarity: 'legendary' },
  { name: 'Duck Hat', archetype: 'duck_hat', primary: '#facc15', secondary: '#f97316', accent: '#111827', rarity: 'epic' },
  { name: 'Panda Hat', archetype: 'panda_hat', primary: '#f8fafc', secondary: '#111827', accent: '#94a3b8', finish: 'knit', rarity: 'epic' },
  { name: 'Crocodile Hat', archetype: 'croc_hat', primary: '#166534', secondary: '#a3e635', accent: '#fef08a', rarity: 'epic' },
  { name: 'Unicorn Hood', archetype: 'unicorn_hood', primary: '#f8fafc', secondary: '#f472b6', accent: '#facc15', emissive: '#f472b6', rarity: 'legendary' },
  { name: 'Dragon Helmet', archetype: 'dragon_helmet', primary: '#991b1b', secondary: '#fbbf24', accent: '#ef4444', emissive: '#fb923c', finish: 'brushed_metal', rarity: 'legendary' },
  { name: 'Viking Helmet', archetype: 'viking_helmet', primary: '#94a3b8', secondary: '#fef3c7', accent: '#78350f', finish: 'brushed_metal', rarity: 'legendary' },
  { name: 'Samurai Kabuto Helmet', archetype: 'samurai_kabuto', primary: '#18181b', secondary: '#dc2626', accent: '#fbbf24', finish: 'brushed_metal', rarity: 'legendary' },
  { name: 'Knight Helmet', archetype: 'knight_helmet', primary: '#cbd5e1', secondary: '#64748b', accent: '#dc2626', finish: 'brushed_metal', rarity: 'legendary' },
  { name: 'Gladiator Helmet', archetype: 'gladiator_helmet', primary: '#b45309', secondary: '#dc2626', accent: '#fbbf24', finish: 'brushed_metal', rarity: 'legendary' },
  { name: 'Roman Centurion Helmet', archetype: 'centurion_helmet', primary: '#cbd5e1', secondary: '#dc2626', accent: '#facc15', finish: 'brushed_metal', rarity: 'legendary' },
  { name: 'Ancient Egyptian Headdress', archetype: 'egyptian_headdress', primary: '#1d4ed8', secondary: '#facc15', accent: '#0f172a', pattern: 'stripes', finish: 'brushed_metal', rarity: 'legendary' },
  { name: 'Turban', archetype: 'turban', primary: '#f8fafc', secondary: '#d97706', accent: '#dc2626', rarity: 'rare' },
  { name: 'Keffiyeh Head Wrap', archetype: 'shemagh_wrap', primary: '#f8fafc', secondary: '#dc2626', accent: '#111827', pattern: 'plaid', rarity: 'rare' },
  { name: 'Bandana', archetype: 'bandana', primary: '#1d4ed8', secondary: '#f8fafc', accent: '#0f172a', rarity: 'common' },
  { name: 'Pirate Skull Bandana', archetype: 'bandana', primary: '#111827', secondary: '#f8fafc', accent: '#ef4444', rarity: 'rare' },
  { name: 'Neon Rave Cap', archetype: 'baseball_cap', primary: '#0f172a', secondary: '#ec4899', accent: '#22d3ee', emissive: '#22d3ee', finish: 'hi_vis', rarity: 'epic' },
  { name: 'LED Cyberpunk Helmet', archetype: 'cyberpunk_helmet', primary: '#0f172a', secondary: '#334155', accent: '#22d3ee', emissive: '#22d3ee', finish: 'gloss_plastic', rarity: 'legendary' },
  { name: 'Retro Gaming Headset', archetype: 'gaming_headset', primary: '#1e293b', secondary: '#ef4444', accent: '#22d3ee', emissive: '#22d3ee', rarity: 'epic' },
  { name: 'Winter Trapper Hat', archetype: 'trapper_hat', primary: '#991b1b', secondary: '#111827', accent: '#d6d3d1', pattern: 'plaid', rarity: 'uncommon' },
  { name: 'Pom-Pom Beanie', archetype: 'pom_beanie', primary: '#2563eb', secondary: '#f8fafc', accent: '#ef4444', finish: 'knit', pattern: 'stripes', rarity: 'uncommon' },
  { name: 'Earflap Hat', archetype: 'trapper_hat', primary: '#15803d', secondary: '#fde68a', accent: '#92400e', finish: 'knit', rarity: 'uncommon' },
  { name: 'Rain Hat', archetype: 'rain_hat', primary: '#eab308', secondary: '#a16207', accent: '#0f172a', finish: 'gloss_plastic', rarity: 'uncommon' },
  { name: "Gardener's Sun Hat", archetype: 'straw_sun_hat', primary: '#d6c096', secondary: '#16a34a', accent: '#fb7185', rarity: 'uncommon' },
  { name: 'Graduation Cap', archetype: 'graduation_cap', primary: '#0f172a', secondary: '#1e293b', accent: '#facc15', rarity: 'epic' },
  { name: 'Party Top Hat', archetype: 'top_hat', primary: '#7c3aed', secondary: '#ec4899', accent: '#facc15', finish: 'sequin', rarity: 'epic' },
];

const GOGGLES_SPECS: ItemSpec[] = [
  { name: 'Clear Tactical Goggles', archetype: 'tactical_goggles', primary: '#1f2937', secondary: '#374151', accent: '#9ca3af', lens: '#e2e8f0' },
  { name: 'Smoke-Lens Protective Goggles', archetype: 'tactical_goggles', primary: '#18181b', secondary: '#27272a', accent: '#52525b', lens: '#1f2937' },
  { name: 'Amber-Lens Shooting Glasses', archetype: 'shooting_glasses', primary: '#1f2937', secondary: '#4b5563', accent: '#f59e0b', lens: '#f59e0b', rarity: 'uncommon' },
  { name: 'Mirrored-Lens Sport Goggles', archetype: 'tactical_goggles', primary: '#0f172a', secondary: '#334155', accent: '#38bdf8', lens: '#38bdf8', rarity: 'uncommon' },
  { name: 'Black Tactical Sunglasses', archetype: 'sunglasses', primary: '#111827', secondary: '#1f2937', accent: '#6b7280', lens: '#090d16' },
  { name: 'Desert Dust Goggles', archetype: 'tactical_goggles', primary: '#8c7651', secondary: '#5c4c33', accent: '#292524', lens: '#fbbf24', pattern: 'desert' },
  { name: 'Arctic Snow Goggles', archetype: 'tactical_goggles', primary: '#e2e8f0', secondary: '#94a3b8', accent: '#0ea5e9', lens: '#38bdf8', pattern: 'arctic', rarity: 'uncommon' },
  { name: 'Full-Seal Combat Goggles', archetype: 'tactical_goggles', primary: '#2d333b', secondary: '#181c20', accent: '#475569', lens: '#64748b', rarity: 'uncommon' },
  { name: 'Flip-Up Night-Vision Goggles', archetype: 'flip_nvg', primary: '#1e293b', secondary: '#475569', accent: '#22c55e', lens: '#22c55e', emissive: '#22c55e', rarity: 'epic' },
  { name: 'Dual-Tube Night-Vision Goggles', archetype: 'dual_nvg', primary: '#0f172a', secondary: '#334155', accent: '#4ade80', lens: '#4ade80', emissive: '#4ade80', rarity: 'legendary' },
  { name: 'Recon Wraparound Eyewear', archetype: 'wraparound_eyewear', primary: '#18181b', secondary: '#3f3f46', accent: '#ef4444', lens: '#ef4444', rarity: 'uncommon' },
  { name: 'Low-Profile Ballistic Glasses', archetype: 'shooting_glasses', primary: '#334155', secondary: '#1e293b', accent: '#94a3b8', lens: '#cbd5e1' },
  { name: 'Scuba Diving Mask', archetype: 'scuba_mask', primary: '#0f172a', secondary: '#0ea5e9', accent: '#facc15', lens: '#bae6fd', rarity: 'rare' },
  { name: 'Full-Face Diving Mask', archetype: 'full_diving_mask', primary: '#1e293b', secondary: '#0284c7', accent: '#f97316', lens: '#7dd3fc', rarity: 'epic' },
  { name: 'Snorkel Mask', archetype: 'snorkel_mask', primary: '#06b6d4', secondary: '#facc15', accent: '#ec4899', lens: '#e0f2fe', rarity: 'rare' },
  { name: 'Swimming Goggles', archetype: 'swim_goggles', primary: '#2563eb', secondary: '#f8fafc', accent: '#0ea5e9', lens: '#38bdf8', rarity: 'uncommon' },
  { name: "Chef's Protective Glasses", archetype: 'shooting_glasses', primary: '#f8fafc', secondary: '#cbd5e1', accent: '#64748b', lens: '#f1f5f9', rarity: 'uncommon' },
  { name: 'Welding Goggles', archetype: 'welding_goggles', primary: '#78350f', secondary: '#475569', accent: '#d97706', lens: '#14532d', finish: 'brushed_metal', rarity: 'rare' },
  { name: 'Aviator Sunglasses', archetype: 'aviator_shades', primary: '#fbbf24', secondary: '#b45309', accent: '#fef08a', lens: '#111827', finish: 'brushed_metal', rarity: 'rare' },
  { name: 'Round Vintage Glasses', archetype: 'round_glasses', primary: '#d97706', secondary: '#78350f', accent: '#fbbf24', lens: '#fef3c7', finish: 'brushed_metal', rarity: 'rare' },
  { name: 'Square Nerd Glasses', archetype: 'nerd_glasses', primary: '#0f172a', secondary: '#f8fafc', accent: '#cbd5e1', lens: '#e2e8f0', rarity: 'rare' },
  { name: 'Thick-Rimmed Glasses', archetype: 'nerd_glasses', primary: '#18181b', secondary: '#3f3f46', accent: '#94a3b8', lens: '#f8fafc', rarity: 'uncommon' },
  { name: 'Monocle', archetype: 'monocle', primary: '#fbbf24', secondary: '#f59e0b', accent: '#fef08a', lens: '#e0f2fe', finish: 'brushed_metal', rarity: 'epic' },
  { name: 'Steampunk Goggles', archetype: 'steampunk_goggles', primary: '#92400e', secondary: '#fbbf24', accent: '#d97706', lens: '#22d3ee', finish: 'brushed_metal', rarity: 'epic' },
  { name: 'Rainbow-Lens Glasses', archetype: 'aviator_shades', primary: '#f472b6', secondary: '#38bdf8', accent: '#facc15', lens: '#ec4899', finish: 'sequin', rarity: 'epic' },
  { name: 'Heart-Shaped Sunglasses', archetype: 'heart_glasses', primary: '#ec4899', secondary: '#f8fafc', accent: '#fda4af', lens: '#be185d', rarity: 'epic' },
  { name: 'Star-Shaped Sunglasses', archetype: 'star_glasses', primary: '#facc15', secondary: '#f97316', accent: '#fef08a', lens: '#f59e0b', rarity: 'epic' },
  { name: 'Oversized Party Glasses', archetype: 'party_glasses', primary: '#22d3ee', secondary: '#a855f7', accent: '#facc15', lens: '#7c3aed', rarity: 'rare' },
  { name: 'Pixel-Shaped Novelty Glasses', archetype: 'pixel_glasses', primary: '#09090b', secondary: '#f8fafc', accent: '#27272a', lens: '#09090b', rarity: 'legendary' },
  { name: '3D Movie Glasses', archetype: 'glasses_3d', primary: '#f8fafc', secondary: '#ef4444', accent: '#3b82f6', lens: '#ef4444', rarity: 'epic' },
  { name: 'Futuristic HUD Visor', archetype: 'hud_visor', primary: '#0f172a', secondary: '#334155', accent: '#38bdf8', lens: '#38bdf8', emissive: '#38bdf8', rarity: 'legendary' },
  { name: 'Neon Cyber Visor', archetype: 'cyber_visor', primary: '#18181b', secondary: '#a855f7', accent: '#22d3ee', lens: '#22d3ee', emissive: '#ec4899', rarity: 'legendary' },
  { name: 'Motorcycle Visor', archetype: 'moto_visor', primary: '#111827', secondary: '#334155', accent: '#ef4444', lens: '#090d16', finish: 'gloss_plastic', rarity: 'rare' },
  { name: 'Racing Helmet Visor', archetype: 'moto_visor', primary: '#1e3a8a', secondary: '#f8fafc', accent: '#facc15', lens: '#0284c7', finish: 'gloss_plastic', rarity: 'rare' },
  { name: 'Clear Face Shield', archetype: 'face_shield', primary: '#e2e8f0', secondary: '#334155', accent: '#94a3b8', lens: '#f8fafc', rarity: 'uncommon' },
  { name: 'Tinted Face Shield', archetype: 'face_shield', primary: '#1f2937', secondary: '#0f172a', accent: '#64748b', lens: '#334155', rarity: 'rare' },
  { name: 'Dust Mask', archetype: 'dust_mask', primary: '#e2e8f0', secondary: '#94a3b8', accent: '#475569', rarity: 'common' },
  { name: 'Tactical Half-Face Mask', archetype: 'half_face_mask', primary: '#18181b', secondary: '#3f3f46', accent: '#94a3b8', rarity: 'uncommon' },
  { name: 'Cloth Bandana Face Cover', archetype: 'bandana_mask', primary: '#dc2626', secondary: '#7f1d1d', accent: '#f8fafc', rarity: 'uncommon' },
  { name: 'Medical Face Mask', archetype: 'medical_mask', primary: '#38bdf8', secondary: '#f8fafc', accent: '#0284c7', rarity: 'common' },
  { name: 'Respirator Mask', archetype: 'respirator_mask', primary: '#1f2937', secondary: '#f59e0b', accent: '#94a3b8', rarity: 'rare' },
  { name: 'Gas Mask', archetype: 'gas_mask', primary: '#18181b', secondary: '#3f4a3c', accent: '#cbd5e1', lens: '#38bdf8', rarity: 'legendary' },
  { name: 'Skull-Print Face Mask', archetype: 'skull_mask', primary: '#111827', secondary: '#f8fafc', accent: '#cbd5e1', rarity: 'epic' },
  { name: 'Winter Neck Gaiter', archetype: 'neck_gaiter', primary: '#334155', secondary: '#cbd5e1', accent: '#0ea5e9', finish: 'knit', rarity: 'uncommon' },
  { name: 'Ski Mask', archetype: 'ski_mask', primary: '#18181b', secondary: '#27272a', accent: '#ef4444', finish: 'knit', rarity: 'rare' },
  { name: 'Clown Nose', archetype: 'clown_nose', primary: '#ef4444', secondary: '#b91c1c', accent: '#fca5a5', finish: 'gloss_plastic', rarity: 'epic' },
  { name: 'Oversized Fake Mustache', archetype: 'fake_mustache', primary: '#451a03', secondary: '#78350f', accent: '#292524', rarity: 'rare' },
  { name: 'Novelty Party Eye Mask', archetype: 'party_eyemask', primary: '#a855f7', secondary: '#facc15', accent: '#f8fafc', finish: 'sequin', rarity: 'rare' },
];

const MASK_SPECS: ItemSpec[] = [
  { name: 'Ghost Skull Balaclava', archetype: 'skull_balaclava', primary: '#14161a', secondary: '#0b0d10', accent: '#f8fafc', rarity: 'rare', desc: 'Matte black balaclava with sculpted bone-white skull jawbone replacing the monkey cap.' },
  { name: 'Arctic Snow Balaclava', archetype: 'camo_balaclava', primary: '#e2e8f0', secondary: '#94a3b8', accent: '#334155', pattern: 'arctic', rarity: 'common', desc: 'Winter snow-camo balaclava with insulated breath grille.' },
  { name: 'Desert Shemagh Mask', archetype: 'shemagh_mask', primary: '#c8b08a', secondary: '#6b5b43', accent: '#292524', pattern: 'desert', rarity: 'uncommon', desc: 'Layered arid desert tactical headwrap covering lower face and neck.' },
  { name: 'Crimson Spec-Ops Balaclava', archetype: 'tactical_balaclava', primary: '#7f1d1d', secondary: '#18181b', accent: '#ef4444', rarity: 'uncommon', desc: 'Deep crimson stealth combat hood with reinforced nose bridge.' },
  { name: 'Carbon Fiber Armored Mask', archetype: 'ballistic_faceplate', primary: '#1f242c', secondary: '#111418', accent: '#64748b', finish: 'gloss_plastic', rarity: 'epic', desc: 'Sculpted ballistic carbon-fiber full-face armor plate with dual intake vents.' },
  { name: 'Titanium Heavy Ballistic Mask', archetype: 'ballistic_faceplate', primary: '#64748b', secondary: '#1e293b', accent: '#cbd5e1', finish: 'brushed_metal', rarity: 'epic', desc: 'Brushed gunmetal steel armored faceplate built for CQB breachers.' },
  { name: 'CBRN Dual-Filter Gas Mask', archetype: 'cbrn_gas_mask', primary: '#181b20', secondary: '#111317', accent: '#84cc16', lens: '#38bdf8', finish: 'neoprene', rarity: 'legendary', desc: 'Full military chemical respirator with twin angled side canisters and voice diaphragm.' },
  { name: 'Stealth Ninja Hood & Mask', archetype: 'ninja_mask', primary: '#0f1115', secondary: '#1e222a', accent: '#94a3b8', rarity: 'rare', desc: 'Midnight shinobi cloth wrap with armored forehead band and crossed face folds.' },
  { name: 'Oni Demon Battle Mask', archetype: 'oni_mask', primary: '#b91c1c', secondary: '#18181b', accent: '#facc15', finish: 'gloss_plastic', rarity: 'legendary', desc: 'Fearsome sculpted Oni demon battle mask with ivory fangs and golden horns.' },
  { name: 'Samurai Mempo Iron Mask', archetype: 'samurai_mempo', primary: '#1c1917', secondary: '#991b1b', accent: '#fbbf24', finish: 'brushed_metal', rarity: 'epic', desc: 'Obsidian iron samurai war mask with articulated throat guard.' },
  { name: 'Cyberpunk Neon Visor Mask', archetype: 'cyber_mask', primary: '#0f172a', secondary: '#1e293b', accent: '#22d3ee', emissive: '#22d3ee', finish: 'gloss_plastic', rarity: 'legendary', desc: 'Futuristic matte-black face shell accented with glowing cyan circuit strips.' },
  { name: 'Pilot High-Altitude Oxygen Mask', archetype: 'oxygen_mask', primary: '#334155', secondary: '#18181b', accent: '#94a3b8', finish: 'neoprene', rarity: 'rare', desc: 'Contoured combat aviator oxygen mask with ribbed breathing hose.' },
  { name: 'Urban Digital Recon Mask', archetype: 'camo_balaclava', primary: '#475569', secondary: '#1e293b', accent: '#cbd5e1', pattern: 'camo_digital', rarity: 'common', desc: 'Digital slate tactical balaclava with ventilated mesh mouth panel.' },
  { name: 'Midnight Chrome Hockey Mask', archetype: 'hockey_mask', primary: '#cbd5e1', secondary: '#18181b', accent: '#dc2626', finish: 'brushed_metal', rarity: 'epic', desc: 'Curved brushed-chrome ballistic goalie mask with crimson forehead stripe.' },
  { name: 'Hazard Bio-Containment Mask', archetype: 'bio_mask', primary: '#eab308', secondary: '#18181b', accent: '#facc15', pattern: 'hazard', finish: 'gloss_plastic', rarity: 'rare', desc: 'High-visibility yellow-and-black quarantine respirator with twin side cartridges.' },
];

export const COSMETIC_ITEMS_LIST: CosmeticItemDef[] = [
  ...buildCategoryItems('upper', 'upper', UPPER_SPECS, 'matte_cloth'),
  ...buildCategoryItems('lower', 'lower', LOWER_SPECS, 'matte_cloth'),
  ...buildCategoryItems('backpack', 'pack', BACKPACK_SPECS, 'matte_cloth'),
  ...buildCategoryItems('gloves', 'gloves', GLOVE_SPECS, 'leather'),
  ...buildCategoryItems('boots', 'boots', BOOT_SPECS, 'leather'),
  ...buildCategoryItems('headwear', 'head', HEADWEAR_SPECS, 'matte_cloth'),
  ...buildCategoryItems('goggles', 'goggles', GOGGLES_SPECS, 'gloss_plastic'),
  ...buildCategoryItems('mask', 'mask', MASK_SPECS, 'matte_cloth'),
];

export const COSMETIC_CATALOG: Record<string, CosmeticItemDef> = Object.fromEntries(
  COSMETIC_ITEMS_LIST.map((item) => [item.id, item])
);

export const COSMETIC_ITEMS_BY_CATEGORY: Record<CosmeticCategory, CosmeticItemDef[]> = {
  upper: COSMETIC_ITEMS_LIST.filter((i) => i.category === 'upper'),
  lower: COSMETIC_ITEMS_LIST.filter((i) => i.category === 'lower'),
  backpack: COSMETIC_ITEMS_LIST.filter((i) => i.category === 'backpack'),
  gloves: COSMETIC_ITEMS_LIST.filter((i) => i.category === 'gloves'),
  boots: COSMETIC_ITEMS_LIST.filter((i) => i.category === 'boots'),
  headwear: COSMETIC_ITEMS_LIST.filter((i) => i.category === 'headwear'),
  goggles: COSMETIC_ITEMS_LIST.filter((i) => i.category === 'goggles'),
  mask: COSMETIC_ITEMS_LIST.filter((i) => i.category === 'mask'),
};

const VALID_COSMETIC_CATEGORIES: CosmeticCategory[] = [
  'upper',
  'lower',
  'backpack',
  'gloves',
  'boots',
  'headwear',
  'goggles',
  'mask',
];

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Strictly validates a CosmeticLoadout payload on client or server:
 * - Rejects unknown IDs, cross-category spoofing, and prototype-pollution keys
 * - Preserves explicit null (meaning intentionally unequipped / Base Camo default)
 * - Falls back to DEFAULT_COSMETIC_LOADOUT entries only when `fallbackToDefaults` is true and slot key was omitted
 */
export function sanitizeCosmeticLoadout(
  raw: unknown,
  fallbackToDefaults: boolean = false
): CosmeticLoadout {
  const result: CosmeticLoadout = {};
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;

  for (const cat of VALID_COSMETIC_CATEGORIES) {
    if (src && Object.prototype.hasOwnProperty.call(src, cat) && !FORBIDDEN_KEYS.has(cat)) {
      const val = src[cat];
      if (val === null) {
        result[cat] = null;
        continue;
      }
      if (typeof val === 'string' && !FORBIDDEN_KEYS.has(val)) {
        const def = COSMETIC_CATALOG[val];
        if (def && def.category === cat) {
          result[cat] = def.id;
          continue;
        }
      }
    }
    if (fallbackToDefaults) {
      result[cat] = DEFAULT_COSMETIC_LOADOUT[cat] ?? null;
    } else if (src === null) {
      result[cat] = DEFAULT_COSMETIC_LOADOUT[cat] ?? null;
    } else {
      result[cat] = null;
    }
  }
  return result;
}

export function serializeCosmeticLoadout(loadout?: CosmeticLoadout | null): string {
  const clean = sanitizeCosmeticLoadout(loadout, false);
  return VALID_COSMETIC_CATEGORIES.map((c) => `${c}:${clean[c] || 'none'}`).join('|');
}

export function countEquippedCosmetics(loadout?: CosmeticLoadout | null): number {
  if (!loadout) return 0;
  let count = 0;
  for (const cat of VALID_COSMETIC_CATEGORIES) {
    if (loadout[cat]) count++;
  }
  return count;
}

export function generateRandomBotCosmeticLoadout(): CosmeticLoadout {
  const tacticalUpper = COSMETIC_ITEMS_BY_CATEGORY.upper;
  const tacticalLower = COSMETIC_ITEMS_BY_CATEGORY.lower;
  const packs = COSMETIC_ITEMS_BY_CATEGORY.backpack;
  const gloves = COSMETIC_ITEMS_BY_CATEGORY.gloves;
  const boots = COSMETIC_ITEMS_BY_CATEGORY.boots;
  const hats = COSMETIC_ITEMS_BY_CATEGORY.headwear;
  const goggles = COSMETIC_ITEMS_BY_CATEGORY.goggles;
  const masks = COSMETIC_ITEMS_BY_CATEGORY.mask;

  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  return {
    upper: pick(tacticalUpper).id,
    lower: pick(tacticalLower).id,
    backpack: Math.random() < 0.72 ? pick(packs).id : null,
    gloves: pick(gloves).id,
    boots: pick(boots).id,
    headwear: Math.random() < 0.85 ? pick(hats).id : null,
    goggles: Math.random() < 0.68 ? pick(goggles).id : null,
    mask: Math.random() < 0.45 ? pick(masks).id : null,
  };
}
