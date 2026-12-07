/**
 * Shared types and data contracts for "The Perfect Multiplayer"
 */

export type WeaponCategory =
  | 'assault_rifle'
  | 'smg'
  | 'shotgun'
  | 'sniper'
  | 'lmg'
  | 'pistol'
  | 'melee'
  | 'grenade'
  | 'dmr'
  | 'rocket_launcher'
  | 'grenade_launcher';

export type LootRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type FoodCategory = 'food' | 'drink';

export type ThrowableType = 'frag' | 'smoke' | 'flash' | 'molotov';

export type WeaponAttachmentId = 'suppressor' | 'extended_mag' | 'holo_sight' | 'tactical_grip';

export type FoodModelStyle =
  | 'ration_pouch'
  | 'tin_can'
  | 'tall_can'
  | 'bottle'
  | 'bar'
  | 'thermos'
  | 'cup';

export interface FoodItemDef {
  id: string;
  name: string;
  shortName: string;
  category: FoodCategory;
  rarity: LootRarity;
  healAmount: number;
  speedBoostMultiplier?: number;
  speedBoostSeconds?: number;
  modelStyle: FoodModelStyle;
  accentColor: string;
  description: string;
}

export interface WeaponData {
  id: string;
  name: string;
  category: WeaponCategory;
  rarity: LootRarity;
  damage: number;
  headshotMultiplier: number;
  fireRate: number; // rounds per minute
  magazineSize: number;
  reserveAmmo: number;
  reloadTime: number; // in seconds
  recoil: number;
  spread: number;
  range: number;
  bulletSpeed: number; // hitscan or projectile speed
  isAutomatic: boolean;
  burstCount?: number;
  pellets?: number; // for shotguns
  splashRadius?: number; // for launchers/grenades
  description: string;
}

export type CamoPattern = 'woodland' | 'desert' | 'arctic' | 'urban' | 'black_ops';

export type CosmeticCategory =
  | 'upper'
  | 'lower'
  | 'backpack'
  | 'gloves'
  | 'boots'
  | 'headwear'
  | 'goggles'
  | 'mask';

export type CosmeticLoadout = Partial<Record<CosmeticCategory, string | null>>;

export interface PlayerProfile {
  id: string;
  publicCode: string; // 15-digit unique ID
  nickname: string;
  outfit: CamoPattern;
  cosmeticLoadout?: CosmeticLoadout;
  createdTime: number;
  recoveryKey?: string;
  sessionToken?: string;
  stats: {
    totalKills: number;
    totalDeaths: number;
    matchesPlayed: number;
    headshots: number;
  };
}

export interface PlayerInput {
  seq: number;
  forward: number; // -1 to 1
  strafe: number; // -1 to 1
  yaw: number;
  pitch: number;
  y?: number;
  isSprinting: boolean;
  isCrouching: boolean;
  isProne: boolean;
  isSliding?: boolean;
  isJumping: boolean;
  isShooting: boolean;
  isAiming: boolean;
  isReloading: boolean;
  isMelee: boolean;
  throwGrenade: boolean;
  throwGrenadeType?: ThrowableType;
  useMedkit: boolean;
  useFood?: boolean;
  useFoodIndex?: number;
  weaponSlot: number; // 0, 1, 2, 3 (primary, secondary, sidearm, melee)
  interact: boolean;
}

export interface PlayerNetworkState {
  id: string;
  nickname: string;
  isHost: boolean;
  isBot: boolean;
  ready?: boolean;
  outfit: CamoPattern;
  cosmeticLoadout?: CosmeticLoadout;
  health: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  weaponId: string;
  weaponSlot: number;
  loadoutSlots?: [string, string, string, string];
  carriedAttachments?: WeaponAttachmentId[];
  activeAttachments?: WeaponAttachmentId[];
  ammo: number;
  reserveAmmo: number;
  medkits: number;
  grenades: number;
  throwables?: Record<ThrowableType, number>;
  foodQueue?: string[];
  foodCount?: number;
  nextFoodId?: string;
  foodBuffUntil?: number;
  hasKeycard?: boolean;
  discoveredCode?: string;
  isShooting: boolean;
  isAiming: boolean;
  isReloading: boolean;
  isSprinting?: boolean;
  isCrouching: boolean;
  isProne: boolean;
  isSliding?: boolean;
  isJumping?: boolean;
  isDead: boolean;
  kills: number;
  deaths: number;
  headshots: number;
  shotsFired?: number;
  shotsHit?: number;
  ping: number;
  score: number;
}

