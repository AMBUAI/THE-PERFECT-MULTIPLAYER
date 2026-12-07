import { WebSocket } from 'ws';
import {
  WSClientMessage,
  WSServerMessage,
  RoomState,
  PlayerNetworkState,
  LootItemNetwork,
  DestructibleObjectState,
  BunkerDoorState,
  BunkerChestState,
  ActiveTacticalZone,
  MatchRankingRow,
  MapId,
  PlayerProfile,
  LootRarity,
  CamoPattern,
  CosmeticLoadout,
  ThrowableType,
  WeaponAttachmentId,
} from '../shared/types.ts';
import {
  sanitizeCosmeticLoadout,
  generateRandomBotCosmeticLoadout,
} from '../shared/cosmetics.ts';
import { computeHorizontalMoveVector, getForwardVectorFromYaw } from '../shared/movement.ts';
import {
  WEAPON_CATALOG,
  FOOD_CATALOG,
  ATTACHMENT_CATALOG,
  STARTER_WEAPON_ID,
  STARTER_SECONDARY_ID,
  STARTER_PISTOL_ID,
  STARTER_MELEE_ID,
  getValidSlotsForWeapon,
  generateRandomPlayerLoadout,
  generateChestLootContents,
  getRandomWeightedWeapon,
  getRandomWeightedFood,
  rollWeightedRarity,
  rollRandomAttachment,
} from '../shared/weapons.ts';
import { ALL_MAP_IDS, resolveWinningMap } from '../shared/maps.ts';
import {
  getMapLayout,
  buildDynamicColliders,
  resolveSweptCollision,
  getWalkableSupportY,
  isPointBlocked,
  raycastLayoutDistance,
  ChestSpawnDef,
  SolidBoxCollider,
  MapLayoutSpec,
} from '../shared/mapLayouts.ts';
import { PersistenceStore, PublicPlayerRecord } from './PersistenceStore.ts';

export interface SlotAmmoState {
  ammo: number;
  reserve: number;
}

export interface ServerPlayer {
  ws?: WebSocket;
  publicCode?: string;
  disconnectedAt?: number;
  lastSeenAt: number;
  lastMoveAt: number;
  maxAirY: number;
  wasAirborne: boolean;
  state: PlayerNetworkState;
  slotAmmo: Record<number, SlotAmmoState>;
  lastInputSeq: number;
  lastShotTime: number;
  lastReloadStartTime: number;
  lastGrenadeTime?: number;
  lastFoodTime?: number;
  lastChatAt?: number;
  lastInviteAt?: number;
  lastInteractAt?: number;
  ignoreSlotInputUntil?: number;
  botTargetWaypoint?: [number, number];
  botNextPathAt?: number;
  botThrowCooldownAt?: number;
  pendingTimeouts: Set<NodeJS.Timeout>;
}

export interface ServerRoom {
  state: RoomState;
  players: Map<string, ServerPlayer>;
  departedPlayers: Map<string, MatchRankingRow>;
  loot: Map<string, LootItemNetwork>;
  destructibles: Map<string, DestructibleObjectState>;
  activeZones: ActiveTacticalZone[];
  bunker: BunkerDoorState;
  chestDefs: Map<string, ChestSpawnDef>;
  gameLoopInterval?: NodeJS.Timeout;
  matchTimerInterval?: NodeJS.Timeout;
  countdownTimer?: NodeJS.Timeout;
  roomTimeouts: Set<NodeJS.Timeout>;
  createdAt: number;
  lastActivityAt: number;
  endedAt?: number;
  startedAt: number;
  matchEndsAt?: number;
  isQuickMatch: boolean;
}

export interface PlayerRegistryRecord {
  id: string;
  publicCode: string;
  nickname: string;
  outfit: CamoPattern;
  cosmeticLoadout?: CosmeticLoadout;
  lastSeen: number;
  stats: {
    totalKills: number;
    totalDeaths: number;
    matchesPlayed: number;
    headshots: number;
  };
}

export interface FriendEntry {
  code: string;
  name: string;
  status: 'online' | 'in_match' | 'offline';
}

const VALID_OUTFITS: Set<CamoPattern> = new Set(['woodland', 'desert', 'arctic', 'urban', 'black_ops']);
const BOT_NAMES = [
  'Ghost',
  'Reaper',
  'Viper',
  'Nomad',
  'Bravo-1',
  'Sabre',
  'Falcon',
  'Stryker',
  'Echo-3',
  'Sentinel',
  'Phantom',
  'Raven',
  'Apex',
  'Spectre',
];

const MAX_FOOD_CARRY = 4;
const MAX_GRENADES_CARRY = 6;
const RECONNECT_GRACE_MS = 60_000;
const ENDED_ROOM_TTL_MS = 3 * 60_000;
const ABANDONED_EMPTY_ROOM_TTL_MS = 30_000;
const ONLINE_REGISTRY_WINDOW_MS = 90_000;

function sanitizeShortId(raw: unknown, fallbackPrefix = 'p'): string {
  if (typeof raw !== 'string') return `${fallbackPrefix}_${Math.random().toString(36).substring(2, 9)}`;
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  if (!cleaned || cleaned === '__proto__' || cleaned === 'constructor' || cleaned === 'prototype') {
    return `${fallbackPrefix}_${Math.random().toString(36).substring(2, 9)}`;
  }
  return cleaned;
}

function sanitizeNickname(raw: unknown): string {
  if (typeof raw !== 'string') return 'Operator';
  const cleaned = raw.replace(/[<>"'\r\n\t]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
  return cleaned.length >= 4 ? cleaned : 'Operator';
}

function sanitizePublicCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/[^a-zA-Z0-9-]/g, '').slice(0, 32);
}

function sanitizeOutfit(raw: unknown): CamoPattern {
  if (typeof raw === 'string' && VALID_OUTFITS.has(raw as CamoPattern)) {
    return raw as CamoPattern;
  }
  return 'woodland';
}

function sanitizeProfile(raw: Partial<PlayerProfile> | undefined): PlayerProfile {
  return {
    id: sanitizeShortId(raw?.id, 'p'),
    publicCode: sanitizePublicCode(raw?.publicCode) || '',
    nickname: sanitizeNickname(raw?.nickname),
    outfit: sanitizeOutfit(raw?.outfit),
    cosmeticLoadout:
      raw?.cosmeticLoadout !== undefined
        ? sanitizeCosmeticLoadout(raw.cosmeticLoadout, false)
        : undefined,
    createdTime: typeof raw?.createdTime === 'number' && Number.isFinite(raw.createdTime) ? raw.createdTime : Date.now(),
    stats: {
      totalKills: Math.max(0, Math.floor(Number(raw?.stats?.totalKills) || 0)),
      totalDeaths: Math.max(0, Math.floor(Number(raw?.stats?.totalDeaths) || 0)),
      matchesPlayed: Math.max(0, Math.floor(Number(raw?.stats?.matchesPlayed) || 0)),
      headshots: Math.max(0, Math.floor(Number(raw?.stats?.headshots) || 0)),
    },
  };
}

function createInitialThrowables(): Record<ThrowableType, number> {
  const altTypes: ThrowableType[] = ['smoke', 'flash', 'molotov'];
  const bonusType = altTypes[Math.floor(Math.random() * altTypes.length)];
  return {
    frag: 1,
    smoke: bonusType === 'smoke' ? 1 : 0,
    flash: bonusType === 'flash' ? 1 : 0,
    molotov: bonusType === 'molotov' ? 1 : 0,
  };
}

function syncGrenadeTotal(state: PlayerNetworkState) {
  if (!state.throwables) {
    state.throwables = { frag: state.grenades || 0, smoke: 0, flash: 0, molotov: 0 };
  }
  const t = state.throwables;
  state.grenades = Math.max(0, (t.frag || 0) + (t.smoke || 0) + (t.flash || 0) + (t.molotov || 0));
}

function grantThrowable(state: PlayerNetworkState, type: ThrowableType, count: number = 1): number {
  if (!state.throwables) {
    state.throwables = { frag: state.grenades || 0, smoke: 0, flash: 0, molotov: 0 };
  }
  syncGrenadeTotal(state);
  let added = 0;
  for (let i = 0; i < count; i++) {
    if (state.grenades >= MAX_GRENADES_CARRY) break;
    state.throwables[type] = (state.throwables[type] || 0) + 1;
    state.grenades += 1;
    added++;
  }
  return added;
}

function syncFoodFields(state: PlayerNetworkState) {
  const queue = state.foodQueue || [];
  state.foodCount = queue.length;
  state.nextFoodId = queue[0];
}

function grantFoodItems(state: PlayerNetworkState, foodId: string, count: number): number {
  if (!state.foodQueue) state.foodQueue = [];
  let added = 0;
  for (let i = 0; i < count; i++) {
    if (state.foodQueue.length >= MAX_FOOD_CARRY) break;
    state.foodQueue.push(foodId);
    added++;
  }
  syncFoodFields(state);
  return added;
}

function consumeFoodItem(
  state: PlayerNetworkState,
  now: number,
  index: number = 0
): { foodId: string; name: string; healed: number; boostSeconds?: number } | null {
  if (!state.foodQueue || state.foodQueue.length === 0) return null;
  const safeIndex = Number.isInteger(index) && index >= 0 && index < state.foodQueue.length ? index : 0;
  const foodId = state.foodQueue[safeIndex];
  const def = FOOD_CATALOG[foodId] || FOOD_CATALOG['mre_ration'];
  if (!def) return null;
  if (state.health >= 100 && !def.speedBoostMultiplier) return null;

  state.foodQueue.splice(safeIndex, 1);
  const prevHp = state.health;
  state.health = Math.min(100, state.health + def.healAmount);
  const healed = Math.max(0, state.health - prevHp);

  if (def.speedBoostMultiplier && def.speedBoostSeconds) {
    state.foodBuffUntil = Math.max(state.foodBuffUntil || 0, now) + def.speedBoostSeconds * 1000;
  }
  syncFoodFields(state);
  return {
    foodId: def.id,
    name: def.name,
    healed,
    boostSeconds: def.speedBoostSeconds,
  };
}

function getEffectiveMagSize(wepId: string, attachments?: WeaponAttachmentId[]): number {
  const wep = WEAPON_CATALOG[wepId];
  if (!wep) return 30;
  if (wep.category === 'melee') return 0;
  if (attachments?.includes('extended_mag')) {
    return Math.ceil(wep.magazineSize * 1.35);
  }
  return wep.magazineSize;
}

function initSlotAmmoForLoadout(loadout: [string, string, string, string]): Record<number, SlotAmmoState> {
  const result: Record<number, SlotAmmoState> = {};
  for (let i = 0; i < 4; i++) {
    const wepId = loadout[i];
    if (!wepId) {
      result[i] = { ammo: 0, reserve: 0 };
      continue;
    }
    const wep = WEAPON_CATALOG[wepId];
    if (!wep || wep.category === 'melee') {
      result[i] = { ammo: 0, reserve: 0 };
    } else {
      const limitedReserve = Math.min(wep.reserveAmmo, wep.magazineSize * 2);
      result[i] = { ammo: wep.magazineSize, reserve: limitedReserve };
    }
  }
  return result;
}

function hasLineOfSight(
  layout: MapLayoutSpec,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  dynColliders?: SolidBoxCollider[],
  smokeZones?: ActiveTacticalZone[],
  now?: number
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.05) return true;

  const hitDist = raycastLayoutDistance(layout, x1, y1, z1, dx / dist, dy / dist, dz / dist, dist, dynColliders);
  if (hitDist < dist - 0.35) return false;

  if (smokeZones && now !== undefined) {
    for (const sz of smokeZones) {
      if (sz.kind !== 'smoke' || sz.expiresAt <= now) continue;
      // Line segment closest distance to smoke center
      const ux = dx / dist;
      const uy = dy / dist;
      const uz = dz / dist;
      const proj = Math.max(0, Math.min(dist, (sz.x - x1) * ux + (sz.y - y1) * uy + (sz.z - z1) * uz));
      const cx = x1 + ux * proj;
      const cy = y1 + uy * proj;
      const cz = z1 + uz * proj;
      if (Math.hypot(cx - sz.x, cy - sz.y, cz - sz.z) < sz.radius * 0.72) {
        return false;
      }
    }
  }

  return true;
}

// Coarse 2D grid A*/BFS pathfinder cached per mapId for smarter Bot navigation around compounds
const NAV_CELL_SIZE = 4.0;
const navGridCache = new Map<MapId, { halfGrid: number; dim: number; blocked: Uint8Array }>();

function getNavGrid(mapId: MapId, layout: MapLayoutSpec) {
  let cached = navGridCache.get(mapId);
  if (cached) return cached;

  const halfGrid = Math.floor((layout.halfExtent - 3) / NAV_CELL_SIZE);
  const dim = halfGrid * 2 + 1;
  const blocked = new Uint8Array(dim * dim);

  for (let gz = 0; gz < dim; gz++) {
    const wz = (gz - halfGrid) * NAV_CELL_SIZE;
    for (let gx = 0; gx < dim; gx++) {
      const wx = (gx - halfGrid) * NAV_CELL_SIZE;
      if (isPointBlocked(layout, wx, 0.5, wz, 0.65)) {
        blocked[gz * dim + gx] = 1;
      }
    }
  }

  cached = { halfGrid, dim, blocked };
  navGridCache.set(mapId, cached);
  return cached;
}

function findNextBotWaypoint(
  mapId: MapId,
  layout: MapLayoutSpec,
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number
): [number, number] {
  const grid = getNavGrid(mapId, layout);
  const toCell = (v: number) => Math.max(0, Math.min(grid.dim - 1, Math.round(v / NAV_CELL_SIZE) + grid.halfGrid));
  const sx = toCell(fromX);
  const sz = toCell(fromZ);
  const tx = toCell(toX);
  const tz = toCell(toZ);

  if (sx === tx && sz === tz) return [toX, toZ];

  const startIdx = sz * grid.dim + sx;
  const targetIdx = tz * grid.dim + tx;

  const parent = new Int32Array(grid.dim * grid.dim).fill(-1);
  const visited = new Uint8Array(grid.dim * grid.dim);
  const queue: number[] = [startIdx];
  visited[startIdx] = 1;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  let found = false;
  let closestIdx = startIdx;
  let closestDistSq = (tx - sx) ** 2 + (tz - sz) ** 2;
  let qHead = 0;
  let expansions = 0;

  while (qHead < queue.length && expansions < 220) {
    const curr = queue[qHead++];
    expansions++;
    if (curr === targetIdx) {
      found = true;
      break;
    }
    const cx = curr % grid.dim;
    const cz = Math.floor(curr / grid.dim);
    const dSq = (tx - cx) ** 2 + (tz - cz) ** 2;
    if (dSq < closestDistSq) {
      closestDistSq = dSq;
      closestIdx = curr;
    }

    for (const [dx, dz] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= grid.dim || nz >= grid.dim) continue;
      const nIdx = nz * grid.dim + nx;
      if (visited[nIdx]) continue;
      if (grid.blocked[nIdx] === 1 && nIdx !== targetIdx) continue;
      visited[nIdx] = 1;
      parent[nIdx] = curr;
      queue.push(nIdx);
    }
  }

  let stepIdx = found ? targetIdx : closestIdx;
  if (stepIdx === startIdx) return [toX, toZ];

  while (parent[stepIdx] !== -1 && parent[stepIdx] !== startIdx) {
    stepIdx = parent[stepIdx];
  }

  const wx = (stepIdx % grid.dim - grid.halfGrid) * NAV_CELL_SIZE;
  const wz = (Math.floor(stepIdx / grid.dim) - grid.halfGrid) * NAV_CELL_SIZE;
  return [wx, wz];
}

function createChestFromDef(
  def: ChestSpawnDef,
  puzzleCode: string,
  forceKeycard?: boolean,
  forceClue?: boolean,
  usedWeaponIds?: Set<string>
): BunkerChestState {
  const rolled = generateChestLootContents(
    def.containerType,
    def.bunkerArchetype,
    puzzleCode,
    usedWeaponIds
  );
  const bonusAttachment =
    def.containerType === 'weapon_case' || def.containerType === 'armory_stash' || Math.random() < 0.25
      ? rollRandomAttachment()
      : undefined;
  return {
    id: def.id,
    containerType: def.containerType,
    zone: def.zone,
    name: rolled.name,
    rarity: rolled.rarity,
    isOpen: false,
    locked: false,
    rewardWeaponId: rolled.rewardWeaponId,
    rewardWeaponClaimed: !rolled.rewardWeaponId,
    rewardAmmo: rolled.rewardAmmo,
    rewardMedkits: rolled.rewardMedkits,
    rewardGrenades: rolled.rewardGrenades,
    rewardFoodId: rolled.rewardFoodId,
    rewardFoodCount: rolled.rewardFoodCount,
    rewardKeycard: forceKeycard ? true : rolled.rewardKeycard,
    rewardClueCode: forceClue ? puzzleCode : rolled.rewardClueCode,
    rewardAttachment: bonusAttachment,
    suppliesClaimed: false,
    x: def.x,
    y: def.y,
    z: def.z,
    rotY: def.rotY,
  };
}

function createBunkerAndChests(mapId: MapId): {
  bunker: BunkerDoorState;
  chestDefs: Map<string, ChestSpawnDef>;
} {
  const layout = getMapLayout(mapId, false);
  const puzzleCode = Math.floor(1000 + Math.random() * 9000).toString();
  const chests: Record<string, BunkerChestState> = {};
  const chestDefs = new Map<string, ChestSpawnDef>();
  const usedWeaponIds = new Set<string>();

  const supplyBoxes = layout.worldChests.filter((c) => c.containerType === 'supply_box');
  const guaranteedKeycardId = supplyBoxes[0]?.id;
  const guaranteedClueId = supplyBoxes[1]?.id || supplyBoxes[0]?.id;

  for (const def of [...layout.worldChests, ...layout.bunkerChests]) {
    chestDefs.set(def.id, def);
    chests[def.id] = createChestFromDef(
      def,
      puzzleCode,
      def.id === guaranteedKeycardId,
      def.id === guaranteedClueId && def.id !== guaranteedKeycardId,
      usedWeaponIds
    );
  }

  const bunker: BunkerDoorState = {
    id: 'bunker_main_vault',
    name: mapId === 'military_base' ? 'B-3 Fortified Bunker Vault' : 'Vault-07 Fortified Complex',
    locked: true,
    isOpen: false,
    puzzleCode,
    currentCode: '',
    clue: 'ENCRYPTED: Search Recon Supply Boxes for Cipher Intel or Security Keycard.',
    chests,
  };

  return { bunker, chestDefs };
}

