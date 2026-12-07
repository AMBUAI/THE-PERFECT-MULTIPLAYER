import {
  ActiveTacticalZone,
  BunkerChestState,
  BunkerDoorState,
  DestructibleObjectState,
  LootItemNetwork,
  LootRarity,
  MapId,
  MatchRankingRow,
  PlayerInput,
  PlayerNetworkState,
  PlayerProfile,
  ThrowableType,
  WeaponAttachmentId,
  WeaponOfferPrompt,
} from '../../shared/types.ts';
import {
  ATTACHMENT_CATALOG,
  FOOD_CATALOG,
  generateChestLootContents,
  generateRandomPlayerLoadout,
  getRandomWeightedWeapon,
  getValidSlotsForWeapon,
  rollRandomAttachment,
  rollWeightedRarity,
  STARTER_MELEE_ID,
  STARTER_PISTOL_ID,
  STARTER_SECONDARY_ID,
  STARTER_WEAPON_ID,
  WEAPON_CATALOG,
} from '../../shared/weapons.ts';
import {
  generateRandomBotCosmeticLoadout,
  sanitizeCosmeticLoadout,
} from '../../shared/cosmetics.ts';
import {
  buildDynamicColliders,
  ChestSpawnDef,
  getMapLayout,
  getWalkableSupportY,
  MapLayoutSpec,
  raycastLayoutDistance,
  resolveHorizontalCollision,
  SolidBoxCollider,
} from '../../shared/mapLayouts.ts';

export interface OfflinePracticeCallbacks {
  onSnapshot: (
    players: PlayerNetworkState[],
    loot: LootItemNetwork[],
    destructibles: DestructibleObjectState[],
    bunker: BunkerDoorState,
    remainingSeconds: number,
    activeZones: ActiveTacticalZone[]
  ) => void;
  onKillEvent: (event: {
    killerId: string;
    killerName: string;
    victimId: string;
    victimName: string;
    weaponName: string;
    isHeadshot: boolean;
  }) => void;
  onHitFeedback: (damage: number, isHeadshot: boolean) => void;
  onGrenadeThrown: (event: {
    throwerId: string;
    grenadeType: ThrowableType;
    origin: [number, number, number];
    target: [number, number, number];
    detonateAt: number;
  }) => void;
  onFlashEffect: (intensity: number, durationMs: number) => void;
  onPlayerRespawned: (player: PlayerNetworkState) => void;
  onBunkerCodeResult: (success: boolean, message: string) => void;
  onChestOpened: (chestId: string, weaponName: string, rarity: LootRarity, openerName: string) => void;
  onLootFeedback: (feedback: {
    message: string;
    rarity?: LootRarity;
    items: string[];
    chestId?: string;
    weaponOffer?: WeaponOfferPrompt;
  }) => void;
  onMatchOver?: (rankings: MatchRankingRow[]) => void;
}

interface SlotAmmo {
  ammo: number;
  reserve: number;
}

interface BotBrain {
  patrolTarget: [number, number];
  nextThinkAt: number;
  nextShotAt: number;
  strafeSign: number;
}

interface PendingGrenade {
  id: string;
  throwerId: string;
  grenadeType: ThrowableType;
  target: [number, number, number];
  detonateAt: number;
}

const BOT_CALLSIGNS = [
  'SPECTER-01',
  'VIPER-02',
  'KILO-03',
  'NOMAD-04',
  'RAZOR-05',
  'HAWK-06',
];

const BOT_OUTFITS: Array<PlayerNetworkState['outfit']> = [
  'woodland',
  'desert',
  'arctic',
  'urban',
  'black_ops',
];

export class OfflinePracticeSession {
  public readonly mapId: MapId;
  private profile: PlayerProfile;
  private callbacks: OfflinePracticeCallbacks;
  private layout: MapLayoutSpec;

  private players = new Map<string, PlayerNetworkState>();
  private slotAmmo = new Map<string, Record<number, SlotAmmo>>();
  private reloadTimers = new Map<string, number>();
  private botBrains = new Map<string, BotBrain>();
  private lastShotTime = new Map<string, number>();

  private loot: LootItemNetwork[] = [];
  private destructibles: DestructibleObjectState[] = [];
  private chestDefs = new Map<string, ChestSpawnDef>();
  private bunker!: BunkerDoorState;
  private activeZones: ActiveTacticalZone[] = [];
  private pendingGrenades: PendingGrenade[] = [];

  private tickHandle: number | null = null;
  private startedAt: number = Date.now();
  private lastTickAt: number = Date.now();
  private durationSeconds: number = 300;
  private ended: boolean = false;
  private disposed: boolean = false;
  private nextZoneSeq = 1;
  private nextLootSeq = 1;

  constructor(
    mapId: MapId,
    profile: PlayerProfile,
    callbacks: OfflinePracticeCallbacks,
    botCount: number = 5,
    durationSeconds: number = 300
  ) {
    this.mapId = mapId;
    this.profile = profile;
    this.callbacks = callbacks;
    this.durationSeconds = Math.max(10, Math.round(durationSeconds));
    this.layout = getMapLayout(mapId, false);

    this.initWorldState();
    this.initPlayers(botCount);
  }

  public start() {
    if (this.tickHandle !== null || this.disposed) return;
    this.ended = false;
    this.startedAt = Date.now();
    this.lastTickAt = Date.now();
    this.emitSnapshot();
    this.tickHandle = window.setInterval(() => this.tick(), 33);
  }

  public stop() {
    this.disposed = true;
    if (this.tickHandle !== null) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
  }

  public resetMatch() {
    this.ended = false;
    this.activeZones = [];
    this.pendingGrenades = [];
    this.reloadTimers.clear();
    this.initWorldState();
    for (const p of this.players.values()) {
      p.kills = 0;
      p.deaths = 0;
      p.headshots = 0;
      p.score = 0;
      p.shotsFired = 0;
      p.shotsHit = 0;
      this.respawnPlayerInstant(p, false);
    }
    this.startedAt = Date.now();
    this.emitSnapshot();
  }