export interface LootItemNetwork {
  id: string;
  type: 'weapon' | 'ammo' | 'medkit' | 'grenade' | 'keycard' | 'food' | 'death_crate' | 'attachment';
  itemId: string;
  name: string;
  rarity: LootRarity;
  x: number;
  y: number;
  z: number;
  amount: number;
  taken: boolean;
  respawnAt?: number;
  deathLoot?: {
    victimName: string;
    weaponId?: string;
    ammo?: number;
    medkits?: number;
    hasKeycard?: boolean;
    foodId?: string;
    suppliesClaimed?: boolean;
  };
}

export interface DestructibleObjectState {
  id: string;
  type: 'barricade' | 'barrel' | 'wall_chunk' | 'door' | 'glass';
  health: number;
  maxHealth: number;
  destroyed: boolean;
  isOpen?: boolean;
  x: number;
  y: number;
  z: number;
  w?: number;
  h?: number;
  d?: number;
  rotY?: number;
}

export interface ActiveTacticalZone {
  id: string;
  kind: 'smoke' | 'fire';
  x: number;
  y: number;
  z: number;
  radius: number;
  expiresAt: number;
}

export type ChestContainerType =
  | 'military_crate'
  | 'weapon_case'
  | 'medical_crate'
  | 'ammo_box'
  | 'supply_box'
  | 'armory_stash';

export interface BunkerChestState {
  id: string;
  containerType: ChestContainerType;
  zone?: string;
  name: string;
  rarity: LootRarity;
  isOpen: boolean;
  locked?: boolean;
  respawnAt?: number;
  rewardWeaponId?: string;
  rewardWeaponClaimed?: boolean;
  rewardAmmo?: number;
  rewardMedkits?: number;
  rewardGrenades?: number;
  rewardFoodId?: string;
  rewardFoodCount?: number;
  rewardKeycard?: boolean;
  rewardClueCode?: string;
  rewardAttachment?: WeaponAttachmentId;
  suppliesClaimed?: boolean;
  x: number;
  y: number;
  z: number;
  rotY?: number;
}

export interface BunkerDoorState {
  id: string;
  name: string;
  locked: boolean;
  isOpen: boolean;
  puzzleCode: string;
  currentCode: string;
  clue: string;
  chests: Record<string, BunkerChestState>;
}

export type MapId =
  | 'military_base'
  | 'abandoned_city'
  | 'desert_outpost'
  | 'dense_forest'
  | 'snow_base'
  | 'army_trench'
  | 'warehouse'
  | 'destroyed_city'
  | 'training_ground'
  | 'underground_bunker';

export interface MapMetadata {
  id: MapId;
  name: string;
  theme: string;
  description: string;
  size: 'compact' | 'medium' | 'large';
  halfExtent: number;
  wallHeight: number;
  fogColor: string;
  groundColor: string;
  skyColor: string;
  lightIntensity: number;
}

export interface MatchSettings {
  durationSeconds: number; // 120, 300, 420, 600
  botCount: number;
  maxPlayers: number;
  mapId: MapId;
}

export interface RoomState {
  roomId: string;
  roomCode: string;
  hostId: string;
  roomMode?: 'quick' | 'private';
  status: 'lobby' | 'playing' | 'ended';
  selectedMap: MapId;
  mapVotes: Record<string, MapId>;
  settings: MatchSettings;
  players: Record<string, PlayerNetworkState>;
  remainingSeconds: number;
  countdownEndsAt?: number;
}