function createGroundLootEntry(
  lootId: string,
  x: number,
  y: number,
  z: number,
  forceType?: LootItemNetwork['type'],
  usedWeaponIds?: Set<string>
): LootItemNetwork {
  const typeRoll = Math.random();
  const rarity = rollWeightedRarity();
  const chosenType =
    forceType ||
    (typeRoll < 0.27
      ? 'weapon'
      : typeRoll < 0.49
      ? 'ammo'
      : typeRoll < 0.63
      ? 'medkit'
      : typeRoll < 0.75
      ? 'grenade'
      : typeRoll < 0.87
      ? 'food'
      : 'attachment');

  if (chosenType === 'weapon') {
    const weapon = getRandomWeightedWeapon({ excludeIds: usedWeaponIds });
    usedWeaponIds?.add(weapon.id);
    return {
      id: lootId,
      type: 'weapon',
      itemId: weapon.id,
      name: `${weapon.name} [${weapon.rarity.toUpperCase()}]`,
      rarity: weapon.rarity,
      x: Math.round(x * 10) / 10,
      y,
      z: Math.round(z * 10) / 10,
      amount: weapon.magazineSize,
      taken: false,
    };
  }
  if (chosenType === 'attachment') {
    const attId = rollRandomAttachment();
    const att = ATTACHMENT_CATALOG[attId];
    return {
      id: lootId,
      type: 'attachment',
      itemId: att.id,
      name: `${att.name} (${att.shortName})`,
      rarity: 'rare',
      x: Math.round(x * 10) / 10,
      y,
      z: Math.round(z * 10) / 10,
      amount: 1,
      taken: false,
    };
  }
  if (chosenType === 'ammo') {
    const ammoAmounts: Record<LootRarity, number> = { common: 30, uncommon: 45, rare: 60, epic: 90, legendary: 120 };
    const amount = ammoAmounts[rarity];
    return {
      id: lootId,
      type: 'ammo',
      itemId: 'ammo_pack',
      name: `Tactical Ammo Pack (+${amount})`,
      rarity,
      x: Math.round(x * 10) / 10,
      y,
      z: Math.round(z * 10) / 10,
      amount,
      taken: false,
    };
  }
  if (chosenType === 'medkit') {
    const amount = rarity === 'epic' || rarity === 'legendary' ? 2 : 1;
    return {
      id: lootId,
      type: 'medkit',
      itemId: 'medkit',
      name: amount > 1 ? 'Trauma Medkit Pack (x2)' : 'Field Medkit',
      rarity,
      x: Math.round(x * 10) / 10,
      y,
      z: Math.round(z * 10) / 10,
      amount,
      taken: false,
    };
  }
  if (chosenType === 'food') {
    const food = getRandomWeightedFood();
    return {
      id: lootId,
      type: 'food',
      itemId: food.id,
      name: `${food.name} (+${food.healAmount} HP)`,
      rarity: food.rarity,
      x: Math.round(x * 10) / 10,
      y,
      z: Math.round(z * 10) / 10,
      amount: 1,
      taken: false,
    };
  }
  const nadeRoll = Math.random();
  const nadeId = nadeRoll < 0.45 ? 'frag_grenade' : nadeRoll < 0.65 ? 'smoke_grenade' : nadeRoll < 0.85 ? 'flash_grenade' : 'molotov';
  const nadeLabel =
    nadeId === 'smoke_grenade'
      ? 'M18 Smoke Grenade'
      : nadeId === 'flash_grenade'
      ? 'M84 Flashbang'
      : nadeId === 'molotov'
      ? 'Incendiary Molotov'
      : 'M67 Frag Grenade';
  return {
    id: lootId,
    type: 'grenade',
    itemId: nadeId,
    name: nadeLabel,
    rarity,
    x: Math.round(x * 10) / 10,
    y,
    z: Math.round(z * 10) / 10,
    amount: 1,
    taken: false,
  };
}

function initLootForMap(mapId: MapId): Map<string, LootItemNetwork> {
  const lootMap = new Map<string, LootItemNetwork>();
  const layout = getMapLayout(mapId, false);
  const spreadRadius = layout.halfExtent - 8;
  const usedGroundWeapons = new Set<string>();

  let spawned = 0;
  let attempts = 0;
  while (spawned < 38 && attempts < 450) {
    attempts++;
    const x = (Math.random() * 2 - 1) * spreadRadius;
    const z = (Math.random() * 2 - 1) * spreadRadius;

    if (
      x >= layout.bunkerBounds.minX - 1 &&
      x <= layout.bunkerBounds.maxX + 1 &&
      z >= layout.bunkerBounds.minZ - 1 &&
      z <= layout.bunkerBounds.maxZ + 1
    ) {
      continue;
    }

    if (isPointBlocked(layout, x, 0.3, z, 1.35)) continue;

    const lootId = `loot_${spawned}_${Math.random().toString(36).substring(2, 5)}`;
    lootMap.set(lootId, createGroundLootEntry(lootId, x, 0.25, z, undefined, usedGroundWeapons));
    spawned++;
  }

  const legendaryVaultWeps = ['carl_gustaf', 'barrett_m82', 'awm', 'kriss_vector'];
  const vaultWepId = legendaryVaultWeps[Math.floor(Math.random() * legendaryVaultWeps.length)];
  const vaultWep = WEAPON_CATALOG[vaultWepId] || WEAPON_CATALOG['carl_gustaf'];
  const vaultZ = (layout.bunkerBounds.minZ + layout.bunkerBounds.maxZ) * 0.5 + 3.0;

  lootMap.set('loot_bunker_vault', {
    id: 'loot_bunker_vault',
    type: 'weapon',
    itemId: vaultWep.id,
    name: `${vaultWep.name} [LEGENDARY]`,
    rarity: 'legendary',
    x: 0,
    y: 0.35,
    z: vaultZ,
    amount: vaultWep.magazineSize,
    taken: false,
  });

  return lootMap;
}

function initDestructibles(mapId: MapId): Map<string, DestructibleObjectState> {
  const map = new Map<string, DestructibleObjectState>();
  const layout = getMapLayout(mapId, false);
  for (const d of layout.destructibles) {
    const hp = d.type === 'barrel' ? 40 : d.type === 'glass' ? 10 : d.type === 'door' ? 140 : 80;
    map.set(d.id, {
      id: d.id,
      type: d.type,
      health: hp,
      maxHealth: hp,
      destroyed: false,
      isOpen: d.type === 'door' ? false : undefined,
      x: d.x,
      y: d.y,
      z: d.z,
      w: d.w,
      h: d.h,
      d: d.d,
      rotY: d.rotY,
    });
  }
  return map;
}

export class GameRoomManager {
  private rooms = new Map<string, ServerRoom>();
  private socketToSession = new WeakMap<WebSocket, { roomId: string; playerId: string }>();
  private socketToPublicCode = new WeakMap<WebSocket, string>();
  private publicCodeToSockets = new Map<string, Set<WebSocket>>();
  private socketRateBuckets = new WeakMap<WebSocket, { windowStart: number; count: number }>();
  private playerRegistry = new Map<string, PlayerRegistryRecord>();
  private friendLinks = new Map<string, Set<string>>();
  private blockedLinks = new Map<string, Set<string>>();
  private store?: PersistenceStore;
  private cleanupInterval: NodeJS.Timeout;

  constructor(store?: PersistenceStore) {
    this.store = store;
    if (this.store) {
      for (const rec of this.store.listPlayers()) {
        this.playerRegistry.set(rec.publicCode, {
          id: rec.id,
          publicCode: rec.publicCode,
          nickname: rec.nickname,
          outfit: rec.outfit,
          cosmeticLoadout: rec.cosmeticLoadout,
          lastSeen: rec.lastSeen,
          stats: { ...rec.stats },
        });
        const friends = this.store.getFriendCodes(rec.publicCode);
        if (friends.length > 0) {
          this.friendLinks.set(rec.publicCode, new Set(friends));
        }
        const blocked = this.store.getBlockedCodes(rec.publicCode);
        if (blocked.length > 0) {
          this.blockedLinks.set(rec.publicCode, new Set(blocked));
        }
      }
    }

    this.cleanupInterval = setInterval(() => {
      this.cleanupAbandonedRooms();
    }, 5000);
  }

  public dispose() {
    clearInterval(this.cleanupInterval);
    for (const room of this.rooms.values()) {
      this.clearRoomTimers(room);
    }
    this.rooms.clear();
  }

  public getStats() {
    let totalPlayers = 0;
    let humanPlayers = 0;
    let activeMatches = 0;

    for (const room of this.rooms.values()) {
      totalPlayers += room.players.size;
      if (room.state.status === 'playing') activeMatches++;
      for (const p of room.players.values()) {
        if (!p.state.isBot) humanPlayers++;
      }
    }

    return {
      activeRooms: this.rooms.size,
      totalPlayers,
      humanPlayers,
      activeMatches,
    };
  }

  public listPublicRooms() {
    const list: Array<{
      roomId: string;
      roomCode: string;
      status: RoomState['status'];
      selectedMap: MapId;
      playerCount: number;
      maxPlayers: number;
      isQuickMatch: boolean;
    }> = [];

    for (const room of this.rooms.values()) {
      list.push({
        roomId: room.state.roomId,
        roomCode: room.state.roomCode,
        status: room.state.status,
        selectedMap: room.state.selectedMap,
        playerCount: room.players.size,
        maxPlayers: room.state.settings.maxPlayers,
        isQuickMatch: room.isQuickMatch,
      });
    }
    return list;
  }

  public getRoomPreviewByCode(codeRaw: string) {
    const code = typeof codeRaw === 'string' ? codeRaw.trim().toUpperCase() : '';
    if (!/^[A-Z0-9]{4,6}$/.test(code)) return null;
    const room = this.findRoomByCode(code);
    if (!room) return null;
    const allPlayers = Array.from(room.players.values());
    const humanCount = allPlayers.filter((p) => !p.state.isBot).length;
    const botCount =
      room.state.status === 'lobby' && !room.isQuickMatch
        ? room.state.settings.botCount
        : allPlayers.filter((p) => p.state.isBot).length;
    return {
      roomId: room.state.roomId,
      roomCode: room.state.roomCode,
      status: room.state.status,
      selectedMap: room.state.selectedMap,
      playerCount: allPlayers.length,
      humanCount,
      botCount,
      maxPlayers: room.state.settings.maxPlayers,
      roomMode: room.state.roomMode || (room.isQuickMatch ? 'quick' : 'private'),
    };
  }

  public upsertPlayerProfile(
    rawProfile: Partial<PlayerProfile>,
    bearerToken?: string
  ): {
    record: PlayerRegistryRecord | PublicPlayerRecord;
    recoveryKey?: string;
    sessionToken?: string;
    unauthorized?: boolean;
  } | null {
    const cleanCode = sanitizePublicCode(rawProfile.publicCode);
    if (!cleanCode || cleanCode.length < 8) return null;

    const clean = sanitizeProfile({ ...rawProfile, publicCode: cleanCode });

    if (this.store) {
      const persisted = this.store.upsertPlayer(clean, {
        bearerToken,
        allowStatUpdate: !!bearerToken,
      });
      if (persisted.unauthorized) {
        return { record: persisted.record, unauthorized: true };
      }
      this.playerRegistry.set(cleanCode, {
        id: persisted.record.id,
        publicCode: persisted.record.publicCode,
        nickname: persisted.record.nickname,
        outfit: persisted.record.outfit,
        cosmeticLoadout: persisted.record.cosmeticLoadout,
        lastSeen: persisted.record.lastSeen,
        stats: { ...persisted.record.stats },
      });
      return persisted;
    }

    const existing = this.playerRegistry.get(cleanCode);
    const record: PlayerRegistryRecord = {
      id: sanitizeShortId(clean.id || existing?.id, 'p'),
      publicCode: cleanCode,
      nickname: sanitizeNickname(clean.nickname || existing?.nickname),
      outfit: sanitizeOutfit(clean.outfit || existing?.outfit),
      cosmeticLoadout:
        clean.cosmeticLoadout !== undefined ? clean.cosmeticLoadout : existing?.cosmeticLoadout,
      lastSeen: Date.now(),
      stats: {
        totalKills: Math.max(existing?.stats.totalKills || 0, clean.stats.totalKills),
        totalDeaths: Math.max(existing?.stats.totalDeaths || 0, clean.stats.totalDeaths),
        matchesPlayed: Math.max(existing?.stats.matchesPlayed || 0, clean.stats.matchesPlayed),
        headshots: Math.max(existing?.stats.headshots || 0, clean.stats.headshots),
      },
    };
    this.playerRegistry.set(cleanCode, record);
    return { record };
  }

  public restorePlayerByRecoveryKey(
    publicCodeRaw: unknown,
    recoveryKeyRaw: unknown
  ): { record: PublicPlayerRecord; sessionToken: string } | null {
    const cleanCode = sanitizePublicCode(publicCodeRaw);
    const key = typeof recoveryKeyRaw === 'string' ? recoveryKeyRaw.trim() : '';
    if (!cleanCode || !key || !this.store) return null;
    const restored = this.store.restoreByRecoveryKey(cleanCode, key);
    if (!restored) return null;
    this.playerRegistry.set(cleanCode, {
      id: restored.record.id,
      publicCode: restored.record.publicCode,
      nickname: restored.record.nickname,
      outfit: restored.record.outfit,
      cosmeticLoadout: restored.record.cosmeticLoadout,
      lastSeen: restored.record.lastSeen,
      stats: { ...restored.record.stats },
    });
    return restored;
  }

  private getLiveStatusForPlayer(playerId?: string, publicCode?: string): 'online' | 'in_match' | 'offline' {
    for (const room of this.rooms.values()) {
      for (const p of room.players.values()) {
        if (p.state.isBot) continue;
        const matchesId = !!playerId && p.state.id === playerId;
        const matchesCode = !!publicCode && p.publicCode === publicCode;
        if ((matchesId || matchesCode) && p.ws && p.ws.readyState === WebSocket.OPEN) {
          return room.state.status === 'playing' ? 'in_match' : 'online';
        }
      }
    }

    if (publicCode) {
      const sockets = this.publicCodeToSockets.get(publicCode);
      if (sockets) {
        for (const s of sockets) {
          if (s.readyState === WebSocket.OPEN) return 'online';
        }
      }
      const reg = this.playerRegistry.get(publicCode);
      if (reg && Date.now() - reg.lastSeen < ONLINE_REGISTRY_WINDOW_MS) {
        return 'online';
      }
    }
    return 'offline';
  }

  public getPlayerByPublicCode(publicCodeRaw: string): {
    publicCode: string;
    nickname: string;
    outfit: CamoPattern;
    cosmeticLoadout?: CosmeticLoadout;
    status: 'online' | 'in_match' | 'offline';
    stats: PlayerRegistryRecord['stats'];
  } | null {
    const cleanCode = sanitizePublicCode(publicCodeRaw);
    if (!cleanCode) return null;

    const record = this.playerRegistry.get(cleanCode);
    if (!record) return null;

    return {
      publicCode: record.publicCode,
      nickname: record.nickname,
      outfit: record.outfit,
      cosmeticLoadout: record.cosmeticLoadout,
      status: this.getLiveStatusForPlayer(record.id, record.publicCode),
      stats: record.stats,
    };
  }

  public isBlocked(codeA: string, codeB: string): boolean {
    if (this.store) return this.store.isBlockedEither(codeA, codeB);
    const aBlocked = this.blockedLinks.get(codeA);
    const bBlocked = this.blockedLinks.get(codeB);
    return Boolean(aBlocked?.has(codeB) || bBlocked?.has(codeA));
  }

  public addFriend(myCodeRaw: string, friendCodeRaw: string): FriendEntry | null {
    const myCode = sanitizePublicCode(myCodeRaw);
    const friendCode = sanitizePublicCode(friendCodeRaw);
    if (!myCode || !friendCode || myCode === friendCode) return null;
    if (this.isBlocked(myCode, friendCode)) return null;

    if (this.store) {
      this.store.addFriend(myCode, friendCode);
    }
    let set = this.friendLinks.get(myCode);
    if (!set) {
      set = new Set<string>();
      this.friendLinks.set(myCode, set);
    }
    set.add(friendCode);

    const lookup = this.getPlayerByPublicCode(friendCode);
    return {
      code: friendCode,
      name: lookup?.nickname || `Operator_${friendCode.substring(0, 4)}`,
      status: lookup?.status || 'offline',
    };
  }

  public removeFriend(myCodeRaw: unknown, friendCodeRaw: unknown): boolean {
    const myCode = sanitizePublicCode(myCodeRaw);
    const friendCode = sanitizePublicCode(friendCodeRaw);
    if (!myCode || !friendCode) return false;
    this.friendLinks.get(myCode)?.delete(friendCode);
    this.store?.removeFriend(myCode, friendCode);
    return true;
  }

  public getFriends(myCodeRaw: string): FriendEntry[] {
    const myCode = sanitizePublicCode(myCodeRaw);
    if (!myCode) return [];
    const codes = this.store ? this.store.getFriendCodes(myCode) : Array.from(this.friendLinks.get(myCode) || []);

    const results: FriendEntry[] = [];
    for (const code of codes) {
      if (this.isBlocked(myCode, code)) continue;
      const lookup = this.getPlayerByPublicCode(code);
      results.push({
        code,
        name: lookup?.nickname || `Operator_${code.substring(0, 4)}`,
        status: lookup?.status || 'offline',
      });
    }
    return results;
  }

  public blockPlayer(myCodeRaw: unknown, targetCodeRaw: unknown): boolean {
    const myCode = sanitizePublicCode(myCodeRaw);
    const targetCode = sanitizePublicCode(targetCodeRaw);
    if (!myCode || !targetCode || myCode === targetCode) return false;
    let set = this.blockedLinks.get(myCode);
    if (!set) {
      set = new Set<string>();
      this.blockedLinks.set(myCode, set);
    }
    set.add(targetCode);
    this.friendLinks.get(myCode)?.delete(targetCode);
    this.store?.blockPlayer(myCode, targetCode);
    return true;
  }

  public unblockPlayer(myCodeRaw: unknown, targetCodeRaw: unknown): boolean {
    const myCode = sanitizePublicCode(myCodeRaw);
    const targetCode = sanitizePublicCode(targetCodeRaw);
    if (!myCode || !targetCode) return false;
    this.blockedLinks.get(myCode)?.delete(targetCode);
    this.store?.unblockPlayer(myCode, targetCode);
    return true;
  }

  public getBlockedCodes(myCodeRaw: unknown): string[] {
    const myCode = sanitizePublicCode(myCodeRaw);
    if (!myCode) return [];
    if (this.store) return this.store.getBlockedCodes(myCode);
    return Array.from(this.blockedLinks.get(myCode) || []);
  }

  public reportPlayer(reporterRaw: unknown, targetRaw: unknown, reasonRaw: unknown, categoryRaw?: unknown) {
    const reporterCode = sanitizePublicCode(reporterRaw);
    const targetCode = sanitizePublicCode(targetRaw);
    const reason = typeof reasonRaw === 'string' ? reasonRaw.replace(/[\r\n\t]/g, ' ').trim().slice(0, 240) : '';
    const category = typeof categoryRaw === 'string' ? categoryRaw.trim().slice(0, 48) : undefined;
    if (!reporterCode || !targetCode || reporterCode === targetCode || !reason) return null;
    if (this.store) {
      return this.store.addReport(reporterCode, targetCode, reason, category);
    }
    return {
      id: `rep_${Date.now()}`,
      reporterCode,
      targetCode,
      category,
      reason,
      createdAt: Date.now(),
    };
  }