  public computeRankings(): MatchRankingRow[] {
    const rows: MatchRankingRow[] = Array.from(this.players.values()).map((p) => {
      const deaths = p.deaths || 0;
      const kills = p.kills || 0;
      const kd = deaths === 0 ? (kills > 0 ? kills : 0) : Math.round((kills / deaths) * 100) / 100;
      const shotsFired = p.shotsFired || 0;
      const shotsHit = p.shotsHit || 0;
      const accuracy = shotsFired > 0 ? Math.min(100, Math.round((shotsHit / shotsFired) * 100)) : 0;
      return {
        rank: 0,
        id: p.id,
        nickname: p.nickname,
        isBot: p.isBot,
        kills,
        deaths,
        kd,
        accuracy,
        headshots: p.headshots || 0,
        score: p.score || 0,
      };
    });
    rows.sort((a, b) => {
      if (b.kd !== a.kd) return b.kd - a.kd;
      if (b.kills !== a.kills) return b.kills - a.kills;
      if (a.deaths !== b.deaths) return a.deaths - b.deaths;
      return b.score - a.score;
    });
    return rows.map((row, idx) => ({ ...row, rank: idx + 1 }));
  }

  private initWorldState() {
    this.layout = getMapLayout(this.mapId, false);
    const puzzleCode = Math.floor(1000 + Math.random() * 9000).toString();
    const chests: Record<string, BunkerChestState> = {};
    this.chestDefs.clear();

    const supplyBoxes = this.layout.worldChests.filter((c) => c.containerType === 'supply_box');
    const keycardChestId = supplyBoxes[0]?.id;
    const clueChestId = supplyBoxes[1]?.id || supplyBoxes[0]?.id;

    const usedWeaponIds = new Set<string>();
    for (const def of [...this.layout.worldChests, ...this.layout.bunkerChests]) {
      this.chestDefs.set(def.id, def);
      chests[def.id] = this.createChestFromDef(
        def,
        puzzleCode,
        def.id === keycardChestId,
        def.id === clueChestId && def.id !== keycardChestId,
        usedWeaponIds
      );
    }

    this.bunker = {
      id: 'bunker_main_vault',
      name: this.mapId === 'military_base' ? 'B-3 Fortified Bunker Vault' : 'Vault-07 Fortified Complex',
      locked: true,
      isOpen: false,
      puzzleCode,
      currentCode: '',
      clue: 'ENCRYPTED: Open Recon Supply Boxes for Cipher Intel or Keycard.',
      chests,
    };

    this.destructibles = this.layout.destructibles.map((d) => ({
      id: d.id,
      type: d.type,
      health: d.type === 'barrel' ? 45 : d.type === 'glass' ? 20 : d.type === 'door' ? 160 : 120,
      maxHealth: d.type === 'barrel' ? 45 : d.type === 'glass' ? 20 : d.type === 'door' ? 160 : 120,
      destroyed: false,
      isOpen: d.type === 'door' ? false : undefined,
      x: d.x,
      y: d.y,
      z: d.z,
      w: d.w,
      h: d.h,
      d: d.d,
      rotY: d.rotY,
    }));

    this.loot = [];
    const usedGroundWeapons = new Set<string>();
    const spawnCoords = this.layout.safeSpawns.slice(0, 14);
    for (let i = 0; i < spawnCoords.length; i++) {
      const [sx, sy, sz] = spawnCoords[i];
      const offsetX = sx + (i % 2 === 0 ? 1.8 : -1.8);
      const offsetZ = sz + (i % 3 === 0 ? 1.8 : -1.5);
      this.loot.push(this.createGroundLoot(offsetX, sy, offsetZ, usedGroundWeapons));
    }
  }