export interface WeaponOfferPrompt {
  sourceType: 'chest' | 'ground';
  sourceId: string;
  weaponId: string;
  weaponName: string;
  category: WeaponCategory;
  rarity: LootRarity;
  slotsFull: boolean;
}

// WebSocket message protocols
export type WSClientMessage =
  | { type: 'register_presence'; publicCode: string; nickname?: string }
  | {
      type: 'join_lobby';
      roomId?: string;
      roomCode?: string;
      profile: PlayerProfile;
      initialSettings?: Partial<MatchSettings>;
      initialMapVote?: MapId;
    }
  | { type: 'reconnect_session'; roomId?: string; roomCode?: string; profile: PlayerProfile }
  | { type: 'quick_match'; profile: PlayerProfile }
  | { type: 'leave_room' }
  | { type: 'return_to_lobby' }
  | { type: 'toggle_ready' }
  | { type: 'vote_map'; mapId: MapId }
  | { type: 'update_settings'; settings: Partial<MatchSettings> }
  | { type: 'start_countdown' }
  | { type: 'start_match' }
  | { type: 'send_invite'; friendCode: string; roomCode?: string }
  | { type: 'player_input'; input: PlayerInput }
  | { type: 'fire_shot'; origin: [number, number, number]; direction: [number, number, number]; weaponId: string }
  | {
      type: 'interact';
      targetId: string;
      interactionType: 'pickup' | 'bunker_code' | 'door' | 'open_chest' | 'claim_chest_weapon' | 'toggle_attachment';
      codeInput?: string;
      targetSlot?: number;
    }
  | { type: 'chat_message'; text: string }
  | { type: 'ping'; timestamp: number };

export type WSServerMessage =
  | { type: 'joined_room'; room: RoomState; yourId: string }
  | { type: 'left_room' }
  | { type: 'reconnect_failed'; message: string }
  | { type: 'lobby_update'; room: RoomState }
  | { type: 'match_countdown'; countdownEndsAt: number; room: RoomState }
  | { type: 'match_starting'; mapId: MapId; room: RoomState }
  | {
      type: 'game_snapshot';
      timestamp: number;
      remainingTime: number;
      players: PlayerNetworkState[];
      loot: LootItemNetwork[];
      destructibles: DestructibleObjectState[];
      bunkerState?: BunkerDoorState;
      activeZones?: ActiveTacticalZone[];
    }
  | {
      type: 'kill_event';
      killerId: string;
      killerName: string;
      victimId: string;
      victimName: string;
      weaponName: string;
      isHeadshot: boolean;
    }
  | { type: 'hit_feedback'; damage: number; isHeadshot: boolean; victimId: string }
  | {
      type: 'grenade_thrown';
      throwerId: string;
      grenadeType?: ThrowableType;
      origin: [number, number, number];
      target: [number, number, number];
      detonateAt: number;
    }
  | { type: 'flash_effect'; intensity: number; durationMs: number }
  | { type: 'player_respawned'; player: PlayerNetworkState }
  | { type: 'bunker_code_result'; success: boolean; message: string }
  | { type: 'chest_opened'; chestId: string; weaponName: string; rarity: LootRarity; openerName: string }
  | {
      type: 'loot_feedback';
      message: string;
      rarity?: LootRarity;
      items: string[];
      chestId?: string;
      weaponOffer?: WeaponOfferPrompt;
    }
  | { type: 'invite_received'; fromCode: string; fromName: string; roomCode: string; mapId: MapId }
  | { type: 'match_over'; rankings: MatchRankingRow[] }
  | { type: 'chat_broadcast'; senderId: string; senderName: string; senderCode?: string; text: string; time: number }
  | { type: 'pong'; clientTimestamp: number; serverTimestamp: number }
  | { type: 'error'; message: string };

export interface MatchRankingRow {
  rank: number;
  id: string;
  nickname: string;
  isBot: boolean;
  kills: number;
  deaths: number;
  kd: number;
  accuracy: number;
  headshots: number;
  score: number;
  departed?: boolean;
}