  private trackSocketPresence(ws: WebSocket, publicCode?: string) {
    const clean = sanitizePublicCode(publicCode);
    if (!clean) return;
    const prev = this.socketToPublicCode.get(ws);
    if (prev && prev !== clean) {
      this.publicCodeToSockets.get(prev)?.delete(ws);
    }
    this.socketToPublicCode.set(ws, clean);
    let set = this.publicCodeToSockets.get(clean);
    if (!set) {
      set = new Set<WebSocket>();
      this.publicCodeToSockets.set(clean, set);
    }
    set.add(ws);
  }

  public handleConnection(_ws: WebSocket) {
    // Lazy tracking on presence or room entry
  }

  public handleMessage(ws: WebSocket, raw: string | Buffer) {
    try {
      // Per-socket sliding-window rate limiting (~140 msg/sec ceiling)
      const nowMs = Date.now();
      const bucket = this.socketRateBuckets.get(ws);
      if (!bucket || nowMs - bucket.windowStart >= 1000) {
        this.socketRateBuckets.set(ws, { windowStart: nowMs, count: 1 });
      } else {
        bucket.count += 1;
        if (bucket.count > 140) {
          return;
        }
      }

      const text = typeof raw === 'string' ? raw : raw.toString('utf8');
      if (text.length > 32 * 1024) {
        this.sendToSocket(ws, { type: 'error', message: 'Message payload too large' });
        return;
      }

      const msg = JSON.parse(text) as WSClientMessage;
      if (!msg || typeof msg.type !== 'string') return;

      switch (msg.type) {
        case 'register_presence': {
          this.trackSocketPresence(ws, msg.publicCode);
          const cleanCode = sanitizePublicCode(msg.publicCode);
          if (cleanCode) {
            const reg = this.playerRegistry.get(cleanCode);
            if (reg) reg.lastSeen = Date.now();
          }
          break;
        }

        case 'ping': {
          const session = this.socketToSession.get(ws);
          if (session) {
            const room = this.rooms.get(session.roomId);
            const player = room?.players.get(session.playerId);
            if (player) {
              player.lastSeenAt = Date.now();
              if (typeof msg.timestamp === 'number' && Number.isFinite(msg.timestamp)) {
                const rtt = Date.now() - msg.timestamp;
                if (rtt >= 0 && rtt < 10_000) {
                  player.state.ping = Math.max(1, Math.round(rtt));
                }
              }
            }
          }
          this.sendToSocket(ws, {
            type: 'pong',
            clientTimestamp: typeof msg.timestamp === 'number' ? msg.timestamp : Date.now(),
            serverTimestamp: Date.now(),
          });
          break;
        }

        case 'quick_match': {
          const profile = sanitizeProfile(msg.profile);
          this.trackSocketPresence(ws, profile.publicCode);
          this.upsertPlayerProfile(profile, msg.profile?.sessionToken);

          const existingSession = this.socketToSession.get(ws);
          if (existingSession) {
            const oldRoom = this.rooms.get(existingSession.roomId);
            if (oldRoom) {
              this.removePlayerFromRoom(oldRoom, existingSession.playerId);
            }
            this.socketToSession.delete(ws);
          }

          let targetRoom = Array.from(this.rooms.values()).find(
            (r) =>
              r.isQuickMatch &&
              r.state.status === 'playing' &&
              Array.from(r.players.values()).filter((p) => !p.state.isBot).length < r.state.settings.maxPlayers
          );

          if (!targetRoom) {
            targetRoom = this.createRoom(profile.id, true);
            this.joinRoom(ws, targetRoom, profile);
            this.startMatch(targetRoom);
          } else {
            this.joinRoom(ws, targetRoom, profile);
          }
          break;
        }

        case 'join_lobby': {
          const profile = sanitizeProfile(msg.profile);
          this.trackSocketPresence(ws, profile.publicCode);
          this.upsertPlayerProfile(profile, msg.profile?.sessionToken);

          const existingSession = this.socketToSession.get(ws);
          if (existingSession) {
            const oldRoom = this.rooms.get(existingSession.roomId);
            if (oldRoom && oldRoom.state.roomCode !== msg.roomCode?.trim().toUpperCase()) {
              this.removePlayerFromRoom(oldRoom, existingSession.playerId);
              this.socketToSession.delete(ws);
            }
          }

          let targetRoom: ServerRoom | undefined;
          let isNewPrivateRoom = false;
          if (msg.roomCode !== undefined && typeof msg.roomCode === 'string' && msg.roomCode.trim().length > 0) {
            const code = msg.roomCode.trim().toUpperCase();
            if (!/^[A-Z0-9]{4,6}$/.test(code)) {
              this.sendToSocket(ws, {
                type: 'error',
                message: 'Invalid room code format (expected 5 alphanumeric characters)',
              });
              return;
            }
            targetRoom = this.findRoomByCode(code);
            if (!targetRoom) {
              this.sendToSocket(ws, { type: 'error', message: 'Room not found or match closed' });
              return;
            }
          } else if (msg.roomId && typeof msg.roomId === 'string') {
            targetRoom = this.rooms.get(msg.roomId);
            if (!targetRoom) {
              this.sendToSocket(ws, { type: 'error', message: 'Room not found or match closed' });
              return;
            }
          } else {
            targetRoom = this.createRoom(profile.id, false);
            isNewPrivateRoom = true;
          }

          const existingPlayer = targetRoom.players.get(profile.id);
          const humanCount = Array.from(targetRoom.players.values()).filter((p) => !p.state.isBot).length;
          if (!existingPlayer && humanCount >= targetRoom.state.settings.maxPlayers) {
            this.sendToSocket(ws, {
              type: 'error',
              message: `Room is currently full (max ${targetRoom.state.settings.maxPlayers} operators)`,
            });
            return;
          }

          if (isNewPrivateRoom && msg.initialSettings) {
            const nextSettings = { ...targetRoom.state.settings };
            if (
              typeof msg.initialSettings.durationSeconds === 'number' &&
              Number.isFinite(msg.initialSettings.durationSeconds)
            ) {
              nextSettings.durationSeconds = Math.max(
                60,
                Math.min(1800, Math.round(msg.initialSettings.durationSeconds))
              );
              targetRoom.state.remainingSeconds = nextSettings.durationSeconds;
            }
            if (typeof msg.initialSettings.botCount === 'number' && Number.isFinite(msg.initialSettings.botCount)) {
              nextSettings.botCount = Math.max(0, Math.min(14, Math.round(msg.initialSettings.botCount)));
            }
            if (typeof msg.initialSettings.maxPlayers === 'number' && Number.isFinite(msg.initialSettings.maxPlayers)) {
              nextSettings.maxPlayers = Math.max(2, Math.min(15, Math.round(msg.initialSettings.maxPlayers)));
            }
            if (msg.initialSettings.mapId && ALL_MAP_IDS.includes(msg.initialSettings.mapId)) {
              nextSettings.mapId = msg.initialSettings.mapId;
              targetRoom.state.selectedMap = msg.initialSettings.mapId;
            }
            targetRoom.state.settings = nextSettings;
          }

          if (msg.initialMapVote && ALL_MAP_IDS.includes(msg.initialMapVote)) {
            targetRoom.state.mapVotes[profile.id] = msg.initialMapVote;
            if (isNewPrivateRoom) {
              targetRoom.state.selectedMap = msg.initialMapVote;
              targetRoom.state.settings.mapId = msg.initialMapVote;
            } else {
              targetRoom.state.selectedMap = resolveWinningMap(
                targetRoom.state.mapVotes,
                targetRoom.state.selectedMap || targetRoom.state.settings.mapId || 'military_base',
                msg.initialMapVote
              );
            }
          }

          this.joinRoom(ws, targetRoom, profile);
          break;
        }

        case 'reconnect_session': {
          const profile = sanitizeProfile(msg.profile);
          this.trackSocketPresence(ws, profile.publicCode);
          this.upsertPlayerProfile(profile, msg.profile?.sessionToken);

          let targetRoom: ServerRoom | undefined;
          if (msg.roomId && typeof msg.roomId === 'string') {
            targetRoom = this.rooms.get(msg.roomId);
          }
          if (!targetRoom && msg.roomCode && typeof msg.roomCode === 'string') {
            targetRoom = this.findRoomByCode(msg.roomCode.trim().toUpperCase());
          }

          if (!targetRoom || !targetRoom.players.has(profile.id)) {
            this.sendToSocket(ws, {
              type: 'reconnect_failed',
              message: 'Session expired or room no longer active',
            });
            return;
          }

          this.reattachPlayerSocket(ws, targetRoom, profile);
          break;
        }

        case 'leave_room': {
          const session = this.socketToSession.get(ws);
          if (!session) {
            this.sendToSocket(ws, { type: 'left_room' });
            return;
          }
          const room = this.rooms.get(session.roomId);
          if (room) {
            this.removePlayerFromRoom(room, session.playerId);
          }
          this.socketToSession.delete(ws);
          this.sendToSocket(ws, { type: 'left_room' });
          break;
        }

        case 'return_to_lobby': {
          const session = this.getActiveSession(ws);
          if (!session) return;
          const { room } = session;
          if (room.state.status === 'ended') {
            this.cancelRoomCountdown(room);
            room.state.status = 'lobby';
            room.endedAt = undefined;
            room.lastActivityAt = Date.now();
            room.departedPlayers.clear();
            for (const [id, existing] of Array.from(room.players.entries())) {
              if (existing.state.isBot) {
                room.players.delete(id);
                delete room.state.players[id];
              } else {
                existing.state.ready = existing.state.isHost;
              }
            }
            if (!room.isQuickMatch) {
              this.syncLobbyBots(room);
            }
            this.broadcastToRoom(room, {
              type: 'lobby_update',
              room: room.state,
            });
          }
          break;
        }

        case 'toggle_ready': {
          const session = this.getActiveSession(ws);
          if (!session) return;
          const { room, playerId } = session;
          if (room.state.status === 'playing') return;
          const player = room.players.get(playerId);
          if (!player) return;
          player.state.ready = !player.state.ready;
          if (!player.state.ready) {
            this.cancelRoomCountdown(room);
          }
          room.lastActivityAt = Date.now();
          this.broadcastToRoom(room, {
            type: 'lobby_update',
            room: room.state,
          });
          break;
        }

        case 'send_invite': {
          const senderCode = this.socketToPublicCode.get(ws);
          const session = this.getActiveSession(ws);
          const targetCode = sanitizePublicCode(msg.friendCode);
          if (!targetCode || !session) {
            this.sendToSocket(ws, { type: 'error', message: 'Join or host a room before inviting friends.' });
            return;
          }
          const senderPlayer = session.room.players.get(session.playerId);
          if (!senderPlayer) return;
          const nowInvite = Date.now();
          if (senderPlayer.lastInviteAt && nowInvite - senderPlayer.lastInviteAt < 2000) {
            this.sendToSocket(ws, { type: 'error', message: 'Please wait 2 seconds between squad invites.' });
            return;
          }
          if (senderCode && senderCode === targetCode) {
            this.sendToSocket(ws, { type: 'error', message: 'You are already in this room.' });
            return;
          }
          if (senderCode && this.isBlocked(senderCode, targetCode)) {
            this.sendToSocket(ws, { type: 'error', message: 'Cannot invite a blocked operator.' });
            return;
          }
          senderPlayer.lastInviteAt = nowInvite;
          const targetSockets = this.publicCodeToSockets.get(targetCode);
          const sentSockets = new Set<WebSocket>();
          let sentCount = 0;
          if (targetSockets) {
            for (const ts of targetSockets) {
              if (!sentSockets.has(ts) && ts.readyState === WebSocket.OPEN) {
                sentSockets.add(ts);
                this.sendToSocket(ts, {
                  type: 'invite_received',
                  fromCode: senderCode || '',
                  fromName: senderPlayer.state.nickname || 'Operator',
                  roomCode: session.room.state.roomCode,
                  mapId: session.room.state.selectedMap,
                });
                sentCount++;
              }
            }
          }
          if (sentCount === 0) {
            this.sendToSocket(ws, { type: 'error', message: 'Operator is currently offline.' });
          } else {
            this.broadcastToRoom(session.room, {
              type: 'chat_broadcast',
              senderId: 'SYSTEM',
              senderName: 'SQUAD',
              text: `${senderPlayer.state.nickname || 'Operator'} invited a friend (${targetCode.slice(0, 6)}…)`,
              time: nowInvite,
            });
          }
          break;
        }

        case 'vote_map': {
          const session = this.getActiveSession(ws);
          if (!session) return;
          const { room, playerId } = session;
          if (room.state.status === 'playing') return;
          if (ALL_MAP_IDS.includes(msg.mapId)) {
            room.lastActivityAt = Date.now();
            room.state.mapVotes[playerId] = msg.mapId;
            room.state.selectedMap = resolveWinningMap(
              room.state.mapVotes,
              room.state.selectedMap || room.state.settings.mapId || 'military_base',
              msg.mapId
            );
            this.broadcastToRoom(room, {
              type: 'lobby_update',
              room: room.state,
            });
          }
          break;
        }

        case 'update_settings': {
          const session = this.getActiveSession(ws);
          if (!session) return;
          const { room, playerId } = session;
          if (room.state.hostId !== playerId || room.state.status === 'playing' || !msg.settings) return;

          room.lastActivityAt = Date.now();
          const nextSettings = { ...room.state.settings };

          if (typeof msg.settings.durationSeconds === 'number' && Number.isFinite(msg.settings.durationSeconds)) {
            nextSettings.durationSeconds = Math.max(60, Math.min(1800, Math.round(msg.settings.durationSeconds)));
          }
          if (typeof msg.settings.botCount === 'number' && Number.isFinite(msg.settings.botCount)) {
            nextSettings.botCount = Math.max(0, Math.min(14, Math.round(msg.settings.botCount)));
          }
          if (typeof msg.settings.maxPlayers === 'number' && Number.isFinite(msg.settings.maxPlayers)) {
            nextSettings.maxPlayers = Math.max(2, Math.min(15, Math.round(msg.settings.maxPlayers)));
          }
          if (msg.settings.mapId && ALL_MAP_IDS.includes(msg.settings.mapId)) {
            nextSettings.mapId = msg.settings.mapId;
            room.state.selectedMap = msg.settings.mapId;
          }

          room.state.settings = nextSettings;
          if (!room.isQuickMatch && room.state.status === 'lobby') {
            this.syncLobbyBots(room);
          }
          this.broadcastToRoom(room, {
            type: 'lobby_update',
            room: room.state,
          });
          break;
        }

        case 'start_countdown': {
          const session = this.getActiveSession(ws);
          if (!session) return;
          const { room, playerId } = session;
          if (room.state.hostId !== playerId || room.state.status === 'playing') return;
          if (room.state.countdownEndsAt && room.state.countdownEndsAt > Date.now()) return;
          if (!room.isQuickMatch) {
            const unreadyCount = Array.from(room.players.values()).filter(
              (p) => !p.state.isBot && p.state.id !== room.state.hostId && !p.state.ready
            ).length;
            if (unreadyCount > 0) {
              this.sendToSocket(ws, {
                type: 'error',
                message: `All operators must mark Ready before deployment (${unreadyCount} awaiting)`,
              });
              return;
            }
          }
          const endsAt = Date.now() + 5000;
          room.state.countdownEndsAt = endsAt;
          room.lastActivityAt = Date.now();
          room.countdownTimer = this.scheduleRoomTimeout(
            room,
            () => {
              room.countdownTimer = undefined;
              room.state.countdownEndsAt = undefined;
              if (room.state.status !== 'playing') {
                this.startMatch(room);
              }
            },
            5000
          );
          this.broadcastToRoom(room, {
            type: 'match_countdown',
            countdownEndsAt: endsAt,
            room: room.state,
          });
          this.broadcastToRoom(room, {
            type: 'lobby_update',
            room: room.state,
          });
          break;
        }

        case 'start_match': {
          const session = this.getActiveSession(ws);
          if (!session) return;
          const { room, playerId } = session;
          if (room.state.hostId !== playerId || room.state.status === 'playing') return;
          if (!room.isQuickMatch) {
            const unreadyCount = Array.from(room.players.values()).filter(
              (p) => !p.state.isBot && p.state.id !== room.state.hostId && !p.state.ready
            ).length;
            if (unreadyCount > 0) {
              this.sendToSocket(ws, {
                type: 'error',
                message: `All operators must mark Ready before deployment (${unreadyCount} awaiting)`,
              });
              return;
            }
          }
          this.cancelRoomCountdown(room);
          this.startMatch(room);
          break;
        }

        case 'player_input': {
          const session = this.getActiveSession(ws);
          if (!session) return;
          this.handlePlayerInput(ws, session.room, session.playerId, msg.input);
          break;
        }

        case 'fire_shot': {
          const session = this.getActiveSession(ws);
          if (!session) return;
          this.handleFireShot(session.room, session.playerId, msg.origin, msg.direction, msg.weaponId);
          break;
        }

        case 'interact': {
          const session = this.getActiveSession(ws);
          if (!session) return;
          this.handleInteract(ws, session.room, session.playerId, msg);
          break;
        }

        case 'chat_message': {
          const session = this.getActiveSession(ws);
          if (!session) return;
          const { room, playerId } = session;
          const p = room.players.get(playerId);
          if (!p || typeof msg.text !== 'string') return;
          const nowChat = Date.now();
          if (p.lastChatAt && nowChat - p.lastChatAt < 800) {
            this.sendToSocket(ws, { type: 'error', message: 'Radio cooldown: wait a moment before transmitting again.' });
            return;
          }
          const sanitized = msg.text.replace(/[\r\n]/g, ' ').substring(0, 120).trim();
          if (!sanitized) return;

          p.lastChatAt = nowChat;
          room.lastActivityAt = nowChat;
          this.broadcastChatToRoom(room, p.publicCode, {
            type: 'chat_broadcast',
            senderId: playerId,
            senderName: p.state.nickname,
            senderCode: p.publicCode,
            text: sanitized,
            time: nowChat,
          });
          break;
        }
      }
    } catch (err) {
      console.error('WS Error:', err);
    }
  }

  public handleDisconnect(ws: WebSocket) {
    const publicCode = this.socketToPublicCode.get(ws);
    if (publicCode) {
      this.publicCodeToSockets.get(publicCode)?.delete(ws);
      this.socketToPublicCode.delete(ws);
    }

    const session = this.socketToSession.get(ws);
    if (!session) return;
    this.socketToSession.delete(ws);

    const room = this.rooms.get(session.roomId);
    if (!room) return;

    const player = room.players.get(session.playerId);
    if (!player) return;

    if (player.ws && player.ws !== ws) {
      return;
    }

    player.ws = undefined;
    player.disconnectedAt = Date.now();
    player.state.isShooting = false;
    player.state.isSprinting = false;
  }

  private getActiveSession(ws: WebSocket): { room: ServerRoom; playerId: string } | null {
    const session = this.socketToSession.get(ws);
    if (!session) return null;
    const room = this.rooms.get(session.roomId);
    if (!room) return null;
    return { room, playerId: session.playerId };
  }