  private createChestFromDef(
    def: ChestSpawnDef,
    puzzleCode: string,
    forceKeycard: boolean,
    forceClue: boolean,
    usedWeaponIds?: Set<string>
  ): BunkerChestState {
    const rolled = generateChestLootContents(def.containerType, def.bunkerArchetype, puzzleCode, usedWeaponIds);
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
      rewardClueCode: forceClue && !forceKeycard ? puzzleCode : rolled.rewardClueCode,
      rewardAttachment:
        def.containerType === 'weapon_case' || def.containerType === 'armory_stash' || Math.random() < 0.35
          ? rollRandomAttachment()
          : undefined,
      suppliesClaimed: false,
      x: def.x,
      y: def.y,
      z: def.z,
      rotY: def.rotY,
    };
  }

  private createGroundLoot(
    x: number,
    y: number,
    z: number,
    usedGroundWeapons?: Set<string>
  ): LootItemNetwork {
    const id = `practice_loot_${this.nextLootSeq++}`;
    const roll = Math.random();
    if (roll < 0.32) {
      const wep = getRandomWeightedWeapon({ excludeIds: usedGroundWeapons });
      usedGroundWeapons?.add(wep.id);
      return {
        id,
        type: 'weapon',
        itemId: wep.id,
        name: `${wep.name} [${wep.rarity.toUpperCase()}]`,
        rarity: wep.rarity,
        x,
        y,
        z,
        amount: wep.magazineSize,
        taken: false,
      };
    }
    if (roll < 0.55) {
      return {
        id,
        type: 'ammo',
        itemId: 'ammo_pack',
        name: 'Tactical Ammo Crate',
        rarity: rollWeightedRarity(),
        x,
        y,
        z,
        amount: 60,
        taken: false,
      };
    }
    if (roll < 0.74) {
      const att = rollRandomAttachment();
      return {
        id,
        type: 'attachment',
        itemId: att,
        name: ATTACHMENT_CATALOG[att].name,
        rarity: 'rare',
        x,
        y,
        z,
        amount: 1,
        taken: false,
      };
    }
    if (roll < 0.88) {
      return {
        id,
        type: 'medkit',
        itemId: 'medkit',
        name: 'Field Trauma Medkit',
        rarity: 'uncommon',
        x,
        y,
        z,
        amount: 1,
        taken: false,
      };
    }
    return {
      id,
      type: 'food',
      itemId: 'energy_drink',
      name: FOOD_CATALOG['energy_drink'].name,
      rarity: 'rare',
      x,
      y,
      z,
      amount: 1,
      taken: false,
    };
  }

  private createSlotAmmo(loadout: [string, string, string, string]): Record<number, SlotAmmo> {
    const map: Record<number, SlotAmmo> = {};
    for (let i = 0; i < 4; i++) {
      const wep = WEAPON_CATALOG[loadout[i]];
      if (!wep || wep.category === 'melee') {
        map[i] = { ammo: 0, reserve: 0 };
      } else {
        map[i] = { ammo: wep.magazineSize, reserve: Math.min(wep.reserveAmmo, wep.magazineSize * 3) };
      }
    }
    return map;
  }

  private pickRandomSpawn(excludeId?: string): [number, number, number] {
    const dynColliders = buildDynamicColliders(this.destructibles, this.bunker.chests);
    const pool = this.layout.safeSpawns.filter(([x, y, z]) => {
      for (const other of this.players.values()) {
        if (other.id === excludeId || other.isDead) continue;
        if (Math.hypot(other.x - x, other.z - z) < 11) return false;
      }
      const distCheck = resolveHorizontalCollision(this.layout, x, y, z, 1.75, 0.55, dynColliders);
      return Math.hypot(distCheck.x - x, distCheck.z - z) < 0.9;
    });
    const candidates = pool.length > 0 ? pool : this.layout.safeSpawns;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] || [0, 0, 0];
    return [chosen[0], chosen[1], chosen[2]];
  }

  private initPlayers(botCount: number) {
    this.players.clear();
    this.slotAmmo.clear();
    this.botBrains.clear();

    const localLoadout = generateRandomPlayerLoadout();
    const localStartWep = WEAPON_CATALOG[localLoadout[0]] || WEAPON_CATALOG[STARTER_WEAPON_ID];
    const [lx, ly, lz] = this.pickRandomSpawn(this.profile.id);
    const localState: PlayerNetworkState = {
      id: this.profile.id,
      nickname: this.profile.nickname,
      isHost: true,
      isBot: false,
      ready: true,
      outfit: this.profile.outfit,
      cosmeticLoadout: sanitizeCosmeticLoadout(this.profile.cosmeticLoadout, !this.profile.cosmeticLoadout),
      health: 100,
      x: lx,
      y: ly,
      z: lz,
      yaw: 0,
      pitch: 0,
      weaponId: localLoadout[0],
      weaponSlot: 0,
      loadoutSlots: localLoadout,
      carriedAttachments: [],
      activeAttachments: [],
      ammo: localStartWep.magazineSize,
      reserveAmmo: localStartWep.reserveAmmo,
      medkits: 2,
      grenades: 4,
      throwables: { frag: 1, smoke: 1, flash: 1, molotov: 1 },
      foodQueue: ['mre_ration', 'energy_drink'],
      foodCount: 2,
      nextFoodId: 'mre_ration',
      isShooting: false,
      isAiming: false,
      isReloading: false,
      isSprinting: false,
      isCrouching: false,
      isProne: false,
      isSliding: false,
      isDead: false,
      kills: 0,
      deaths: 0,
      headshots: 0,
      shotsFired: 0,
      shotsHit: 0,
      ping: 0,
      score: 0,
    };
    this.players.set(localState.id, localState);
    this.slotAmmo.set(localState.id, this.createSlotAmmo(localLoadout));

    const safeBotCount = Math.max(2, Math.min(6, botCount));
    for (let i = 0; i < safeBotCount; i++) {
      const botId = `practice_bot_${i + 1}`;
      const botLoadout = generateRandomPlayerLoadout();
      const botWep = WEAPON_CATALOG[botLoadout[0]] || WEAPON_CATALOG[STARTER_WEAPON_ID];
      const [bx, by, bz] = this.pickRandomSpawn(botId);
      const botState: PlayerNetworkState = {
        id: botId,
        nickname: BOT_CALLSIGNS[i % BOT_CALLSIGNS.length],
        isHost: false,
        isBot: true,
        ready: true,
        outfit: BOT_OUTFITS[i % BOT_OUTFITS.length],
        cosmeticLoadout: generateRandomBotCosmeticLoadout(),
        health: 100,
        x: bx,
        y: by,
        z: bz,
        yaw: Math.random() * Math.PI * 2,
        pitch: 0,
        weaponId: botLoadout[0],
        weaponSlot: 0,
        loadoutSlots: botLoadout,
        carriedAttachments: [],
        activeAttachments: [],
        ammo: botWep.magazineSize,
        reserveAmmo: botWep.reserveAmmo,
        medkits: 1,
        grenades: 1,
        throwables: { frag: 1, smoke: 0, flash: 0, molotov: 0 },
        isShooting: false,
        isAiming: false,
        isReloading: false,
        isCrouching: false,
        isProne: false,
        isDead: false,
        kills: 0,
        deaths: 0,
        headshots: 0,
        shotsFired: 0,
        shotsHit: 0,
        ping: 4,
        score: 0,
      };
      this.players.set(botId, botState);
      this.slotAmmo.set(botId, this.createSlotAmmo(botLoadout));
      const patrol = this.layout.safeSpawns[Math.floor(Math.random() * this.layout.safeSpawns.length)] || [0, 0, 0];
      this.botBrains.set(botId, {
        patrolTarget: [patrol[0], patrol[2]],
        nextThinkAt: 0,
        nextShotAt: Date.now() + 1400 + i * 250,
        strafeSign: i % 2 === 0 ? 1 : -1,
      });
    }
  }

  public handleInput(input: PlayerInput & { x?: number; y?: number; z?: number }) {
    const me = this.players.get(this.profile.id);
    if (!me || me.isDead) return;
    const now = Date.now();

    if (typeof input.x === 'number' && typeof input.z === 'number') {
      const bound = this.layout.halfExtent - 1.2;
      me.x = Math.max(-bound, Math.min(bound, input.x));
      me.z = Math.max(-bound, Math.min(bound, input.z));
      if (typeof input.y === 'number') {
        me.y = Math.max(-2, Math.min(24, input.y));
      } else {
        me.y = getWalkableSupportY(this.layout, me.x, me.z, me.y);
      }
    }

    me.yaw = input.yaw;
    me.pitch = input.pitch;
    me.isSprinting = input.isSprinting;
    me.isCrouching = input.isCrouching;
    me.isProne = input.isProne;
    me.isSliding = !!input.isSliding;
    me.isAiming = input.isAiming;
    me.isShooting = input.isShooting;

    if (input.weaponSlot >= 0 && input.weaponSlot <= 3 && input.weaponSlot !== me.weaponSlot) {
      const nextId = me.loadoutSlots?.[input.weaponSlot];
      if (nextId) {
        me.weaponSlot = input.weaponSlot;
        me.weaponId = nextId;
        const sa = this.slotAmmo.get(me.id)?.[input.weaponSlot];
        me.ammo = sa?.ammo ?? 0;
        me.reserveAmmo = sa?.reserve ?? 0;
        me.isReloading = false;
        this.reloadTimers.delete(me.id);
      }
    }

    if (input.isReloading && !me.isReloading) {
      const wep = WEAPON_CATALOG[me.weaponId];
      const slotState = this.slotAmmo.get(me.id)?.[me.weaponSlot];
      const magCap = me.activeAttachments?.includes('extended_mag') && wep ? Math.ceil(wep.magazineSize * 1.35) : wep?.magazineSize || 30;
      if (wep && wep.category !== 'melee' && slotState && slotState.reserve > 0 && slotState.ammo < magCap) {
        me.isReloading = true;
        this.reloadTimers.set(me.id, now + Math.round((wep.reloadTime || 1.8) * 1000));
      }
    }

    if (input.useMedkit && me.medkits > 0 && me.health < 100) {
      me.medkits -= 1;
      me.health = Math.min(100, me.health + 55);
    }

    if (input.useFood && me.foodQueue && me.foodQueue.length > 0) {
      const idx = input.useFoodIndex !== undefined ? Math.max(0, Math.min(me.foodQueue.length - 1, input.useFoodIndex)) : 0;
      const foodId = me.foodQueue[idx];
      const def = FOOD_CATALOG[foodId];
      if (def && (me.health < 100 || def.speedBoostMultiplier)) {
        me.foodQueue.splice(idx, 1);
        me.health = Math.min(100, me.health + def.healAmount);
        if (def.speedBoostSeconds) {
          me.foodBuffUntil = Math.max(me.foodBuffUntil || 0, now) + def.speedBoostSeconds * 1000;
        }
        me.foodCount = me.foodQueue.length;
        me.nextFoodId = me.foodQueue[0];
      }
    }

    if (input.throwGrenade) {
      const gType: ThrowableType = input.throwGrenadeType || 'frag';
      if (!me.throwables) me.throwables = { frag: me.grenades, smoke: 0, flash: 0, molotov: 0 };
      if ((me.throwables[gType] || 0) > 0 && now - (this.lastShotTime.get(`${me.id}_nade`) || 0) > 900) {
        this.lastShotTime.set(`${me.id}_nade`, now);
        me.throwables[gType] -= 1;
        me.grenades =
          (me.throwables.frag || 0) +
          (me.throwables.smoke || 0) +
          (me.throwables.flash || 0) +
          (me.throwables.molotov || 0);
        const dirX = -Math.sin(me.yaw) * Math.cos(me.pitch);
        const dirY = Math.sin(me.pitch) + 0.25;
        const dirZ = -Math.cos(me.yaw) * Math.cos(me.pitch);
        const dist = 16;
        const tx = me.x + dirX * dist;
        const tz = me.z + dirZ * dist;
        const ty = getWalkableSupportY(this.layout, tx, tz, me.y);
        const detonateAt = now + 1500;
        const origin: [number, number, number] = [me.x, me.y + 1.5, me.z];
        const target: [number, number, number] = [tx, Math.max(ty + 0.1, me.y + dirY * 2), tz];
        this.pendingGrenades.push({
          id: `pg_${now}_${Math.random()}`,
          throwerId: me.id,
          grenadeType: gType,
          target,
          detonateAt,
        });
        this.callbacks.onGrenadeThrown({
          throwerId: me.id,
          grenadeType: gType,
          origin,
          target,
          detonateAt,
        });
      }
    }
  }

  public fireShot(origin: [number, number, number], direction: [number, number, number], weaponId: string) {
    const shooter = this.players.get(this.profile.id);
    if (!shooter || shooter.isDead) return;
    const wep = WEAPON_CATALOG[weaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
    const isMelee = wep.category === 'melee';
    const slotState = this.slotAmmo.get(shooter.id)?.[shooter.weaponSlot];
    if (!isMelee && slotState) {
      if (slotState.ammo <= 0) return;
      slotState.ammo -= 1;
      shooter.ammo = slotState.ammo;
      shooter.shotsFired = (shooter.shotsFired || 0) + 1;
    }

    const dynColliders = buildDynamicColliders(this.destructibles, this.bunker.chests);
    const dx = direction[0];
    const dy = direction[1];
    const dz = direction[2];
    const len = Math.hypot(dx, dy, dz) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const uz = dz / len;

    if (wep.category === 'rocket_launcher' || wep.category === 'grenade_launcher') {
      const hitDist = raycastLayoutDistance(
        this.layout,
        origin[0],
        origin[1],
        origin[2],
        ux,
        uy,
        uz,
        wep.range || 120,
        dynColliders
      );
      const bx = origin[0] + ux * Math.max(0.5, hitDist - 0.25);
      const by = origin[1] + uy * Math.max(0.5, hitDist - 0.25);
      const bz = origin[2] + uz * Math.max(0.5, hitDist - 0.25);
      this.applyExplosionDamage(shooter, bx, by, bz, wep.splashRadius || 7, wep.damage, wep.name, dynColliders);
      return;
    }

    const pellets = wep.pellets || 1;
    const pelletDamage = pellets > 1 ? wep.damage / pellets : wep.damage;
    let registeredAnyHit = false;
    let anyHeadshot = false;
    let totalFeedbackDmg = 0;

    for (let p = 0; p < pellets; p++) {
      const spread = pellets > 1 ? 0.045 : 0;
      const rx = ux + (Math.random() - 0.5) * spread;
      const ry = uy + (Math.random() - 0.5) * spread;
      const rz = uz + (Math.random() - 0.5) * spread;
      const rLen = Math.hypot(rx, ry, rz) || 1;
      const nx = rx / rLen;
      const ny = ry / rLen;
      const nz = rz / rLen;

      const maxRange = isMelee ? 3.1 : wep.range || 120;
      const wallDist = raycastLayoutDistance(
        this.layout,
        origin[0],
        origin[1],
        origin[2],
        nx,
        ny,
        nz,
        maxRange,
        dynColliders
      );

      let closestTarget: PlayerNetworkState | null = null;
      let closestDist = wallDist;
      let hitIsHeadshot = false;

      for (const candidate of this.players.values()) {
        if (candidate.id === shooter.id || candidate.isDead) continue;
        const height = candidate.isProne ? 0.55 : candidate.isCrouching ? 1.15 : 1.78;
        const cx = candidate.x;
        const cz = candidate.z;
        const ocx = cx - origin[0];
        const ocz = cz - origin[2];
        const t = ocx * nx + (candidate.y + height * 0.55 - origin[1]) * ny + ocz * nz;
        if (t <= 0 || t >= closestDist) continue;
        const hx = origin[0] + nx * t;
        const hy = origin[1] + ny * t;
        const hz = origin[2] + nz * t;
        const horizDist = Math.hypot(hx - cx, hz - cz);
        if (horizDist <= 0.56 && hy >= candidate.y - 0.1 && hy <= candidate.y + height + 0.15) {
          closestTarget = candidate;
          closestDist = t;
          hitIsHeadshot = !isMelee && hy >= candidate.y + height * 0.72;
        }
      }

      if (closestTarget) {
        const dmg = Math.round(pelletDamage * (hitIsHeadshot ? wep.headshotMultiplier || 2.0 : 1.0));
        registeredAnyHit = true;
        anyHeadshot = anyHeadshot || hitIsHeadshot;
        totalFeedbackDmg += dmg;
        this.damagePlayer(shooter, closestTarget, dmg, wep.name, hitIsHeadshot);
      } else {
        // Check destructibles along ray
        for (const obj of this.destructibles) {
          if (obj.destroyed || obj.type === 'door') continue;
          const t = (obj.x - origin[0]) * nx + (obj.y + 0.6 - origin[1]) * ny + (obj.z - origin[2]) * nz;
          if (t <= 0 || t > wallDist + 0.4) continue;
          const hx = origin[0] + nx * t;
          const hy = origin[1] + ny * t;
          const hz = origin[2] + nz * t;
          const hitRad = obj.type === 'glass' ? Math.max(1.2, (obj.w || 2) * 0.55) : 1.05;
          if (Math.hypot(hx - obj.x, hz - obj.z) <= hitRad && Math.abs(hy - (obj.y + (obj.h || 1.2) * 0.5)) <= (obj.h || 1.5)) {
            obj.health -= pelletDamage;
            if (obj.health <= 0) {
              obj.health = 0;
              obj.destroyed = true;
              if (obj.type === 'barrel') {
                this.applyExplosionDamage(shooter, obj.x, obj.y + 0.6, obj.z, 7.5, 110, 'Explosive Barrel', dynColliders);
              }
            }
            break;
          }
        }
      }
    }

    if (registeredAnyHit) {
      shooter.shotsHit = (shooter.shotsHit || 0) + 1;
      this.callbacks.onHitFeedback(totalFeedbackDmg, anyHeadshot);
    }
  }

  public interact(
    targetId: string,
    interactionType: 'pickup' | 'bunker_code' | 'door' | 'open_chest' | 'claim_chest_weapon' | 'toggle_attachment',
    codeInput?: string,
    targetSlot?: number
  ) {
    const me = this.players.get(this.profile.id);
    if (!me || me.isDead) return;

    if (interactionType === 'toggle_attachment') {
      const attId = targetId as WeaponAttachmentId;
      const att = ATTACHMENT_CATALOG[attId];
      if (!att || !me.carriedAttachments?.includes(attId)) return;
      if (!me.activeAttachments) me.activeAttachments = [];
      const idx = me.activeAttachments.indexOf(attId);
      let attached = false;
      if (idx >= 0) {
        me.activeAttachments.splice(idx, 1);
      } else {
        me.activeAttachments.push(attId);
        attached = true;
      }
      const wep = WEAPON_CATALOG[me.weaponId];
      if (wep && wep.category !== 'melee') {
        const effCap = me.activeAttachments.includes('extended_mag') ? Math.ceil(wep.magazineSize * 1.35) : wep.magazineSize;
        if (me.ammo > effCap) {
          const overflow = me.ammo - effCap;
          me.ammo = effCap;
          me.reserveAmmo += overflow;
          const sa = this.slotAmmo.get(me.id)?.[me.weaponSlot];
          if (sa) {
            sa.ammo = me.ammo;
            sa.reserve = me.reserveAmmo;
          }
        }
      }
      this.callbacks.onLootFeedback({
        message: attached ? `Attached ${att.name}` : `Detached ${att.name}`,
        rarity: attached ? 'rare' : 'common',
        items: [att.shortName],
      });
      this.emitSnapshot();
      return;
    }

    if (interactionType === 'door') {
      const door = this.destructibles.find((d) => d.id === targetId && d.type === 'door');
      if (door && !door.destroyed) {
        door.isOpen = !door.isOpen;
        this.emitSnapshot();
      }
      return;
    }

    if (interactionType === 'bunker_code') {
      if (codeInput === 'KEYCARD' && me.hasKeycard) {
        me.hasKeycard = false;
        this.bunker.locked = false;
        this.bunker.isOpen = true;
        this.callbacks.onBunkerCodeResult(true, 'KEYCARD ACCEPTED · VAULT UNLOCKED');
        this.emitSnapshot();
        return;
      }
      if (codeInput && codeInput.trim() === this.bunker.puzzleCode) {
        this.bunker.locked = false;
        this.bunker.isOpen = true;
        this.callbacks.onBunkerCodeResult(true, 'CIPHER VERIFIED · VAULT UNLOCKED');
        this.emitSnapshot();
      } else {
        this.callbacks.onBunkerCodeResult(false, 'INVALID CIPHER CODE OR KEYCARD');
      }
      return;
    }

    if (interactionType === 'open_chest' || interactionType === 'claim_chest_weapon') {
      const chest = this.bunker.chests[targetId];
      if (!chest) return;
      const firstOpen = !chest.isOpen;
      const gained: string[] = [];

      if (firstOpen) {
        chest.isOpen = true;
        chest.suppliesClaimed = true;
        const def = this.chestDefs.get(chest.id);
        chest.respawnAt = Date.now() + (def?.respawnSeconds || 50) * 1000;

        if (chest.rewardAmmo && me.loadoutSlots) {
          const sa = this.slotAmmo.get(me.id)?.[me.weaponSlot];
          if (sa) {
            sa.reserve += chest.rewardAmmo;
            me.reserveAmmo = sa.reserve;
            gained.push(`+${chest.rewardAmmo} Ammo`);
          }
        }
        if (chest.rewardMedkits) {
          me.medkits = Math.min(3, me.medkits + chest.rewardMedkits);
          gained.push(`+${chest.rewardMedkits} Medkit`);
        }
        if (chest.rewardGrenades) {
          if (!me.throwables) me.throwables = { frag: me.grenades, smoke: 0, flash: 0, molotov: 0 };
          const bonusT: ThrowableType[] = ['frag', 'smoke', 'flash', 'molotov'];
          const t = bonusT[Math.floor(Math.random() * bonusT.length)];
          me.throwables[t] = (me.throwables[t] || 0) + chest.rewardGrenades;
          me.grenades =
            (me.throwables.frag || 0) +
            (me.throwables.smoke || 0) +
            (me.throwables.flash || 0) +
            (me.throwables.molotov || 0);
          gained.push(`+${chest.rewardGrenades} ${t.toUpperCase()}`);
        }
        if (chest.rewardFoodId) {
          if (!me.foodQueue) me.foodQueue = [];
          me.foodQueue.push(chest.rewardFoodId);
          me.foodCount = me.foodQueue.length;
          me.nextFoodId = me.foodQueue[0];
          gained.push(FOOD_CATALOG[chest.rewardFoodId]?.shortName || 'Ration');
        }
        if (chest.rewardKeycard) {
          me.hasKeycard = true;
          gained.push('Vault Keycard');
        }
        if (chest.rewardClueCode) {
          me.discoveredCode = chest.rewardClueCode;
          gained.push(`Cipher ${chest.rewardClueCode}`);
        }
        if (chest.rewardAttachment) {
          if (!me.carriedAttachments) me.carriedAttachments = [];
          if (!me.carriedAttachments.includes(chest.rewardAttachment)) {
            me.carriedAttachments.push(chest.rewardAttachment);
          }
          if (!me.activeAttachments) me.activeAttachments = [];
          if (!me.activeAttachments.includes(chest.rewardAttachment)) {
            me.activeAttachments.push(chest.rewardAttachment);
            gained.push(ATTACHMENT_CATALOG[chest.rewardAttachment].shortName);
          }
        }
      }

      let weaponOfferPrompt: WeaponOfferPrompt | undefined;
      if (chest.rewardWeaponId && !chest.rewardWeaponClaimed) {
        const rewardWep = WEAPON_CATALOG[chest.rewardWeaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
        const slots: [string, string, string, string] = me.loadoutSlots || [
          STARTER_WEAPON_ID,
          STARTER_SECONDARY_ID,
          STARTER_PISTOL_ID,
          STARTER_MELEE_ID,
        ];
        const allowedSlots = getValidSlotsForWeapon(rewardWep.category);
        const existingSlot = allowedSlots.find((s) => slots[s] === rewardWep.id);
        const emptySlot = allowedSlots.find((s) => !slots[s]);
        const explicitSlot =
          typeof targetSlot === 'number' && allowedSlots.includes(targetSlot) ? targetSlot : undefined;

        if (existingSlot !== undefined) {
          chest.rewardWeaponClaimed = true;
          const sa = this.slotAmmo.get(me.id)?.[existingSlot];
          if (sa) sa.reserve += rewardWep.magazineSize;
          if (me.weaponSlot === existingSlot && sa) me.reserveAmmo = sa.reserve;
          gained.push(`+${rewardWep.magazineSize} ${rewardWep.name} Ammo`);
        } else if (explicitSlot !== undefined || emptySlot !== undefined) {
          const chosen = explicitSlot !== undefined ? explicitSlot : emptySlot!;
          this.equipWeaponIntoSlot(me, rewardWep.id, chosen);
          chest.rewardWeaponClaimed = true;
          gained.push(`${rewardWep.name} [Slot ${chosen + 1}]`);
        } else {
          weaponOfferPrompt = {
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
        const rewardWep = chest.rewardWeaponId ? WEAPON_CATALOG[chest.rewardWeaponId] : undefined;
        this.callbacks.onChestOpened(chest.id, rewardWep?.name || chest.name, chest.rarity, me.nickname);
      }

      this.callbacks.onLootFeedback({
        message:
          gained.length > 0
            ? `${chest.name}: ${gained.join(' · ')}`
            : weaponOfferPrompt
            ? `${chest.name}: Swap for ${weaponOfferPrompt.weaponName}`
            : `${chest.name} already looted`,
        rarity: chest.rarity,
        items: gained,
        chestId: chest.id,
        weaponOffer: weaponOfferPrompt,
      });
      this.emitSnapshot();
      return;
    }

    if (interactionType === 'pickup') {
      const item = this.loot.find((l) => l.id === targetId && !l.taken);
      if (!item) return;
      if (item.type === 'weapon') {
        const wep = WEAPON_CATALOG[item.itemId];
        if (!wep) return;
        if (targetSlot === undefined) {
          this.callbacks.onLootFeedback({
            message: `Inspect ${wep.name}`,
            rarity: wep.rarity,
            items: [wep.category.replace('_', ' ').toUpperCase()],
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
          return;
        }
        this.equipWeaponIntoSlot(me, wep.id, targetSlot);
        item.taken = true;
      } else if (item.type === 'ammo') {
        const sa = this.slotAmmo.get(me.id)?.[me.weaponSlot];
        if (sa) {
          sa.reserve += item.amount;
          me.reserveAmmo = sa.reserve;
        }
        item.taken = true;
        this.callbacks.onLootFeedback({ message: 'Collected Ammo Crate', rarity: item.rarity, items: [`+${item.amount} Reserve`] });
      } else if (item.type === 'medkit') {
        me.medkits = Math.min(3, me.medkits + 1);
        item.taken = true;
        this.callbacks.onLootFeedback({ message: 'Collected Medkit', rarity: item.rarity, items: ['+1 Medkit'] });
      } else if (item.type === 'attachment') {
        const att = item.itemId as WeaponAttachmentId;
        if (!me.carriedAttachments) me.carriedAttachments = [];
        if (!me.carriedAttachments.includes(att)) me.carriedAttachments.push(att);
        if (!me.activeAttachments) me.activeAttachments = [];
        if (!me.activeAttachments.includes(att)) me.activeAttachments.push(att);
        item.taken = true;
        this.callbacks.onLootFeedback({
          message: `Equipped ${ATTACHMENT_CATALOG[att]?.name || item.name}`,
          rarity: item.rarity,
          items: [ATTACHMENT_CATALOG[att]?.shortName || 'MOD'],
        });
      } else if (item.type === 'food') {
        if (!me.foodQueue) me.foodQueue = [];
        me.foodQueue.push(item.itemId);
        me.foodCount = me.foodQueue.length;
        me.nextFoodId = me.foodQueue[0];
        item.taken = true;
        this.callbacks.onLootFeedback({ message: `Picked up ${item.name}`, rarity: item.rarity, items: ['[X] Consume'] });
      }
      this.emitSnapshot();
    }
  }

  private equipWeaponIntoSlot(player: PlayerNetworkState, weaponId: string, chosenSlot?: number) {
    const wep = WEAPON_CATALOG[weaponId];
    if (!wep || !player.loadoutSlots) return;
    const valid = getValidSlotsForWeapon(wep.category);
    const slot = chosenSlot !== undefined && valid.includes(chosenSlot) ? chosenSlot : valid[0];
    player.loadoutSlots[slot] = wep.id;
    player.weaponSlot = slot;
    player.weaponId = wep.id;
    const saMap = this.slotAmmo.get(player.id) || {};
    saMap[slot] = {
      ammo: wep.category === 'melee' ? 0 : wep.magazineSize,
      reserve: wep.category === 'melee' ? 0 : Math.min(wep.reserveAmmo, wep.magazineSize * 2),
    };
    this.slotAmmo.set(player.id, saMap);
    player.ammo = saMap[slot].ammo;
    player.reserveAmmo = saMap[slot].reserve;
    this.callbacks.onLootFeedback({
      message: `Equipped ${wep.name}`,
      rarity: wep.rarity,
      items: [`Slot ${slot + 1}`],
    });
  }

  private applyExplosionDamage(
    attacker: PlayerNetworkState,
    ex: number,
    ey: number,
    ez: number,
    radius: number,
    maxDamage: number,
    weaponName: string,
    dynColliders: SolidBoxCollider[]
  ) {
    for (const target of this.players.values()) {
      if (target.isDead) continue;
      const dist = Math.hypot(target.x - ex, target.y + 0.9 - ey, target.z - ez);
      if (dist > radius) continue;
      const hitDist = raycastLayoutDistance(
        this.layout,
        ex,
        ey + 0.2,
        ez,
        (target.x - ex) / Math.max(0.1, dist),
        (target.y + 1.0 - ey) / Math.max(0.1, dist),
        (target.z - ez) / Math.max(0.1, dist),
        dist,
        dynColliders
      );
      if (hitDist < dist - 0.5) continue;
      const dmg = Math.max(10, Math.round(maxDamage * (1 - dist / (radius + 0.5))));
      this.damagePlayer(attacker, target, dmg, weaponName, false);
    }
  }

  private damagePlayer(
    attacker: PlayerNetworkState,
    victim: PlayerNetworkState,
    damage: number,
    weaponName: string,
    isHeadshot: boolean
  ) {
    if (victim.isDead) return;
    victim.health = Math.max(0, victim.health - damage);
    if (victim.health <= 0) {
      victim.deaths += 1;
      attacker.kills += 1;
      attacker.score += isHeadshot ? 150 : 100;
      if (isHeadshot) attacker.headshots += 1;
      this.callbacks.onKillEvent({
        killerId: attacker.id,
        killerName: attacker.nickname,
        victimId: victim.id,
        victimName: victim.nickname,
        weaponName,
        isHeadshot,
      });
      // 0ms Instant Respawn at random location + fresh random 4-slot loadout
      this.respawnPlayerInstant(victim, true);
    }
  }

  private respawnPlayerInstant(player: PlayerNetworkState, notify: boolean) {
    const newLoadout = generateRandomPlayerLoadout(player.loadoutSlots);
    const primary = WEAPON_CATALOG[newLoadout[0]] || WEAPON_CATALOG[STARTER_WEAPON_ID];
    const [sx, sy, sz] = this.pickRandomSpawn(player.id);
    player.x = sx;
    player.y = sy;
    player.z = sz;
    player.yaw = Math.random() * Math.PI * 2;
    player.pitch = 0;
    player.health = 100;
    player.isDead = false;
    player.isReloading = false;
    player.loadoutSlots = newLoadout;
    player.weaponSlot = 0;
    player.weaponId = newLoadout[0];
    player.carriedAttachments = [];
    player.activeAttachments = [];
    const sa = this.createSlotAmmo(newLoadout);
    this.slotAmmo.set(player.id, sa);
    player.ammo = sa[0]?.ammo ?? primary.magazineSize;
    player.reserveAmmo = sa[0]?.reserve ?? primary.reserveAmmo;
    player.medkits = player.isBot ? 1 : 2;
    if (!player.isBot) {
      player.throwables = { frag: 1, smoke: 1, flash: 1, molotov: 1 };
      player.grenades = 4;
      player.foodQueue = ['mre_ration', 'energy_drink'];
      player.foodCount = 2;
      player.nextFoodId = 'mre_ration';
    }
    if (notify) {
      this.callbacks.onPlayerRespawned({ ...player });
    }
  }

  private tick() {
    if (this.disposed || this.ended) return;
    const now = Date.now();
    const dt = Math.min(0.1, (now - this.lastTickAt) / 1000);
    this.lastTickAt = now;

    // Reload completions
    for (const [id, finishAt] of this.reloadTimers.entries()) {
      if (now < finishAt) continue;
      this.reloadTimers.delete(id);
      const pl = this.players.get(id);
      const sa = this.slotAmmo.get(id)?.[pl?.weaponSlot || 0];
      const wep = pl ? WEAPON_CATALOG[pl.weaponId] : undefined;
      if (pl && sa && wep) {
        const cap = pl.activeAttachments?.includes('extended_mag') ? Math.ceil(wep.magazineSize * 1.35) : wep.magazineSize;
        const needed = Math.max(0, cap - sa.ammo);
        const take = Math.min(needed, sa.reserve);
        sa.ammo += take;
        sa.reserve -= take;
        pl.ammo = sa.ammo;
        pl.reserveAmmo = sa.reserve;
        pl.isReloading = false;
      }
    }

    // Chest respawn cooldowns (exclude currently active chest weapons so respawned containers roll fresh guns)
    for (const [chestId, chest] of Object.entries(this.bunker.chests)) {
      if (chest.isOpen && chest.respawnAt && now >= chest.respawnAt) {
        const def = this.chestDefs.get(chestId);
        if (def) {
          const activeChestWeaponIds = new Set<string>();
          for (const other of Object.values(this.bunker.chests)) {
            if (other.rewardWeaponId) activeChestWeaponIds.add(other.rewardWeaponId);
          }
          this.bunker.chests[chestId] = this.createChestFromDef(
            def,
            this.bunker.puzzleCode,
            false,
            false,
            activeChestWeaponIds
          );
        }
      }
    }

    const dynColliders = buildDynamicColliders(this.destructibles, this.bunker.chests);

    // Pending throwables detonation
    for (let i = this.pendingGrenades.length - 1; i >= 0; i--) {
      const g = this.pendingGrenades[i];
      if (now < g.detonateAt) continue;
      this.pendingGrenades.splice(i, 1);
      const thrower = this.players.get(g.throwerId);
      if (g.grenadeType === 'smoke') {
        this.activeZones.push({
          id: `zone_${this.nextZoneSeq++}`,
          kind: 'smoke',
          x: g.target[0],
          y: g.target[1],
          z: g.target[2],
          radius: 5.2,
          expiresAt: now + 11500,
        });
      } else if (g.grenadeType === 'molotov') {
        this.activeZones.push({
          id: `zone_${this.nextZoneSeq++}`,
          kind: 'fire',
          x: g.target[0],
          y: g.target[1],
          z: g.target[2],
          radius: 4.0,
          expiresAt: now + 8500,
        });
      } else if (g.grenadeType === 'flash') {
        const me = this.players.get(this.profile.id);
        if (me && !me.isDead) {
          const dist = Math.hypot(me.x - g.target[0], me.y + 1.5 - g.target[1], me.z - g.target[2]);
          if (dist < 18) {
            const dx = (g.target[0] - me.x) / Math.max(0.1, dist);
            const dy = (g.target[1] - (me.y + 1.5)) / Math.max(0.1, dist);
            const dz = (g.target[2] - me.z) / Math.max(0.1, dist);
            const clear = raycastLayoutDistance(this.layout, me.x, me.y + 1.5, me.z, dx, dy, dz, dist, dynColliders);
            if (clear >= dist - 0.5) {
              const intensity = Math.max(0.25, 1 - dist / 18);
              this.callbacks.onFlashEffect(intensity, Math.round(1400 + 1800 * intensity));
            }
          }
        }
      } else if (thrower) {
        this.applyExplosionDamage(thrower, g.target[0], g.target[1], g.target[2], 7.8, 125, 'M67 Frag Grenade', dynColliders);
      }
    }

    // Expire zones & fire burn ticks
    this.activeZones = this.activeZones.filter((z) => z.expiresAt > now);
    for (const z of this.activeZones) {
      if (z.kind !== 'fire') continue;
      for (const target of this.players.values()) {
        if (target.isDead) continue;
        if (Math.hypot(target.x - z.x, target.z - z.z) <= z.radius && Math.abs(target.y - z.y) < 2.2) {
          if (Math.random() < 0.22) {
            this.damagePlayer(this.players.get(this.profile.id) || target, target, 4, 'Molotov Fire', false);
          }
        }
      }
    }

    // AI Bot Patrol & Combat
    for (const bot of this.players.values()) {
      if (!bot.isBot || bot.isDead) continue;
      const brain = this.botBrains.get(bot.id);
      if (!brain) continue;

      let targetEnemy: PlayerNetworkState | null = null;
      let bestDist = 42;
      for (const other of this.players.values()) {
        if (other.id === bot.id || other.isDead) continue;
        const d = Math.hypot(other.x - bot.x, other.y - bot.y, other.z - bot.z);
        if (d < bestDist) {
          const dx = (other.x - bot.x) / Math.max(0.1, d);
          const dy = (other.y + 1.2 - (bot.y + 1.4)) / Math.max(0.1, d);
          const dz = (other.z - bot.z) / Math.max(0.1, d);
          const wallDist = raycastLayoutDistance(this.layout, bot.x, bot.y + 1.4, bot.z, dx, dy, dz, d, dynColliders);
          if (wallDist >= d - 0.5) {
            bestDist = d;
            targetEnemy = other;
          }
        }
      }

      if (targetEnemy) {
        const desiredYaw = Math.atan2(-(targetEnemy.x - bot.x), -(targetEnemy.z - bot.z));
        bot.yaw = desiredYaw;
        bot.isAiming = bestDist > 12;
        if (now >= brain.nextShotAt) {
          brain.nextShotAt = now + (bestDist < 12 ? 480 : 850);
          bot.isShooting = true;
          if (Math.random() < 0.24) {
            const botWep = WEAPON_CATALOG[bot.weaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
            this.damagePlayer(bot, targetEnemy, Math.round((botWep.damage || 22) * 0.45), botWep.name, false);
          }
        } else {
          bot.isShooting = false;
        }
      } else {
        bot.isShooting = false;
        bot.isAiming = false;
      }

      // Move bot gently toward patrol target or strafe
      if (now >= brain.nextThinkAt) {
        brain.nextThinkAt = now + 2600 + Math.random() * 1400;
        const wp = this.layout.safeSpawns[Math.floor(Math.random() * this.layout.safeSpawns.length)] || [0, 0, 0];
        brain.patrolTarget = [wp[0], wp[2]];
        brain.strafeSign = -brain.strafeSign;
      }

      const tx = targetEnemy ? targetEnemy.x + Math.cos(bot.yaw) * 4 * brain.strafeSign : brain.patrolTarget[0];
      const tz = targetEnemy ? targetEnemy.z + Math.sin(bot.yaw) * 4 * brain.strafeSign : brain.patrolTarget[1];
      const dToMove = Math.hypot(tx - bot.x, tz - bot.z);
      if (dToMove > 1.2) {
        const speed = targetEnemy && bestDist < 10 ? 2.4 : 4.1;
        const nextX = bot.x + ((tx - bot.x) / dToMove) * speed * dt;
        const nextZ = bot.z + ((tz - bot.z) / dToMove) * speed * dt;
        const resolved = resolveHorizontalCollision(this.layout, nextX, bot.y, nextZ, 1.75, 0.55, dynColliders);
        bot.x = resolved.x;
        bot.z = resolved.z;
        bot.y = getWalkableSupportY(this.layout, bot.x, bot.z, bot.y);
        if (!targetEnemy) {
          bot.yaw = Math.atan2(-(nextX - bot.x), -(nextZ - bot.z));
        }
      }
    }

    const remainingSec = Math.max(
      0,
      Math.ceil((this.durationSeconds * 1000 - (Date.now() - this.startedAt)) / 1000)
    );
    if (remainingSec <= 0 && !this.ended) {
      this.ended = true;
      this.emitSnapshot(0);
      if (this.tickHandle !== null) {
        clearInterval(this.tickHandle);
        this.tickHandle = null;
      }
      this.callbacks.onMatchOver?.(this.computeRankings());
      return;
    }

    this.emitSnapshot(remainingSec);
  }

  private emitSnapshot(overrideRemaining?: number) {
    const remainingSeconds =
      overrideRemaining !== undefined
        ? overrideRemaining
        : Math.max(0, Math.ceil((this.durationSeconds * 1000 - (Date.now() - this.startedAt)) / 1000));
    this.callbacks.onSnapshot(
      Array.from(this.players.values()).map((p) => ({ ...p })),
      this.loot.map((l) => ({ ...l })),
      this.destructibles.map((d) => ({ ...d })),
      { ...this.bunker, chests: { ...this.bunker.chests } },
      remainingSeconds,
      [...this.activeZones]
    );
  }
}