  private findRoomByCode(code: string): ServerRoom | undefined {
    for (const room of this.rooms.values()) {
      if (room.state.roomCode === code) return room;
    }
    return undefined;
  }

  private generateUniqueRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 30; attempt++) {
      let code = '';
      for (let i = 0; i < 5; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      if (!this.findRoomByCode(code)) {
        return code;
      }
    }
    return Math.random().toString(36).substring(2, 7).toUpperCase();
  }

  private createRoom(hostId: string, isQuickMatch: boolean = false): ServerRoom {
    const roomId = 'room_' + Math.random().toString(36).substring(2, 9);
    const roomCode = this.generateUniqueRoomCode();
    const initialMap: MapId = isQuickMatch
      ? ALL_MAP_IDS[Math.floor(Math.random() * ALL_MAP_IDS.length)]
      : 'military_base';
    const { bunker, chestDefs } = createBunkerAndChests(initialMap);
    const now = Date.now();

    const room: ServerRoom = {
      state: {
        roomId,
        roomCode,
        hostId,
        roomMode: isQuickMatch ? 'quick' : 'private',
        status: 'lobby',
        selectedMap: initialMap,
        mapVotes: {},
        settings: {
          durationSeconds: 300,
          botCount: isQuickMatch ? 6 : 4,
          maxPlayers: 15,
          mapId: initialMap,
        },
        players: {},
        remainingSeconds: 300,
      },
      players: new Map(),
      departedPlayers: new Map(),
      loot: initLootForMap(initialMap),
      destructibles: initDestructibles(initialMap),
      activeZones: [],
      bunker,
      chestDefs,
      roomTimeouts: new Set(),
      createdAt: now,
      lastActivityAt: now,
      startedAt: 0,
      isQuickMatch,
    };

    this.rooms.set(roomId, room);
    return room;
  }

  private sendToSocket(ws: WebSocket | undefined, msg: WSServerMessage) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(msg));
      } catch {
        // Ignore broken socket
      }
    }
  }

  private broadcastToRoom(room: ServerRoom, msg: WSServerMessage) {
    const data = JSON.stringify(msg);
    for (const player of room.players.values()) {
      if (player.ws && player.ws.readyState === WebSocket.OPEN) {
        try {
          player.ws.send(data);
        } catch {
          // Ignore broken socket
        }
      }
    }
  }

  private broadcastChatToRoom(room: ServerRoom, senderPublicCode: string | undefined, msg: WSServerMessage) {
    const data = JSON.stringify(msg);
    for (const player of room.players.values()) {
      if (!player.ws || player.ws.readyState !== WebSocket.OPEN) continue;
      if (senderPublicCode && player.publicCode && this.isBlocked(player.publicCode, senderPublicCode)) {
        continue;
      }
      try {
        player.ws.send(data);
      } catch {
        // Ignore broken socket
      }
    }
  }

  private scheduleRoomTimeout(room: ServerRoom, fn: () => void, delayMs: number): NodeJS.Timeout {
    const timer = setTimeout(() => {
      room.roomTimeouts.delete(timer);
      fn();
    }, delayMs);
    room.roomTimeouts.add(timer);
    return timer;
  }

  private schedulePlayerTimeout(player: ServerPlayer, fn: () => void, delayMs: number): NodeJS.Timeout {
    const timer = setTimeout(() => {
      player.pendingTimeouts.delete(timer);
      fn();
    }, delayMs);
    player.pendingTimeouts.add(timer);
    return timer;
  }

  private cancelRoomCountdown(room: ServerRoom): boolean {
    let cancelled = false;
    if (room.countdownTimer) {
      clearTimeout(room.countdownTimer);
      room.roomTimeouts.delete(room.countdownTimer);
      room.countdownTimer = undefined;
      cancelled = true;
    }
    if (room.state.countdownEndsAt) {
      room.state.countdownEndsAt = undefined;
      cancelled = true;
    }
    return cancelled;
  }

  private clearRoomTimers(room: ServerRoom) {
    if (room.countdownTimer) {
      clearTimeout(room.countdownTimer);
      room.countdownTimer = undefined;
    }
    room.state.countdownEndsAt = undefined;
    if (room.gameLoopInterval) {
      clearInterval(room.gameLoopInterval);
      room.gameLoopInterval = undefined;
    }
    if (room.matchTimerInterval) {
      clearInterval(room.matchTimerInterval);
      room.matchTimerInterval = undefined;
    }
    for (const timer of room.roomTimeouts) {
      clearTimeout(timer);
    }
    room.roomTimeouts.clear();
    for (const p of room.players.values()) {
      for (const t of p.pendingTimeouts) {
        clearTimeout(t);
      }
      p.pendingTimeouts.clear();
    }
  }

  private getSafeSpawn(
    mapId: MapId,
    existingPlayers?: Map<string, ServerPlayer>,
    excludePlayerId?: string,
    previousPos?: [number, number],
    dynColliders?: SolidBoxCollider[]
  ): [number, number, number] {
    const layout = getMapLayout(mapId, false);
    const spreadRadius = Math.max(20, layout.halfExtent - 6);
    const candidates: Array<{
      pos: [number, number, number];
      minEnemyDist: number;
      prevDist: number;
      hasEnemyLos: boolean;
    }> = [];

    const isDynamicBlocked = (x: number, y: number, z: number): boolean => {
      if (!dynColliders || dynColliders.length === 0) return false;
      const radius = 0.95;
      for (const c of dynColliders) {
        if (y + 1.7 <= c.minY || y >= c.maxY) continue;
        if (x >= c.minX - radius && x <= c.maxX + radius && z >= c.minZ - radius && z <= c.maxZ + radius) {
          return true;
        }
      }
      return false;
    };

    const tryCandidate = (x: number, z: number) => {
      if (
        x >= layout.bunkerBounds.minX - 1.5 &&
        x <= layout.bunkerBounds.maxX + 1.5 &&
        z >= layout.bunkerBounds.minZ - 1.5 &&
        z <= layout.bunkerBounds.maxZ + 1.5
      ) {
        return;
      }
      const supportY = getWalkableSupportY(layout, x, z, 0.4);
      if (supportY > 0.6) return;
      const y = supportY + 0.08;

      if (isPointBlocked(layout, x, y + 0.1, z, 0.95) || isPointBlocked(layout, x, y + 1.0, z, 0.95)) {
        return;
      }
      if (isDynamicBlocked(x, y + 0.1, z)) return;

      let minEnemyDist = 9999;
      let hasEnemyLos = false;
      if (existingPlayers) {
        for (const p of existingPlayers.values()) {
          if (p.state.id === excludePlayerId || p.state.isDead) continue;
          const d = Math.hypot(p.state.x - x, p.state.z - z);
          if (d < minEnemyDist) minEnemyDist = d;
          if (d < 45 && !hasEnemyLos) {
            if (hasLineOfSight(layout, p.state.x, p.state.y + 1.4, p.state.z, x, y + 1.35, z, dynColliders)) {
              hasEnemyLos = true;
            }
          }
        }
      }
      const prevDist = previousPos ? Math.hypot(x - previousPos[0], z - previousPos[1]) : 9999;
      candidates.push({
        pos: [Math.round(x * 10) / 10, y, Math.round(z * 10) / 10],
        minEnemyDist,
        prevDist,
        hasEnemyLos,
      });
    };

    let attempts = 0;
    while (candidates.length < 56 && attempts < 280) {
      attempts++;
      const rx = (Math.random() * 2 - 1) * spreadRadius;
      const rz = (Math.random() * 2 - 1) * spreadRadius;
      tryCandidate(rx, rz);
    }

    for (const sp of layout.safeSpawns) {
      tryCandidate(sp[0] + (Math.random() - 0.5) * 3, sp[2] + (Math.random() - 0.5) * 3);
    }

    if (candidates.length === 0) {
      const fallback = layout.safeSpawns[Math.floor(Math.random() * layout.safeSpawns.length)];
      return [...fallback] as [number, number, number];
    }

    // Prefer LOS-occluded, enemy-distanced, non-repeated random positions across the whole map
    const tiers: Array<[number, number, boolean]> = [
      [15, 18, true],
      [11, 12, true],
      [15, 18, false],
      [10, 10, false],
      [6, 6, false],
    ];
    for (const [minEnemy, minPrev, requireOccluded] of tiers) {
      const matching = candidates.filter(
        (c) => c.minEnemyDist >= minEnemy && c.prevDist >= minPrev && (!requireOccluded || !c.hasEnemyLos)
      );
      if (matching.length > 0) {
        return matching[Math.floor(Math.random() * matching.length)].pos;
      }
    }

    candidates.sort(
      (a, b) =>
        b.minEnemyDist + Math.min(b.prevDist, 25) + (b.hasEnemyLos ? 0 : 12) -
        (a.minEnemyDist + Math.min(a.prevDist, 25) + (a.hasEnemyLos ? 0 : 12))
    );
    const topPoolSize = Math.max(1, Math.ceil(candidates.length * 0.4));
    return candidates[Math.floor(Math.random() * topPoolSize)].pos;
  }

  private reattachPlayerSocket(ws: WebSocket, room: ServerRoom, profile: PlayerProfile) {
    const player = room.players.get(profile.id);
    if (!player) return;

    if (player.ws && player.ws !== ws && player.ws.readyState === WebSocket.OPEN) {
      try {
        player.ws.close(4001, 'Superseded by newer connection');
      } catch {}
    }

    player.ws = ws;
    player.publicCode = profile.publicCode || player.publicCode;
    player.disconnectedAt = undefined;
    player.lastSeenAt = Date.now();
    player.lastMoveAt = Date.now();
    player.state.nickname = profile.nickname || player.state.nickname;
    player.state.outfit = profile.outfit || player.state.outfit;
    if (profile.cosmeticLoadout !== undefined) {
      player.state.cosmeticLoadout = profile.cosmeticLoadout;
    }
    room.lastActivityAt = Date.now();

    this.socketToSession.set(ws, { roomId: room.state.roomId, playerId: profile.id });

    this.sendToSocket(ws, {
      type: 'joined_room',
      room: room.state,
      yourId: profile.id,
    });

    if (room.state.status === 'playing') {
      const snapshotPlayers: PlayerNetworkState[] = [];
      for (const p of room.players.values()) {
        snapshotPlayers.push(p.state);
      }
      this.sendToSocket(ws, {
        type: 'game_snapshot',
        timestamp: Date.now(),
        remainingTime: room.state.remainingSeconds,
        players: snapshotPlayers,
        loot: Array.from(room.loot.values()),
        destructibles: Array.from(room.destructibles.values()),
        bunkerState: room.bunker,
        activeZones: room.activeZones.filter((z) => z.expiresAt > Date.now()),
      });
    } else if (room.state.status === 'ended') {
      this.sendToSocket(ws, {
        type: 'match_over',
        rankings: this.computeRankings(room),
      });
    }

    this.broadcastToRoom(room, {
      type: 'lobby_update',
      room: room.state,
    });
  }

  private joinRoom(ws: WebSocket, room: ServerRoom, profile: PlayerProfile) {
    if (room.players.has(profile.id)) {
      this.reattachPlayerSocket(ws, room, profile);
      return;
    }

    // Displace a bot if room slots are saturated so joining humans always fit up to maxPlayers
    while (room.players.size >= room.state.settings.maxPlayers) {
      const botToRemove = Array.from(room.players.values()).find((p) => p.state.isBot);
      if (!botToRemove) break;
      room.players.delete(botToRemove.state.id);
      delete room.state.players[botToRemove.state.id];
    }

    const humanCountBefore = Array.from(room.players.values()).filter((p) => !p.state.isBot).length;
    const isHost = room.state.hostId === profile.id || humanCountBefore === 0;
    if (isHost) room.state.hostId = profile.id;

    const [sx, sy, sz] = this.getSafeSpawn(room.state.selectedMap, room.players, profile.id);
    const loadout = generateRandomPlayerLoadout();
    const slotAmmo = initSlotAmmoForLoadout(loadout);
    const now = Date.now();
    const throwables = createInitialThrowables();
    const grenadeTotal = throwables.frag + throwables.smoke + throwables.flash + throwables.molotov;

    const playerState: PlayerNetworkState = {
      id: profile.id,
      nickname: profile.nickname || 'Operator',
      isHost,
      isBot: false,
      ready: isHost,
      outfit: profile.outfit || 'woodland',
      cosmeticLoadout: sanitizeCosmeticLoadout(profile.cosmeticLoadout, !profile.cosmeticLoadout),
      health: 100,
      x: sx,
      y: sy,
      z: sz,
      yaw: 0,
      pitch: 0,
      loadoutSlots: loadout,
      carriedAttachments: [],
      activeAttachments: [],
      weaponId: loadout[0] || STARTER_WEAPON_ID,
      weaponSlot: 0,
      ammo: slotAmmo[0].ammo,
      reserveAmmo: slotAmmo[0].reserve,
      medkits: 1,
      grenades: grenadeTotal,
      throwables,
      foodQueue: ['mre_ration'],
      foodCount: 1,
      nextFoodId: 'mre_ration',
      foodBuffUntil: 0,
      hasKeycard: false,
      isShooting: false,
      isAiming: false,
      isReloading: false,
      isSprinting: false,
      isCrouching: false,
      isProne: false,
      isJumping: false,
      isDead: false,
      kills: 0,
      deaths: 0,
      headshots: 0,
      shotsFired: 0,
      shotsHit: 0,
      ping: 20,
      score: 0,
    };

    room.players.set(profile.id, {
      ws,
      publicCode: profile.publicCode,
      lastSeenAt: now,
      lastMoveAt: now,
      maxAirY: sy,
      wasAirborne: false,
      state: playerState,
      slotAmmo,
      lastInputSeq: 0,
      lastShotTime: 0,
      lastReloadStartTime: 0,
      pendingTimeouts: new Set(),
    });

    room.state.players[profile.id] = playerState;
    room.lastActivityAt = now;
    this.socketToSession.set(ws, { roomId: room.state.roomId, playerId: profile.id });

    if (!room.isQuickMatch && room.state.status === 'lobby') {
      this.syncLobbyBots(room);
    } else if (room.isQuickMatch && room.state.status === 'playing') {
      this.rebalanceQuickMatchBots(room);
    }

    this.sendToSocket(ws, {
      type: 'joined_room',
      room: room.state,
      yourId: profile.id,
    });

    this.broadcastToRoom(room, {
      type: 'lobby_update',
      room: room.state,
    });
  }

  private syncLobbyBots(room: ServerRoom) {
    if (room.isQuickMatch || room.state.status !== 'lobby') return;
    const humans = Array.from(room.players.values()).filter((p) => !p.state.isBot);
    const bots = Array.from(room.players.values()).filter((p) => p.state.isBot);
    const desiredBots = Math.max(
      0,
      Math.min(room.state.settings.botCount, room.state.settings.maxPlayers - humans.length)
    );

    if (bots.length > desiredBots) {
      let excess = bots.length - desiredBots;
      for (let i = bots.length - 1; i >= 0 && excess > 0; i--) {
        const b = bots[i];
        room.players.delete(b.state.id);
        delete room.state.players[b.state.id];
        excess--;
      }
    } else if (bots.length < desiredBots) {
      const usedNames = new Set(Array.from(room.players.values()).map((p) => p.state.nickname));
      let needed = desiredBots - bots.length;
      let idx = bots.length;
      while (needed > 0 && room.players.size < room.state.settings.maxPlayers) {
        const availableName = BOT_NAMES.find((n) => !usedNames.has(n)) || BOT_NAMES[idx % BOT_NAMES.length];
        usedNames.add(availableName);
        this.spawnBotInRoom(room, idx++, availableName);
        needed--;
      }
    }
  }

  private rebalanceQuickMatchBots(room: ServerRoom) {
    const humans = Array.from(room.players.values()).filter((p) => !p.state.isBot);
    const bots = Array.from(room.players.values()).filter((p) => p.state.isBot);
    const targetTotal = Math.min(room.state.settings.maxPlayers, 10);
    const desiredBots = Math.max(1, targetTotal - humans.length);

    if (bots.length > desiredBots) {
      let excess = bots.length - desiredBots;
      for (const b of bots) {
        if (excess <= 0) break;
        room.players.delete(b.state.id);
        delete room.state.players[b.state.id];
        excess--;
      }
    } else if (bots.length < desiredBots) {
      let needed = desiredBots - bots.length;
      let idx = bots.length;
      while (needed > 0 && room.players.size < room.state.settings.maxPlayers) {
        this.spawnBotInRoom(room, idx++);
        needed--;
      }
    }
  }

  private spawnBotInRoom(room: ServerRoom, idx: number, customName?: string) {
    const botId = `bot_${idx}_${Math.random().toString(36).substring(2, 6)}`;
    const botName = customName || BOT_NAMES[idx % BOT_NAMES.length];
    const [bx, by, bz] = this.getSafeSpawn(room.state.selectedMap, room.players, botId);
    const botLoadout = generateRandomPlayerLoadout();
    const botSlotAmmo = initSlotAmmoForLoadout(botLoadout);
    const throwables = createInitialThrowables();

    const botState: PlayerNetworkState = {
      id: botId,
      nickname: botName,
      isHost: false,
      isBot: true,
      ready: true,
      outfit: ['woodland', 'desert', 'arctic', 'urban', 'black_ops'][idx % 5] as CamoPattern,
      cosmeticLoadout: generateRandomBotCosmeticLoadout(),
      health: 100,
      x: bx,
      y: by,
      z: bz,
      yaw: Math.random() * Math.PI * 2,
      pitch: 0,
      loadoutSlots: botLoadout,
      carriedAttachments: [],
      activeAttachments: [],
      weaponId: botLoadout[0] || STARTER_WEAPON_ID,
      weaponSlot: 0,
      ammo: botSlotAmmo[0].ammo,
      reserveAmmo: botSlotAmmo[0].reserve,
      medkits: 1,
      grenades: 2,
      throwables,
      foodQueue: ['mre_ration'],
      foodCount: 1,
      nextFoodId: 'mre_ration',
      foodBuffUntil: 0,
      hasKeycard: false,
      isShooting: false,
      isAiming: false,
      isReloading: false,
      isSprinting: false,
      isCrouching: false,
      isProne: false,
      isJumping: false,
      isDead: false,
      kills: 0,
      deaths: 0,
      headshots: 0,
      shotsFired: 0,
      shotsHit: 0,
      ping: 5,
      score: 0,
    };

    room.players.set(botId, {
      lastSeenAt: Date.now(),
      lastMoveAt: Date.now(),
      maxAirY: by,
      wasAirborne: false,
      state: botState,
      slotAmmo: botSlotAmmo,
      lastInputSeq: 0,
      lastShotTime: 0,
      lastReloadStartTime: 0,
      pendingTimeouts: new Set(),
    });
    room.state.players[botId] = botState;
  }

  private removePlayerFromRoom(room: ServerRoom, playerId: string) {
    const player = room.players.get(playerId);
    if (!player) return;

    // Record departed player for scoreboard/rankings if they participated in combat
    if (
      room.state.status === 'playing' &&
      !player.state.isBot &&
      (player.state.kills > 0 || player.state.deaths > 0 || (player.state.shotsFired || 0) > 0)
    ) {
      const kills = player.state.kills;
      const deaths = player.state.deaths;
      const kd = deaths === 0 ? (kills > 0 ? kills : 0) : Math.round((kills / deaths) * 100) / 100;
      const shotsFired = player.state.shotsFired || 0;
      const shotsHit = player.state.shotsHit || 0;
      const accuracy = shotsFired > 0 ? Math.min(100, Math.round((shotsHit / shotsFired) * 100)) : 0;

      room.departedPlayers.set(player.state.id, {
        rank: 0,
        id: player.state.id,
        nickname: player.state.nickname,
        isBot: false,
        kills,
        deaths,
        kd,
        accuracy,
        headshots: player.state.headshots,
        score: player.state.score,
        departed: true,
      });
    }

    for (const t of player.pendingTimeouts) {
      clearTimeout(t);
    }
    player.pendingTimeouts.clear();

    room.players.delete(playerId);
    delete room.state.players[playerId];
    delete room.state.mapVotes[playerId];
    room.lastActivityAt = Date.now();

    let promotedHostName: string | null = null;
    if (room.state.hostId === playerId && room.players.size > 0) {
      const nextHuman =
        Array.from(room.players.values()).find((p) => !p.state.isBot && !p.disconnectedAt) ||
        Array.from(room.players.values()).find((p) => !p.state.isBot);
      if (nextHuman) {
        room.state.hostId = nextHuman.state.id;
        nextHuman.state.isHost = true;
        nextHuman.state.ready = true;
        promotedHostName = nextHuman.state.nickname;
      }
    }

    this.cancelRoomCountdown(room);
    if (!room.isQuickMatch && room.state.status === 'lobby') {
      this.syncLobbyBots(room);
    }

    this.broadcastToRoom(room, {
      type: 'lobby_update',
      room: room.state,
    });
    if (promotedHostName) {
      this.broadcastToRoom(room, {
        type: 'chat_broadcast',
        senderId: 'SYSTEM',
        senderName: 'COMMAND',
        text: `${promotedHostName} promoted to Squad Leader (previous host departed)`,
        time: Date.now(),
      });
    }

    const remainingHumans = Array.from(room.players.values()).filter((p) => !p.state.isBot);
    if (remainingHumans.length === 0) {
      this.clearRoomTimers(room);
      this.rooms.delete(room.state.roomId);
    }
  }

  private cleanupAbandonedRooms() {
    const now = Date.now();

    for (const [roomId, room] of Array.from(this.rooms.entries())) {
      for (const [playerId, player] of Array.from(room.players.entries())) {
        if (player.state.isBot) continue;
        if (player.disconnectedAt && now - player.disconnectedAt >= RECONNECT_GRACE_MS) {
          this.removePlayerFromRoom(room, playerId);
        }
      }

      if (!this.rooms.has(roomId)) continue;

      const remainingHumans = Array.from(room.players.values()).filter((p) => !p.state.isBot);
      if (remainingHumans.length === 0 && now - room.createdAt >= ABANDONED_EMPTY_ROOM_TTL_MS) {
        this.clearRoomTimers(room);
        this.rooms.delete(roomId);
        continue;
      }

      if (room.state.status === 'ended' && room.endedAt && now - room.endedAt >= ENDED_ROOM_TTL_MS) {
        this.clearRoomTimers(room);
        this.rooms.delete(roomId);
      }
    }
  }

  private startMatch(room: ServerRoom, forceNextMap?: MapId) {
    this.clearRoomTimers(room);

    room.state.status = 'playing';
    room.startedAt = Date.now();
    room.matchEndsAt = room.startedAt + room.state.settings.durationSeconds * 1000;
    room.endedAt = undefined;
    room.lastActivityAt = room.startedAt;
    room.state.remainingSeconds = room.state.settings.durationSeconds;
    room.departedPlayers.clear();
    room.activeZones = [];

    const winningMap: MapId =
      forceNextMap ||
      resolveWinningMap(
        room.state.mapVotes,
        room.state.selectedMap || room.state.settings.mapId || 'military_base',
        undefined,
        true
      );
    room.state.selectedMap = winningMap;
    room.loot = initLootForMap(winningMap);
    room.destructibles = initDestructibles(winningMap);
    const { bunker, chestDefs } = createBunkerAndChests(winningMap);
    room.bunker = bunker;
    room.chestDefs = chestDefs;

    const existingLobbyBots = Array.from(room.players.values()).filter((p) => p.state.isBot);
    const preservedBotNames = existingLobbyBots.map((b) => b.state.nickname);
    for (const [id, existing] of Array.from(room.players.entries())) {
      if (existing.state.isBot) {
        room.players.delete(id);
        delete room.state.players[id];
      }
    }

    for (const [, player] of room.players.entries()) {
      const [sx, sy, sz] = this.getSafeSpawn(winningMap, room.players, player.state.id);
      const loadout = generateRandomPlayerLoadout();
      const slotAmmo = initSlotAmmoForLoadout(loadout);
      const throwables = createInitialThrowables();
      const grenadeTotal = throwables.frag + throwables.smoke + throwables.flash + throwables.molotov;
      player.slotAmmo = slotAmmo;

      player.state.x = sx;
      player.state.y = sy;
      player.state.z = sz;
      player.maxAirY = sy;
      player.wasAirborne = false;
      player.state.yaw = Math.random() * Math.PI * 2;
      player.state.pitch = 0;
      player.state.health = 100;
      player.state.isDead = false;
      player.state.isReloading = false;
      player.state.isShooting = false;
      player.state.isAiming = false;
      player.state.isSprinting = false;
      player.state.isCrouching = false;
      player.state.isProne = false;
      player.state.isSliding = false;
      player.state.isJumping = false;
      player.state.loadoutSlots = loadout;
      player.state.carriedAttachments = [];
      player.state.activeAttachments = [];
      player.state.weaponId = loadout[0] || STARTER_WEAPON_ID;
      player.state.weaponSlot = 0;
      player.state.ammo = slotAmmo[0].ammo;
      player.state.reserveAmmo = slotAmmo[0].reserve;
      player.state.medkits = 1;
      player.state.grenades = grenadeTotal;
      player.state.throwables = throwables;
      player.state.foodQueue = ['mre_ration'];
      syncFoodFields(player.state);
      player.state.foodBuffUntil = 0;
      player.state.hasKeycard = false;
      player.state.discoveredCode = undefined;
      player.state.kills = 0;
      player.state.deaths = 0;
      player.state.headshots = 0;
      player.state.shotsFired = 0;
      player.state.shotsHit = 0;
      player.state.score = 0;
      player.ignoreSlotInputUntil = Date.now() + 250;
    }

    const desiredBots = room.isQuickMatch
      ? Math.max(1, Math.min(room.state.settings.maxPlayers - room.players.size, 10 - room.players.size))
      : Math.min(room.state.settings.botCount, room.state.settings.maxPlayers - room.players.size);
    for (let i = 0; i < desiredBots; i++) {
      this.spawnBotInRoom(room, i, preservedBotNames[i]);
    }

    room.state.players = {};
    for (const [id, p] of room.players.entries()) {
      room.state.players[id] = p.state;
    }

    this.broadcastToRoom(room, {
      type: 'match_starting',
      mapId: winningMap,
      room: room.state,
    });

    room.gameLoopInterval = setInterval(() => {
      this.tickRoom(room);
    }, 50);

    room.matchTimerInterval = setInterval(() => {
      if (room.state.status !== 'playing') return;
      const now = Date.now();
      if (room.matchEndsAt) {
        room.state.remainingSeconds = Math.max(0, Math.ceil((room.matchEndsAt - now) / 1000));
      } else {
        room.state.remainingSeconds = Math.max(0, room.state.remainingSeconds - 1);
      }
      if (room.state.remainingSeconds <= 0 || (room.matchEndsAt && now >= room.matchEndsAt)) {
        room.state.remainingSeconds = 0;
        this.endMatch(room);
      }
    }, 1000);
  }

  private respawnPlayerNow(
    room: ServerRoom,
    player: ServerPlayer,
    now: number,
    dynColliders?: SolidBoxCollider[]
  ) {
    for (const t of player.pendingTimeouts) {
      clearTimeout(t);
    }
    player.pendingTimeouts.clear();

    const [rx, ry, rz] = this.getSafeSpawn(
      room.state.selectedMap,
      room.players,
      player.state.id,
      [player.state.x, player.state.z],
      dynColliders
    );
    const loadout = generateRandomPlayerLoadout(player.state.loadoutSlots);
    const slotAmmo = initSlotAmmoForLoadout(loadout);
    const throwables = createInitialThrowables();
    const grenadeTotal = throwables.frag + throwables.smoke + throwables.flash + throwables.molotov;

    player.slotAmmo = slotAmmo;
    player.state.isDead = false;
    player.state.health = 100;
    player.state.x = rx;
    player.state.y = ry;
    player.state.z = rz;
    player.maxAirY = ry;
    player.wasAirborne = false;
    player.state.yaw = Math.random() * Math.PI * 2;
    player.state.pitch = 0;
    player.state.isReloading = false;
    player.state.isShooting = false;
    player.state.isAiming = false;
    player.state.isSprinting = false;
    player.state.isCrouching = false;
    player.state.isProne = false;
    player.state.isSliding = false;
    player.state.isJumping = false;
    player.state.loadoutSlots = loadout;
    player.state.carriedAttachments = [];
    player.state.activeAttachments = [];
    player.state.weaponSlot = 0;
    player.state.weaponId = loadout[0] || STARTER_WEAPON_ID;
    player.state.ammo = slotAmmo[0].ammo;
    player.state.reserveAmmo = slotAmmo[0].reserve;
    player.state.medkits = 1;
    player.state.grenades = grenadeTotal;
    player.state.throwables = throwables;
    player.state.foodQueue = ['mre_ration'];
    syncFoodFields(player.state);
    player.state.foodBuffUntil = 0;
    player.state.hasKeycard = false;
    player.ignoreSlotInputUntil = now + 200;

    this.broadcastToRoom(room, {
      type: 'player_respawned',
      player: player.state,
    });
  }

  private tickRoom(room: ServerRoom) {
    if (room.state.status !== 'playing') return;

    const now = Date.now();
    if (room.matchEndsAt) {
      const remSec = Math.max(0, Math.ceil((room.matchEndsAt - now) / 1000));
      room.state.remainingSeconds = remSec;
      if (now >= room.matchEndsAt || remSec <= 0) {
        room.state.remainingSeconds = 0;
        this.endMatch(room);
        return;
      }
    } else if (room.state.remainingSeconds <= 0) {
      this.endMatch(room);
      return;
    }

    const layout = getMapLayout(room.state.selectedMap, room.bunker.isOpen);
    const dynColliders = buildDynamicColliders(room.destructibles.values(), room.bunker.chests);

    // 1. Instant safety fallback if dead
    for (const [, player] of room.players.entries()) {
      if (player.state.isDead) {
        this.respawnPlayerNow(room, player, now, dynColliders);
      }
    }

    // 1a. Active Tactical Zones (expire smoke, apply Molotov fire DoT)
    room.activeZones = room.activeZones.filter((z) => z.expiresAt > now);
    for (const zone of room.activeZones) {
      if (zone.kind === 'fire') {
        for (const p of room.players.values()) {
          if (p.state.isDead) continue;
          const dist = Math.hypot(p.state.x - zone.x, p.state.z - zone.z);
          if (dist <= zone.radius && Math.abs(p.state.y - zone.y) < 2.2) {
            // 18 HP/s across 20Hz loop -> ~1 HP per tick with attacker attribution fallback
            this.applyDamage(room, p, 1, p, false, 'Incendiary Molotov');
          }
        }
      }
    }

    // 1b. Chest & Ground Loot Respawn Cooldowns (exclude active weapons so respawned containers stay fresh)
    for (const [chestId, chest] of Object.entries(room.bunker.chests)) {
      if (chest.isOpen && chest.respawnAt && now >= chest.respawnAt) {
        const def = room.chestDefs.get(chestId);
        if (def) {
          const activeChestWeaponIds = new Set<string>();
          for (const other of Object.values(room.bunker.chests)) {
            if (other.rewardWeaponId) activeChestWeaponIds.add(other.rewardWeaponId);
          }
          room.bunker.chests[chestId] = createChestFromDef(
            def,
            room.bunker.puzzleCode,
            false,
            false,
            activeChestWeaponIds
          );
        }
      }
    }
    for (const [lootId, item] of room.loot.entries()) {
      if (item.taken && item.respawnAt && now >= item.respawnAt) {
        if (lootId.startsWith('drop_') || lootId === 'loot_bunker_vault') {
          room.loot.delete(lootId);
        } else {
          const activeGroundWeapons = new Set<string>();
          for (const other of room.loot.values()) {
            if (!other.taken && other.type === 'weapon') activeGroundWeapons.add(other.itemId);
          }
          room.loot.set(lootId, createGroundLootEntry(lootId, item.x, item.y, item.z, undefined, activeGroundWeapons));
        }
      }
    }

    // 1c. Auto-Collect Nearby Consumables
    for (const p of room.players.values()) {
      if (p.state.isDead || p.state.isBot || p.disconnectedAt) continue;
      for (const item of room.loot.values()) {
        if (item.taken || item.type === 'weapon' || item.type === 'death_crate') continue;
        const distSq = (p.state.x - item.x) ** 2 + (p.state.z - item.z) ** 2;
        if (distSq > 2.1 * 2.1 || Math.abs(p.state.y - item.y) > 2.2) continue;

        if (item.type === 'medkit' && p.state.medkits >= 3) continue;
        if (item.type === 'grenade' && p.state.grenades >= MAX_GRENADES_CARRY) continue;
        if (item.type === 'food' && (p.state.foodQueue?.length || 0) >= MAX_FOOD_CARRY) continue;
        if (item.type === 'attachment' && p.state.carriedAttachments?.includes(item.itemId as WeaponAttachmentId)) {
          continue;
        }

        item.taken = true;
        item.respawnAt = now + 40_000;

        let feedbackMsg = '';
        if (item.type === 'ammo') {
          const gain = item.amount || 45;
          p.state.reserveAmmo = (p.state.reserveAmmo || 0) + gain;
          if (p.slotAmmo[p.state.weaponSlot]) {
            p.slotAmmo[p.state.weaponSlot].reserve = p.state.reserveAmmo;
          }
          feedbackMsg = `Auto-collected +${gain} Reserve Ammo`;
        } else if (item.type === 'medkit') {
          p.state.medkits = Math.min(3, p.state.medkits + (item.amount || 1));
          feedbackMsg = `Auto-collected Medkit (${p.state.medkits}/3)`;
        } else if (item.type === 'grenade') {
          const nadeType: ThrowableType =
            item.itemId === 'smoke_grenade'
              ? 'smoke'
              : item.itemId === 'flash_grenade'
              ? 'flash'
              : item.itemId === 'molotov'
              ? 'molotov'
              : 'frag';
          grantThrowable(p.state, nadeType, item.amount || 1);
          feedbackMsg = `Auto-collected ${item.name} (${p.state.grenades}/${MAX_GRENADES_CARRY})`;
        } else if (item.type === 'food') {
          const foodDef = FOOD_CATALOG[item.itemId] || FOOD_CATALOG['mre_ration'];
          grantFoodItems(p.state, foodDef.id, item.amount || 1);
          feedbackMsg = `Auto-collected ${foodDef.name} (${p.state.foodCount}/${MAX_FOOD_CARRY})`;
        } else if (item.type === 'attachment') {
          const att = ATTACHMENT_CATALOG[item.itemId as WeaponAttachmentId];
          if (att) {
            if (!p.state.carriedAttachments) p.state.carriedAttachments = [];
            if (!p.state.carriedAttachments.includes(att.id)) {
              p.state.carriedAttachments.push(att.id);
            }
            if (!p.state.activeAttachments) p.state.activeAttachments = [];
            if (!p.state.activeAttachments.includes(att.id)) {
              p.state.activeAttachments.push(att.id);
              feedbackMsg = `Equipped ${att.name}`;
            }
          }
        } else if (item.type === 'keycard') {
          p.state.hasKeycard = true;
          feedbackMsg = 'Collected Bunker Security Keycard';
        }

        if (feedbackMsg) {
          this.sendToSocket(p.ws, {
            type: 'loot_feedback',
            message: feedbackMsg,
            rarity: item.rarity,
            items: [feedbackMsg],
          });
        }
      }
    }

    // 2. Authoritative Bot AI Simulation with Grid Pathfinding & Weapon Selection
    const allAlive = Array.from(room.players.values()).filter((p) => !p.state.isDead);

    for (const [id, bot] of room.players.entries()) {
      if (!bot.state.isBot || bot.state.isDead) continue;

      let nearestDist = 9999;
      let targetPlayer: ServerPlayer | null = null;
      for (const other of allAlive) {
        if (other.state.id === id) continue;
        const dist = Math.hypot(other.state.x - bot.state.x, other.state.z - bot.state.z);
        if (dist < nearestDist) {
          nearestDist = dist;
          targetPlayer = other;
        }
      }

      if (bot.state.health < 55 && now - (bot.lastFoodTime || 0) > 4000) {
        if ((bot.state.foodQueue?.length || 0) > 0) {
          consumeFoodItem(bot.state, now);
          bot.lastFoodTime = now;
        } else if (bot.state.medkits > 0) {
          bot.state.medkits -= 1;
          bot.state.health = Math.min(100, bot.state.health + 45);
          bot.lastFoodTime = now;
        }
      }

      // Smart slot selection based on distance & ammo
      if (bot.state.loadoutSlots) {
        if (nearestDist < 2.8 && bot.state.loadoutSlots[3] && bot.state.weaponSlot !== 3) {
          this.switchBotSlot(bot, 3);
        } else if (bot.state.ammo <= 0 && bot.state.reserveAmmo <= 0) {
          for (let s = 0; s < 3; s++) {
            if ((bot.slotAmmo[s]?.ammo || 0) > 0 && s !== bot.state.weaponSlot) {
              this.switchBotSlot(bot, s);
              break;
            }
          }
        } else if (nearestDist >= 4 && bot.state.weaponSlot === 3) {
          this.switchBotSlot(bot, 0);
        }
      }

      let nextX = bot.state.x;
      let nextZ = bot.state.z;
      let hasClearLos = false;

      if (targetPlayer && nearestDist < 70) {
        const dx = targetPlayer.state.x - bot.state.x;
        const dz = targetPlayer.state.z - bot.state.z;
        const dist = Math.max(0.001, Math.hypot(dx, dz));
        const eyeY = bot.state.y + 1.45;
        const tEyeY = targetPlayer.state.y + (targetPlayer.state.isCrouching ? 0.9 : 1.35);

        hasClearLos = hasLineOfSight(
          layout,
          bot.state.x,
          eyeY,
          bot.state.z,
          targetPlayer.state.x,
          tEyeY,
          targetPlayer.state.z,
          dynColliders,
          room.activeZones,
          now
        );

        const targetYaw = Math.atan2(dx, dz);
        const botSpeedBoost = now < (bot.state.foodBuffUntil || 0) ? 1.1 : 1.0;

        if (hasClearLos && nearestDist < 26) {
          bot.state.yaw = targetYaw;
          bot.state.isCrouching = Math.floor(now / 1800 + id.length) % 3 === 0;
          if (nearestDist > 13) {
            nextX += Math.sin(targetYaw) * 0.21 * botSpeedBoost;
            nextZ += Math.cos(targetYaw) * 0.21 * botSpeedBoost;
          } else {
            const strafeSign = Math.floor(now / 2200 + id.length) % 2 === 0 ? 1 : -1;
            nextX += Math.cos(targetYaw) * 0.13 * strafeSign * botSpeedBoost;
            nextZ -= Math.sin(targetYaw) * 0.13 * strafeSign * botSpeedBoost;
          }
        } else {
          // Use A*/BFS waypoint routing around walls & buildings
          bot.state.isCrouching = false;
          if (!bot.botTargetWaypoint || !bot.botNextPathAt || now >= bot.botNextPathAt) {
            bot.botTargetWaypoint = findNextBotWaypoint(
              room.state.selectedMap,
              layout,
              bot.state.x,
              bot.state.z,
              targetPlayer.state.x,
              targetPlayer.state.z
            );
            bot.botNextPathAt = now + 500;
          }
          const [wx, wz] = bot.botTargetWaypoint;
          const moveYaw = Math.atan2(wx - bot.state.x, wz - bot.state.z);
          bot.state.yaw = hasClearLos ? targetYaw : moveYaw;
          nextX += Math.sin(moveYaw) * 0.22 * botSpeedBoost;
          nextZ += Math.cos(moveYaw) * 0.22 * botSpeedBoost;
        }

        // Occasionally throw frag/smoke if enemy is mid-range & bots haven't thrown recently
        if (
          !hasClearLos &&
          nearestDist > 9 &&
          nearestDist < 18 &&
          (bot.state.throwables?.frag || 0) > 0 &&
          now >= (bot.botThrowCooldownAt || 0) &&
          Math.random() < 0.025
        ) {
          bot.botThrowCooldownAt = now + 12_000;
          bot.state.throwables!.frag -= 1;
          syncGrenadeTotal(bot.state);
          this.spawnThrowable(
            room,
            bot,
            'frag',
            targetYaw,
            0.15,
            layout,
            dynColliders
          );
        }

        const weapon = WEAPON_CATALOG[bot.state.weaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
        const fireIntervalMs = (60 / weapon.fireRate) * 1000;
        const canStrike = weapon.category === 'melee' ? nearestDist <= weapon.range : bot.state.ammo > 0;
        if (hasClearLos && nearestDist < weapon.range && now - bot.lastShotTime >= fireIntervalMs && canStrike) {
          bot.lastShotTime = now;
          if (weapon.category !== 'melee') bot.state.ammo -= 1;
          bot.state.shotsFired = (bot.state.shotsFired || 0) + 1;
          bot.state.isShooting = true;
          if (Math.random() < 0.34) {
            bot.state.shotsHit = (bot.state.shotsHit || 0) + 1;
            const isHeadshot = Math.random() < 0.18;
            const damage = Math.round(weapon.damage * (isHeadshot ? weapon.headshotMultiplier : 1.0));
            this.applyDamage(room, targetPlayer, damage, bot, isHeadshot);
          }
        } else {
          bot.state.isShooting = false;
          if (weapon.category !== 'melee' && bot.state.ammo <= 0 && !bot.state.isReloading) {
            bot.state.isReloading = true;
            bot.lastReloadStartTime = now;
            this.schedulePlayerTimeout(
              bot,
              () => {
                bot.state.ammo = weapon.magazineSize;
                bot.state.isReloading = false;
              },
              weapon.reloadTime * 1000
            );
          }
        }
      } else {
        bot.state.isCrouching = false;
        bot.state.yaw += 0.018;
        nextX += Math.sin(bot.state.yaw) * 0.1;
        nextZ += Math.cos(bot.state.yaw) * 0.1;
        bot.state.isShooting = false;
      }

      const resolved = resolveSweptCollision(
        layout,
        bot.state.x,
        bot.state.z,
        nextX,
        nextZ,
        bot.state.y,
        bot.state.isCrouching ? 1.15 : 1.75,
        0.55,
        dynColliders
      );
      if (Math.abs(resolved.x - bot.state.x) + Math.abs(resolved.z - bot.state.z) < 0.025) {
        bot.botNextPathAt = 0; // force repath
        bot.state.yaw += 0.65;
      }
      bot.state.x = resolved.x;
      bot.state.z = resolved.z;
      bot.state.y = getWalkableSupportY(layout, resolved.x, resolved.z, bot.state.y);
    }

    // 3. Broadcast World Snapshot
    const snapshotPlayers: PlayerNetworkState[] = [];
    for (const p of room.players.values()) {
      snapshotPlayers.push(p.state);
    }

    this.broadcastToRoom(room, {
      type: 'game_snapshot',
      timestamp: now,
      remainingTime: room.state.remainingSeconds,
      players: snapshotPlayers,
      loot: Array.from(room.loot.values()),
      destructibles: Array.from(room.destructibles.values()),
      bunkerState: room.bunker,
      activeZones: room.activeZones,
    });
  }

  private switchBotSlot(bot: ServerPlayer, slot: number) {
    const targetWepId = bot.state.loadoutSlots?.[slot];
    if (!targetWepId || !WEAPON_CATALOG[targetWepId]) return;
    if (bot.slotAmmo[bot.state.weaponSlot]) {
      bot.slotAmmo[bot.state.weaponSlot] = { ammo: bot.state.ammo, reserve: bot.state.reserveAmmo };
    }
    const saved = bot.slotAmmo[slot] || {
      ammo: WEAPON_CATALOG[targetWepId].magazineSize,
      reserve: WEAPON_CATALOG[targetWepId].reserveAmmo,
    };
    bot.state.weaponSlot = slot;
    bot.state.weaponId = targetWepId;
    bot.state.ammo = saved.ammo;
    bot.state.reserveAmmo = saved.reserve;
    bot.state.isReloading = false;
  }

  private applyDamage(
    room: ServerRoom,
    victim: ServerPlayer,
    damage: number,
    attacker: ServerPlayer,
    isHeadshot: boolean,
    weaponNameOverride?: string
  ) {
    if (victim.state.isDead || damage <= 0) return;

    victim.state.health = Math.max(0, victim.state.health - damage);

    if (attacker !== victim) {
      this.sendToSocket(attacker.ws, {
        type: 'hit_feedback',
        damage,
        isHeadshot,
        victimId: victim.state.id,
      });
    }

    if (victim.state.health <= 0) {
      victim.state.deaths += 1;
      if (attacker.state.id !== victim.state.id) {
        attacker.state.kills += 1;
        attacker.state.score += isHeadshot ? 150 : 100;
        if (isHeadshot) attacker.state.headshots += 1;
      }

      const nowTs = Date.now();
      const droppedWep = WEAPON_CATALOG[victim.state.weaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
      const killerWep = WEAPON_CATALOG[attacker.state.weaponId] || droppedWep;
      const dropWeaponId = droppedWep.category !== 'melee' ? droppedWep.id : undefined;
      const dropAmmo = 30;
      const dropMedkits = victim.state.medkits > 0 ? 1 : 0;
      const dropFoodId =
        victim.state.foodQueue && victim.state.foodQueue.length > 0 ? victim.state.foodQueue[0] : undefined;
      const dropKeycard = !!victim.state.hasKeycard;

      const deathRarity: LootRarity = dropKeycard
        ? 'epic'
        : dropWeaponId
        ? droppedWep.rarity
        : dropMedkits > 0
        ? 'uncommon'
        : 'common';

      const deathDropId = `drop_death_${nowTs}_${Math.random().toString(36).substring(2, 5)}`;
      room.loot.set(deathDropId, {
        id: deathDropId,
        type: 'death_crate',
        itemId: dropWeaponId || (dropMedkits > 0 ? 'medkit' : 'ammo_pack'),
        name: `${victim.state.nickname}'s Death Crate`,
        rarity: deathRarity,
        x: victim.state.x,
        y: Math.max(0.0, victim.state.y),
        z: victim.state.z,
        amount: droppedWep.magazineSize,
        taken: false,
        deathLoot: {
          victimName: victim.state.nickname,
          weaponId: dropWeaponId,
          ammo: dropAmmo,
          medkits: dropMedkits,
          hasKeycard: dropKeycard,
          foodId: dropFoodId,
          suppliesClaimed: false,
        },
      });

      this.broadcastToRoom(room, {
        type: 'kill_event',
        killerId: attacker.state.id,
        killerName: attacker.state.nickname,
        victimId: victim.state.id,
        victimName: victim.state.nickname,
        weaponName: weaponNameOverride || killerWep.name,
        isHeadshot,
      });

      // Instant 0ms respawn at random LOS-occluded safe location with fresh random 4-slot loadout
      const dynColliders = buildDynamicColliders(room.destructibles.values(), room.bunker.chests);
      this.respawnPlayerNow(room, victim, nowTs, dynColliders);
    }
  }

  public computeRankings(room: ServerRoom): MatchRankingRow[] {
    const activeRows: MatchRankingRow[] = Array.from(room.players.values()).map((p) => {
      const deaths = p.state.deaths;
      const kills = p.state.kills;
      const kd = deaths === 0 ? (kills > 0 ? kills : 0) : Math.round((kills / deaths) * 100) / 100;
      const shotsFired = p.state.shotsFired || 0;
      const shotsHit = p.state.shotsHit || 0;
      const accuracy = shotsFired > 0 ? Math.min(100, Math.round((shotsHit / shotsFired) * 100)) : 0;
      return {
        rank: 0,
        id: p.state.id,
        nickname: p.state.nickname,
        isBot: p.state.isBot,
        kills,
        deaths,
        kd,
        accuracy,
        headshots: p.state.headshots,
        score: p.state.score,
      };
    });

    const combined = [...activeRows, ...Array.from(room.departedPlayers.values())];
    combined.sort((a, b) => {
      if (b.kd !== a.kd) return b.kd - a.kd;
      if (b.kills !== a.kills) return b.kills - a.kills;
      if (a.deaths !== b.deaths) return a.deaths - b.deaths;
      return b.score - a.score;
    });

    return combined.map((row, idx) => ({ ...row, rank: idx + 1 }));
  }

  private endMatch(room: ServerRoom) {
    if (room.state.status === 'ended') return;
    room.state.status = 'ended';
    room.state.remainingSeconds = 0;
    room.endedAt = Date.now();
    this.clearRoomTimers(room);

    // Flush match stats for persistent profiles
    for (const p of room.players.values()) {
      if (!p.state.isBot && p.publicCode) {
        this.store?.recordServerMatchStats(p.publicCode, {
          kills: p.state.kills,
          deaths: p.state.deaths,
          headshots: p.state.headshots,
          matches: 1,
        });
      }
    }

    const rankings = this.computeRankings(room);

    this.broadcastToRoom(room, {
      type: 'match_over',
      rankings,
    });

    // Endless Quick Match map rotation
    if (room.isQuickMatch) {
      const currentIdx = ALL_MAP_IDS.indexOf(room.state.selectedMap);
      const nextMap = ALL_MAP_IDS[(currentIdx + 1) % ALL_MAP_IDS.length];
      this.scheduleRoomTimeout(
        room,
        () => {
          const humans = Array.from(room.players.values()).filter((p) => !p.state.isBot);
          if (humans.length > 0) {
            this.startMatch(room, nextMap);
          }
        },
        4500
      );
      return;
    }

    for (const [id, existing] of Array.from(room.players.entries())) {
      if (existing.state.isBot) {
        room.players.delete(id);
        delete room.state.players[id];
      } else {
        existing.state.ready = existing.state.isHost;
      }
    }
    this.syncLobbyBots(room);
  }

  private spawnThrowable(
    room: ServerRoom,
    thrower: ServerPlayer,
    grenadeType: ThrowableType,
    yaw: number,
    pitch: number,
    layout: MapLayoutSpec,
    dynColliders: SolidBoxCollider[]
  ) {
    const nowTs = Date.now();
    const fwd = thrower.state.isBot
      ? { x: Math.sin(yaw), z: Math.cos(yaw) }
      : getForwardVectorFromYaw(yaw);
    const gDirX = fwd.x;
    const gDirY = Math.max(-0.25, Math.min(0.42, Math.sin(pitch) * 0.65 + 0.12));
    const gDirZ = fwd.z;
    const gMag = Math.sqrt(gDirX * gDirX + gDirY * gDirY + gDirZ * gDirZ) || 1;
    const ndx = gDirX / gMag;
    const ndy = gDirY / gMag;
    const ndz = gDirZ / gMag;
    const gOriginY = thrower.state.y + 1.45;
    const maxThrowDist = raycastLayoutDistance(layout, thrower.state.x, gOriginY, thrower.state.z, ndx, ndy, ndz, 12.5, dynColliders);
    const throwDist = Math.max(1.2, maxThrowDist - 0.5);
    const throwX = thrower.state.x + ndx * throwDist;
    const throwZ = thrower.state.z + ndz * throwDist;
    const throwY = getWalkableSupportY(layout, throwX, throwZ, Math.max(0, gOriginY + ndy * throwDist)) + 0.15;
    const fuseMs = grenadeType === 'molotov' ? 650 : grenadeType === 'flash' ? 750 : 900;
    const detonateAt = nowTs + fuseMs;

    this.broadcastToRoom(room, {
      type: 'grenade_thrown',
      throwerId: thrower.state.id,
      grenadeType,
      origin: [thrower.state.x, gOriginY, thrower.state.z],
      target: [throwX, throwY, throwZ],
      detonateAt,
    });

    this.scheduleRoomTimeout(
      room,
      () => {
        if (room.state.status !== 'playing') return;
        const currLayout = getMapLayout(room.state.selectedMap, room.bunker.isOpen);
        const currDyn = buildDynamicColliders(room.destructibles.values(), room.bunker.chests);

        if (grenadeType === 'smoke') {
          room.activeZones.push({
            id: `smoke_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: 'smoke',
            x: throwX,
            y: throwY,
            z: throwZ,
            radius: 6.5,
            expiresAt: Date.now() + 14_000,
          });
          return;
        }

        if (grenadeType === 'molotov') {
          room.activeZones.push({
            id: `fire_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: 'fire',
            x: throwX,
            y: throwY,
            z: throwZ,
            radius: 4.5,
            expiresAt: Date.now() + 7_500,
          });
          for (const target of room.players.values()) {
            if (target.state.isDead) continue;
            const d = Math.hypot(target.state.x - throwX, target.state.z - throwZ);
            if (d < 4.5 && hasLineOfSight(currLayout, throwX, throwY + 0.3, throwZ, target.state.x, target.state.y + 1.0, target.state.z, currDyn)) {
              this.applyDamage(room, target, 24, thrower, false, 'Incendiary Molotov');
            }
          }
          return;
        }

        if (grenadeType === 'flash') {
          for (const target of room.players.values()) {
            if (target.state.isDead) continue;
            const d = Math.hypot(target.state.x - throwX, target.state.z - throwZ);
            if (
              d < 13.0 &&
              hasLineOfSight(currLayout, throwX, throwY + 0.35, throwZ, target.state.x, target.state.y + 1.4, target.state.z, currDyn)
            ) {
              const intensity = Math.max(0.2, Math.min(1, 1 - d / 13.0));
              this.sendToSocket(target.ws, {
                type: 'flash_effect',
                intensity,
                durationMs: Math.round(1400 + intensity * 1800),
              });
            }
          }
          return;
        }

        // Frag grenade: strictly wall-occluded explosion
        for (const target of room.players.values()) {
          if (target.state.isDead) continue;
          const gDist = Math.hypot(target.state.x - throwX, target.state.z - throwZ);
          if (
            gDist < 6.8 &&
            hasLineOfSight(currLayout, throwX, throwY + 0.35, throwZ, target.state.x, target.state.y + 1.0, target.state.z, currDyn)
          ) {
            const dmg = Math.round((1 - gDist / 6.8) * 105);
            this.applyDamage(room, target, dmg, thrower, false, 'M67 Frag Grenade');
          }
        }
        this.damageDestructiblesInBlast(room, throwX, throwY, throwZ, 6.8, 140, thrower, currLayout, currDyn);
      },
      fuseMs
    );
  }

  private damageDestructiblesInBlast(
    room: ServerRoom,
    bx: number,
    by: number,
    bz: number,
    radius: number,
    maxDamage: number,
    attacker: ServerPlayer,
    layout: MapLayoutSpec,
    dynColliders: SolidBoxCollider[]
  ) {
    for (const d of room.destructibles.values()) {
      if (d.destroyed || d.type === 'door') continue;
      const dDist = Math.hypot(d.x - bx, d.y + 0.7 - by, d.z - bz);
      if (dDist < radius) {
        d.health -= Math.round((1 - dDist / radius) * maxDamage);
        if (d.health <= 0) {
          d.destroyed = true;
          if (d.type === 'barrel') {
            for (const target of room.players.values()) {
              if (target.state.isDead) continue;
              const bDist = Math.hypot(target.state.x - d.x, target.state.z - d.z);
              if (
                bDist < 7.0 &&
                hasLineOfSight(layout, d.x, d.y + 0.8, d.z, target.state.x, target.state.y + 1.0, target.state.z, dynColliders)
              ) {
                const barrelDmg = Math.round((1 - bDist / 7.0) * 110);
                this.applyDamage(room, target, barrelDmg, attacker, false, 'Fuel Drum Explosion');
              }
            }
          }
        }
      }
    }
  }

  private handlePlayerInput(ws: WebSocket, room: ServerRoom, playerId: string, input: any) {
    if (room.state.status !== 'playing') return;
    const p = room.players.get(playerId);
    if (!p || p.state.isDead || !input) return;

    const nowMoveTs = Date.now();
    const dt = Math.min(0.12, Math.max(0.015, (nowMoveTs - p.lastMoveAt) / 1000));
    p.lastMoveAt = nowMoveTs;

    const forward = typeof input.forward === 'number' && Number.isFinite(input.forward) ? Math.max(-1, Math.min(1, input.forward)) : 0;
    const strafe = typeof input.strafe === 'number' && Number.isFinite(input.strafe) ? Math.max(-1, Math.min(1, input.strafe)) : 0;
    const yaw = typeof input.yaw === 'number' && Number.isFinite(input.yaw) ? input.yaw : p.state.yaw;
    const pitch = typeof input.pitch === 'number' && Number.isFinite(input.pitch) ? Math.max(-1.6, Math.min(1.6, input.pitch)) : p.state.pitch;

    p.lastSeenAt = nowMoveTs;
    p.lastInputSeq = typeof input.seq === 'number' ? input.seq : p.lastInputSeq + 1;
    room.lastActivityAt = nowMoveTs;

    const layout = getMapLayout(room.state.selectedMap, room.bunker.isOpen);
    const speedBuff = nowMoveTs < (p.state.foodBuffUntil || 0) ? 1.1 : 1.0;
    const activeSlide = !!input.isSliding && !input.isProne;
    const activeSprint = !!input.isSprinting && !input.isAiming && !input.isShooting && !input.isProne && forward > 0.1;

    // Speed scales strictly with dt (m/s * dt), eliminating flood speed-hack
    const metersPerSec = (activeSlide ? 9.2 : activeSprint ? 7.4 : input.isCrouching ? 2.8 : input.isProne ? 1.6 : 5.0) * speedBuff;
    const step = metersPerSec * dt;
    const moveVec = computeHorizontalMoveVector(
      yaw,
      activeSlide ? 1 : forward,
      activeSlide ? strafe * 0.25 : strafe
    );

    const moveX = moveVec.x * step;
    const moveZ = moveVec.z * step;

    const playerHeight = input.isProne ? 0.55 : input.isCrouching || activeSlide ? 1.1 : 1.75;
    const dynColliders = buildDynamicColliders(room.destructibles.values(), room.bunker.chests);

    const prevSupport = getWalkableSupportY(layout, p.state.x, p.state.z, p.state.y);
    const rawClientY = typeof input.y === 'number' && Number.isFinite(input.y) ? input.y : p.state.y;
    const nearbyLadder = layout.ladders.find(
      (l) => Math.hypot(l.x - p.state.x, l.z - p.state.z) <= 2.2
    );
    const maxClimbY = nearbyLadder ? Math.max(prevSupport + 2.6, nearbyLadder.maxY + 0.6) : prevSupport + 2.6;
    const clampedClientY = Math.max(0, Math.min(maxClimbY, rawClientY));

    const resolved = resolveSweptCollision(
      layout,
      p.state.x,
      p.state.z,
      p.state.x + moveX,
      p.state.z + moveZ,
      clampedClientY,
      playerHeight,
      0.55,
      dynColliders
    );
    const supportY = getWalkableSupportY(layout, resolved.x, resolved.z, Math.max(p.state.y, clampedClientY));
    const onLadder = !!nearbyLadder && clampedClientY <= nearbyLadder.maxY + 0.4;
    const finalY = input.isJumping || onLadder || clampedClientY > supportY + 0.1 ? Math.max(supportY, clampedClientY) : supportY;

    // Authoritative fall damage calculation when landing from high drops (> 4.8m)
    if (onLadder) {
      p.wasAirborne = false;
      p.maxAirY = finalY;
    } else if (finalY > supportY + 0.35) {
      p.wasAirborne = true;
      p.maxAirY = Math.max(p.maxAirY, finalY);
    } else if (p.wasAirborne) {
      const dropHeight = p.maxAirY - supportY;
      p.wasAirborne = false;
      p.maxAirY = supportY;
      if (dropHeight > 4.8) {
        const fallDmg = Math.round((dropHeight - 4.8) * 14);
        if (fallDmg > 0) {
          this.applyDamage(room, p, fallDmg, p, false, 'Hard Landing');
          if (p.state.isDead) return;
        }
      }
    } else {
      p.maxAirY = finalY;
    }

    p.state.x = resolved.x;
    p.state.z = resolved.z;
    p.state.y = finalY;
    p.state.yaw = yaw;
    p.state.pitch = pitch;

    if (p.slotAmmo[p.state.weaponSlot]) {
      p.slotAmmo[p.state.weaponSlot].ammo = p.state.ammo;
      p.slotAmmo[p.state.weaponSlot].reserve = p.state.reserveAmmo;
    }

    if (
      nowMoveTs >= (p.ignoreSlotInputUntil || 0) &&
      typeof input.weaponSlot === 'number' &&
      input.weaponSlot >= 0 &&
      input.weaponSlot <= 3 &&
      input.weaponSlot !== p.state.weaponSlot
    ) {
      const targetWepId = p.state.loadoutSlots?.[input.weaponSlot];
      if (targetWepId && WEAPON_CATALOG[targetWepId]) {
        p.state.weaponSlot = input.weaponSlot;
        p.state.weaponId = targetWepId;
        const wepData = WEAPON_CATALOG[targetWepId];
        const savedAmmo = p.slotAmmo[input.weaponSlot] || { ammo: wepData.magazineSize, reserve: wepData.reserveAmmo };
        p.slotAmmo[input.weaponSlot] = savedAmmo;
        p.state.ammo = savedAmmo.ammo;
        p.state.reserveAmmo = savedAmmo.reserve;
        p.state.isReloading = false;
      }
    }

    const equippedWepData = WEAPON_CATALOG[p.state.weaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
    const isMeleeWep = equippedWepData.category === 'melee';
    p.state.isAiming = isMeleeWep ? false : !!input.isAiming;
    p.state.isSprinting = activeSprint;
    p.state.isCrouching = !!input.isCrouching;
    p.state.isProne = !!input.isProne;
    p.state.isSliding = activeSlide;
    p.state.isJumping = !onLadder && finalY > supportY + 0.14;

    if (input.isReloading && !p.state.isReloading && p.state.reserveAmmo > 0) {
      const magCap = getEffectiveMagSize(p.state.weaponId, p.state.activeAttachments);
      if (p.state.ammo < magCap) {
        const reloadSlot = p.state.weaponSlot;
        p.state.isReloading = true;
        p.lastReloadStartTime = nowMoveTs;
        this.schedulePlayerTimeout(
          p,
          () => {
            if (!p.state.isDead && p.state.weaponSlot === reloadSlot) {
              const effCap = getEffectiveMagSize(p.state.weaponId, p.state.activeAttachments);
              const needed = Math.max(0, effCap - p.state.ammo);
              const transfer = Math.min(needed, p.state.reserveAmmo);
              p.state.ammo += transfer;
              p.state.reserveAmmo -= transfer;
              if (p.slotAmmo[reloadSlot]) {
                p.slotAmmo[reloadSlot].ammo = p.state.ammo;
                p.slotAmmo[reloadSlot].reserve = p.state.reserveAmmo;
              }
            }
            p.state.isReloading = false;
          },
          (equippedWepData.reloadTime || 1.8) * 1000
        );
      }
    }

    if (input.useMedkit && p.state.medkits > 0 && p.state.health < 100) {
      p.state.medkits -= 1;
      p.state.health = Math.min(100, p.state.health + 45);
    }

    if (input.useFood && nowMoveTs - (p.lastFoodTime || 0) > 600) {
      const requestedIndex =
        typeof input.useFoodIndex === 'number' && Number.isInteger(input.useFoodIndex) ? input.useFoodIndex : 0;
      const consumed = consumeFoodItem(p.state, nowMoveTs, requestedIndex);
      if (consumed) {
        p.lastFoodTime = nowMoveTs;
        const boostSuffix = consumed.boostSeconds ? ` · +10% Speed (${consumed.boostSeconds}s)` : '';
        this.sendToSocket(ws, {
          type: 'loot_feedback',
          message: `Consumed ${consumed.name} (+${consumed.healed} HP${boostSuffix})`,
          rarity: FOOD_CATALOG[consumed.foodId]?.rarity || 'common',
          items: [],
        });
      }
    }

    if (input.throwGrenade && p.state.grenades > 0 && nowMoveTs - (p.lastGrenadeTime || 0) > 1200) {
      syncGrenadeTotal(p.state);
      const tMap = p.state.throwables!;
      const requested: ThrowableType = input.throwGrenadeType || 'frag';
      const chosenType: ThrowableType | null =
        (tMap[requested] || 0) > 0
          ? requested
          : (['frag', 'smoke', 'flash', 'molotov'] as ThrowableType[]).find((k) => (tMap[k] || 0) > 0) || null;

      if (chosenType) {
        tMap[chosenType] -= 1;
        syncGrenadeTotal(p.state);
        p.lastGrenadeTime = nowMoveTs;
        this.spawnThrowable(room, p, chosenType, yaw, pitch, layout, dynColliders);
      }
    }
  }

  private handleFireShot(
    room: ServerRoom,
    playerId: string,
    origin: [number, number, number],
    direction: [number, number, number],
    weaponId: string
  ) {
    if (room.state.status !== 'playing') return;
    const attacker = room.players.get(playerId);
    if (!attacker || attacker.state.isDead) return;
    if (!Array.isArray(origin) || origin.length !== 3 || !Array.isArray(direction) || direction.length !== 3) return;
    if (!origin.every(Number.isFinite) || !direction.every(Number.isFinite)) return;

    // Origin sanity validation: shot origin must be near the server-side player eye
    const [ox, oy, oz] = origin;
    const originDelta = Math.hypot(ox - attacker.state.x, oy - (attacker.state.y + 1.5), oz - attacker.state.z);
    if (originDelta > 3.2) return;

    const equippedWeapon = WEAPON_CATALOG[attacker.state.weaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
    const requestedWeapon = weaponId ? WEAPON_CATALOG[weaponId] : undefined;
    const isMeleeAttack = equippedWeapon.category === 'melee' || requestedWeapon?.category === 'melee';
    const weapon = isMeleeAttack
      ? equippedWeapon.category === 'melee'
        ? equippedWeapon
        : requestedWeapon!
      : equippedWeapon;

    const now = Date.now();
    const fireIntervalMs = (60 / weapon.fireRate) * 1000 * 0.85;
    if (now - attacker.lastShotTime < fireIntervalMs) return;

    if (!isMeleeAttack) {
      if (attacker.state.ammo <= 0) return;
      attacker.state.ammo -= 1;
      if (attacker.slotAmmo[attacker.state.weaponSlot]) {
        attacker.slotAmmo[attacker.state.weaponSlot].ammo = attacker.state.ammo;
      }
    }

    attacker.lastShotTime = now;
    attacker.lastSeenAt = now;
    attacker.state.isShooting = true;
    attacker.state.isSprinting = false;
    attacker.state.shotsFired = (attacker.state.shotsFired || 0) + 1;
    room.lastActivityAt = now;

    const [dx, dy, dz] = direction;
    const mag = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const baseDx = dx / mag;
    const baseDy = dy / mag;
    const baseDz = dz / mag;

    const layout = getMapLayout(room.state.selectedMap, room.bunker.isOpen);
    const dynColliders = buildDynamicColliders(room.destructibles.values(), room.bunker.chests);
    const pelletCount = Math.max(1, Math.min(12, weapon.pellets || 1));
    const spreadRad = weapon.spread * (attacker.state.activeAttachments?.includes('tactical_grip') ? 0.85 : 1.0);

    let firstWallDist = weapon.range;
    let registeredAnyPlayerHit = false;
    const hitAccum = new Map<ServerPlayer, { damage: number; headshot: boolean }>();

    for (let pIdx = 0; pIdx < pelletCount; pIdx++) {
      let rdx = baseDx;
      let rdy = baseDy;
      let rdz = baseDz;

      if (pelletCount > 1 && spreadRad > 0) {
        const jx = (Math.random() - 0.5) * spreadRad * 2.4;
        const jy = (Math.random() - 0.5) * spreadRad * 2.0;
        const jz = (Math.random() - 0.5) * spreadRad * 2.4;
        const pm = Math.hypot(baseDx + jx, baseDy + jy, baseDz + jz) || 1;
        rdx = (baseDx + jx) / pm;
        rdy = (baseDy + jy) / pm;
        rdz = (baseDz + jz) / pm;
      }

      let closestHitDist = raycastLayoutDistance(layout, ox, oy, oz, rdx, rdy, rdz, weapon.range, dynColliders);
      if (pIdx === 0) firstWallDist = closestHitDist;

      let hitPlayer: ServerPlayer | null = null;
      let isHeadshot = false;

      for (const [id, target] of room.players.entries()) {
        if (id === playerId || target.state.isDead) continue;

        const tx = target.state.x;
        const ty = target.state.y + (target.state.isCrouching ? 0.7 : 1.1);
        const tz = target.state.z;

        const vx = tx - ox;
        const vy = ty - oy;
        const vz = tz - oz;

        const proj = vx * rdx + vy * rdy + vz * rdz;
        if (proj < 0 || proj > closestHitDist) continue;

        const px = ox + rdx * proj;
        const py = oy + rdy * proj;
        const pz = oz + rdz * proj;

        const distSq = (tx - px) ** 2 + (ty - py) ** 2 + (tz - pz) ** 2;
        if (distSq <= 0.65 * 0.65) {
          closestHitDist = proj;
          hitPlayer = target;
          isHeadshot = py > ty + 0.35;
        }
      }

      if (hitPlayer) {
        registeredAnyPlayerHit = true;
        const rawDmg = weapon.damage;
        const pelletDmg = Math.round(rawDmg * (isHeadshot ? weapon.headshotMultiplier : 1.0));
        const prev = hitAccum.get(hitPlayer);
        if (prev) {
          prev.damage = Math.min(180, prev.damage + pelletDmg);
          prev.headshot = prev.headshot || isHeadshot;
        } else {
          hitAccum.set(hitPlayer, { damage: pelletDmg, headshot: isHeadshot });
        }
      }
    }

    if (registeredAnyPlayerHit) {
      attacker.state.shotsHit = (attacker.state.shotsHit || 0) + 1;
    }

    for (const [target, hit] of hitAccum.entries()) {
      this.applyDamage(room, target, hit.damage, attacker, hit.headshot);
    }

    // Wall-occluded Rocket / GL Splash
    if (weapon.splashRadius && weapon.splashRadius > 0) {
      const impactX = ox + baseDx * firstWallDist;
      const impactY = oy + baseDy * firstWallDist;
      const impactZ = oz + baseDz * firstWallDist;
      const radius = weapon.splashRadius;

      for (const target of room.players.values()) {
        if (target.state.isDead || hitAccum.has(target)) continue;
        const sDist = Math.hypot(target.state.x - impactX, target.state.y + 0.9 - impactY, target.state.z - impactZ);
        if (
          sDist < radius &&
          hasLineOfSight(layout, impactX, impactY + 0.25, impactZ, target.state.x, target.state.y + 1.0, target.state.z, dynColliders)
        ) {
          const factor = target.state.id === playerId ? 0.45 : 1.0;
          const splashDmg = Math.max(10, Math.round((1 - sDist / radius) * weapon.damage * factor));
          this.applyDamage(room, target, splashDmg, attacker, false);
        }
      }

      this.damageDestructiblesInBlast(room, impactX, impactY, impactZ, radius, weapon.damage * 1.25, attacker, layout, dynColliders);
    }

    // Direct ray hit on barrels, barricades, and shatterable glass
    const destructibleMaxRange = Math.min(firstWallDist + 0.25, isMeleeAttack ? weapon.range : 85);
    for (const d of room.destructibles.values()) {
      if (d.destroyed || d.type === 'door') continue;
      const cy = d.y + (d.h ? d.h * 0.5 : 0.8);
      const vx = d.x - ox;
      const vy = cy - oy;
      const vz = d.z - oz;
      const proj = vx * baseDx + vy * baseDy + vz * baseDz;
      if (proj < 0 || proj > destructibleMaxRange) continue;

      const px = ox + baseDx * proj;
      const py = oy + baseDy * proj;
      const pz = oz + baseDz * proj;
      const hitRad = d.type === 'glass' ? 1.5 : 1.2;
      const distSq = (d.x - px) ** 2 + (cy - py) ** 2 + (d.z - pz) ** 2;
      if (distSq <= hitRad * hitRad) {
        const dDmg = weapon.category === 'shotgun' ? weapon.damage * 4 : weapon.damage;
        d.health -= dDmg;
        if (d.health <= 0) {
          d.destroyed = true;
          if (d.type === 'barrel') {
            for (const target of room.players.values()) {
              if (target.state.isDead) continue;
              const bDist = Math.hypot(target.state.x - d.x, target.state.z - d.z);
              if (
                bDist < 7.0 &&
                hasLineOfSight(layout, d.x, d.y + 0.8, d.z, target.state.x, target.state.y + 1.0, target.state.z, dynColliders)
              ) {
                const barrelDmg = Math.round((1 - bDist / 7.0) * 110);
                this.applyDamage(room, target, barrelDmg, attacker, false, 'Fuel Drum Explosion');
              }
            }
          }
        }
      }
    }
  }

  private handleInteract(
    ws: WebSocket,
    room: ServerRoom,
    playerId: string,
    msg: Extract<WSClientMessage, { type: 'interact' }>
  ) {
    if (room.state.status !== 'playing') return;
    const p = room.players.get(playerId);
    if (!p || p.state.isDead) return;
    const nowInteract = Date.now();
    if (p.lastInteractAt && nowInteract - p.lastInteractAt < 120) return;
    p.lastInteractAt = nowInteract;
    room.lastActivityAt = nowInteract;

    if (msg.interactionType === 'toggle_attachment') {
      const attId = msg.targetId as WeaponAttachmentId;
      const att = ATTACHMENT_CATALOG[attId];
      if (!att || !p.state.carriedAttachments?.includes(attId)) return;
      if (!p.state.activeAttachments) p.state.activeAttachments = [];
      const idx = p.state.activeAttachments.indexOf(attId);
      let attached = false;
      if (idx >= 0) {
        p.state.activeAttachments.splice(idx, 1);
      } else {
        p.state.activeAttachments.push(attId);
        attached = true;
      }
      const effCap = getEffectiveMagSize(p.state.weaponId, p.state.activeAttachments);
      if (effCap > 0 && p.state.ammo > effCap) {
        const overflow = p.state.ammo - effCap;
        p.state.ammo = effCap;
        p.state.reserveAmmo += overflow;
        if (p.slotAmmo[p.state.weaponSlot]) {
          p.slotAmmo[p.state.weaponSlot].ammo = p.state.ammo;
          p.slotAmmo[p.state.weaponSlot].reserve = p.state.reserveAmmo;
        }
      }
      this.sendToSocket(ws, {
        type: 'loot_feedback',
        message: attached ? `Attached ${att.name}` : `Detached ${att.name}`,
        rarity: attached ? 'rare' : 'common',
        items: [att.shortName],
      });
      return;
    }

    const equipWeaponIntoSlot = (wepId: string, slotIndex: number): string | null => {
      const slots: [string, string, string, string] = p.state.loadoutSlots || [
        STARTER_WEAPON_ID,
        STARTER_SECONDARY_ID,
        STARTER_PISTOL_ID,
        STARTER_MELEE_ID,
      ];
      const prevWepId = slots[slotIndex] || null;
      const wep = WEAPON_CATALOG[wepId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
      slots[slotIndex] = wep.id;
      p.state.loadoutSlots = slots;

      const prevReserve = p.slotAmmo[slotIndex]?.reserve || 0;
      const effMag = getEffectiveMagSize(wep.id, p.state.activeAttachments);
      const newAmmoState = {
        ammo: effMag,
        reserve: Math.max(wep.magazineSize * 2, prevWepId === wep.id ? prevReserve + wep.magazineSize : wep.reserveAmmo),
      };
      p.slotAmmo[slotIndex] = newAmmoState;
      p.state.weaponSlot = slotIndex;
      p.state.weaponId = wep.id;
      p.state.ammo = newAmmoState.ammo;
      p.state.reserveAmmo = newAmmoState.reserve;
      p.state.isReloading = false;
      p.ignoreSlotInputUntil = Date.now() + 250;
      return prevWepId;
    };

    if (msg.interactionType === 'door') {
      const door = room.destructibles.get(msg.targetId);
      if (!door || door.type !== 'door' || door.destroyed) return;
      const dist = Math.hypot(p.state.x - door.x, p.state.z - door.z);
      if (dist > 4.5) return;
      door.isOpen = !door.isOpen;
      this.sendToSocket(ws, {
        type: 'loot_feedback',
        message: door.isOpen ? 'Tactical Door Opened' : 'Tactical Door Closed',
        items: [],
      });
      return;
    }

    if (msg.interactionType === 'pickup') {
      const item = room.loot.get(msg.targetId);
      if (!item || item.taken) return;

      const dist = Math.hypot(p.state.x - item.x, p.state.y - item.y, p.state.z - item.z);
      if (dist > 4.5) return;

      if (item.type === 'weapon') {
        const wep = WEAPON_CATALOG[item.itemId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
        const slots: [string, string, string, string] = p.state.loadoutSlots || [
          STARTER_WEAPON_ID,
          STARTER_SECONDARY_ID,
          STARTER_PISTOL_ID,
          STARTER_MELEE_ID,
        ];
        const allowedSlots = getValidSlotsForWeapon(wep.category);
        const existingSlot = allowedSlots.find((s) => slots[s] === wep.id);
        const emptySlot = allowedSlots.find((s) => !slots[s]);
        const explicitSlot =
          typeof msg.targetSlot === 'number' && allowedSlots.includes(msg.targetSlot) ? msg.targetSlot : undefined;
        const autoSingleSlot = allowedSlots.length === 1 ? allowedSlots[0] : undefined;

        if (existingSlot !== undefined) {
          item.taken = true;
          item.respawnAt = Date.now() + 45_000;
          const bonus = wep.magazineSize;
          if (p.slotAmmo[existingSlot]) p.slotAmmo[existingSlot].reserve += bonus;
          if (p.state.weaponSlot === existingSlot) p.state.reserveAmmo += bonus;
          this.sendToSocket(ws, {
            type: 'loot_feedback',
            message: `Refilled +${bonus} ammo for ${wep.name}`,
            rarity: item.rarity,
            items: [`+${bonus} Ammo (${wep.name})`],
          });
        } else if (explicitSlot !== undefined || emptySlot !== undefined || autoSingleSlot !== undefined) {
          const slotToUse =
            explicitSlot !== undefined ? explicitSlot : emptySlot !== undefined ? emptySlot : autoSingleSlot!;
          item.taken = true;
          item.respawnAt = Date.now() + 45_000;
          const droppedPrev = equipWeaponIntoSlot(wep.id, slotToUse);
          if (droppedPrev && droppedPrev !== wep.id) {
            const prevData = WEAPON_CATALOG[droppedPrev];
            if (prevData) {
              const dropId = `drop_swap_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`;
              room.loot.set(dropId, {
                id: dropId,
                type: 'weapon',
                itemId: prevData.id,
                name: `${prevData.name} [${prevData.rarity.toUpperCase()}]`,
                rarity: prevData.rarity,
                x: p.state.x,
                y: Math.max(0.25, p.state.y + 0.15),
                z: p.state.z,
                amount: prevData.magazineSize,
                taken: false,
              });
            }
          }
          this.sendToSocket(ws, {
            type: 'loot_feedback',
            message: `Equipped ${wep.name} in Slot ${slotToUse + 1}`,
            rarity: wep.rarity,
            items: [`${wep.name}`],
          });
        } else {
          this.sendToSocket(ws, {
            type: 'loot_feedback',
            message: `Primary & Secondary big-gun slots full — choose Slot 1 or 2 for ${wep.name}`,
            rarity: wep.rarity,
            items: [],
            weaponOffer: {
              sourceType: 'ground',
              sourceId: item.id,
              weaponId: wep.id,
              weaponName: wep.name,
              category: wep.category,
              rarity: wep.rarity,
              slotsFull: true,
            },
          });
        }
      } else if (item.type === 'death_crate' && item.deathLoot) {
        const dl = item.deathLoot;
        const collectedItems: string[] = [];

        if (!dl.suppliesClaimed) {
          dl.suppliesClaimed = true;
          if (dl.ammo && dl.ammo > 0) {
            p.state.reserveAmmo = (p.state.reserveAmmo || 0) + dl.ammo;
            if (p.slotAmmo[p.state.weaponSlot]) {
              p.slotAmmo[p.state.weaponSlot].reserve = p.state.reserveAmmo;
            }
            collectedItems.push(`+${dl.ammo} Ammo`);
          }
          if (dl.medkits && dl.medkits > 0) {
            const prevMeds = p.state.medkits;
            p.state.medkits = Math.min(3, prevMeds + dl.medkits);
            const gained = p.state.medkits - prevMeds;
            collectedItems.push(gained > 0 ? `+${gained} Medkit` : 'Medkits Full (3/3)');
          }
          if (dl.foodId) {
            const fDef = FOOD_CATALOG[dl.foodId] || FOOD_CATALOG['mre_ration'];
            const added = grantFoodItems(p.state, fDef.id, 1);
            if (added > 0) collectedItems.push(`+${added} ${fDef.name}`);
          }
          if (dl.hasKeycard) {
            p.state.hasKeycard = true;
            collectedItems.push('Bunker Security Keycard');
          }
        }

        let weaponOfferPayload: any = undefined;
        if (dl.weaponId) {
          const wep = WEAPON_CATALOG[dl.weaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
          const slots: [string, string, string, string] = p.state.loadoutSlots || [
            STARTER_WEAPON_ID,
            STARTER_SECONDARY_ID,
            STARTER_PISTOL_ID,
            STARTER_MELEE_ID,
          ];
          const allowedSlots = getValidSlotsForWeapon(wep.category);
          const existingSlot = allowedSlots.find((s) => slots[s] === wep.id);
          const emptySlot = allowedSlots.find((s) => !slots[s]);
          const explicitSlot =
            typeof msg.targetSlot === 'number' && allowedSlots.includes(msg.targetSlot) ? msg.targetSlot : undefined;
          const autoSingleSlot = allowedSlots.length === 1 ? allowedSlots[0] : undefined;

          if (existingSlot !== undefined) {
            item.taken = true;
            item.respawnAt = Date.now() + 45_000;
            const bonus = wep.magazineSize;
            if (p.slotAmmo[existingSlot]) p.slotAmmo[existingSlot].reserve += bonus;
            if (p.state.weaponSlot === existingSlot) p.state.reserveAmmo += bonus;
            collectedItems.push(`+${bonus} ${wep.name} Ammo`);
          } else if (explicitSlot !== undefined || emptySlot !== undefined || autoSingleSlot !== undefined) {
            const slotToUse =
              explicitSlot !== undefined ? explicitSlot : emptySlot !== undefined ? emptySlot : autoSingleSlot!;
            item.taken = true;
            item.respawnAt = Date.now() + 45_000;
            const droppedPrev = equipWeaponIntoSlot(wep.id, slotToUse);
            collectedItems.push(`${wep.name} [Slot ${slotToUse + 1}]`);
            if (droppedPrev && droppedPrev !== wep.id) {
              const prevData = WEAPON_CATALOG[droppedPrev];
              if (prevData) {
                const dropId = `drop_swap_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`;
                room.loot.set(dropId, {
                  id: dropId,
                  type: 'weapon',
                  itemId: prevData.id,
                  name: `${prevData.name} [${prevData.rarity.toUpperCase()}]`,
                  rarity: prevData.rarity,
                  x: p.state.x,
                  y: Math.max(0.25, p.state.y + 0.15),
                  z: p.state.z,
                  amount: prevData.magazineSize,
                  taken: false,
                });
              }
            }
          } else {
            weaponOfferPayload = {
              sourceType: 'ground',
              sourceId: item.id,
              weaponId: wep.id,
              weaponName: wep.name,
              category: wep.category,
              rarity: wep.rarity,
              slotsFull: true,
            };
          }
        } else {
          item.taken = true;
          item.respawnAt = Date.now() + 45_000;
        }

        this.sendToSocket(ws, {
          type: 'loot_feedback',
          message:
            collectedItems.length > 0
              ? `Looted ${dl.victimName}: ${collectedItems.join(' · ')}`
              : weaponOfferPayload
              ? `${dl.victimName}'s Crate: Choose firearm slot for ${weaponOfferPayload.weaponName}`
              : `Looted ${dl.victimName}'s Death Crate`,
          rarity: item.rarity,
          items: collectedItems,
          weaponOffer: weaponOfferPayload,
        });
      } else {
        if (item.type === 'food' && (p.state.foodQueue?.length || 0) >= MAX_FOOD_CARRY) {
          this.sendToSocket(ws, {
            type: 'loot_feedback',
            message: `Rations Inventory Full (${MAX_FOOD_CARRY}/${MAX_FOOD_CARRY})`,
            items: [],
          });
          return;
        }
        item.taken = true;
        item.respawnAt = Date.now() + 40_000;
        if (item.type === 'ammo') {
          p.state.reserveAmmo = (p.state.reserveAmmo || 0) + (item.amount || 45);
          if (p.slotAmmo[p.state.weaponSlot]) p.slotAmmo[p.state.weaponSlot].reserve = p.state.reserveAmmo;
        } else if (item.type === 'medkit') {
          p.state.medkits = Math.min(3, p.state.medkits + (item.amount || 1));
        } else if (item.type === 'grenade') {
          const nadeType: ThrowableType =
            item.itemId === 'smoke_grenade'
              ? 'smoke'
              : item.itemId === 'flash_grenade'
              ? 'flash'
              : item.itemId === 'molotov'
              ? 'molotov'
              : 'frag';
          grantThrowable(p.state, nadeType, item.amount || 1);
        } else if (item.type === 'food') {
          const fDef = FOOD_CATALOG[item.itemId] || FOOD_CATALOG['mre_ration'];
          grantFoodItems(p.state, fDef.id, item.amount || 1);
          this.sendToSocket(ws, {
            type: 'loot_feedback',
            message: `Picked up ${fDef.name} (${p.state.foodCount}/${MAX_FOOD_CARRY})`,
            rarity: fDef.rarity,
            items: [fDef.name],
          });
        } else if (item.type === 'attachment') {
          const att = ATTACHMENT_CATALOG[item.itemId as WeaponAttachmentId];
          if (att) {
            if (!p.state.carriedAttachments) p.state.carriedAttachments = [];
            if (!p.state.carriedAttachments.includes(att.id)) p.state.carriedAttachments.push(att.id);
            if (!p.state.activeAttachments) p.state.activeAttachments = [];
            if (!p.state.activeAttachments.includes(att.id)) {
              p.state.activeAttachments.push(att.id);
              this.sendToSocket(ws, {
                type: 'loot_feedback',
                message: `Equipped Attachment: ${att.name}`,
                rarity: 'rare',
                items: [att.name],
              });
            }
          }
        } else if (item.type === 'keycard') {
          p.state.hasKeycard = true;
        }
      }
    } else if (msg.interactionType === 'bunker_code') {
      const keycardBypass = msg.codeInput === 'KEYCARD' && !!p.state.hasKeycard;
      if (keycardBypass || msg.codeInput === room.bunker.puzzleCode) {
        if (keycardBypass) {
          p.state.hasKeycard = false;
        }
        room.bunker.locked = false;
        room.bunker.isOpen = true;
        this.sendToSocket(ws, {
          type: 'bunker_code_result',
          success: true,
          message: keycardBypass
            ? 'KEYCARD ACCEPTED: BLAST DOORS OPENING.'
            : 'ACCESS GRANTED: CIPHER VERIFIED. VAULT OPENING.',
        });
        this.broadcastToRoom(room, {
          type: 'chat_broadcast',
          senderId: 'HQ_ALERT',
          senderName: 'HQ ALERT',
          text: `${p.state.nickname} unlocked the Fortified Bunker Vault!`,
          time: Date.now(),
        });
      } else {
        this.sendToSocket(ws, {
          type: 'bunker_code_result',
          success: false,
          message: 'SECURITY ERROR: INVALID CIPHER CODE OR NO KEYCARD.',
        });
      }
    } else if (msg.interactionType === 'open_chest' || msg.interactionType === 'claim_chest_weapon') {
      const chest = room.bunker.chests[msg.targetId];
      if (!chest) return;
      const dist = Math.hypot(p.state.x - chest.x, p.state.y - chest.y, p.state.z - chest.z);
      if (dist > 5.2) return;

      const def = room.chestDefs.get(chest.id);
      if (def?.isBunkerVault && room.bunker.locked) {
        this.sendToSocket(ws, {
          type: 'loot_feedback',
          message: 'Vault is sealed — unlock blast door first.',
          items: [],
        });
        return;
      }

      const firstOpen = !chest.isOpen;
      if (firstOpen) {
        chest.isOpen = true;
        chest.respawnAt = Date.now() + (def?.respawnSeconds || 50) * 1000;
      }

      const collectedItems: string[] = [];
      if (!chest.suppliesClaimed) {
        chest.suppliesClaimed = true;
        if (chest.rewardAmmo && chest.rewardAmmo > 0) {
          p.state.reserveAmmo = (p.state.reserveAmmo || 0) + chest.rewardAmmo;
          if (p.slotAmmo[p.state.weaponSlot]) {
            p.slotAmmo[p.state.weaponSlot].reserve = p.state.reserveAmmo;
          }
          collectedItems.push(`+${chest.rewardAmmo} Ammo`);
        }
        if (chest.rewardMedkits && chest.rewardMedkits > 0) {
          const prevMeds = p.state.medkits;
          p.state.medkits = Math.min(3, prevMeds + chest.rewardMedkits);
          const gained = p.state.medkits - prevMeds;
          collectedItems.push(gained > 0 ? `+${gained} Medkit (Max 3)` : 'Medkits Full (3/3)');
        }
        if (chest.rewardGrenades && chest.rewardGrenades > 0) {
          const nadeChoices: ThrowableType[] = ['frag', 'smoke', 'flash', 'molotov'];
          const pick = nadeChoices[Math.floor(Math.random() * nadeChoices.length)];
          const gained = grantThrowable(p.state, pick, chest.rewardGrenades);
          if (gained > 0) collectedItems.push(`+${gained} ${pick.toUpperCase()} Nade`);
        }
        if (chest.rewardFoodId && (chest.rewardFoodCount || 0) > 0) {
          const fDef = FOOD_CATALOG[chest.rewardFoodId] || FOOD_CATALOG['mre_ration'];
          const added = grantFoodItems(p.state, fDef.id, chest.rewardFoodCount || 1);
          collectedItems.push(added > 0 ? `+${added} ${fDef.name}` : `Rations Full (${MAX_FOOD_CARRY}/${MAX_FOOD_CARRY})`);
        }
        if (chest.rewardAttachment) {
          const att = ATTACHMENT_CATALOG[chest.rewardAttachment];
          if (att) {
            if (!p.state.carriedAttachments) p.state.carriedAttachments = [];
            if (!p.state.carriedAttachments.includes(att.id)) p.state.carriedAttachments.push(att.id);
            if (!p.state.activeAttachments) p.state.activeAttachments = [];
            if (!p.state.activeAttachments.includes(att.id)) {
              p.state.activeAttachments.push(att.id);
              collectedItems.push(`+${att.shortName}`);
            }
          }
        }
        if (chest.rewardKeycard) {
          p.state.hasKeycard = true;
          collectedItems.push('Bunker Security Keycard');
        }
        if (chest.rewardClueCode) {
          p.state.discoveredCode = chest.rewardClueCode;
          collectedItems.push(`Cipher Intel: ${chest.rewardClueCode}`);
        }
      }

      let weaponOfferPayload: any = undefined;
      if (chest.rewardWeaponId && !chest.rewardWeaponClaimed) {
        const rewardWep = WEAPON_CATALOG[chest.rewardWeaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
        const slots: [string, string, string, string] = p.state.loadoutSlots || [
          STARTER_WEAPON_ID,
          STARTER_SECONDARY_ID,
          STARTER_PISTOL_ID,
          STARTER_MELEE_ID,
        ];
        const allowedSlots = getValidSlotsForWeapon(rewardWep.category);
        const existingSlot = allowedSlots.find((s) => slots[s] === rewardWep.id);
        const emptySlot = allowedSlots.find((s) => !slots[s]);
        const explicitSlot =
          typeof msg.targetSlot === 'number' && allowedSlots.includes(msg.targetSlot) ? msg.targetSlot : undefined;

        if (existingSlot !== undefined) {
          chest.rewardWeaponClaimed = true;
          const bonus = rewardWep.magazineSize;
          if (p.slotAmmo[existingSlot]) p.slotAmmo[existingSlot].reserve += bonus;
          if (p.state.weaponSlot === existingSlot) p.state.reserveAmmo += bonus;
          collectedItems.push(`+${bonus} ${rewardWep.name} Ammo`);
        } else if (explicitSlot !== undefined || emptySlot !== undefined) {
          const targetSlotIdx = explicitSlot !== undefined ? explicitSlot : emptySlot!;
          const prevDroppedId = equipWeaponIntoSlot(rewardWep.id, targetSlotIdx);
          chest.rewardWeaponClaimed = true;
          collectedItems.push(`${rewardWep.name} [Slot ${targetSlotIdx + 1}]`);

          if (prevDroppedId && prevDroppedId !== rewardWep.id) {
            const prevWep = WEAPON_CATALOG[prevDroppedId];
            if (prevWep) {
              const dropId = `drop_chest_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`;
              room.loot.set(dropId, {
                id: dropId,
                type: 'weapon',
                itemId: prevWep.id,
                name: `${prevWep.name} [${prevWep.rarity.toUpperCase()}]`,
                rarity: prevWep.rarity,
                x: p.state.x,
                y: Math.max(0.25, p.state.y + 0.15),
                z: p.state.z,
                amount: prevWep.magazineSize,
                taken: false,
              });
            }
          }
        } else {
          weaponOfferPayload = {
            sourceType: 'chest',
            sourceId: chest.id,
            weaponId: rewardWep.id,
            weaponName: rewardWep.name,
            category: rewardWep.category,
            rarity: rewardWep.rarity,
            slotsFull: true,
          };
        }
      }

      if (firstOpen) {
        const labelWep = chest.rewardWeaponId ? WEAPON_CATALOG[chest.rewardWeaponId]?.name || chest.name : chest.name;
        this.broadcastToRoom(room, {
          type: 'chest_opened',
          chestId: chest.id,
          weaponName: labelWep,
          rarity: chest.rarity,
          openerName: p.state.nickname,
        });
      }

      this.sendToSocket(ws, {
        type: 'loot_feedback',
        message:
          collectedItems.length > 0
            ? `${chest.name}: ${collectedItems.join(' · ')}`
            : weaponOfferPayload
            ? `${chest.name}: Choose firearm slot to equip ${weaponOfferPayload.weaponName}`
            : `${chest.name} already looted`,
        rarity: chest.rarity,
        items: collectedItems,
        chestId: chest.id,
        weaponOffer: weaponOfferPayload,
      });
    }
  }
}
