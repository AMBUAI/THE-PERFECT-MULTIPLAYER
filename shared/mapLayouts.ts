import { BunkerChestState, ChestContainerType, DestructibleObjectState, MapId } from './types.ts';
import { MAPS_CATALOG } from './maps.ts';

export interface SolidBoxCollider {
  id?: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface WalkableSurface {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  axis?: 'x' | 'z';
  /** Elevation when axis === 'x' at minX, when axis === 'z' at minZ, or constant elevation if axis omitted */
  yStart: number;
  /** Elevation when axis === 'x' at maxX, when axis === 'z' at maxZ */
  yEnd: number;
}

export interface ChestSpawnDef {
  id: string;
  containerType: ChestContainerType;
  zone: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  respawnSeconds: number;
  isBunkerVault?: boolean;
  bunkerArchetype?: 'sniper' | 'heavy' | 'cqb';
}

export interface DestructibleSpawnDef {
  id: string;
  type: 'barrel' | 'barricade' | 'door' | 'glass';
  x: number;
  y: number;
  z: number;
  w?: number;
  h?: number;
  d?: number;
  rotY?: number;
}

export type StructureMaterialType = 'concrete' | 'metal' | 'brick' | 'wood' | 'hazard' | 'grate' | 'sandbag';

export interface AuthoredStructurePart {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  material: StructureMaterialType;
  collides?: boolean;
  castShadow?: boolean;
  kind?: 'shipping_container';
  isRoof?: boolean;
}

export interface WatchtowerDef {
  id: string;
  deckX: number;
  deckZ: number;
  deckY: number;
  deckSize: number;
  rampAxis: 'x' | 'z';
  rampMinX: number;
  rampMaxX: number;
  rampMinZ: number;
  rampMaxZ: number;
  rampYStart: number;
  rampYEnd: number;
}

export interface RoadSegmentDef {
  x: number;
  z: number;
  w: number;
  d: number;
  rotY?: number;
  surface?: 'asphalt' | 'dirt' | 'concrete' | 'grate';
}

export interface LadderDef {
  id: string;
  x: number;
  z: number;
  minY: number;
  maxY: number;
  facingYaw: number;
}

export type SpiralLandingQuadrant = 'nw' | 'ne' | 'sw' | 'se';

export interface SpiralStaircaseDef {
  id: string;
  cx: number;
  cz: number;
  innerR: number;
  outerR: number;
  yBottom: number;
  yTop: number;
  stepCount: number;
  material: StructureMaterialType;
  landingQuadrant: SpiralLandingQuadrant;
}

export interface ZoneLabelDef {
  name: string;
  x: number;
  z: number;
}

export type LandmarkPropType =
  | 'rock'
  | 'boulder_sm'
  | 'tree'
  | 'oak_tree'
  | 'palm_tree'
  | 'rubble'
  | 'crate'
  | 'pillar'
  | 'radar'
  | 'hedgehog'
  | 'pallet_stack'
  | 'tire_stack'
  | 'tent'
  | 'generator'
  | 'cable_drum';

export interface LandmarkPropDef {
  type: LandmarkPropType;
  x: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rotY: number;
}

export type BoulderStyle = 'mossy' | 'sandstone' | 'arctic' | 'urban' | 'crater';

export interface BiomeFoliageConfig {
  grassDensity: number;
  grassColorHex: number;
  dryGrassColorHex: number;
  grassHeight: number;
  bushCount: number;
  bushColorHex: number;
  fernCount: number;
  boulderStyle: BoulderStyle;
}

export interface MapLayoutSpec {
  mapId: MapId;
  halfExtent: number;
  wallHeight: number;
  bunkerEntranceZ: number;
  bunkerBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  helipadCenter?: { x: number; z: number } | null;
  floorSlabs?: Array<{ x: number; z: number; w: number; d: number; material: StructureMaterialType }>;
  roads: RoadSegmentDef[];
  ladders: LadderDef[];
  spiralStairs?: SpiralStaircaseDef[];
  zones: ZoneLabelDef[];
  structures: AuthoredStructurePart[];
  watchtowers: WatchtowerDef[];
  silos: Array<{ x: number; z: number; radius: number; height: number }>;
  trucks: Array<{ x: number; z: number; rotY: number }>;
  jerseys: Array<[number, number, number, number]>;
  sandbags: Array<[number, number, number, number]>;
  landmarks: LandmarkPropDef[];
  biomeFoliage: BiomeFoliageConfig;
  hasSubterraneanTruss?: boolean;
  hasTargetRange?: boolean;
  colliders: SolidBoxCollider[];
  walkables: WalkableSurface[];
  safeSpawns: Array<[number, number, number]>;
  worldChests: ChestSpawnDef[];
  bunkerChests: ChestSpawnDef[];
  destructibles: DestructibleSpawnDef[];
}

function boxCollider(
  cx: number,
  bottomY: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  id?: string
): SolidBoxCollider {
  return {
    id,
    minX: cx - w / 2,
    maxX: cx + w / 2,
    minY: bottomY,
    maxY: bottomY + h,
    minZ: cz - d / 2,
    maxZ: cz + d / 2,
  };
}

/**
 * Helper to generate a clean hollow rectangular building with selectable doorways & firing windows + roof
 */
interface WingDoorGap {
  side: 'north' | 'south' | 'east' | 'west';
  offset: number; // along side wall (-halfSpan..+halfSpan)
  width: number;
  hasDoor?: boolean;
  doorId?: string;
}

interface WingWindowGap {
  side: 'north' | 'south' | 'east' | 'west';
  offset: number;
  width: number;
  hasGlass?: boolean;
  glassId?: string;
}

function buildHollowWing(opts: {
  idPrefix: string;
  cx: number;
  cz: number;
  w: number;
  d: number;
  h: number;
  wallMat: StructureMaterialType;
  roof?: boolean;
  roofOpening?: { minX: number; maxX: number; minZ: number; maxZ: number };
  openNorth?: boolean;
  openSouth?: boolean;
  openEast?: boolean;
  openWest?: boolean;
  doors?: WingDoorGap[];
  windows?: WingWindowGap[];
}): { parts: AuthoredStructurePart[]; destructibles: DestructibleSpawnDef[] } {
  const { idPrefix, cx, cz, w, d, h, wallMat, roof = true, roofOpening, doors = [], windows = [] } = opts;
  const parts: AuthoredStructurePart[] = [];
  const destructibles: DestructibleSpawnDef[] = [];
  const t = 1.0;

  const buildSideWall = (side: 'north' | 'south' | 'east' | 'west') => {
    const isNS = side === 'north' || side === 'south';
    const wallSpan = isNS ? w : d;
    const halfSpan = wallSpan / 2;
    const fixedCoord =
      side === 'north'
        ? cz - d / 2 + t / 2
        : side === 'south'
        ? cz + d / 2 - t / 2
        : side === 'west'
        ? cx - w / 2 + t / 2
        : cx + w / 2 - t / 2;
    const originCoord = isNS ? cx : cz;

    const sideDoors = doors.filter((g) => g.side === side);
    const sideWins = windows.filter((g) => g.side === side);

    type Gap = { start: number; end: number; kind: 'door' | 'window'; gap: WingDoorGap | WingWindowGap };
    const gaps: Gap[] = [];
    for (const dg of sideDoors) {
      gaps.push({ start: dg.offset - dg.width / 2, end: dg.offset + dg.width / 2, kind: 'door', gap: dg });
    }
    for (const wg of sideWins) {
      gaps.push({ start: wg.offset - wg.width / 2, end: wg.offset + wg.width / 2, kind: 'window', gap: wg });
    }
    gaps.sort((a, b) => a.start - b.start);

    let cursor = -halfSpan;
    for (const g of gaps) {
      const gStart = Math.max(-halfSpan, g.start);
      const gEnd = Math.min(halfSpan, g.end);
      if (gStart > cursor + 0.15) {
        const segLen = gStart - cursor;
        const mid = originCoord + (cursor + gStart) / 2;
        parts.push({
          x: isNS ? mid : fixedCoord,
          y: h / 2,
          z: isNS ? fixedCoord : mid,
          w: isNS ? segLen : t,
          h,
          d: isNS ? t : segLen,
          material: wallMat,
          collides: true,
        });
      }

      const gLen = gEnd - gStart;
      const gMid = originCoord + (gStart + gEnd) / 2;
      if (gLen > 0.2) {
        if (g.kind === 'door') {
          const lintelH = Math.max(0.8, h - 2.9);
          parts.push({
            x: isNS ? gMid : fixedCoord,
            y: h - lintelH / 2,
            z: isNS ? fixedCoord : gMid,
            w: isNS ? gLen : t,
            h: lintelH,
            d: isNS ? t : gLen,
            material: 'hazard',
            collides: true,
          });
          const dg = g.gap as WingDoorGap;
          if (dg.hasDoor) {
            destructibles.push({
              id: dg.doorId || `${idPrefix}_door_${side}_${Math.round(dg.offset)}`,
              type: 'door',
              x: isNS ? gMid : fixedCoord,
              y: 0,
              z: isNS ? fixedCoord : gMid,
              w: Math.min(3.2, gLen),
              h: Math.min(2.85, h - lintelH),
              d: 0.22,
              rotY: isNS ? 0 : Math.PI / 2,
            });
          }
        } else {
          // Sill (1.15m) + Header above window (Y 2.55..h)
          const sillH = 1.15;
          const topY = Math.min(h - 0.5, 2.55);
          const headH = Math.max(0.5, h - topY);
          parts.push({
            x: isNS ? gMid : fixedCoord,
            y: sillH / 2,
            z: isNS ? fixedCoord : gMid,
            w: isNS ? gLen : t,
            h: sillH,
            d: isNS ? t : gLen,
            material: wallMat,
            collides: true,
          });
          parts.push({
            x: isNS ? gMid : fixedCoord,
            y: h - headH / 2,
            z: isNS ? fixedCoord : gMid,
            w: isNS ? gLen : t,
            h: headH,
            d: isNS ? t : gLen,
            material: wallMat,
            collides: true,
          });
          const wg = g.gap as WingWindowGap;
          if (wg.hasGlass) {
            destructibles.push({
              id: wg.glassId || `${idPrefix}_glass_${side}_${Math.round(wg.offset)}`,
              type: 'glass',
              x: isNS ? gMid : fixedCoord,
              y: sillH,
              z: isNS ? fixedCoord : gMid,
              w: gLen,
              h: topY - sillH,
              d: 0.12,
              rotY: isNS ? 0 : Math.PI / 2,
            });
          }
        }
      }
      cursor = Math.max(cursor, gEnd);
    }

    if (halfSpan > cursor + 0.15) {
      const segLen = halfSpan - cursor;
      const mid = originCoord + (cursor + halfSpan) / 2;
      parts.push({
        x: isNS ? mid : fixedCoord,
        y: h / 2,
        z: isNS ? fixedCoord : mid,
        w: isNS ? segLen : t,
        h,
        d: isNS ? t : segLen,
        material: wallMat,
        collides: true,
      });
    }
  };

  if (!opts.openNorth) buildSideWall('north');
  if (!opts.openSouth) buildSideWall('south');
  if (!opts.openEast) buildSideWall('east');
  if (!opts.openWest) buildSideWall('west');

  if (roof) {
    const rMinX = cx - (w + 0.8) / 2;
    const rMaxX = cx + (w + 0.8) / 2;
    const rMinZ = cz - (d + 0.8) / 2;
    const rMaxZ = cz + (d + 0.8) / 2;
    if (roofOpening) {
      const oMinX = Math.max(rMinX, roofOpening.minX);
      const oMaxX = Math.min(rMaxX, roofOpening.maxX);
      const oMinZ = Math.max(rMinZ, roofOpening.minZ);
      const oMaxZ = Math.min(rMaxZ, roofOpening.maxZ);
      const addRoofSlab = (x0: number, x1: number, z0: number, z1: number) => {
        const sw = x1 - x0;
        const sd = z1 - z0;
        if (sw < 0.25 || sd < 0.25) return;
        parts.push({
          x: (x0 + x1) / 2,
          y: h + 0.25,
          z: (z0 + z1) / 2,
          w: sw,
          h: 0.5,
          d: sd,
          material: wallMat,
          collides: true,
          isRoof: true,
        });
      };
      // Split roof cleanly around stairwell cutout (North, South, West-mid, East-mid)
      addRoofSlab(rMinX, rMaxX, rMinZ, oMinZ);
      addRoofSlab(rMinX, rMaxX, oMaxZ, rMaxZ);
      addRoofSlab(rMinX, oMinX, oMinZ, oMaxZ);
      addRoofSlab(oMaxX, rMaxX, oMinZ, oMaxZ);
    } else {
      parts.push({
        x: cx,
        y: h + 0.25,
        z: cz,
        w: w + 0.8,
        h: 0.5,
        d: d + 0.8,
        material: wallMat,
        collides: true,
        isRoof: true,
      });
    }
  }

  return { parts, destructibles };
}

function buildTowerGuardrails(watchtowers: WatchtowerDef[]): AuthoredStructurePart[] {
  const rails: AuthoredStructurePart[] = [];
  for (const tw of watchtowers) {
    const half = tw.deckSize / 2;
    const rampCenterX = (tw.rampMinX + tw.rampMaxX) / 2;
    const rampCenterZ = (tw.rampMinZ + tw.rampMaxZ) / 2;
    // Skip whichever rail sits on the ramp entrance edge
    const openSouth = tw.rampAxis === 'z' && rampCenterZ > tw.deckZ;
    const openNorth = tw.rampAxis === 'z' && rampCenterZ < tw.deckZ;
    const openWest = tw.rampAxis === 'x' && rampCenterX < tw.deckX;
    const openEast = tw.rampAxis === 'x' && rampCenterX > tw.deckX;

    if (!openNorth) {
      rails.push({ x: tw.deckX, y: tw.deckY + 0.5, z: tw.deckZ - (half - 0.15), w: tw.deckSize, h: 1.0, d: 0.26, material: 'metal', collides: true });
    }
    if (!openSouth) {
      rails.push({ x: tw.deckX, y: tw.deckY + 0.5, z: tw.deckZ + (half - 0.15), w: tw.deckSize, h: 1.0, d: 0.26, material: 'metal', collides: true });
    }
    if (!openWest) {
      rails.push({ x: tw.deckX - (half - 0.15), y: tw.deckY + 0.5, z: tw.deckZ, w: 0.26, h: 1.0, d: tw.deckSize, material: 'metal', collides: true });
    }
    if (!openEast) {
      rails.push({ x: tw.deckX + (half - 0.15), y: tw.deckY + 0.5, z: tw.deckZ, w: 0.26, h: 1.0, d: tw.deckSize, material: 'metal', collides: true });
    }
  }
  return rails;
}

function buildStandardBunkerVault(bCenterZ: number, vaultZoneName: string): {
  bunkerBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  bunkerEntranceZ: number;
  bunkerChests: ChestSpawnDef[];
} {
  return {
    bunkerBounds: { minX: -11, maxX: 11, minZ: bCenterZ - 11, maxZ: bCenterZ + 11 },
    bunkerEntranceZ: bCenterZ + 10.4,
    bunkerChests: [
      { id: 'chest_armory_1', containerType: 'armory_stash', zone: vaultZoneName, x: -6.8, y: 0.2, z: bCenterZ + 2.0, rotY: 0.45, respawnSeconds: 75, isBunkerVault: true, bunkerArchetype: 'sniper' },
      { id: 'chest_armory_2', containerType: 'armory_stash', zone: vaultZoneName, x: 0.0, y: 0.2, z: bCenterZ - 5.5, rotY: 0, respawnSeconds: 75, isBunkerVault: true, bunkerArchetype: 'heavy' },
      { id: 'chest_armory_3', containerType: 'armory_stash', zone: vaultZoneName, x: 6.8, y: 0.2, z: bCenterZ + 2.0, rotY: -0.45, respawnSeconds: 75, isBunkerVault: true, bunkerArchetype: 'cqb' },
    ],
  };
}

function isBoxOverlapXZ(ax: number, az: number, aw: number, ad: number, bx: number, bz: number, bw: number, bd: number, pad: number): boolean {
  return (
    Math.abs(ax - bx) < (aw + bw) * 0.5 + pad &&
    Math.abs(az - bz) < (ad + bd) * 0.5 + pad
  );
}

function isSpotClearForMap(
  x: number,
  z: number,
  clearance: number,
  halfExtent: number,
  bunkerBounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  roads: RoadSegmentDef[],
  structures: AuthoredStructurePart[],
  watchtowers: WatchtowerDef[],
  safeSpawns: Array<[number, number, number]>,
  helipadCenter?: { x: number; z: number } | null
): boolean {
  if (Math.abs(x) > halfExtent - clearance - 3 || Math.abs(z) > halfExtent - clearance - 3) return false;
  if (
    x >= bunkerBounds.minX - clearance - 2 &&
    x <= bunkerBounds.maxX + clearance + 2 &&
    z >= bunkerBounds.minZ - clearance - 2 &&
    z <= bunkerBounds.maxZ + clearance + 4
  ) {
    return false;
  }
  if (helipadCenter && Math.hypot(x - helipadCenter.x, z - helipadCenter.z) < 10.5 + clearance) {
    return false;
  }
  for (const r of roads) {
    if (!r.rotY && isBoxOverlapXZ(x, z, clearance * 2, clearance * 2, r.x, r.z, r.w, r.d, 0.8)) {
      return false;
    }
  }
  for (const s of structures) {
    if (s.y - s.h / 2 > 3.0) continue; // skip roofs & guardrails
    if (isBoxOverlapXZ(x, z, clearance * 2, clearance * 2, s.x, s.z, s.w, s.d, 1.5)) {
      return false;
    }
  }
  for (const tw of watchtowers) {
    if (
      x >= Math.min(tw.deckX - 3.6, tw.rampMinX) - clearance &&
      x <= Math.max(tw.deckX + 3.6, tw.rampMaxX) + clearance &&
      z >= Math.min(tw.deckZ - 3.6, tw.rampMinZ) - clearance &&
      z <= Math.max(tw.deckZ + 3.6, tw.rampMaxZ) + clearance
    ) {
      return false;
    }
  }
  for (const [sx, , sz] of safeSpawns) {
    if (Math.hypot(x - sx, z - sz) < 4.2 + clearance) return false;
  }
  return true;
}

export function isFoliageSpotClear(x: number, z: number, halfExtent: number, margin: number = 0.6): boolean {
  if (Math.abs(x) > halfExtent - 2.6 - margin || Math.abs(z) > halfExtent - 2.6 - margin) return false;
  if (Math.abs(x) < 4.5 + margin) return false;
  if (x >= -12 - margin && x <= 12 + margin && z >= -66 - margin && z <= -40 + margin) return false;
  if (Math.hypot(x, z - 16) < 9.2 + margin) return false;
  return true;
}

function buildMilitaryBaseRaw(): Omit<MapLayoutSpec, 'colliders' | 'walkables'> {
  const halfExtent = 90;
  const wallHeight = 9;
  const vault = buildStandardBunkerVault(-53, 'B-3 Bunker Vault');

  const westWing = buildHollowWing({
    idPrefix: 'mb_barracks',
    cx: -41,
    cz: -10,
    w: 30,
    d: 32,
    h: 4.6,
    wallMat: 'concrete',
    roofOpening: { minX: -33.4, maxX: -27.6, minZ: -1.4, maxZ: 4.4 },
    doors: [
      { side: 'east', offset: -5.75, width: 4.0, hasDoor: true, doorId: 'door_barracks_e1' },
      { side: 'east', offset: 5.75, width: 4.0, hasDoor: true, doorId: 'door_barracks_e2' },
      { side: 'north', offset: -0.75, width: 4.5 },
      { side: 'south', offset: -0.75, width: 4.5 },
    ],
    windows: [
      { side: 'west', offset: -5, width: 4.2, hasGlass: true, glassId: 'glass_barracks_w1' },
      { side: 'west', offset: 5, width: 4.2, hasGlass: true, glassId: 'glass_barracks_w2' },
    ],
  });

  const eastWing = buildHollowWing({
    idPrefix: 'mb_armory',
    cx: 41,
    cz: -10,
    w: 30,
    d: 32,
    h: 5.0,
    wallMat: 'concrete',
    doors: [
      { side: 'west', offset: 0, width: 6.5 },
      { side: 'east', offset: 0, width: 4.2, hasDoor: true, doorId: 'door_armory_e1' },
      { side: 'north', offset: 0.25, width: 4.5 },
      { side: 'south', offset: 0.25, width: 4.5 },
    ],
    windows: [
      { side: 'west', offset: -9.5, width: 3.6, hasGlass: true, glassId: 'glass_armory_w1' },
      { side: 'west', offset: 9.5, width: 3.6, hasGlass: true, glassId: 'glass_armory_w2' },
    ],
  });

  const watchtowers: WatchtowerDef[] = [
    { id: 'watchtower_nw', deckX: -42, deckZ: -64, deckY: 4.2, deckSize: 6.0, rampAxis: 'z', rampMinX: -43.2, rampMaxX: -40.8, rampMinZ: -61.0, rampMaxZ: -50.0, rampYStart: 4.2, rampYEnd: 0 },
    { id: 'watchtower_ne', deckX: 42, deckZ: -64, deckY: 4.2, deckSize: 6.0, rampAxis: 'z', rampMinX: 40.8, rampMaxX: 43.2, rampMinZ: -61.0, rampMaxZ: -50.0, rampYStart: 4.2, rampYEnd: 0 },
    { id: 'watchtower_south', deckX: 14, deckZ: 72, deckY: 4.2, deckSize: 6.0, rampAxis: 'x', rampMinX: 0.0, rampMaxX: 11.0, rampMinZ: 70.8, rampMaxZ: 73.2, rampYStart: 0, rampYEnd: 4.2 },
  ];

  const structures: AuthoredStructurePart[] = [
    ...westWing.parts,
    ...eastWing.parts,
    // Interior partitions & tables
    { x: -50, y: 2.3, z: -10, w: 10.0, h: 4.6, d: 0.8, material: 'brick', collides: true },
    { x: -32, y: 2.3, z: -10, w: 10.0, h: 4.6, d: 0.8, material: 'brick', collides: true },
    { x: -51.5, y: 0.65, z: -18, w: 2.4, h: 1.3, d: 1.2, material: 'metal', collides: true },
    { x: -51.5, y: 0.65, z: -4, w: 2.4, h: 1.3, d: 1.2, material: 'metal', collides: true },
    { x: 41, y: 1.35, z: -16, w: 4.0, h: 2.7, d: 1.6, material: 'grate', collides: true },
    { x: 41, y: 1.35, z: -4, w: 4.0, h: 2.7, d: 1.6, material: 'grate', collides: true },
    // SW Motor Pool Containers
    { x: -50, y: 1.4, z: 62, w: 7.2, h: 2.8, d: 2.8, material: 'metal', collides: true, kind: 'shipping_container' },
    { x: -32, y: 1.4, z: 64, w: 7.2, h: 2.8, d: 2.8, material: 'brick', collides: true, kind: 'shipping_container' },
    { x: -56, y: 1.4, z: 45, w: 2.8, h: 2.8, d: 7.2, material: 'metal', collides: true, kind: 'shipping_container' },
    { x: -23, y: 1.6, z: 36, w: 1.2, h: 3.2, d: 16.0, material: 'concrete', collides: true },
    { x: -23, y: 1.6, z: 62, w: 1.2, h: 3.2, d: 16.0, material: 'concrete', collides: true },
    // SE Shoot-House CQB Maze
    { x: 34, y: 1.45, z: 46, w: 12.0, h: 2.9, d: 0.8, material: 'wood', collides: true },
    { x: 50, y: 1.45, z: 46, w: 12.0, h: 2.9, d: 0.8, material: 'wood', collides: true },
    { x: 34, y: 1.45, z: 68, w: 12.0, h: 2.9, d: 0.8, material: 'wood', collides: true },
    { x: 50, y: 1.45, z: 68, w: 12.0, h: 2.9, d: 0.8, material: 'wood', collides: true },
    { x: 28.3, y: 1.45, z: 50.5, w: 0.8, h: 2.9, d: 9.0, material: 'wood', collides: true },
    { x: 28.3, y: 1.45, z: 63.5, w: 0.8, h: 2.9, d: 9.0, material: 'wood', collides: true },
    { x: 55.7, y: 1.45, z: 50.5, w: 0.8, h: 2.9, d: 9.0, material: 'wood', collides: true },
    { x: 55.7, y: 1.45, z: 63.5, w: 0.8, h: 2.9, d: 9.0, material: 'wood', collides: true },
    { x: 37, y: 1.45, z: 55, w: 5.5, h: 2.9, d: 0.8, material: 'concrete', collides: true },
    { x: 47, y: 1.45, z: 59, w: 5.5, h: 2.9, d: 0.8, material: 'concrete', collides: true },
    { x: 36, y: 0.5, z: 31, w: 8.0, h: 1.0, d: 1.2, material: 'sandbag', collides: true },
    { x: 52, y: 0.5, z: 31, w: 8.0, h: 1.0, d: 1.2, material: 'sandbag', collides: true },
    // Courtyard cover walls
    { x: -16, y: 1.1, z: -28, w: 6.5, h: 2.2, d: 1.0, material: 'concrete', collides: true },
    { x: 16, y: 1.1, z: -28, w: 6.5, h: 2.2, d: 1.0, material: 'concrete', collides: true },
    { x: -16, y: 1.1, z: 22, w: 6.5, h: 2.2, d: 1.0, material: 'concrete', collides: true },
    { x: 16, y: 1.1, z: 22, w: 6.5, h: 2.2, d: 1.0, material: 'concrete', collides: true },
    ...buildTowerGuardrails(watchtowers),
  ];

  const roads: RoadSegmentDef[] = [
    { x: 0, z: 0, w: 9.5, d: 172, surface: 'asphalt' },
    { x: 0, z: 16, w: 164, d: 7.0, surface: 'dirt' },
  ];

  const ladders: LadderDef[] = [];

  const spiralStairs: SpiralStaircaseDef[] = [
    {
      id: 'spiral_barracks_w',
      cx: -30.5,
      cz: 1.5,
      innerR: 0.65,
      outerR: 2.9,
      yBottom: 0,
      yTop: 5.1,
      stepCount: 22,
      material: 'concrete',
      landingQuadrant: 'nw',
    },
  ];

  const safeSpawns: Array<[number, number, number]> = [
    [-20, 0.1, -34], [20, 0.1, -34], [-68, 0.1, -24], [68, 0.1, -24],
    [-68, 0.1, 12], [68, 0.1, 12], [-18, 0.1, 36], [18, 0.1, 36],
    [-48, 0.1, 20], [48, 0.1, 20], [-74, 0.1, -56], [74, 0.1, -56],
    [-72, 0.1, 74], [72, 0.1, 74], [0, 0.1, 62], [0, 0.1, -20],
  ];

  const worldChests: ChestSpawnDef[] = [
    { id: 'chest_barracks_weapon', containerType: 'weapon_case', zone: 'West Barracks', x: -33.5, y: 0, z: -19.5, rotY: 0, respawnSeconds: 50 },
    { id: 'chest_barracks_med', containerType: 'medical_crate', zone: 'West Barracks', x: -48.5, y: 0, z: 0.5, rotY: Math.PI / 2, respawnSeconds: 45 },
    { id: 'chest_armory_depot_1', containerType: 'military_crate', zone: 'East Armory Depot', x: 49.0, y: 0, z: -19.5, rotY: 0, respawnSeconds: 55 },
    { id: 'chest_armory_depot_2', containerType: 'ammo_box', zone: 'East Armory Depot', x: 49.0, y: 0, z: 0.5, rotY: Math.PI, respawnSeconds: 40 },
    { id: 'chest_armory_depot_3', containerType: 'supply_box', zone: 'East Armory Depot', x: 33.0, y: 0, z: 0.5, rotY: -Math.PI / 2, respawnSeconds: 60 },
    { id: 'chest_motorpool_supply', containerType: 'supply_box', zone: 'Motor Pool', x: -58.0, y: 0, z: 30.0, rotY: 0.4, respawnSeconds: 55 },
    { id: 'chest_motorpool_ammo', containerType: 'ammo_box', zone: 'Motor Pool', x: -29.0, y: 0, z: 56.0, rotY: -0.5, respawnSeconds: 40 },
    { id: 'chest_training_weapon', containerType: 'weapon_case', zone: 'Shoot-House', x: 42.0, y: 0, z: 57.0, rotY: Math.PI, respawnSeconds: 50 },
    { id: 'chest_training_med', containerType: 'medical_crate', zone: 'Shoot-House', x: 28.0, y: 0, z: 35.0, rotY: 0, respawnSeconds: 45 },
    { id: 'chest_tower_nw', containerType: 'military_crate', zone: 'NW Watchtower', x: -42.0, y: 4.2, z: -65.2, rotY: 0, respawnSeconds: 60 },
    { id: 'chest_tower_ne', containerType: 'military_crate', zone: 'NE Watchtower', x: 42.0, y: 4.2, z: -65.2, rotY: 0, respawnSeconds: 60 },
    { id: 'chest_tower_south', containerType: 'ammo_box', zone: 'South Watchtower', x: 15.2, y: 4.2, z: 72.0, rotY: -Math.PI / 2, respawnSeconds: 45 },
    { id: 'chest_courtyard_med', containerType: 'medical_crate', zone: 'Central Plaza', x: -10.5, y: 0, z: 10.0, rotY: Math.PI / 2, respawnSeconds: 45 },
    { id: 'chest_courtyard_supply', containerType: 'supply_box', zone: 'Vault Approach', x: 11.5, y: 0, z: -24.0, rotY: -0.35, respawnSeconds: 55 },
  ];

  const destructibles: DestructibleSpawnDef[] = [
    ...westWing.destructibles,
    ...eastWing.destructibles,
    { id: 'barrel_0', type: 'barrel', x: -20, y: 0, z: -12 },
    { id: 'barrel_1', type: 'barrel', x: 20, y: 0, z: -12 },
    { id: 'barrel_2', type: 'barrel', x: -58, y: 0, z: 38 },
    { id: 'barrel_3', type: 'barrel', x: -32, y: 0, z: 54 },
    { id: 'barrel_4', type: 'barrel', x: 60, y: 0, z: 42 },
    { id: 'barrel_5', type: 'barrel', x: -9, y: 0, z: -38 },
    { id: 'barrel_6', type: 'barrel', x: 9, y: 0, z: -38 },
    { id: 'barrel_7', type: 'barrel', x: 46, y: 0, z: -12 },
    { id: 'barricade_0', type: 'barricade', x: -8, y: 0, z: 26 },
    { id: 'barricade_1', type: 'barricade', x: 8, y: 0, z: 26 },
    { id: 'barricade_2', type: 'barricade', x: -20, y: 0, z: 6 },
    { id: 'barricade_3', type: 'barricade', x: 20, y: 0, z: 6 },
    { id: 'barricade_4', type: 'barricade', x: 0, y: 0, z: -31 },
    { id: 'barricade_5', type: 'barricade', x: 42, y: 0, z: 36 },
  ];

  const landmarks: LandmarkPropDef[] = [
    { type: 'boulder_sm', x: -78, z: -68, sx: 0.9, sy: 0.85, sz: 0.9, rotY: 0.2 },
    { type: 'boulder_sm', x: 78, z: -68, sx: 0.9, sy: 0.85, sz: 0.9, rotY: 1.2 },
    { type: 'rock', x: -76, z: -34, sx: 1.0, sy: 0.85, sz: 1.0, rotY: 0.5 },
    { type: 'rock', x: 76, z: -34, sx: 1.05, sy: 0.8, sz: 1.0, rotY: 1.7 },
    { type: 'tent', x: -68, z: -56, sx: 1, sy: 1, sz: 1, rotY: Math.PI / 2 },
    { type: 'tent', x: 68, z: -56, sx: 1, sy: 1, sz: 1, rotY: -Math.PI / 2 },
    { type: 'hedgehog', x: -15, z: -36, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'hedgehog', x: 15, z: -36, sx: 1, sy: 1, sz: 1, rotY: 0.35 },
    { type: 'hedgehog', x: -15, z: 28, sx: 1, sy: 1, sz: 1, rotY: 0.7 },
    { type: 'hedgehog', x: 15, z: 28, sx: 1, sy: 1, sz: 1, rotY: 1.05 },
    { type: 'tire_stack', x: -18, z: -14, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'tire_stack', x: 18, z: -14, sx: 1, sy: 1, sz: 1, rotY: 0.6 },
    { type: 'pallet_stack', x: -18, z: 38, sx: 1, sy: 1, sz: 1, rotY: 0.2 },
    { type: 'pallet_stack', x: 18, z: 38, sx: 1, sy: 1, sz: 1, rotY: -0.2 },
    { type: 'radar', x: -18, z: -76, sx: 1, sy: 1, sz: 1, rotY: 0.25 },
    { type: 'generator', x: 17, z: -40, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'cable_drum', x: -17, z: -26, sx: 1, sy: 1, sz: 1, rotY: 0.4 },
    { type: 'tree', x: -78, z: -74, sx: 0.95, sy: 0.95, sz: 0.95, rotY: 0 },
    { type: 'oak_tree', x: 78, z: -74, sx: 0.95, sy: 0.95, sz: 0.95, rotY: 0.8 },
    { type: 'tree', x: -78, z: 6, sx: 0.95, sy: 0.95, sz: 0.95, rotY: 1.6 },
    { type: 'oak_tree', x: 78, z: 6, sx: 0.95, sy: 0.95, sz: 0.95, rotY: 2.4 },
  ];

  return {
    mapId: 'military_base',
    halfExtent,
    wallHeight,
    ...vault,
    helipadCenter: { x: 0, z: 16 },
    floorSlabs: [
      { x: -41, z: -10, w: 29.5, d: 31.5, material: 'concrete' },
      { x: 41, z: -10, w: 29.5, d: 31.5, material: 'concrete' },
      { x: -49, z: 49, w: 52, d: 46, material: 'concrete' },
    ],
    roads,
    ladders,
    spiralStairs,
    zones: [
      { name: 'West Barracks', x: -41, z: -10 },
      { name: 'East Armory', x: 41, z: -10 },
      { name: 'Motor Pool', x: -46, z: 50 },
      { name: 'Shoot-House', x: 42, z: 57 },
      { name: 'Helipad', x: 0, z: 16 },
    ],
    structures,
    watchtowers,
    silos: [{ x: -66, z: 34, radius: 2.5, height: 6.2 }, { x: -66, z: 44, radius: 2.5, height: 6.2 }],
    trucks: [{ x: -38, z: 35, rotY: 0 }, { x: -38, z: 51, rotY: Math.PI }],
    jerseys: [[-12, 0, 18, 0.25], [12, 0, 18, -0.25], [-13, 0, -20, 0.4], [13, 0, -20, -0.4], [-5, 0, -34, 0], [5, 0, -34, 0], [-14, 0, 48, 0.2], [14, 0, 48, -0.2]],
    sandbags: [[-8.5, 0, 10, Math.PI / 2], [8.5, 0, 10, Math.PI / 2], [0, 0, 1.5, 0], [-16, 0, 32, 0.35], [16, 0, 32, -0.35], [0, 0, -26, 0]],
    landmarks,
    biomeFoliage: { grassDensity: 1250, grassColorHex: 0x4b6331, dryGrassColorHex: 0x766c3e, grassHeight: 0.42, bushCount: 75, bushColorHex: 0x354d26, fernCount: 28, boulderStyle: 'mossy' },
    hasTargetRange: true,
    safeSpawns,
    worldChests,
    destructibles,
  };
}

function buildAbandonedCityRaw(): Omit<MapLayoutSpec, 'colliders' | 'walkables'> {
  const halfExtent = 90;
  const wallHeight = 12;
  const vault = buildStandardBunkerVault(-60, 'Sub-Street Vault');

  // NW Apartment Complex (Brick, interior hall + storefront glass windows)
  const aptWing = buildHollowWing({
    idPrefix: 'ac_apt',
    cx: -40,
    cz: -28,
    w: 28,
    d: 26,
    h: 5.2,
    wallMat: 'brick',
    roofOpening: { minX: -52.7, maxX: -46.9, minZ: -22.4, maxZ: -16.6 },
    doors: [
      { side: 'east', offset: 0, width: 4.0, hasDoor: true, doorId: 'door_apt_lobby' },
      { side: 'south', offset: -4, width: 4.0, hasDoor: true, doorId: 'door_apt_street' },
      { side: 'north', offset: 2, width: 4.0 },
    ],
    windows: [
      { side: 'south', offset: 5.5, width: 5.0, hasGlass: true, glassId: 'glass_apt_store1' },
      { side: 'east', offset: -7.5, width: 4.5, hasGlass: true, glassId: 'glass_apt_e1' },
    ],
  });

  // NE Precinct Hall
  const precinct = buildHollowWing({
    idPrefix: 'ac_precinct',
    cx: 40,
    cz: -26,
    w: 28,
    d: 24,
    h: 5.0,
    wallMat: 'concrete',
    doors: [
      { side: 'west', offset: 0, width: 5.5, hasDoor: true, doorId: 'door_precinct_main' },
      { side: 'south', offset: 0, width: 4.5 },
    ],
    windows: [
      { side: 'west', offset: -7, width: 4.0, hasGlass: true, glassId: 'glass_precinct_w1' },
      { side: 'south', offset: -7, width: 4.0, hasGlass: true, glassId: 'glass_precinct_s1' },
    ],
  });

  // SW Collapsed Pharmacy & Freight Alley
  const pharmacy = buildHollowWing({
    idPrefix: 'ac_pharm',
    cx: -38,
    cz: 34,
    w: 24,
    d: 22,
    h: 4.2,
    wallMat: 'brick',
    roof: false,
    doors: [
      { side: 'north', offset: 0, width: 4.5, hasDoor: true, doorId: 'door_pharm_n' },
      { side: 'east', offset: 0, width: 4.5 },
    ],
    windows: [
      { side: 'north', offset: 6.5, width: 4.5, hasGlass: true, glassId: 'glass_pharm_win' },
    ],
  });

  // SE Strip Mall Row
  const mall = buildHollowWing({
    idPrefix: 'ac_mall',
    cx: 42,
    cz: 36,
    w: 30,
    d: 24,
    h: 4.6,
    wallMat: 'concrete',
    doors: [
      { side: 'west', offset: -3, width: 5.0 },
      { side: 'north', offset: 0, width: 5.0, hasDoor: true, doorId: 'door_mall_n' },
    ],
    windows: [
      { side: 'north', offset: -8, width: 5.0, hasGlass: true, glassId: 'glass_mall_win1' },
      { side: 'north', offset: 8, width: 5.0, hasGlass: true, glassId: 'glass_mall_win2' },
    ],
  });

  const watchtowers: WatchtowerDef[] = [
    { id: 'overpass_west', deckX: -18, deckZ: 4, deckY: 4.0, deckSize: 6.0, rampAxis: 'z', rampMinX: -19.2, rampMaxX: -16.8, rampMinZ: 7.0, rampMaxZ: 18.0, rampYStart: 4.0, rampYEnd: 0 },
    { id: 'overpass_east', deckX: 18, deckZ: -4, deckY: 4.0, deckSize: 6.0, rampAxis: 'z', rampMinX: 16.8, rampMaxX: 19.2, rampMinZ: -18.0, rampMaxZ: -7.0, rampYStart: 0, rampYEnd: 4.0 },
  ];

  const structures: AuthoredStructurePart[] = [
    ...aptWing.parts,
    ...precinct.parts,
    ...pharmacy.parts,
    ...mall.parts,
    // Interior Apartment Partition & Reception Desk
    { x: -40, y: 2.6, z: -28, w: 12, h: 5.2, d: 0.9, material: 'brick', collides: true },
    { x: 40, y: 1.6, z: -26, w: 10, h: 3.2, d: 0.9, material: 'metal', collides: true },
    // Civic Monument Pedestal in Dead-Center Crossroad (0, 6)
    { x: 0, y: 0.9, z: 6, w: 4.5, h: 1.8, d: 4.5, material: 'concrete', collides: true },
    { x: 0, y: 2.6, z: 6, w: 1.8, h: 2.2, d: 1.8, material: 'hazard', collides: true },
    // Street Blockade Containers
    { x: -16, y: 1.4, z: -38, w: 2.8, h: 2.8, d: 7.2, material: 'metal', collides: true, kind: 'shipping_container' },
    { x: 16, y: 1.4, z: 32, w: 7.2, h: 2.8, d: 2.8, material: 'brick', collides: true, kind: 'shipping_container' },
    ...buildTowerGuardrails(watchtowers),
  ];

  const roads: RoadSegmentDef[] = [
    { x: 0, z: 0, w: 12.0, d: 172, surface: 'asphalt' },
    { x: 0, z: 6, w: 172, d: 11.0, surface: 'asphalt' },
    { x: -66, z: 0, w: 6.5, d: 150, surface: 'dirt' },
    { x: 66, z: 0, w: 6.5, d: 150, surface: 'dirt' },
  ];

  const ladders: LadderDef[] = [];

  const spiralStairs: SpiralStaircaseDef[] = [
    {
      id: 'spiral_apt_w',
      cx: -49.8,
      cz: -19.5,
      innerR: 0.65,
      outerR: 2.9,
      yBottom: 0,
      yTop: 5.7,
      stepCount: 24,
      material: 'concrete',
      landingQuadrant: 'ne',
    },
  ];

  const safeSpawns: Array<[number, number, number]> = [
    [-68, 0.1, -60], [68, 0.1, -60], [-68, 0.1, 60], [68, 0.1, 60],
    [-20, 0.1, -46], [20, 0.1, -46], [-20, 0.1, 48], [20, 0.1, 48],
    [-64, 0.1, -4], [64, 0.1, 16], [-38, 0.1, 14], [38, 0.1, 14],
    [0, 0.1, 70], [0, 0.1, -26], [-74, 0.1, 24], [74, 0.1, -24],
  ];

  const worldChests: ChestSpawnDef[] = [
    { id: 'chest_ac_apt1', containerType: 'weapon_case', zone: 'Apartment Block', x: -47, y: 0, z: -34, rotY: 0, respawnSeconds: 50 },
    { id: 'chest_ac_apt2', containerType: 'medical_crate', zone: 'Apartment Block', x: -32, y: 0, z: -20, rotY: Math.PI / 2, respawnSeconds: 45 },
    { id: 'chest_ac_prec1', containerType: 'military_crate', zone: 'Precinct Hall', x: 48, y: 0, z: -31, rotY: 0, respawnSeconds: 55 },
    { id: 'chest_ac_prec2', containerType: 'supply_box', zone: 'Precinct Hall', x: 33, y: 0, z: -20, rotY: -Math.PI / 2, respawnSeconds: 55 },
    { id: 'chest_ac_pharm', containerType: 'medical_crate', zone: 'Pharmacy Ruins', x: -42, y: 0, z: 36, rotY: 0, respawnSeconds: 45 },
    { id: 'chest_ac_mall1', containerType: 'weapon_case', zone: 'Strip Mall', x: 49, y: 0, z: 40, rotY: Math.PI, respawnSeconds: 50 },
    { id: 'chest_ac_mall2', containerType: 'ammo_box', zone: 'Strip Mall', x: 35, y: 0, z: 30, rotY: 0, respawnSeconds: 40 },
    { id: 'chest_ac_overw', containerType: 'military_crate', zone: 'West Overpass', x: -18, y: 4.0, z: 3.0, rotY: 0, respawnSeconds: 60 },
    { id: 'chest_ac_overe', containerType: 'ammo_box', zone: 'East Overpass', x: 18, y: 4.0, z: -3.0, rotY: Math.PI, respawnSeconds: 45 },
    { id: 'chest_ac_plaza', containerType: 'supply_box', zone: 'Civic Plaza', x: 0, y: 0, z: -6, rotY: 0, respawnSeconds: 55 },
  ];

  const destructibles: DestructibleSpawnDef[] = [
    ...aptWing.destructibles,
    ...precinct.destructibles,
    ...pharmacy.destructibles,
    ...mall.destructibles,
    { id: 'barrel_ac_1', type: 'barrel', x: -10, y: 0, z: 16 },
    { id: 'barrel_ac_2', type: 'barrel', x: 10, y: 0, z: -4 },
    { id: 'barrel_ac_3', type: 'barrel', x: -58, y: 0, z: 8 },
    { id: 'barrel_ac_4', type: 'barrel', x: 58, y: 0, z: 8 },
    { id: 'barricade_ac_1', type: 'barricade', x: 0, y: 0, z: 22 },
    { id: 'barricade_ac_2', type: 'barricade', x: 0, y: 0, z: -18 },
    { id: 'barricade_ac_3', type: 'barricade', x: -14, y: 0, z: 6, rotY: Math.PI / 2 },
    { id: 'barricade_ac_4', type: 'barricade', x: 14, y: 0, z: 6, rotY: Math.PI / 2 },
  ];

  const landmarks: LandmarkPropDef[] = [
    { type: 'rubble', x: -8, z: -12, sx: 1.4, sy: 0.9, sz: 1.3, rotY: 0.4 },
    { type: 'rubble', x: 11, z: 20, sx: 1.5, sy: 1.0, sz: 1.2, rotY: 1.1 },
    { type: 'rubble', x: -60, z: -4, sx: 1.4, sy: 0.9, sz: 1.4, rotY: 2.0 },
    { type: 'rubble', x: 60, z: -6, sx: 1.3, sy: 0.85, sz: 1.5, rotY: 0.8 },
    { type: 'tire_stack', x: -11, z: 36, sx: 1, sy: 1, sz: 1, rotY: 0.3 },
    { type: 'tire_stack', x: 11, z: -38, sx: 1, sy: 1, sz: 1, rotY: 1.0 },
    { type: 'hedgehog', x: -9, z: -44, sx: 1, sy: 1, sz: 1, rotY: 0.2 },
    { type: 'hedgehog', x: 9, z: -44, sx: 1, sy: 1, sz: 1, rotY: -0.2 },
    { type: 'cable_drum', x: -60, z: 20, sx: 1, sy: 1, sz: 1, rotY: 0.5 },
    { type: 'oak_tree', x: -72, z: -70, sx: 1.0, sy: 1.0, sz: 1.0, rotY: 0.3 },
    { type: 'oak_tree', x: 72, z: -70, sx: 0.95, sy: 0.95, sz: 0.95, rotY: 1.4 },
    { type: 'oak_tree', x: -72, z: 72, sx: 1.05, sy: 1.0, sz: 1.05, rotY: 2.1 },
    { type: 'oak_tree', x: 72, z: 72, sx: 0.9, sy: 0.95, sz: 0.9, rotY: 0.7 },
  ];

  return {
    mapId: 'abandoned_city',
    halfExtent,
    wallHeight,
    ...vault,
    helipadCenter: null,
    floorSlabs: [
      { x: -40, z: -28, w: 28, d: 26, material: 'concrete' },
      { x: 40, z: -26, w: 28, d: 24, material: 'concrete' },
      { x: -38, z: 34, w: 24, d: 22, material: 'concrete' },
      { x: 42, z: 36, w: 30, d: 24, material: 'concrete' },
    ],
    roads,
    ladders,
    spiralStairs,
    zones: [
      { name: 'Apartment Block', x: -40, z: -28 },
      { name: 'Precinct Hall', x: 40, z: -26 },
      { name: 'Pharmacy Ruins', x: -38, z: 34 },
      { name: 'Strip Mall', x: 42, z: 36 },
      { name: 'Civic Plaza', x: 0, z: 6 },
    ],
    structures,
    watchtowers,
    silos: [],
    trucks: [{ x: -5, z: 42, rotY: 0.25 }, { x: 56, z: 6, rotY: Math.PI / 2 }],
    jerseys: [[-7, 0, -24, 0.2], [7, 0, -24, -0.2], [-22, 0, 12, 0.1], [22, 0, 0, -0.1], [-8, 0, 56, 0.3], [8, 0, 56, -0.3]],
    sandbags: [[-10, 0, 2, 0.4], [10, 0, 10, -0.4], [0, 0, -34, 0]],
    landmarks,
    biomeFoliage: { grassDensity: 850, grassColorHex: 0x4f5c35, dryGrassColorHex: 0x7a6c45, grassHeight: 0.46, bushCount: 55, bushColorHex: 0x3d4a2d, fernCount: 16, boulderStyle: 'urban' },
    safeSpawns,
    worldChests,
    destructibles,
  };
}

function buildDesertOutpostRaw(): Omit<MapLayoutSpec, 'colliders' | 'walkables'> {
  const halfExtent = 92;
  const wallHeight = 9;
  const vault = buildStandardBunkerVault(-56, 'Desert Command Vault');

  const commsWing = buildHollowWing({
    idPrefix: 'do_comms',
    cx: -48,
    cz: -12,
    w: 24,
    d: 26,
    h: 4.5,
    wallMat: 'sandbag',
    roofOpening: { minX: -43.4, maxX: -37.6, minZ: -23.4, maxZ: -17.6 },
    doors: [
      { side: 'east', offset: 0, width: 4.5, hasDoor: true, doorId: 'door_do_comms' },
      { side: 'north', offset: 0, width: 4.5 },
      { side: 'south', offset: 0, width: 4.5 },
    ],
    windows: [
      { side: 'west', offset: 0, width: 5.0, hasGlass: true, glassId: 'glass_do_comms' },
    ],
  });

  const citadel = buildHollowWing({
    idPrefix: 'do_citadel',
    cx: 48,
    cz: 8,
    w: 26,
    d: 30,
    h: 5.0,
    wallMat: 'brick',
    doors: [
      { side: 'west', offset: -6, width: 4.5, hasDoor: true, doorId: 'door_do_citadel1' },
      { side: 'west', offset: 6, width: 4.5 },
      { side: 'north', offset: 0, width: 5.0 },
    ],
    windows: [
      { side: 'east', offset: -6, width: 4.0, hasGlass: true, glassId: 'glass_do_cit1' },
      { side: 'east', offset: 6, width: 4.0, hasGlass: true, glassId: 'glass_do_cit2' },
    ],
  });

  const watchtowers: WatchtowerDef[] = [
    { id: 'do_tower_w', deckX: -54, deckZ: -58, deckY: 4.2, deckSize: 6.0, rampAxis: 'z', rampMinX: -55.2, rampMaxX: -52.8, rampMinZ: -55.0, rampMaxZ: -44.0, rampYStart: 4.2, rampYEnd: 0 },
    { id: 'do_tower_e', deckX: 54, deckZ: -58, deckY: 4.2, deckSize: 6.0, rampAxis: 'z', rampMinX: 52.8, rampMaxX: 55.2, rampMinZ: -55.0, rampMaxZ: -44.0, rampYStart: 4.2, rampYEnd: 0 },
    { id: 'do_tower_sw', deckX: -28, deckZ: 68, deckY: 4.2, deckSize: 6.0, rampAxis: 'x', rampMinX: -25.0, rampMaxX: -14.0, rampMinZ: 66.8, rampMaxZ: 69.2, rampYStart: 4.2, rampYEnd: 0 },
  ];

  const structures: AuthoredStructurePart[] = [
    ...commsWing.parts,
    ...citadel.parts,
    // Central Oasis Cistern Well Rim (Open square courtyard ring at 0, 10)
    { x: -11, y: 1.3, z: 10, w: 1.5, h: 2.6, d: 14, material: 'concrete', collides: true },
    { x: 11, y: 1.3, z: 10, w: 1.5, h: 2.6, d: 14, material: 'concrete', collides: true },
    // SE Redoubt Canyon Maze
    { x: 34, y: 1.4, z: 54, w: 14, h: 2.8, d: 1.1, material: 'sandbag', collides: true },
    { x: 52, y: 1.4, z: 66, w: 14, h: 2.8, d: 1.1, material: 'sandbag', collides: true },
    { x: 42, y: 1.4, z: 42, w: 1.1, h: 2.8, d: 12, material: 'brick', collides: true },
    // Cargo Shipping Containers
    { x: -46, y: 1.4, z: 46, w: 7.2, h: 2.8, d: 2.8, material: 'wood', collides: true, kind: 'shipping_container' },
    { x: -34, y: 1.4, z: 32, w: 2.8, h: 2.8, d: 7.2, material: 'metal', collides: true, kind: 'shipping_container' },
    ...buildTowerGuardrails(watchtowers),
  ];

  const roads: RoadSegmentDef[] = [
    { x: 0, z: 0, w: 8.5, d: 174, surface: 'dirt' },
    { x: 0, z: -26, w: 146, d: 7.5, surface: 'dirt' },
    { x: 0, z: 30, w: 146, d: 7.5, surface: 'dirt' },
  ];

  const ladders: LadderDef[] = [];

  const spiralStairs: SpiralStaircaseDef[] = [
    {
      id: 'spiral_do_comms',
      cx: -40.5,
      cz: -20.5,
      innerR: 0.65,
      outerR: 2.9,
      yBottom: 0,
      yTop: 5.0,
      stepCount: 22,
      material: 'concrete',
      landingQuadrant: 'sw',
    },
  ];

  const safeSpawns: Array<[number, number, number]> = [
    [-74, 0.1, -68], [74, 0.1, -68], [-74, 0.1, 68], [74, 0.1, 68],
    [-22, 0.1, -36], [22, 0.1, -36], [-22, 0.1, 44], [22, 0.1, 44],
    [-70, 0.1, 14], [70, 0.1, -18], [0, 0.1, 68], [0, 0.1, -24],
    [-56, 0.1, 22], [56, 0.1, 34], [-30, 0.1, -68], [30, 0.1, -68],
  ];

  const worldChests: ChestSpawnDef[] = [
    { id: 'chest_do_comms1', containerType: 'supply_box', zone: 'Comms Block', x: -50, y: 0, z: -15, rotY: 0, respawnSeconds: 50 },
    { id: 'chest_do_comms2', containerType: 'medical_crate', zone: 'Comms Block', x: -45, y: 0, z: -6, rotY: Math.PI / 2, respawnSeconds: 45 },
    { id: 'chest_do_cit1', containerType: 'weapon_case', zone: 'Outpost Citadel', x: 52, y: 0, z: 14, rotY: Math.PI, respawnSeconds: 50 },
    { id: 'chest_do_cit2', containerType: 'military_crate', zone: 'Outpost Citadel', x: 44, y: 0, z: 0, rotY: 0, respawnSeconds: 55 },
    { id: 'chest_do_refinery', containerType: 'ammo_box', zone: 'Fuel Refinery', x: -58, y: 0, z: 54, rotY: 0.4, respawnSeconds: 40 },
    { id: 'chest_do_redoubt', containerType: 'weapon_case', zone: 'Sandstone Redoubt', x: 44, y: 0, z: 58, rotY: -0.5, respawnSeconds: 55 },
    { id: 'chest_do_tw', containerType: 'military_crate', zone: 'West Tower', x: -54, y: 4.2, z: -59.2, rotY: 0, respawnSeconds: 60 },
    { id: 'chest_do_te', containerType: 'supply_box', zone: 'East Tower', x: 54, y: 4.2, z: -59.2, rotY: 0, respawnSeconds: 60 },
    { id: 'chest_do_cistern', containerType: 'medical_crate', zone: 'Oasis Cistern', x: 0, y: 0, z: 10, rotY: 0, respawnSeconds: 45 },
  ];

  const destructibles: DestructibleSpawnDef[] = [
    ...commsWing.destructibles,
    ...citadel.destructibles,
    { id: 'barrel_do_1', type: 'barrel', x: -62, y: 0, z: 38 },
    { id: 'barrel_do_2', type: 'barrel', x: -24, y: 0, z: 10 },
    { id: 'barrel_do_3', type: 'barrel', x: 24, y: 0, z: 10 },
    { id: 'barrel_do_4', type: 'barrel', x: 32, y: 0, z: -14 },
    { id: 'barrel_do_5', type: 'barrel', x: 56, y: 0, z: 48 },
    { id: 'barricade_do_1', type: 'barricade', x: 0, y: 0, z: -12 },
    { id: 'barricade_do_2', type: 'barricade', x: 0, y: 0, z: 42 },
    { id: 'barricade_do_3', type: 'barricade', x: -22, y: 0, z: -10, rotY: Math.PI / 2 },
    { id: 'barricade_do_4', type: 'barricade', x: 22, y: 0, z: 22, rotY: Math.PI / 2 },
  ];

  const landmarks: LandmarkPropDef[] = [
    { type: 'rock', x: -78, z: -76, sx: 1.25, sy: 0.9, sz: 1.15, rotY: 0.3 },
    { type: 'rock', x: 78, z: -76, sx: 1.2, sy: 0.85, sz: 1.2, rotY: 1.4 },
    { type: 'rock', x: -78, z: 24, sx: 1.2, sy: 0.85, sz: 1.1, rotY: 2.2 },
    { type: 'rock', x: 78, z: -36, sx: 1.15, sy: 0.9, sz: 1.1, rotY: 0.9 },
    { type: 'rock', x: 78, z: 58, sx: 1.25, sy: 0.95, sz: 1.15, rotY: 1.9 },
    { type: 'boulder_sm', x: -26, z: -48, sx: 1.0, sy: 0.9, sz: 1.0, rotY: 0.5 },
    { type: 'boulder_sm', x: 26, z: -48, sx: 1.0, sy: 0.9, sz: 1.0, rotY: 1.5 },
    { type: 'boulder_sm', x: -18, z: 36, sx: 0.95, sy: 0.85, sz: 0.95, rotY: 2.1 },
    { type: 'boulder_sm', x: 20, z: 66, sx: 1.05, sy: 0.9, sz: 1.05, rotY: 0.2 },
    { type: 'palm_tree', x: -16, z: 2, sx: 1.0, sy: 1.0, sz: 1.0, rotY: 0.2 },
    { type: 'palm_tree', x: 16, z: 18, sx: 1.05, sy: 1.05, sz: 1.05, rotY: 1.3 },
    { type: 'palm_tree', x: -64, z: -42, sx: 0.95, sy: 0.95, sz: 0.95, rotY: 2.0 },
    { type: 'palm_tree', x: 64, z: -38, sx: 1.0, sy: 1.0, sz: 1.0, rotY: 0.7 },
    { type: 'tent', x: -68, z: -42, sx: 1, sy: 1, sz: 1, rotY: Math.PI / 2 },
    { type: 'tent', x: 68, z: -42, sx: 1, sy: 1, sz: 1, rotY: -Math.PI / 2 },
    { type: 'radar', x: -20, z: -78, sx: 1, sy: 1, sz: 1, rotY: 0 },
  ];

  return {
    mapId: 'desert_outpost',
    halfExtent,
    wallHeight,
    ...vault,
    helipadCenter: { x: 0, z: 10 },
    floorSlabs: [
      { x: -48, z: -12, w: 24, d: 26, material: 'concrete' },
      { x: 48, z: 8, w: 26, d: 30, material: 'concrete' },
    ],
    roads,
    ladders,
    spiralStairs,
    zones: [
      { name: 'Comms Citadel', x: -48, z: -12 },
      { name: 'East Redoubt', x: 48, z: 8 },
      { name: 'Oasis Cistern', x: 0, z: 10 },
      { name: 'Fuel Refinery', x: -58, z: 54 },
      { name: 'Dune Maze', x: 44, z: 58 },
    ],
    structures,
    watchtowers,
    silos: [{ x: -68, z: 42, radius: 2.6, height: 6.4 }, { x: -68, z: 54, radius: 2.6, height: 6.4 }],
    trucks: [{ x: -28, z: 52, rotY: 0.35 }, { x: 14, z: -26, rotY: Math.PI / 2 }],
    jerseys: [[-10, 0, -30, 0.3], [10, 0, -30, -0.3], [-14, 0, 50, 0.25], [14, 0, 50, -0.25]],
    sandbags: [[-8, 0, 18, 0], [8, 0, 2, 0], [-22, 0, -4, Math.PI / 2], [22, 0, 14, Math.PI / 2], [0, 0, -36, 0]],
    landmarks,
    biomeFoliage: { grassDensity: 520, grassColorHex: 0x8b7e47, dryGrassColorHex: 0xa68d55, grassHeight: 0.36, bushCount: 40, bushColorHex: 0x676338, fernCount: 6, boulderStyle: 'sandstone' },
    safeSpawns,
    worldChests,
    destructibles,
  };
}

function buildDenseForestRaw(): Omit<MapLayoutSpec, 'colliders' | 'walkables'> {
  const halfExtent = 88;
  const wallHeight = 10;
  const vault = buildStandardBunkerVault(-54, 'Forest Shelter Vault');

  const rangerLodge = buildHollowWing({
    idPrefix: 'df_lodge',
    cx: -44,
    cz: -14,
    w: 22,
    d: 22,
    h: 4.4,
    wallMat: 'wood',
    doors: [
      { side: 'east', offset: 0, width: 4.0, hasDoor: true, doorId: 'door_df_lodge_e' },
      { side: 'south', offset: 0, width: 4.0, hasDoor: true, doorId: 'door_df_lodge_s' },
    ],
    windows: [
      { side: 'north', offset: 0, width: 4.5, hasGlass: true, glassId: 'glass_df_lodge_n' },
      { side: 'west', offset: 0, width: 4.5, hasGlass: true, glassId: 'glass_df_lodge_w' },
    ],
  });

  const sawmill = buildHollowWing({
    idPrefix: 'df_sawmill',
    cx: 44,
    cz: 10,
    w: 24,
    d: 28,
    h: 4.6,
    wallMat: 'wood',
    openEast: true,
    doors: [
      { side: 'west', offset: -4, width: 5.0 },
      { side: 'north', offset: 0, width: 4.5, hasDoor: true, doorId: 'door_df_sawmill_n' },
      { side: 'south', offset: 0, width: 4.5 },
    ],
  });

  const watchtowers: WatchtowerDef[] = [
    { id: 'df_stand_nw', deckX: -36, deckZ: -56, deckY: 4.5, deckSize: 6.0, rampAxis: 'z', rampMinX: -37.2, rampMaxX: -34.8, rampMinZ: -53.0, rampMaxZ: -41.5, rampYStart: 4.5, rampYEnd: 0 },
    { id: 'df_stand_ne', deckX: 36, deckZ: -56, deckY: 4.5, deckSize: 6.0, rampAxis: 'z', rampMinX: 34.8, rampMaxX: 37.2, rampMinZ: -53.0, rampMaxZ: -41.5, rampYStart: 4.5, rampYEnd: 0 },
    { id: 'df_stand_s', deckX: 0, deckZ: 48, deckY: 3.8, deckSize: 6.0, rampAxis: 'z', rampMinX: -1.2, rampMaxX: 1.2, rampMinZ: 51.0, rampMaxZ: 62.0, rampYStart: 3.8, rampYEnd: 0 },
  ];

  const structures: AuthoredStructurePart[] = [
    ...rangerLodge.parts,
    ...sawmill.parts,
    // Timber Bridge Deck Parapets in Clearing (Center-West to East crossing Z=12)
    { x: -12, y: 0.75, z: 8.5, w: 12, h: 1.5, d: 0.7, material: 'wood', collides: true },
    { x: 12, y: 0.75, z: 15.5, w: 12, h: 1.5, d: 0.7, material: 'wood', collides: true },
    // Woodland Ambush Timber Dugout Walls in SE
    { x: 38, y: 1.4, z: 52, w: 12, h: 2.8, d: 0.8, material: 'wood', collides: true },
    { x: 54, y: 1.4, z: 58, w: 0.8, h: 2.8, d: 12, material: 'wood', collides: true },
    { x: -46, y: 1.4, z: 46, w: 7.2, h: 2.8, d: 2.8, material: 'wood', collides: true, kind: 'shipping_container' },
    ...buildTowerGuardrails(watchtowers),
  ];

  const roads: RoadSegmentDef[] = [
    { x: 0, z: 0, w: 8.0, d: 168, surface: 'dirt' },
    { x: 0, z: 12, w: 162, d: 6.8, surface: 'dirt' },
  ];

  const ladders: LadderDef[] = [
    { id: 'lad_df_lodge', x: -44, z: -2.5, minY: 0, maxY: 4.9, facingYaw: 0 },
  ];

  const safeSpawns: Array<[number, number, number]> = [
    [-70, 0.1, -66], [70, 0.1, -66], [-70, 0.1, 66], [70, 0.1, 66],
    [-20, 0.1, -34], [20, 0.1, -34], [-22, 0.1, 34], [22, 0.1, 34],
    [-68, 0.1, 14], [68, 0.1, -18], [0, 0.1, 70], [0, 0.1, -22],
    [-50, 0.1, 24], [44, 0.1, 44], [-18, 0.1, 68], [18, 0.1, 68],
  ];

  const worldChests: ChestSpawnDef[] = [
    { id: 'chest_df_lodge1', containerType: 'weapon_case', zone: 'Ranger Lodge', x: -46, y: 0, z: -16, rotY: 0, respawnSeconds: 50 },
    { id: 'chest_df_lodge2', containerType: 'medical_crate', zone: 'Ranger Lodge', x: -41, y: 0, z: -10, rotY: Math.PI / 2, respawnSeconds: 45 },
    { id: 'chest_df_saw1', containerType: 'military_crate', zone: 'East Sawmill', x: 46, y: 0, z: 14, rotY: 0, respawnSeconds: 55 },
    { id: 'chest_df_saw2', containerType: 'ammo_box', zone: 'East Sawmill', x: 40, y: 0, z: 4, rotY: -Math.PI / 2, respawnSeconds: 40 },
    { id: 'chest_df_stand_nw', containerType: 'supply_box', zone: 'NW Tree Stand', x: -36, y: 4.5, z: -57.2, rotY: 0, respawnSeconds: 60 },
    { id: 'chest_df_stand_ne', containerType: 'supply_box', zone: 'NE Tree Stand', x: 36, y: 4.5, z: -57.2, rotY: 0, respawnSeconds: 60 },
    { id: 'chest_df_stand_s', containerType: 'weapon_case', zone: 'South Lookout', x: 0, y: 3.8, z: 46.8, rotY: Math.PI, respawnSeconds: 55 },
    { id: 'chest_df_clearing', containerType: 'medical_crate', zone: 'Timber Yard', x: -46, y: 0, z: 54, rotY: 0.5, respawnSeconds: 45 },
  ];

  const destructibles: DestructibleSpawnDef[] = [
    ...rangerLodge.destructibles,
    ...sawmill.destructibles,
    { id: 'barrel_df_1', type: 'barrel', x: 34, y: 0, z: 22 },
    { id: 'barrel_df_2', type: 'barrel', x: -38, y: 0, z: 42 },
    { id: 'barrel_df_3', type: 'barrel', x: -12, y: 0, z: -28 },
    { id: 'barrel_df_4', type: 'barrel', x: 14, y: 0, z: -28 },
    { id: 'barricade_df_1', type: 'barricade', x: 0, y: 0, z: 20 },
    { id: 'barricade_df_2', type: 'barricade', x: 0, y: 0, z: -8 },
    { id: 'barricade_df_3', type: 'barricade', x: -20, y: 0, z: 12, rotY: Math.PI / 2 },
  ];

  const pineList: Array<[number, number]> = [
    [-76, -72], [-60, -76], [-22, -76], [22, -76], [60, -76], [76, -72],
    [-78, -42], [-76, -12], [-76, 28], [-78, 56], [-72, 76],
    [78, -42], [76, -12], [76, 28], [78, 56], [72, 76],
    [-22, -6], [22, -6], [-22, 26], [22, 26], [-62, 34], [62, -26],
    [-34, 72], [34, 72], [-18, -66], [18, -66],
  ];
  const landmarks: LandmarkPropDef[] = [
    ...pineList.map(([x, z], i) => ({
      type: (i % 3 === 0 ? 'oak_tree' : 'tree') as LandmarkPropType,
      x,
      z,
      sx: 0.95 + (i % 3) * 0.1,
      sy: 0.95 + (i % 3) * 0.1,
      sz: 0.95 + (i % 3) * 0.1,
      rotY: i * 0.8,
    })),
    { type: 'rock', x: -66, z: -36, sx: 1.0, sy: 0.8, sz: 1.0, rotY: 0.4 },
    { type: 'rock', x: 66, z: -42, sx: 1.0, sy: 0.85, sz: 1.0, rotY: 1.9 },
    { type: 'boulder_sm', x: -16, z: -22, sx: 0.95, sy: 0.85, sz: 0.95, rotY: 0.2 },
    { type: 'boulder_sm', x: 16, z: -22, sx: 0.95, sy: 0.85, sz: 0.95, rotY: 1.1 },
    { type: 'tent', x: -64, z: -56, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'tent', x: 64, z: -56, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'pallet_stack', x: 26, z: 6, sx: 1, sy: 1, sz: 1, rotY: 0.3 },
    { type: 'pallet_stack', x: 26, z: 22, sx: 1, sy: 1, sz: 1, rotY: -0.3 },
  ];

  return {
    mapId: 'dense_forest',
    halfExtent,
    wallHeight,
    ...vault,
    helipadCenter: null,
    floorSlabs: [
      { x: -44, z: -14, w: 22, d: 22, material: 'wood' },
      { x: 44, z: 10, w: 24, d: 28, material: 'wood' },
    ],
    roads,
    ladders,
    zones: [
      { name: 'Ranger Lodge', x: -44, z: -14 },
      { name: 'East Sawmill', x: 44, z: 10 },
      { name: 'Timber Yard', x: -46, z: 50 },
      { name: 'Lookout Ridge', x: 0, z: 48 },
    ],
    structures,
    watchtowers,
    silos: [],
    trucks: [{ x: -34, z: 54, rotY: 0.2 }, { x: 60, z: -14, rotY: Math.PI }],
    jerseys: [[-10, 0, 26, 0.2], [10, 0, 26, -0.2]],
    sandbags: [[-12, 0, -2, 0], [12, 0, 24, 0], [0, 0, -34, 0], [-60, 0, 12, 0.3], [60, 0, 36, -0.3]],
    landmarks,
    biomeFoliage: { grassDensity: 1800, grassColorHex: 0x2f5a27, dryGrassColorHex: 0x4f6d2e, grassHeight: 0.54, bushCount: 115, bushColorHex: 0x244a1f, fernCount: 85, boulderStyle: 'mossy' },
    safeSpawns,
    worldChests,
    destructibles,
  };
}

function buildSnowBaseRaw(): Omit<MapLayoutSpec, 'colliders' | 'walkables'> {
  const halfExtent = 92;
  const wallHeight = 10;
  const vault = buildStandardBunkerVault(-56, 'Zero-Point Vault');

  const cryoLab = buildHollowWing({
    idPrefix: 'sb_lab',
    cx: -46,
    cz: -18,
    w: 28,
    d: 24,
    h: 4.8,
    wallMat: 'concrete',
    roofOpening: { minX: -58.4, maxX: -52.6, minZ: -13.4, maxZ: -7.6 },
    doors: [
      { side: 'east', offset: 0, width: 4.2, hasDoor: true, doorId: 'door_sb_lab_e' },
      { side: 'south', offset: 0, width: 4.2, hasDoor: true, doorId: 'door_sb_lab_s' },
    ],
    windows: [
      { side: 'east', offset: -7, width: 4.5, hasGlass: true, glassId: 'glass_sb_lab_e1' },
      { side: 'east', offset: 7, width: 4.5, hasGlass: true, glassId: 'glass_sb_lab_e2' },
    ],
  });

  const hangar = buildHollowWing({
    idPrefix: 'sb_hangar',
    cx: 48,
    cz: -16,
    w: 32,
    d: 28,
    h: 5.5,
    wallMat: 'metal',
    doors: [
      { side: 'west', offset: 0, width: 7.5 },
      { side: 'south', offset: 0, width: 6.0, hasDoor: true, doorId: 'door_sb_hangar_s' },
      { side: 'east', offset: 0, width: 4.5 },
    ],
  });

  const watchtowers: WatchtowerDef[] = [
    { id: 'sb_radar_nw', deckX: -50, deckZ: -64, deckY: 4.4, deckSize: 6.0, rampAxis: 'z', rampMinX: -51.2, rampMaxX: -48.8, rampMinZ: -61.0, rampMaxZ: -49.0, rampYStart: 4.4, rampYEnd: 0 },
    { id: 'sb_radar_ne', deckX: 50, deckZ: -64, deckY: 4.4, deckSize: 6.0, rampAxis: 'z', rampMinX: 48.8, rampMaxX: 51.2, rampMinZ: -61.0, rampMaxZ: -49.0, rampYStart: 4.4, rampYEnd: 0 },
    { id: 'sb_runway_s', deckX: 0, deckZ: 68, deckY: 4.2, deckSize: 6.0, rampAxis: 'x', rampMinX: 3.0, rampMaxX: 15.0, rampMinZ: 66.8, rampMaxZ: 69.2, rampYStart: 4.2, rampYEnd: 0 },
  ];

  const structures: AuthoredStructurePart[] = [
    ...cryoLab.parts,
    ...hangar.parts,
    { x: 48, y: 1.5, z: -16, w: 6, h: 3.0, d: 1.4, material: 'grate', collides: true },
    // Runway Snow Berms & Shipping Containers
    { x: -46, y: 1.4, z: 54, w: 7.2, h: 2.8, d: 2.8, material: 'metal', collides: true, kind: 'shipping_container' },
    { x: -30, y: 1.4, z: 56, w: 7.2, h: 2.8, d: 2.8, material: 'concrete', collides: true, kind: 'shipping_container' },
    { x: 42, y: 1.2, z: 52, w: 18, h: 2.4, d: 1.2, material: 'concrete', collides: true },
    ...buildTowerGuardrails(watchtowers),
  ];

  const roads: RoadSegmentDef[] = [
    { x: 0, z: 0, w: 9.5, d: 174, surface: 'asphalt' },
    { x: 0, z: 20, w: 168, d: 12.0, surface: 'asphalt' },
  ];

  const ladders: LadderDef[] = [];

  const spiralStairs: SpiralStaircaseDef[] = [
    {
      id: 'spiral_sb_lab',
      cx: -55.5,
      cz: -10.5,
      innerR: 0.65,
      outerR: 2.9,
      yBottom: 0,
      yTop: 5.3,
      stepCount: 22,
      material: 'metal',
      landingQuadrant: 'ne',
    },
  ];

  const safeSpawns: Array<[number, number, number]> = [
    [-74, 0.1, -68], [74, 0.1, -68], [-74, 0.1, 68], [74, 0.1, 68],
    [-22, 0.1, -36], [22, 0.1, -36], [-22, 0.1, 44], [22, 0.1, 44],
    [-70, 0.1, 18], [70, 0.1, 18], [-38, 0.1, 68], [38, 0.1, 68],
    [-58, 0.1, 36], [58, 0.1, 36], [0, 0.1, -24], [0, 0.1, 42],
  ];

  const worldChests: ChestSpawnDef[] = [
    { id: 'chest_sb_lab1', containerType: 'medical_crate', zone: 'Cryo Lab', x: -50, y: 0, z: -22, rotY: 0, respawnSeconds: 45 },
    { id: 'chest_sb_lab2', containerType: 'weapon_case', zone: 'Cryo Lab', x: -40, y: 0, z: -12, rotY: Math.PI / 2, respawnSeconds: 50 },
    { id: 'chest_sb_hangar1', containerType: 'military_crate', zone: 'Cryo Hangar', x: 54, y: 0, z: -22, rotY: 0, respawnSeconds: 55 },
    { id: 'chest_sb_hangar2', containerType: 'supply_box', zone: 'Cryo Hangar', x: 40, y: 0, z: -8, rotY: -Math.PI / 2, respawnSeconds: 55 },
    { id: 'chest_sb_runway', containerType: 'ammo_box', zone: 'Ice Runway', x: 0, y: 0, z: 20, rotY: 0, respawnSeconds: 40 },
    { id: 'chest_sb_sw', containerType: 'supply_box', zone: 'Arctic Yard', x: -42, y: 0, z: 46, rotY: 0.3, respawnSeconds: 55 },
    { id: 'chest_sb_se', containerType: 'weapon_case', zone: 'Thermal Range', x: 46, y: 0, z: 46, rotY: Math.PI, respawnSeconds: 50 },
    { id: 'chest_sb_tw', containerType: 'military_crate', zone: 'NW Radar', x: -50, y: 4.4, z: -65.2, rotY: 0, respawnSeconds: 60 },
    { id: 'chest_sb_te', containerType: 'military_crate', zone: 'NE Radar', x: 50, y: 4.4, z: -65.2, rotY: 0, respawnSeconds: 60 },
  ];

  const destructibles: DestructibleSpawnDef[] = [
    ...cryoLab.destructibles,
    ...hangar.destructibles,
    { id: 'barrel_sb_1', type: 'barrel', x: -24, y: 0, z: 20 },
    { id: 'barrel_sb_2', type: 'barrel', x: 24, y: 0, z: 20 },
    { id: 'barrel_sb_3', type: 'barrel', x: 44, y: 0, z: -4 },
    { id: 'barrel_sb_4', type: 'barrel', x: -52, y: 0, z: 44 },
    { id: 'barricade_sb_1', type: 'barricade', x: 0, y: 0, z: 8 },
    { id: 'barricade_sb_2', type: 'barricade', x: 0, y: 0, z: 32 },
  ];

  const landmarks: LandmarkPropDef[] = [
    { type: 'rock', x: -78, z: -68, sx: 1.15, sy: 0.9, sz: 1.15, rotY: 0.5 },
    { type: 'rock', x: 78, z: -68, sx: 1.15, sy: 0.9, sz: 1.15, rotY: 1.6 },
    { type: 'rock', x: -76, z: 42, sx: 1.2, sy: 0.85, sz: 1.2, rotY: 0.2 },
    { type: 'rock', x: 76, z: 42, sx: 1.2, sy: 0.85, sz: 1.2, rotY: 2.1 },
    { type: 'tree', x: -78, z: -36, sx: 0.9, sy: 0.9, sz: 0.9, rotY: 0.3 },
    { type: 'tree', x: 78, z: -36, sx: 0.9, sy: 0.9, sz: 0.9, rotY: 1.1 },
    { type: 'tree', x: -64, z: 74, sx: 0.95, sy: 0.95, sz: 0.95, rotY: 2.0 },
    { type: 'tree', x: 64, z: 74, sx: 0.95, sy: 0.95, sz: 0.95, rotY: 0.8 },
    { type: 'radar', x: 20, z: -76, sx: 1, sy: 1, sz: 1, rotY: 0.5 },
    { type: 'generator', x: -20, z: -42, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'tent', x: -68, z: -48, sx: 1, sy: 1, sz: 1, rotY: Math.PI / 2 },
  ];

  return {
    mapId: 'snow_base',
    halfExtent,
    wallHeight,
    ...vault,
    helipadCenter: { x: 0, z: 20 },
    floorSlabs: [
      { x: -46, z: -18, w: 28, d: 24, material: 'concrete' },
      { x: 48, z: -16, w: 32, d: 28, material: 'grate' },
    ],
    roads,
    ladders,
    spiralStairs,
    zones: [
      { name: 'Cryo Lab', x: -46, z: -18 },
      { name: 'Cryo Hangar', x: 48, z: -16 },
      { name: 'Ice Runway', x: 0, z: 20 },
      { name: 'Arctic Yard', x: -42, z: 54 },
      { name: 'Thermal Range', x: 48, z: 52 },
    ],
    structures,
    watchtowers,
    silos: [{ x: 70, z: 2, radius: 2.6, height: 6.8 }, { x: 70, z: -8, radius: 2.6, height: 6.8 }],
    trucks: [{ x: -62, z: 36, rotY: 0.1 }, { x: 24, z: 38, rotY: Math.PI }],
    jerseys: [[-10, 0, -28, 0.25], [10, 0, -28, -0.25], [-16, 0, 12, 0.1], [16, 0, 12, -0.1]],
    sandbags: [[-8, 0, 40, 0], [8, 0, 40, 0], [0, 0, -34, 0]],
    landmarks,
    biomeFoliage: { grassDensity: 400, grassColorHex: 0x7c8c84, dryGrassColorHex: 0x9aa6a0, grassHeight: 0.32, bushCount: 30, bushColorHex: 0x5c6d6b, fernCount: 0, boulderStyle: 'arctic' },
    hasTargetRange: true,
    safeSpawns,
    worldChests,
    destructibles,
  };
}

function buildArmyTrenchRaw(): Omit<MapLayoutSpec, 'colliders' | 'walkables'> {
  const halfExtent = 86;
  const wallHeight = 9;
  const vault = buildStandardBunkerVault(-54, 'Command Casemate');

  // West & East Artillery Casemates
  const westDugout = buildHollowWing({
    idPrefix: 'at_w',
    cx: -50,
    cz: -8,
    w: 22,
    d: 22,
    h: 3.8,
    wallMat: 'wood',
    roofOpening: { minX: -46.4, maxX: -40.6, minZ: -17.4, maxZ: -11.6 },
    doors: [
      { side: 'east', offset: 0, width: 4.0, hasDoor: true, doorId: 'door_at_west' },
      { side: 'south', offset: 0, width: 4.0 },
    ],
  });

  const eastDugout = buildHollowWing({
    idPrefix: 'at_e',
    cx: 50,
    cz: -8,
    w: 22,
    d: 22,
    h: 3.8,
    wallMat: 'wood',
    doors: [
      { side: 'west', offset: 0, width: 4.0, hasDoor: true, doorId: 'door_at_east' },
      { side: 'south', offset: 0, width: 4.0 },
    ],
  });

  const watchtowers: WatchtowerDef[] = [
    { id: 'at_watch_nw', deckX: -40, deckZ: -56, deckY: 3.6, deckSize: 6.0, rampAxis: 'z', rampMinX: -41.2, rampMaxX: -38.8, rampMinZ: -53.0, rampMaxZ: -43.0, rampYStart: 3.6, rampYEnd: 0 },
    { id: 'at_watch_ne', deckX: 40, deckZ: -56, deckY: 3.6, deckSize: 6.0, rampAxis: 'z', rampMinX: 38.8, rampMaxX: 41.2, rampMinZ: -53.0, rampMaxZ: -43.0, rampYStart: 3.6, rampYEnd: 0 },
  ];

  // Zig-zag sandbag & timber trench walls across West, Center, East
  const trenchWalls: AuthoredStructurePart[] = [
    // North Trench Line (Z = -26)
    { x: -24, y: 1.0, z: -26, w: 14, h: 2.0, d: 1.1, material: 'sandbag', collides: true },
    { x: 24, y: 1.0, z: -26, w: 14, h: 2.0, d: 1.1, material: 'sandbag', collides: true },
    { x: -16, y: 1.0, z: -18, w: 1.1, h: 2.0, d: 12, material: 'wood', collides: true },
    { x: 16, y: 1.0, z: -18, w: 1.1, h: 2.0, d: 12, material: 'wood', collides: true },
    // Mid No-Man's-Land Salient (Z = 6..18)
    { x: -14, y: 1.0, z: 6, w: 12, h: 2.0, d: 1.1, material: 'sandbag', collides: true },
    { x: 14, y: 1.0, z: 6, w: 12, h: 2.0, d: 1.1, material: 'sandbag', collides: true },
    { x: 0, y: 1.0, z: 18, w: 14, h: 2.0, d: 1.1, material: 'wood', collides: true },
    { x: -26, y: 1.0, z: 18, w: 12, h: 2.0, d: 1.1, material: 'sandbag', collides: true },
    { x: 26, y: 1.0, z: 18, w: 12, h: 2.0, d: 1.1, material: 'sandbag', collides: true },
    // South Support Trench Line (Z = 38..52)
    { x: -34, y: 1.0, z: 38, w: 16, h: 2.0, d: 1.1, material: 'wood', collides: true },
    { x: 34, y: 1.0, z: 38, w: 16, h: 2.0, d: 1.1, material: 'wood', collides: true },
    { x: -12, y: 1.0, z: 48, w: 12, h: 2.0, d: 1.1, material: 'sandbag', collides: true },
    { x: 12, y: 1.0, z: 48, w: 12, h: 2.0, d: 1.1, material: 'sandbag', collides: true },
    { x: -48, y: 1.0, z: 54, w: 14, h: 2.0, d: 1.1, material: 'sandbag', collides: true },
    { x: 48, y: 1.0, z: 54, w: 14, h: 2.0, d: 1.1, material: 'sandbag', collides: true },
  ];

  const structures: AuthoredStructurePart[] = [
    ...westDugout.parts,
    ...eastDugout.parts,
    ...trenchWalls,
    ...buildTowerGuardrails(watchtowers),
  ];

  const roads: RoadSegmentDef[] = [
    { x: 0, z: 0, w: 7.5, d: 164, surface: 'dirt' },
    { x: 0, z: 26, w: 152, d: 6.5, surface: 'dirt' },
  ];

  const ladders: LadderDef[] = [];

  const spiralStairs: SpiralStaircaseDef[] = [
    {
      id: 'spiral_at_w',
      cx: -43.5,
      cz: -14.5,
      innerR: 0.65,
      outerR: 2.9,
      yBottom: 0,
      yTop: 4.3,
      stepCount: 20,
      material: 'wood',
      landingQuadrant: 'sw',
    },
  ];

  const safeSpawns: Array<[number, number, number]> = [
    [-70, 0.1, -64], [70, 0.1, -64], [-70, 0.1, 64], [70, 0.1, 64],
    [-28, 0.1, -36], [28, 0.1, -36], [-28, 0.1, 30], [28, 0.1, 30],
    [0, 0.1, 68], [0, 0.1, -24], [-68, 0.1, 14], [68, 0.1, 14],
    [-20, 0.1, 58], [20, 0.1, 58], [-52, 0.1, 44], [52, 0.1, 44],
  ];

  const worldChests: ChestSpawnDef[] = [
    { id: 'chest_at_w1', containerType: 'weapon_case', zone: 'West Dugout', x: -52, y: 0, z: -10, rotY: 0, respawnSeconds: 50 },
    { id: 'chest_at_e1', containerType: 'military_crate', zone: 'East Dugout', x: 52, y: 0, z: -10, rotY: Math.PI, respawnSeconds: 55 },
    { id: 'chest_at_center', containerType: 'supply_box', zone: 'No-Mans Salient', x: 0, y: 0, z: 12, rotY: 0, respawnSeconds: 55 },
    { id: 'chest_at_sw', containerType: 'ammo_box', zone: 'South-West Trench', x: -46, y: 0, z: 46, rotY: 0.4, respawnSeconds: 40 },
    { id: 'chest_at_se', containerType: 'medical_crate', zone: 'South-East Trench', x: 46, y: 0, z: 46, rotY: -0.4, respawnSeconds: 45 },
    { id: 'chest_at_nw', containerType: 'military_crate', zone: 'NW Watchpost', x: -40, y: 3.6, z: -57.2, rotY: 0, respawnSeconds: 60 },
    { id: 'chest_at_ne', containerType: 'military_crate', zone: 'NE Watchpost', x: 40, y: 3.6, z: -57.2, rotY: 0, respawnSeconds: 60 },
  ];

  const destructibles: DestructibleSpawnDef[] = [
    ...westDugout.destructibles,
    ...eastDugout.destructibles,
    { id: 'barrel_at_1', type: 'barrel', x: -8, y: 0, z: 12 },
    { id: 'barrel_at_2', type: 'barrel', x: 8, y: 0, z: 12 },
    { id: 'barrel_at_3', type: 'barrel', x: -34, y: 0, z: -14 },
    { id: 'barrel_at_4', type: 'barrel', x: 34, y: 0, z: -14 },
    { id: 'barricade_at_1', type: 'barricade', x: 0, y: 0, z: -4 },
    { id: 'barricade_at_2', type: 'barricade', x: 0, y: 0, z: 32 },
    { id: 'barricade_at_3', type: 'barricade', x: -24, y: 0, z: 26 },
    { id: 'barricade_at_4', type: 'barricade', x: 24, y: 0, z: 26 },
  ];

  const landmarks: LandmarkPropDef[] = [
    { type: 'hedgehog', x: -16, z: -2, sx: 1, sy: 1, sz: 1, rotY: 0.3 },
    { type: 'hedgehog', x: 16, z: -2, sx: 1, sy: 1, sz: 1, rotY: -0.3 },
    { type: 'hedgehog', x: -36, z: 26, sx: 1, sy: 1, sz: 1, rotY: 0.7 },
    { type: 'hedgehog', x: 36, z: 26, sx: 1, sy: 1, sz: 1, rotY: 1.1 },
    { type: 'rubble', x: -12, z: 24, sx: 1.3, sy: 0.9, sz: 1.3, rotY: 0.4 },
    { type: 'rubble', x: 12, z: -10, sx: 1.2, sy: 0.8, sz: 1.2, rotY: 1.5 },
    { type: 'tent', x: -64, z: -42, sx: 1, sy: 1, sz: 1, rotY: Math.PI / 2 },
    { type: 'tent', x: 64, z: -42, sx: 1, sy: 1, sz: 1, rotY: -Math.PI / 2 },
    { type: 'pallet_stack', x: -60, z: 20, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'pallet_stack', x: 60, z: 20, sx: 1, sy: 1, sz: 1, rotY: 0.5 },
    { type: 'boulder_sm', x: -72, z: -24, sx: 1.0, sy: 0.8, sz: 1.0, rotY: 0.3 },
    { type: 'boulder_sm', x: 72, z: -24, sx: 1.0, sy: 0.8, sz: 1.0, rotY: 1.2 },
  ];

  return {
    mapId: 'army_trench',
    halfExtent,
    wallHeight,
    ...vault,
    helipadCenter: null,
    floorSlabs: [
      { x: -50, z: -8, w: 22, d: 22, material: 'wood' },
      { x: 50, z: -8, w: 22, d: 22, material: 'wood' },
    ],
    roads,
    ladders,
    spiralStairs,
    zones: [
      { name: 'West Dugout', x: -50, z: -8 },
      { name: 'East Dugout', x: 50, z: -8 },
      { name: 'No-Mans Salient', x: 0, z: 12 },
      { name: 'South Trench', x: 0, z: 48 },
    ],
    structures,
    watchtowers,
    silos: [],
    trucks: [{ x: -56, z: 66, rotY: Math.PI / 2 }, { x: 56, z: 66, rotY: -Math.PI / 2 }],
    jerseys: [[-10, 0, -36, 0.2], [10, 0, -36, -0.2]],
    sandbags: [[-10, 0, -30, 0], [10, 0, -30, 0], [0, 0, 60, 0], [-62, 0, 32, 0.3], [62, 0, 32, -0.3]],
    landmarks,
    biomeFoliage: { grassDensity: 950, grassColorHex: 0x4d562c, dryGrassColorHex: 0x736339, grassHeight: 0.44, bushCount: 55, bushColorHex: 0x3b4425, fernCount: 20, boulderStyle: 'crater' },
    safeSpawns,
    worldChests,
    destructibles,
  };
}

function buildWarehouseRaw(): Omit<MapLayoutSpec, 'colliders' | 'walkables'> {
  const halfExtent = 82;
  const wallHeight = 10;
  const vault = buildStandardBunkerVault(-52, 'Security Cage Vault');

  const dispatchOffice = buildHollowWing({
    idPrefix: 'wh_office',
    cx: -48,
    cz: -14,
    w: 24,
    d: 24,
    h: 4.5,
    wallMat: 'metal',
    doors: [
      { side: 'east', offset: 0, width: 4.2, hasDoor: true, doorId: 'door_wh_office_e' },
      { side: 'south', offset: 0, width: 4.2, hasDoor: true, doorId: 'door_wh_office_s' },
    ],
    windows: [
      { side: 'east', offset: -6.5, width: 4.5, hasGlass: true, glassId: 'glass_wh_office1' },
      { side: 'south', offset: -6.5, width: 4.5, hasGlass: true, glassId: 'glass_wh_office2' },
    ],
  });

  const watchtowers: WatchtowerDef[] = [
    { id: 'wh_catwalk_c', deckX: 0, deckZ: 10, deckY: 3.8, deckSize: 6.0, rampAxis: 'z', rampMinX: -1.2, rampMaxX: 1.2, rampMinZ: 13.0, rampMaxZ: 23.0, rampYStart: 3.8, rampYEnd: 0 },
    { id: 'wh_catwalk_ne', deckX: 48, deckZ: -44, deckY: 3.8, deckSize: 6.0, rampAxis: 'z', rampMinX: 46.8, rampMaxX: 49.2, rampMinZ: -41.0, rampMaxZ: -31.0, rampYStart: 3.8, rampYEnd: 0 },
  ];

  // Industrial Cargo Aisles & Multi-Lane Shipping Container Stack Maze
  const structures: AuthoredStructurePart[] = [
    ...dispatchOffice.parts,
    // East Bay Racking & Partition Aisles
    { x: 34, y: 1.8, z: -20, w: 12, h: 3.6, d: 1.4, material: 'grate', collides: true },
    { x: 34, y: 1.8, z: -4, w: 12, h: 3.6, d: 1.4, material: 'grate', collides: true },
    { x: 54, y: 1.8, z: -12, w: 1.4, h: 3.6, d: 22, material: 'metal', collides: true },
    // Southern Multi-Lane Shipping Container Maze
    { x: -46, y: 1.4, z: 32, w: 7.2, h: 2.8, d: 2.8, material: 'brick', collides: true, kind: 'shipping_container' },
    { x: -24, y: 1.4, z: 42, w: 7.2, h: 2.8, d: 2.8, material: 'metal', collides: true, kind: 'shipping_container' },
    { x: 24, y: 1.4, z: 32, w: 7.2, h: 2.8, d: 2.8, material: 'metal', collides: true, kind: 'shipping_container' },
    { x: 46, y: 1.4, z: 42, w: 7.2, h: 2.8, d: 2.8, material: 'brick', collides: true, kind: 'shipping_container' },
    { x: 0, y: 1.4, z: 54, w: 7.2, h: 2.8, d: 2.8, material: 'metal', collides: true, kind: 'shipping_container' },
    { x: -44, y: 1.4, z: 58, w: 2.8, h: 2.8, d: 7.2, material: 'metal', collides: true, kind: 'shipping_container' },
    { x: 44, y: 1.4, z: 58, w: 2.8, h: 2.8, d: 7.2, material: 'brick', collides: true, kind: 'shipping_container' },
    ...buildTowerGuardrails(watchtowers),
  ];

  const roads: RoadSegmentDef[] = [
    { x: 0, z: 0, w: 11.0, d: 154, surface: 'concrete' },
    { x: 0, z: 10, w: 148, d: 8.5, surface: 'concrete' },
    { x: -26, z: 0, w: 6.5, d: 140, surface: 'grate' },
    { x: 26, z: 0, w: 6.5, d: 140, surface: 'grate' },
  ];

  const ladders: LadderDef[] = [
    { id: 'lad_wh_office', x: -48, z: -1.5, minY: 0, maxY: 5.0, facingYaw: 0 },
    { id: 'lad_wh_cat', x: 0, z: 6.5, minY: 0, maxY: 3.8, facingYaw: Math.PI },
  ];

  const safeSpawns: Array<[number, number, number]> = [
    [-66, 0.1, -60], [66, 0.1, -60], [-66, 0.1, 62], [66, 0.1, 62],
    [-20, 0.1, -34], [20, 0.1, -34], [-18, 0.1, 24], [18, 0.1, 24],
    [-64, 0.1, 10], [64, 0.1, 10], [0, 0.1, 68], [0, 0.1, -24],
    [-34, 0.1, 48], [34, 0.1, 48], [-12, 0.1, -56], [12, 0.1, -56],
  ];

  const worldChests: ChestSpawnDef[] = [
    { id: 'chest_wh_off1', containerType: 'weapon_case', zone: 'Dispatch Office', x: -52, y: 0, z: -18, rotY: 0, respawnSeconds: 50 },
    { id: 'chest_wh_off2', containerType: 'medical_crate', zone: 'Dispatch Office', x: -42, y: 0, z: -8, rotY: Math.PI / 2, respawnSeconds: 45 },
    { id: 'chest_wh_rack1', containerType: 'military_crate', zone: 'East Cargo Bay', x: 42, y: 0, z: -12, rotY: 0, respawnSeconds: 55 },
    { id: 'chest_wh_rack2', containerType: 'ammo_box', zone: 'East Cargo Bay', x: 42, y: 0, z: 4, rotY: Math.PI, respawnSeconds: 40 },
    { id: 'chest_wh_cat', containerType: 'supply_box', zone: 'Central Catwalk', x: 0, y: 3.8, z: 8.8, rotY: 0, respawnSeconds: 55 },
    { id: 'chest_wh_ne', containerType: 'weapon_case', zone: 'NE Catwalk', x: 48, y: 3.8, z: -45.2, rotY: 0, respawnSeconds: 60 },
    { id: 'chest_wh_term1', containerType: 'ammo_box', zone: 'Container Maze', x: -34, y: 0, z: 42, rotY: 0.4, respawnSeconds: 40 },
    { id: 'chest_wh_term2', containerType: 'medical_crate', zone: 'Container Maze', x: 34, y: 0, z: 42, rotY: -0.4, respawnSeconds: 45 },
  ];

  const destructibles: DestructibleSpawnDef[] = [
    ...dispatchOffice.destructibles,
    { id: 'barrel_wh_1', type: 'barrel', x: -12, y: 0, z: 26 },
    { id: 'barrel_wh_2', type: 'barrel', x: 12, y: 0, z: 26 },
    { id: 'barrel_wh_3', type: 'barrel', x: 26, y: 0, z: -12 },
    { id: 'barrel_wh_4', type: 'barrel', x: -32, y: 0, z: 16 },
    { id: 'barricade_wh_1', type: 'barricade', x: 0, y: 0, z: 38 },
    { id: 'barricade_wh_2', type: 'barricade', x: 0, y: 0, z: -20 },
  ];

  const landmarks: LandmarkPropDef[] = [
    { type: 'crate', x: -16, z: -14, sx: 1, sy: 1, sz: 1, rotY: 0.2 },
    { type: 'crate', x: 16, z: -14, sx: 1, sy: 1, sz: 1, rotY: -0.2 },
    { type: 'crate', x: -16, z: 4, sx: 1, sy: 1, sz: 1, rotY: 0.5 },
    { type: 'crate', x: 16, z: 4, sx: 1, sy: 1, sz: 1, rotY: -0.4 },
    { type: 'pallet_stack', x: -62, z: -36, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'pallet_stack', x: 64, z: -26, sx: 1, sy: 1, sz: 1, rotY: 0.4 },
    { type: 'pallet_stack', x: -62, z: 24, sx: 1, sy: 1, sz: 1, rotY: 0.2 },
    { type: 'pallet_stack', x: 62, z: 24, sx: 1, sy: 1, sz: 1, rotY: -0.2 },
    { type: 'cable_drum', x: -14, z: 42, sx: 1, sy: 1, sz: 1, rotY: 0.7 },
    { type: 'cable_drum', x: 14, z: 42, sx: 1, sy: 1, sz: 1, rotY: 1.4 },
    { type: 'generator', x: -24, z: -48, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'tire_stack', x: 24, z: -48, sx: 1, sy: 1, sz: 1, rotY: 0.5 },
  ];

  return {
    mapId: 'warehouse',
    halfExtent,
    wallHeight,
    ...vault,
    helipadCenter: null,
    floorSlabs: [
      { x: 0, z: 0, w: 148, d: 144, material: 'concrete' },
    ],
    roads,
    ladders,
    zones: [
      { name: 'Dispatch Office', x: -48, z: -14 },
      { name: 'Cargo Racking', x: 40, z: -12 },
      { name: 'Central Catwalk', x: 0, z: 10 },
      { name: 'Container Maze', x: 0, z: 44 },
    ],
    structures,
    watchtowers,
    silos: [],
    trucks: [{ x: -64, z: 44, rotY: 0 }, { x: 64, z: 44, rotY: Math.PI }],
    jerseys: [[-9, 0, -28, 0], [9, 0, -28, 0]],
    sandbags: [[-10, 0, 24, 0.3], [10, 0, 24, -0.3]],
    landmarks,
    biomeFoliage: { grassDensity: 280, grassColorHex: 0x556139, dryGrassColorHex: 0x7a7248, grassHeight: 0.32, bushCount: 20, bushColorHex: 0x434f2e, fernCount: 6, boulderStyle: 'urban' },
    safeSpawns,
    worldChests,
    destructibles,
  };
}

function buildDestroyedCityRaw(): Omit<MapLayoutSpec, 'colliders' | 'walkables'> {
  const halfExtent = 88;
  const wallHeight = 11;
  const vault = buildStandardBunkerVault(-54, 'Metro Shelter Vault');

  const ruinsWest = buildHollowWing({
    idPrefix: 'dc_w',
    cx: -44,
    cz: -18,
    w: 26,
    d: 26,
    h: 4.5,
    wallMat: 'brick',
    roof: false,
    doors: [
      { side: 'east', offset: -2, width: 5.5, hasDoor: true, doorId: 'door_dc_west' },
      { side: 'south', offset: 0, width: 6.0 },
    ],
    windows: [
      { side: 'east', offset: 6, width: 5.0, hasGlass: true, glassId: 'glass_dc_w1' },
      { side: 'north', offset: 0, width: 5.0 },
    ],
  });

  const ruinsEast = buildHollowWing({
    idPrefix: 'dc_e',
    cx: 44,
    cz: -14,
    w: 28,
    d: 26,
    h: 4.8,
    wallMat: 'concrete',
    roof: false,
    doors: [
      { side: 'west', offset: 0, width: 6.0, hasDoor: true, doorId: 'door_dc_east' },
      { side: 'south', offset: -2, width: 5.5 },
    ],
    windows: [
      { side: 'west', offset: -7, width: 4.0, hasGlass: true, glassId: 'glass_dc_e1' },
    ],
  });

  const watchtowers: WatchtowerDef[] = [
    { id: 'dc_roost_se', deckX: 46, deckZ: 46, deckY: 4.2, deckSize: 6.0, rampAxis: 'z', rampMinX: 44.8, rampMaxX: 47.2, rampMinZ: 32.0, rampMaxZ: 43.0, rampYStart: 0, rampYEnd: 4.2 },
    { id: 'dc_roost_nw', deckX: -46, deckZ: -56, deckY: 4.2, deckSize: 6.0, rampAxis: 'z', rampMinX: -47.2, rampMaxX: -44.8, rampMinZ: -53.0, rampMaxZ: -42.0, rampYStart: 4.2, rampYEnd: 0 },
  ];

  const structures: AuthoredStructurePart[] = [
    ...ruinsWest.parts,
    ...ruinsEast.parts,
    // Breached Boulevard Chokepoints & Collapsed Overhangs
    { x: -16, y: 1.5, z: 16, w: 10, h: 3.0, d: 1.2, material: 'brick', collides: true },
    { x: 16, y: 1.5, z: -2, w: 10, h: 3.0, d: 1.2, material: 'concrete', collides: true },
    { x: -42, y: 1.5, z: 42, w: 14, h: 3.0, d: 1.2, material: 'brick', collides: true },
    { x: -30, y: 1.5, z: 54, w: 1.2, h: 3.0, d: 14, material: 'concrete', collides: true },
    { x: 24, y: 1.4, z: 36, w: 7.2, h: 2.8, d: 2.8, material: 'metal', collides: true, kind: 'shipping_container' },
    ...buildTowerGuardrails(watchtowers),
  ];

  const roads: RoadSegmentDef[] = [
    { x: 0, z: 0, w: 11.0, d: 168, surface: 'asphalt' },
    { x: 0, z: 8, w: 164, d: 9.0, surface: 'asphalt' },
  ];

  const ladders: LadderDef[] = [
    { id: 'lad_dc_se', x: 46, z: 49.5, minY: 0, maxY: 4.2, facingYaw: 0 },
  ];

  const safeSpawns: Array<[number, number, number]> = [
    [-70, 0.1, -66], [70, 0.1, -66], [-70, 0.1, 66], [70, 0.1, 66],
    [-20, 0.1, -36], [20, 0.1, -36], [-20, 0.1, 36], [20, 0.1, 36],
    [-68, 0.1, 14], [68, 0.1, 14], [0, 0.1, 70], [0, 0.1, -24],
    [-54, 0.1, 24], [32, 0.1, 58], [-32, 0.1, 64], [58, 0.1, -46],
  ];

  const worldChests: ChestSpawnDef[] = [
    { id: 'chest_dc_w1', containerType: 'weapon_case', zone: 'Shattered Flats', x: -46, y: 0, z: -18, rotY: 0, respawnSeconds: 50 },
    { id: 'chest_dc_e1', containerType: 'military_crate', zone: 'Municipal Ruins', x: 46, y: 0, z: -14, rotY: Math.PI, respawnSeconds: 55 },
    { id: 'chest_dc_mid', containerType: 'medical_crate', zone: 'Crater Boulevard', x: -4, y: 0, z: 18, rotY: Math.PI / 2, respawnSeconds: 45 },
    { id: 'chest_dc_sw', containerType: 'ammo_box', zone: 'Wrecked Convoy', x: -50, y: 0, z: 54, rotY: 0.5, respawnSeconds: 40 },
    { id: 'chest_dc_se', containerType: 'weapon_case', zone: 'Sniper Roost', x: 46, y: 4.2, z: 47.2, rotY: Math.PI, respawnSeconds: 55 },
    { id: 'chest_dc_nw', containerType: 'supply_box', zone: 'NW Lookouts', x: -46, y: 4.2, z: -57.2, rotY: 0, respawnSeconds: 60 },
  ];

  const destructibles: DestructibleSpawnDef[] = [
    ...ruinsWest.destructibles,
    ...ruinsEast.destructibles,
    { id: 'barrel_dc_1', type: 'barrel', x: -12, y: 0, z: 6 },
    { id: 'barrel_dc_2', type: 'barrel', x: 12, y: 0, z: 6 },
    { id: 'barrel_dc_3', type: 'barrel', x: -36, y: 0, z: 48 },
    { id: 'barrel_dc_4', type: 'barrel', x: 34, y: 0, z: 22 },
    { id: 'barricade_dc_1', type: 'barricade', x: 0, y: 0, z: -16 },
    { id: 'barricade_dc_2', type: 'barricade', x: 0, y: 0, z: 28 },
  ];

  const landmarks: LandmarkPropDef[] = [
    { type: 'rubble', x: -6, z: -6, sx: 1.5, sy: 0.9, sz: 1.4, rotY: 0.4 },
    { type: 'rubble', x: 8, z: 24, sx: 1.6, sy: 1.0, sz: 1.5, rotY: 1.8 },
    { type: 'rubble', x: -58, z: 6, sx: 1.5, sy: 0.9, sz: 1.4, rotY: 2.3 },
    { type: 'rubble', x: 58, z: 18, sx: 1.4, sy: 0.85, sz: 1.3, rotY: 0.6 },
    { type: 'rubble', x: 24, z: -48, sx: 1.3, sy: 0.9, sz: 1.3, rotY: 1.1 },
    { type: 'rubble', x: -24, z: -48, sx: 1.3, sy: 0.9, sz: 1.3, rotY: 2.0 },
    { type: 'hedgehog', x: -10, z: -32, sx: 1, sy: 1, sz: 1, rotY: 0.2 },
    { type: 'hedgehog', x: 10, z: -32, sx: 1, sy: 1, sz: 1, rotY: -0.2 },
    { type: 'tire_stack', x: -60, z: -44, sx: 1, sy: 1, sz: 1, rotY: 0.3 },
    { type: 'tire_stack', x: 60, z: -44, sx: 1, sy: 1, sz: 1, rotY: 1.2 },
  ];

  return {
    mapId: 'destroyed_city',
    halfExtent,
    wallHeight,
    ...vault,
    helipadCenter: null,
    floorSlabs: [
      { x: -44, z: -18, w: 26, d: 26, material: 'concrete' },
      { x: 44, z: -14, w: 28, d: 26, material: 'concrete' },
    ],
    roads,
    ladders,
    zones: [
      { name: 'Shattered Flats', x: -44, z: -18 },
      { name: 'Municipal Ruins', x: 44, z: -14 },
      { name: 'Wrecked Convoy', x: -46, z: 50 },
      { name: 'Sniper Roost', x: 46, z: 46 },
    ],
    structures,
    watchtowers,
    silos: [],
    trucks: [{ x: -56, z: 62, rotY: 0.45 }, { x: 8, z: 48, rotY: -0.2 }],
    jerseys: [[-8, 0, -24, 0.3], [8, 0, 36, -0.3]],
    sandbags: [[-10, 0, 14, 0], [10, 0, -14, 0]],
    landmarks,
    biomeFoliage: { grassDensity: 650, grassColorHex: 0x495335, dryGrassColorHex: 0x6c6548, grassHeight: 0.42, bushCount: 40, bushColorHex: 0x39412b, fernCount: 14, boulderStyle: 'crater' },
    safeSpawns,
    worldChests,
    destructibles,
  };
}

function buildTrainingGroundRaw(): Omit<MapLayoutSpec, 'colliders' | 'walkables'> {
  const halfExtent = 84;
  const wallHeight = 9;
  const vault = buildStandardBunkerVault(-52, 'Tactical Armory Vault');

  // Center-South Multi-Room Live-Fire Shoot-House (with 4 breachable tactical doors!)
  const killhouse = buildHollowWing({
    idPrefix: 'tg_shoothouse',
    cx: 0,
    cz: 34,
    w: 36,
    d: 30,
    h: 3.4,
    wallMat: 'wood',
    roof: false,
    doors: [
      { side: 'north', offset: -8, width: 3.2, hasDoor: true, doorId: 'door_tg_n1' },
      { side: 'north', offset: 8, width: 3.2, hasDoor: true, doorId: 'door_tg_n2' },
      { side: 'south', offset: 0, width: 3.4, hasDoor: true, doorId: 'door_tg_s1' },
      { side: 'west', offset: 0, width: 3.6 },
      { side: 'east', offset: 0, width: 3.6, hasDoor: true, doorId: 'door_tg_e1' },
    ],
    windows: [
      { side: 'north', offset: 0, width: 4.5, hasGlass: true, glassId: 'glass_tg_obs' },
    ],
  });

  const watchtowers: WatchtowerDef[] = [
    { id: 'tg_climb_nw', deckX: -48, deckZ: -12, deckY: 4.0, deckSize: 6.0, rampAxis: 'z', rampMinX: -49.2, rampMaxX: -46.8, rampMinZ: -9.0, rampMaxZ: 3.0, rampYStart: 4.0, rampYEnd: 0 },
    { id: 'tg_climb_sw', deckX: -48, deckZ: 42, deckY: 4.0, deckSize: 6.0, rampAxis: 'z', rampMinX: -49.2, rampMaxX: -46.8, rampMinZ: 27.0, rampMaxZ: 39.0, rampYStart: 0, rampYEnd: 4.0 },
  ];

  const structures: AuthoredStructurePart[] = [
    ...killhouse.parts,
    // Killhouse Interior Partition Maze
    { x: -8, y: 1.7, z: 34, w: 0.7, h: 3.4, d: 18, material: 'wood', collides: true },
    { x: 8, y: 1.7, z: 34, w: 0.7, h: 3.4, d: 18, material: 'wood', collides: true },
    { x: 0, y: 1.7, z: 30, w: 8, h: 3.4, d: 0.7, material: 'concrete', collides: true },
    // East Side Firing Range Booths (X = 34, shooting East toward X = 66 targets)
    { x: 34, y: 0.6, z: 6, w: 1.4, h: 1.2, d: 28, material: 'concrete', collides: true },
    { x: 34, y: 1.5, z: -2, w: 2.2, h: 3.0, d: 0.6, material: 'wood', collides: true },
    { x: 34, y: 1.5, z: 6, w: 2.2, h: 3.0, d: 0.6, material: 'wood', collides: true },
    { x: 34, y: 1.5, z: 14, w: 2.2, h: 3.0, d: 0.6, material: 'wood', collides: true },
    // West Obstacle Containers
    { x: -50, y: 1.4, z: 14, w: 7.2, h: 2.8, d: 2.8, material: 'metal', collides: true, kind: 'shipping_container' },
    { x: -34, y: 1.4, z: -30, w: 7.2, h: 2.8, d: 2.8, material: 'wood', collides: true, kind: 'shipping_container' },
    ...buildTowerGuardrails(watchtowers),
  ];

  const roads: RoadSegmentDef[] = [
    { x: 0, z: -12, w: 9.0, d: 120, surface: 'asphalt' },
    { x: 0, z: 6, w: 148, d: 8.0, surface: 'concrete' },
  ];

  const ladders: LadderDef[] = [
    { id: 'lad_tg_tower_nw', x: -48, z: -15.5, minY: 0, maxY: 4.0, facingYaw: Math.PI },
    { id: 'lad_tg_tower_sw', x: -48, z: 45.5, minY: 0, maxY: 4.0, facingYaw: 0 },
  ];

  const safeSpawns: Array<[number, number, number]> = [
    [-68, 0.1, -60], [68, 0.1, -60], [-68, 0.1, 62], [68, 0.1, 62],
    [-28, 0.1, -46], [28, 0.1, -46], [-28, 0.1, 14], [28, 0.1, 14],
    [-64, 0.1, 18], [56, 0.1, -18], [0, 0.1, 64], [0, 0.1, -24],
    [-34, 0.1, 56], [34, 0.1, 56], [-18, 0.1, 4], [18, 0.1, 4],
  ];

  const worldChests: ChestSpawnDef[] = [
    { id: 'chest_tg_sh1', containerType: 'weapon_case', zone: 'Live-Fire Shoot-House', x: 0, y: 0, z: 36, rotY: 0, respawnSeconds: 45 },
    { id: 'chest_tg_sh2', containerType: 'ammo_box', zone: 'Live-Fire Shoot-House', x: -13, y: 0, z: 26, rotY: 0, respawnSeconds: 40 },
    { id: 'chest_tg_range1', containerType: 'weapon_case', zone: 'Firing Range', x: 40, y: 0, z: 6, rotY: Math.PI / 2, respawnSeconds: 45 },
    { id: 'chest_tg_range2', containerType: 'supply_box', zone: 'Firing Range', x: 40, y: 0, z: -14, rotY: 0, respawnSeconds: 50 },
    { id: 'chest_tg_obs', containerType: 'medical_crate', zone: 'Obstacle Course', x: -48, y: 4.0, z: -13.2, rotY: 0, respawnSeconds: 50 },
    { id: 'chest_tg_sw', containerType: 'military_crate', zone: 'Climb Tower', x: -48, y: 4.0, z: 43.2, rotY: Math.PI, respawnSeconds: 55 },
  ];

  const destructibles: DestructibleSpawnDef[] = [
    ...killhouse.destructibles,
    { id: 'barrel_tg_1', type: 'barrel', x: 54, y: 0, z: 6 },
    { id: 'barrel_tg_2', type: 'barrel', x: 54, y: 0, z: 26 },
    { id: 'barrel_tg_3', type: 'barrel', x: -34, y: 0, z: 14 },
    { id: 'barrel_tg_4', type: 'barrel', x: 0, y: 0, z: -20 },
    { id: 'barricade_tg_1', type: 'barricade', x: -16, y: 0, z: 6 },
    { id: 'barricade_tg_2', type: 'barricade', x: 16, y: 0, z: 6 },
  ];

  const landmarks: LandmarkPropDef[] = [
    { type: 'tire_stack', x: -60, z: 4, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'tire_stack', x: -38, z: 14, sx: 1, sy: 1, sz: 1, rotY: 0.5 },
    { type: 'pallet_stack', x: 24, z: -28, sx: 1, sy: 1, sz: 1, rotY: 0.2 },
    { type: 'crate', x: -24, z: -10, sx: 1, sy: 1, sz: 1, rotY: 0.4 },
    { type: 'crate', x: 24, z: 24, sx: 1, sy: 1, sz: 1, rotY: -0.3 },
    { type: 'tent', x: -62, z: -48, sx: 1, sy: 1, sz: 1, rotY: Math.PI / 2 },
    { type: 'tent', x: 62, z: -48, sx: 1, sy: 1, sz: 1, rotY: -Math.PI / 2 },
    { type: 'radar', x: -20, z: -72, sx: 1, sy: 1, sz: 1, rotY: 0 },
  ];

  return {
    mapId: 'training_ground',
    halfExtent,
    wallHeight,
    ...vault,
    helipadCenter: { x: 0, z: 6 },
    floorSlabs: [
      { x: 0, z: 34, w: 36, d: 30, material: 'wood' },
      { x: 50, z: 8, w: 36, d: 52, material: 'concrete' },
    ],
    roads,
    ladders,
    zones: [
      { name: 'Shoot-House', x: 0, z: 34 },
      { name: 'Firing Range', x: 50, z: 10 },
      { name: 'Climb Course', x: -48, z: 14 },
    ],
    structures,
    watchtowers,
    silos: [],
    trucks: [{ x: -32, z: 62, rotY: Math.PI / 2 }, { x: 34, z: 62, rotY: -Math.PI / 2 }],
    jerseys: [[-10, 0, -26, 0], [10, 0, -26, 0]],
    sandbags: [[0, 0, -6, 0], [-22, 0, 26, Math.PI / 2]],
    landmarks,
    biomeFoliage: { grassDensity: 1100, grassColorHex: 0x4f6832, dryGrassColorHex: 0x7b7541, grassHeight: 0.38, bushCount: 60, bushColorHex: 0x385024, fernCount: 22, boulderStyle: 'mossy' },
    hasTargetRange: true,
    safeSpawns,
    worldChests,
    destructibles,
  };
}

function buildUndergroundBunkerRaw(): Omit<MapLayoutSpec, 'colliders' | 'walkables'> {
  const halfExtent = 80;
  const wallHeight = 11;
  const vault = buildStandardBunkerVault(-50, 'Vault-07 Core');

  const reactorWing = buildHollowWing({
    idPrefix: 'ub_reactor',
    cx: -46,
    cz: -10,
    w: 26,
    d: 30,
    h: 5.0,
    wallMat: 'concrete',
    roofOpening: { minX: -57.4, maxX: -51.6, minZ: -2.4, maxZ: 3.4 },
    doors: [
      { side: 'east', offset: -6, width: 4.5, hasDoor: true, doorId: 'door_ub_r1' },
      { side: 'east', offset: 6, width: 4.5, hasDoor: true, doorId: 'door_ub_r2' },
      { side: 'south', offset: 0, width: 5.0 },
    ],
    windows: [
      { side: 'east', offset: 0, width: 5.0, hasGlass: true, glassId: 'glass_ub_control' },
    ],
  });

  const controlBay = buildHollowWing({
    idPrefix: 'ub_ctrl',
    cx: 46,
    cz: -10,
    w: 26,
    d: 30,
    h: 5.0,
    wallMat: 'metal',
    doors: [
      { side: 'west', offset: 0, width: 6.0, hasDoor: true, doorId: 'door_ub_ctrl' },
      { side: 'north', offset: 0, width: 4.5 },
      { side: 'south', offset: 0, width: 4.5 },
    ],
    windows: [
      { side: 'west', offset: -9, width: 4.0, hasGlass: true, glassId: 'glass_ub_c1' },
      { side: 'west', offset: 9, width: 4.0, hasGlass: true, glassId: 'glass_ub_c2' },
    ],
  });

  const watchtowers: WatchtowerDef[] = [
    { id: 'ub_overwatch_c', deckX: 0, deckZ: 14, deckY: 4.0, deckSize: 6.0, rampAxis: 'z', rampMinX: -1.2, rampMaxX: 1.2, rampMinZ: 17.0, rampMaxZ: 27.0, rampYStart: 4.0, rampYEnd: 0 },
  ];

  const structures: AuthoredStructurePart[] = [
    ...reactorWing.parts,
    ...controlBay.parts,
    // Subterranean Reactor Coolant Bulkheads & Maintenance Pit
    { x: -24, y: 1.8, z: 34, w: 12, h: 3.6, d: 1.4, material: 'metal', collides: true },
    { x: 24, y: 1.8, z: 34, w: 12, h: 3.6, d: 1.4, material: 'metal', collides: true },
    { x: 0, y: 1.6, z: 54, w: 16, h: 3.2, d: 1.6, material: 'hazard', collides: true },
    { x: -48, y: 1.4, z: 48, w: 7.2, h: 2.8, d: 2.8, material: 'hazard', collides: true, kind: 'shipping_container' },
    { x: 48, y: 1.4, z: 48, w: 7.2, h: 2.8, d: 2.8, material: 'metal', collides: true, kind: 'shipping_container' },
    ...buildTowerGuardrails(watchtowers),
  ];

  const roads: RoadSegmentDef[] = [
    { x: 0, z: 0, w: 11.0, d: 150, surface: 'grate' },
    { x: 0, z: 14, w: 148, d: 8.0, surface: 'concrete' },
    { x: 0, z: -26, w: 148, d: 6.5, surface: 'grate' },
  ];

  const ladders: LadderDef[] = [];

  const spiralStairs: SpiralStaircaseDef[] = [
    {
      id: 'spiral_ub_reactor',
      cx: -54.5,
      cz: 0.5,
      innerR: 0.65,
      outerR: 2.9,
      yBottom: 0,
      yTop: 5.5,
      stepCount: 24,
      material: 'metal',
      landingQuadrant: 'ne',
    },
  ];

  const safeSpawns: Array<[number, number, number]> = [
    [-66, 0.1, -58], [66, 0.1, -58], [-66, 0.1, 60], [66, 0.1, 60],
    [-20, 0.1, -34], [20, 0.1, -34], [-18, 0.1, 22], [18, 0.1, 22],
    [-64, 0.1, 14], [64, 0.1, 14], [0, 0.1, 66], [0, 0.1, -24],
    [-34, 0.1, 46], [34, 0.1, 46], [-18, 0.1, -60], [18, 0.1, -60],
  ];

  const worldChests: ChestSpawnDef[] = [
    { id: 'chest_ub_reac1', containerType: 'weapon_case', zone: 'Reactor Wing', x: -50, y: 0, z: -14, rotY: 0, respawnSeconds: 50 },
    { id: 'chest_ub_reac2', containerType: 'medical_crate', zone: 'Reactor Wing', x: -42, y: 0, z: -4, rotY: Math.PI / 2, respawnSeconds: 45 },
    { id: 'chest_ub_ctrl1', containerType: 'military_crate', zone: 'Control Bay', x: 50, y: 0, z: -14, rotY: Math.PI, respawnSeconds: 55 },
    { id: 'chest_ub_ctrl2', containerType: 'supply_box', zone: 'Control Bay', x: 42, y: 0, z: -4, rotY: 0, respawnSeconds: 55 },
    { id: 'chest_ub_cat', containerType: 'weapon_case', zone: 'Overwatch Catwalk', x: 0, y: 4.0, z: 12.8, rotY: 0, respawnSeconds: 50 },
    { id: 'chest_ub_cool', containerType: 'ammo_box', zone: 'Coolant Pit', x: 0, y: 0, z: 46, rotY: 0, respawnSeconds: 40 },
  ];

  const destructibles: DestructibleSpawnDef[] = [
    ...reactorWing.destructibles,
    ...controlBay.destructibles,
    { id: 'barrel_ub_1', type: 'barrel', x: -26, y: 0, z: 8 },
    { id: 'barrel_ub_2', type: 'barrel', x: 26, y: 0, z: 8 },
    { id: 'barrel_ub_3', type: 'barrel', x: -12, y: 0, z: 44 },
    { id: 'barrel_ub_4', type: 'barrel', x: 12, y: 0, z: 44 },
    { id: 'barricade_ub_1', type: 'barricade', x: 0, y: 0, z: -14 },
    { id: 'barricade_ub_2', type: 'barricade', x: 0, y: 0, z: 32 },
  ];

  const landmarks: LandmarkPropDef[] = [
    { type: 'pillar', x: -18, z: -14, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'pillar', x: 18, z: -14, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'pillar', x: -18, z: 26, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'pillar', x: 18, z: 26, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'pillar', x: -64, z: -34, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'pillar', x: 64, z: -34, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'generator', x: -18, z: -38, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'generator', x: 18, z: -38, sx: 1, sy: 1, sz: 1, rotY: Math.PI },
    { type: 'cable_drum', x: -16, z: 4, sx: 1, sy: 1, sz: 1, rotY: 0.4 },
    { type: 'cable_drum', x: 16, z: 4, sx: 1, sy: 1, sz: 1, rotY: 1.2 },
    { type: 'pallet_stack', x: -62, z: 24, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { type: 'pallet_stack', x: 62, z: 24, sx: 1, sy: 1, sz: 1, rotY: 0.4 },
  ];

  return {
    mapId: 'underground_bunker',
    halfExtent,
    wallHeight,
    ...vault,
    helipadCenter: null,
    floorSlabs: [
      { x: 0, z: 0, w: 146, d: 140, material: 'concrete' },
    ],
    roads,
    ladders,
    spiralStairs,
    zones: [
      { name: 'Reactor Wing', x: -46, z: -10 },
      { name: 'Control Bay', x: 46, z: -10 },
      { name: 'Overwatch Catwalk', x: 0, z: 14 },
      { name: 'Coolant Silos', x: -64, z: 36 },
    ],
    structures,
    watchtowers,
    silos: [
      { x: -66, z: 32, radius: 2.5, height: 6.5 },
      { x: -66, z: 44, radius: 2.5, height: 6.5 },
      { x: 66, z: 32, radius: 2.5, height: 6.5 },
      { x: 66, z: 44, radius: 2.5, height: 6.5 },
    ],
    trucks: [],
    jerseys: [[-10, 0, -28, 0.25], [10, 0, -28, -0.25], [-10, 0, 38, -0.2], [10, 0, 38, 0.2]],
    sandbags: [[-12, 0, 4, 0], [12, 0, 4, 0]],
    landmarks,
    biomeFoliage: { grassDensity: 0, grassColorHex: 0x3d4a2d, dryGrassColorHex: 0x555b3c, grassHeight: 0.3, bushCount: 0, bushColorHex: 0x2e3b24, fernCount: 0, boulderStyle: 'urban' },
    hasSubterraneanTruss: true,
    safeSpawns,
    worldChests,
    destructibles,
  };
}

const RAW_BUILDERS: Record<MapId, () => Omit<MapLayoutSpec, 'colliders' | 'walkables'>> = {
  military_base: buildMilitaryBaseRaw,
  abandoned_city: buildAbandonedCityRaw,
  desert_outpost: buildDesertOutpostRaw,
  dense_forest: buildDenseForestRaw,
  snow_base: buildSnowBaseRaw,
  army_trench: buildArmyTrenchRaw,
  warehouse: buildWarehouseRaw,
  destroyed_city: buildDestroyedCityRaw,
  training_ground: buildTrainingGroundRaw,
  underground_bunker: buildUndergroundBunkerRaw,
};

const layoutCache = new Map<string, MapLayoutSpec>();

export function getMapLayout(mapId: MapId, bunkerIsOpen: boolean): MapLayoutSpec {
  const resolvedId: MapId = RAW_BUILDERS[mapId] ? mapId : 'military_base';
  const cacheKey = `${resolvedId}:${bunkerIsOpen ? '1' : '0'}`;
  const cached = layoutCache.get(cacheKey);
  if (cached) return cached;

  const raw = RAW_BUILDERS[resolvedId]();
  const cols: SolidBoxCollider[] = [];

  // 1. Authored Structures
  for (const part of raw.structures) {
    if (part.collides !== false) {
      cols.push(boxCollider(part.x, part.y - part.h / 2, part.z, part.w, part.h, part.d));
    }
  }

  // 2. Fortified Vault Bunker (driven dynamically from raw.bunkerBounds)
  const bb = raw.bunkerBounds;
  const bCenterX = (bb.minX + bb.maxX) / 2;
  const bCenterZ = (bb.minZ + bb.maxZ) / 2;
  const bBackZ = bb.minZ + 0.6;
  const bFrontZ = bb.maxZ - 0.6;
  cols.push(boxCollider(bCenterX, 0, bBackZ, 22.0, 5.8, 1.2, 'bunker_back'));
  cols.push(boxCollider(bCenterX - 10.4, 0, bCenterZ, 1.2, 5.8, 22.0, 'bunker_left'));
  cols.push(boxCollider(bCenterX + 10.4, 0, bCenterZ, 1.2, 5.8, 22.0, 'bunker_right'));
  cols.push(boxCollider(bCenterX - 6.7, 0, bFrontZ, 8.6, 5.8, 1.2, 'bunker_front_l'));
  cols.push(boxCollider(bCenterX + 6.7, 0, bFrontZ, 8.6, 5.8, 1.2, 'bunker_front_r'));
  cols.push(boxCollider(bCenterX, 4.3, bFrontZ, 5.2, 1.5, 1.3, 'bunker_lintel'));
  cols.push(boxCollider(bCenterX, 5.3, bCenterZ, 23.2, 0.8, 23.2, 'bunker_roof'));
  cols.push(boxCollider(bCenterX - 7.5, 0, bCenterZ - 6.5, 2.0, 3.2, 1.0, 'bunker_srv_l'));
  cols.push(boxCollider(bCenterX + 7.5, 0, bCenterZ - 6.5, 2.0, 3.2, 1.0, 'bunker_srv_r'));
  cols.push(boxCollider(bCenterX, 0, bCenterZ + 1.0, 3.0, 1.05, 1.8, 'bunker_holo_table'));
  if (!bunkerIsOpen) {
    cols.push(boxCollider(bCenterX, 0, bFrontZ, 4.8, 4.4, 0.9, 'bunker_blast_door'));
  }

  // 3. Silos
  for (const s of raw.silos) {
    cols.push(boxCollider(s.x, 0, s.z, s.radius * 2, s.height, s.radius * 2));
  }

  // 4. Armored Trucks
  for (const t of raw.trucks) {
    const cos = Math.abs(Math.cos(t.rotY));
    const sin = Math.abs(Math.sin(t.rotY));
    const w = 2.6 * cos + 6.2 * sin;
    const d = 2.6 * sin + 6.2 * cos;
    cols.push(boxCollider(t.x, 0, t.z, w, 2.6, d));
  }

  // 5. Jersey Barriers
  for (const [x, y, z, rot] of raw.jerseys) {
    const cos = Math.abs(Math.cos(rot));
    const sin = Math.abs(Math.sin(rot));
    cols.push(boxCollider(x, y, z, 3.2 * cos + 0.7 * sin, 0.92, 3.2 * sin + 0.7 * cos));
  }

  // 6. Sandbags
  for (const [x, y, z, rot] of raw.sandbags) {
    const cos = Math.abs(Math.cos(rot));
    const sin = Math.abs(Math.sin(rot));
    cols.push(boxCollider(x, y, z, 3.3 * cos + 0.7 * sin, 0.85, 3.3 * sin + 0.7 * cos));
  }

  // 7. Watchtower Corner Legs
  for (const tw of raw.watchtowers) {
    for (const dx of [-2.6, 2.6]) {
      for (const dz of [-2.6, 2.6]) {
        cols.push(boxCollider(tw.deckX + dx, 0, tw.deckZ + dz, 0.48, tw.deckY, 0.48));
      }
    }
  }

  // 8. Landmarks
  for (const lm of raw.landmarks) {
    if (lm.type === 'rock') {
      cols.push(boxCollider(lm.x, 0, lm.z, 6.8 * lm.sx, 4.8 * lm.sy, 6.8 * lm.sz, 'landmark_rock'));
    } else if (lm.type === 'boulder_sm') {
      cols.push(boxCollider(lm.x, 0, lm.z, 2.6 * lm.sx, 2.2 * lm.sy, 2.6 * lm.sz, 'landmark_boulder'));
    } else if (lm.type === 'tree' || lm.type === 'oak_tree' || lm.type === 'palm_tree') {
      cols.push(boxCollider(lm.x, 0, lm.z, 1.05 * lm.sx, 5.2 * lm.sy, 1.05 * lm.sz, 'landmark_tree'));
    } else if (lm.type === 'rubble') {
      cols.push(boxCollider(lm.x, 0, lm.z, 1.5 * lm.sx, 1.45 * lm.sy, 1.5 * lm.sz, 'landmark_rubble'));
    } else if (lm.type === 'crate') {
      const cos = Math.abs(Math.cos(lm.rotY));
      const sin = Math.abs(Math.sin(lm.rotY));
      const w = 2.0 * cos + 2.0 * sin;
      cols.push(boxCollider(lm.x, 0, lm.z, w, 1.65, w, 'landmark_crate'));
    } else if (lm.type === 'pillar') {
      cols.push(boxCollider(lm.x, 0, lm.z, 1.6, 10.5, 1.6, 'landmark_pillar'));
    } else if (lm.type === 'radar') {
      cols.push(boxCollider(lm.x, 0, lm.z, 1.2, 14.0, 1.2, 'landmark_radar'));
    } else if (lm.type === 'hedgehog') {
      cols.push(boxCollider(lm.x, 0, lm.z, 1.75 * lm.sx, 1.45 * lm.sy, 1.75 * lm.sz, 'landmark_hedgehog'));
    } else if (lm.type === 'pallet_stack') {
      cols.push(boxCollider(lm.x, 0, lm.z, 2.0 * lm.sx, 1.3 * lm.sy, 1.8 * lm.sz, 'landmark_pallet'));
    } else if (lm.type === 'tire_stack') {
      cols.push(boxCollider(lm.x, 0, lm.z, 1.6 * lm.sx, 1.3 * lm.sy, 1.6 * lm.sz, 'landmark_tires'));
    } else if (lm.type === 'tent') {
      const cos = Math.abs(Math.cos(lm.rotY));
      const sin = Math.abs(Math.sin(lm.rotY));
      const w = 5.4 * cos + 4.0 * sin;
      const d = 5.4 * sin + 4.0 * cos;
      cols.push(boxCollider(lm.x, 0, lm.z, w, 3.2, d, 'landmark_tent'));
    } else if (lm.type === 'generator') {
      cols.push(boxCollider(lm.x, 0, lm.z, 2.4 * lm.sx, 1.7 * lm.sy, 1.4 * lm.sz, 'landmark_generator'));
    } else if (lm.type === 'cable_drum') {
      cols.push(boxCollider(lm.x, 0, lm.z, 1.35 * lm.sx, 1.35 * lm.sy, 1.35 * lm.sz, 'landmark_cable_drum'));
    }
  }

  // Walkables
  const walkables: WalkableSurface[] = [
    { id: 'bunker_floor', minX: bb.minX + 0.8, maxX: bb.maxX - 0.8, minZ: bb.minZ + 1.2, maxZ: bb.maxZ - 0.5, yStart: 0.2, yEnd: 0.2 },
  ];
  // Building roofs (including split roof strips around interior stairwell cutouts)
  for (const part of raw.structures) {
    if (part.isRoof || (part.w >= 14 && part.d >= 14 && part.y >= 3.8 && part.h <= 0.6)) {
      walkables.push({
        id: `roof_${Math.round(part.x)}_${Math.round(part.z)}`,
        minX: part.x - part.w / 2,
        maxX: part.x + part.w / 2,
        minZ: part.z - part.d / 2,
        maxZ: part.z + part.d / 2,
        yStart: part.y + part.h / 2,
        yEnd: part.y + part.h / 2,
      });
    }
  }
  for (const tw of raw.watchtowers) {
    const half = tw.deckSize / 2;
    walkables.push({
      id: `${tw.id}_deck`,
      minX: tw.deckX - half,
      maxX: tw.deckX + half,
      minZ: tw.deckZ - half,
      maxZ: tw.deckZ + half,
      yStart: tw.deckY,
      yEnd: tw.deckY,
    });
    walkables.push({
      id: `${tw.id}_ramp`,
      minX: tw.rampMinX,
      maxX: tw.rampMaxX,
      minZ: tw.rampMinZ,
      maxZ: tw.rampMaxZ,
      axis: tw.rampAxis,
      yStart: tw.rampYStart,
      yEnd: tw.rampYEnd,
    });
  }

  // Interior Spiral Staircases (Top Landing + Rooftop Safety Guardrails around Stairwell Hole)
  for (const st of raw.spiralStairs || []) {
    const cfg = getSpiralConfig(st);
    const pad = 0.15;
    const fMinX = cfg.landMinX - (st.landingQuadrant === 'nw' || st.landingQuadrant === 'sw' ? pad : 0.08);
    const fMaxX = cfg.landMaxX + (st.landingQuadrant === 'ne' || st.landingQuadrant === 'se' ? pad : 0.08);
    const fMinZ = cfg.landMinZ - (st.landingQuadrant === 'nw' || st.landingQuadrant === 'ne' ? pad : 0.08);
    const fMaxZ = cfg.landMaxZ + (st.landingQuadrant === 'sw' || st.landingQuadrant === 'se' ? pad : 0.08);
    walkables.push({
      id: `${st.id}_landing`,
      minX: fMinX,
      maxX: fMaxX,
      minZ: fMinZ,
      maxZ: fMaxZ,
      yStart: st.yTop,
      yEnd: st.yTop,
    });

    // Rooftop safety guardrails along the non-exit edges of the square stairwell opening + landing drop edge
    const railT = 0.18;
    const ryMin = st.yTop;
    const ryMax = st.yTop + 1.0;
    const R = st.outerR;
    if (st.landingQuadrant === 'nw') {
      cols.push({ id: `${st.id}_hole_e`, minX: st.cx + R, maxX: st.cx + R + railT, minY: ryMin, maxY: ryMax, minZ: st.cz - R, maxZ: st.cz + R });
      cols.push({ id: `${st.id}_hole_s`, minX: st.cx - R, maxX: st.cx + R, minY: ryMin, maxY: ryMax, minZ: st.cz + R, maxZ: st.cz + R + railT });
      cols.push({ id: `${st.id}_hole_ne`, minX: st.cx, maxX: st.cx + R, minY: ryMin, maxY: ryMax, minZ: st.cz - R - railT, maxZ: st.cz - R });
      cols.push({ id: `${st.id}_hole_sw`, minX: st.cx - R - railThickClamp(railT), maxX: st.cx - R, minY: ryMin, maxY: ryMax, minZ: st.cz, maxZ: st.cz + R });
      cols.push({ id: `${st.id}_land_drop`, minX: st.cx - R, maxX: st.cx - st.innerR, minY: ryMin, maxY: ryMax, minZ: st.cz - railT, maxZ: st.cz });
    } else if (st.landingQuadrant === 'ne') {
      cols.push({ id: `${st.id}_hole_w`, minX: st.cx - R - railT, maxX: st.cx - R, minY: ryMin, maxY: ryMax, minZ: st.cz - R, maxZ: st.cz + R });
      cols.push({ id: `${st.id}_hole_s`, minX: st.cx - R, maxX: st.cx + R, minY: ryMin, maxY: ryMax, minZ: st.cz + R, maxZ: st.cz + R + railT });
      cols.push({ id: `${st.id}_hole_nw`, minX: st.cx - R, maxX: st.cx, minY: ryMin, maxY: ryMax, minZ: st.cz - R - railT, maxZ: st.cz - R });
      cols.push({ id: `${st.id}_hole_se`, minX: st.cx + R, maxX: st.cx + R + railT, minY: ryMin, maxY: ryMax, minZ: st.cz, maxZ: st.cz + R });
      cols.push({ id: `${st.id}_land_drop`, minX: st.cx + st.innerR, maxX: st.cx + R, minY: ryMin, maxY: ryMax, minZ: st.cz - railT, maxZ: st.cz });
    } else if (st.landingQuadrant === 'sw') {
      cols.push({ id: `${st.id}_hole_e`, minX: st.cx + R, maxX: st.cx + R + railT, minY: ryMin, maxY: ryMax, minZ: st.cz - R, maxZ: st.cz + R });
      cols.push({ id: `${st.id}_hole_n`, minX: st.cx - R, maxX: st.cx + R, minY: ryMin, maxY: ryMax, minZ: st.cz - R - railT, maxZ: st.cz - R });
      cols.push({ id: `${st.id}_hole_se`, minX: st.cx, maxX: st.cx + R, minY: ryMin, maxY: ryMax, minZ: st.cz + R, maxZ: st.cz + R + railT });
      cols.push({ id: `${st.id}_hole_nw`, minX: st.cx - R - railT, maxX: st.cx - R, minY: ryMin, maxY: ryMax, minZ: st.cz - R, maxZ: st.cz });
      cols.push({ id: `${st.id}_land_drop`, minX: st.cx - R, maxX: st.cx - st.innerR, minY: ryMin, maxY: ryMax, minZ: st.cz, maxZ: st.cz + railT });
    } else {
      cols.push({ id: `${st.id}_hole_w`, minX: st.cx - R - railT, maxX: st.cx - R, minY: ryMin, maxY: ryMax, minZ: st.cz - R, maxZ: st.cz + R });
      cols.push({ id: `${st.id}_hole_n`, minX: st.cx - R, maxX: st.cx + R, minY: ryMin, maxY: ryMax, minZ: st.cz - R - railT, maxZ: st.cz - R });
      cols.push({ id: `${st.id}_hole_sw`, minX: st.cx - R, maxX: st.cx, minY: ryMin, maxY: ryMax, minZ: st.cz + R, maxZ: st.cz + R + railT });
      cols.push({ id: `${st.id}_hole_ne`, minX: st.cx + R, maxX: st.cx + R + railT, minY: ryMin, maxY: ryMax, minZ: st.cz - R, maxZ: st.cz });
      cols.push({ id: `${st.id}_land_drop`, minX: st.cx + st.innerR, maxX: st.cx + R, minY: ryMin, maxY: ryMax, minZ: st.cz, maxZ: st.cz + railT });
    }
  }

  const full: MapLayoutSpec = {
    ...raw,
    colliders: cols,
    walkables,
  };
  layoutCache.set(cacheKey, full);
  return full;
}

export function isFoliageClearOnLayout(layout: MapLayoutSpec, x: number, z: number, margin: number = 0.6): boolean {
  return isSpotClearForMap(
    x,
    z,
    margin,
    layout.halfExtent,
    layout.bunkerBounds,
    layout.roads,
    layout.structures,
    layout.watchtowers,
    [],
    layout.helipadCenter
  );
}

/**
 * Generates solid colliders for active (non-destroyed, non-open) barrels, barricades,
 * closed tactical doors, intact glass panes, and all map supply chests.
 */
export function buildDynamicColliders(
  destructibles?: Iterable<DestructibleObjectState>,
  chests?: Record<string, BunkerChestState> | Iterable<BunkerChestState>
): SolidBoxCollider[] {
  const dyn: SolidBoxCollider[] = [];

  if (destructibles) {
    for (const d of destructibles) {
      if (d.destroyed) continue;
      if (d.type === 'door') {
        if (d.isOpen) continue;
        const bw = d.w || 2.6;
        const bh = d.h || 2.6;
        const bd = d.d || 0.24;
        const rot = d.rotY || 0;
        const cos = Math.abs(Math.cos(rot));
        const sin = Math.abs(Math.sin(rot));
        dyn.push(boxCollider(d.x, d.y, d.z, bw * cos + bd * sin, bh, bw * sin + bd * cos, d.id));
      } else if (d.type === 'glass') {
        const bw = d.w || 3.4;
        const bh = d.h || 1.5;
        const bd = d.d || 0.14;
        const rot = d.rotY || 0;
        const cos = Math.abs(Math.cos(rot));
        const sin = Math.abs(Math.sin(rot));
        dyn.push(boxCollider(d.x, d.y, d.z, bw * cos + bd * sin, bh, bw * sin + bd * cos, d.id));
      } else if (d.type === 'barrel') {
        dyn.push(boxCollider(d.x, d.y, d.z, 1.12, 1.38, 1.12, d.id));
      } else {
        const rot = d.rotY || 0;
        const cos = Math.abs(Math.cos(rot));
        const sin = Math.abs(Math.sin(rot));
        const bw = d.w || 2.65;
        const bd = d.d || 0.35;
        dyn.push(boxCollider(d.x, d.y, d.z, bw * cos + bd * sin, d.h || 1.42, bw * sin + bd * cos, d.id));
      }
    }
  }

  if (chests) {
    const chestList = Array.isArray(chests)
      ? chests
      : Symbol.iterator in Object(chests)
      ? Array.from(chests as Iterable<BunkerChestState>)
      : Object.values(chests as Record<string, BunkerChestState>);
    for (const c of chestList) {
      const cType = c.containerType || 'military_crate';
      const [bw, bh, bd] =
        cType === 'armory_stash'
          ? [1.72, 0.9, 1.0]
          : cType === 'weapon_case'
          ? [1.48, 0.52, 0.62]
          : cType === 'medical_crate'
          ? [1.08, 0.74, 0.74]
          : cType === 'ammo_box'
          ? [0.92, 0.62, 0.54]
          : cType === 'supply_box'
          ? [1.26, 0.76, 0.8]
          : [1.46, 0.8, 0.86];
      const rot = c.rotY || 0;
      const cos = Math.abs(Math.cos(rot));
      const sin = Math.abs(Math.sin(rot));
      const w = bw * cos + bd * sin;
      const d = bw * sin + bd * cos;
      dyn.push(boxCollider(c.x, c.y, c.z, w, bh, d, c.id));
    }
  }

  return dyn;
}

export function getSpiralConfig(st: SpiralStaircaseDef): {
  aStart: number;
  sweep: number;
  landMinX: number;
  landMaxX: number;
  landMinZ: number;
  landMaxZ: number;
} {
  const r = st.outerR;
  switch (st.landingQuadrant) {
    case 'nw':
      return { aStart: Math.PI, sweep: -1.5 * Math.PI, landMinX: st.cx - r, landMaxX: st.cx, landMinZ: st.cz - r, landMaxZ: st.cz };
    case 'ne':
      return { aStart: 0, sweep: 1.5 * Math.PI, landMinX: st.cx, landMaxX: st.cx + r, landMinZ: st.cz - r, landMaxZ: st.cz };
    case 'sw':
      return { aStart: Math.PI, sweep: 1.5 * Math.PI, landMinX: st.cx - r, landMaxX: st.cx, landMinZ: st.cz, landMaxZ: st.cz + r };
    case 'se':
      return { aStart: 0, sweep: -1.5 * Math.PI, landMinX: st.cx, landMaxX: st.cx + r, landMinZ: st.cz, landMaxZ: st.cz + r };
  }
}

function railThickClamp(t: number): number {
  return t;
}

function getSpiralRelativeAngle(st: SpiralStaircaseDef, dx: number, dz: number): { rel: number; dir: number; aStart: number } {
  const cfg = getSpiralConfig(st);
  const dir = Math.sign(cfg.sweep);
  const theta = Math.atan2(dz, dx);
  let rel = ((theta - cfg.aStart) * dir) % (Math.PI * 2);
  if (rel < 0) rel += Math.PI * 2;
  return { rel, dir, aStart: cfg.aStart };
}

function sampleSpiralSupportY(st: SpiralStaircaseDef, x: number, z: number): number | null {
  const dx = x - st.cx;
  const dz = z - st.cz;
  const r = Math.hypot(dx, dz);
  if (r < st.innerR - 0.15 || r > st.outerR + 0.2) return null;
  const { rel } = getSpiralRelativeAngle(st, dx, dz);
  const sweepAbs = 1.5 * Math.PI;
  if (rel <= sweepAbs + 0.14) {
    const u = Math.max(0, Math.min(1, rel / sweepAbs));
    return st.yBottom + (st.yTop - st.yBottom) * u;
  }
  if (rel >= Math.PI * 2 - 0.14) {
    return st.yBottom;
  }
  return null;
}

function sampleSurfaceY(s: WalkableSurface, x: number, z: number): number {
  if (s.axis === 'x') {
    const t = Math.max(0, Math.min(1, (x - s.minX) / Math.max(0.001, s.maxX - s.minX)));
    return s.yStart + (s.yEnd - s.yStart) * t;
  }
  if (s.axis === 'z') {
    const t = Math.max(0, Math.min(1, (z - s.minZ) / Math.max(0.001, s.maxZ - s.minZ)));
    return s.yStart + (s.yEnd - s.yStart) * t;
  }
  return s.yStart;
}

export function getWalkableSupportY(layout: MapLayoutSpec, x: number, z: number, currentY: number): number {
  let supportY = 0;
  for (const s of layout.walkables) {
    if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
      const surfY = sampleSurfaceY(s, x, z);
      if (currentY + 0.65 >= surfY && surfY > supportY) {
        supportY = surfY;
      }
    }
  }
  if (layout.spiralStairs) {
    for (const st of layout.spiralStairs) {
      const surfY = sampleSpiralSupportY(st, x, z);
      if (surfY !== null && currentY + 0.65 >= surfY && surfY > supportY) {
        supportY = surfY;
      }
    }
  }
  return supportY;
}

function pushCircleOutOfBox(
  px: number,
  pz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  radius: number
): { x: number; z: number } {
  const closestX = Math.max(minX, Math.min(px, maxX));
  const closestZ = Math.max(minZ, Math.min(pz, maxZ));
  const dx = px - closestX;
  const dz = pz - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq < radius * radius) {
    if (distSq > 0.00001) {
      const dist = Math.sqrt(distSq);
      const push = radius - dist;
      return {
        x: px + (dx / dist) * push,
        z: pz + (dz / dist) * push,
      };
    }
    const leftPen = Math.abs(px - minX);
    const rightPen = Math.abs(maxX - px);
    const frontPen = Math.abs(pz - minZ);
    const backPen = Math.abs(maxZ - pz);
    const minPen = Math.min(leftPen, rightPen, frontPen, backPen);
    if (minPen === leftPen) return { x: minX - radius, z: pz };
    if (minPen === rightPen) return { x: maxX + radius, z: pz };
    if (minPen === frontPen) return { x: px, z: minZ - radius };
    return { x: px, z: maxZ + radius };
  }
  return { x: px, z: pz };
}

export function resolveHorizontalCollision(
  layout: MapLayoutSpec,
  x: number,
  y: number,
  z: number,
  playerHeight: number = 1.75,
  radius: number = 0.55,
  extraColliders?: SolidBoxCollider[]
): { x: number; z: number } {
  const limit = layout.halfExtent - 2.6;
  let px = Math.max(-limit, Math.min(limit, x));
  let pz = Math.max(-limit, Math.min(limit, z));

  const feetCheckMinY = y + 0.25;
  const headCheckMaxY = y + playerHeight;

  for (let pass = 0; pass < 4; pass++) {
    for (const c of layout.colliders) {
      if (headCheckMaxY <= c.minY || feetCheckMinY >= c.maxY) continue;
      const out = pushCircleOutOfBox(px, pz, c.minX, c.maxX, c.minZ, c.maxZ, radius);
      px = out.x;
      pz = out.z;
    }

    if (extraColliders) {
      for (const c of extraColliders) {
        if (headCheckMaxY <= c.minY || feetCheckMinY >= c.maxY) continue;
        const out = pushCircleOutOfBox(px, pz, c.minX, c.maxX, c.minZ, c.maxZ, radius);
        px = out.x;
        pz = out.z;
      }
    }

    for (const s of layout.walkables) {
      if (!s.axis && s.yStart <= 0.5) continue;
      const closestX = Math.max(s.minX, Math.min(px, s.maxX));
      const closestZ = Math.max(s.minZ, Math.min(pz, s.maxZ));
      const surfY = sampleSurfaceY(s, closestX, closestZ);
      if (surfY > y + 0.65 && headCheckMaxY > surfY - 0.35) {
        const out = pushCircleOutOfBox(px, pz, s.minX, s.maxX, s.minZ, s.maxZ, radius);
        px = out.x;
        pz = out.z;
      }
    }

    if (layout.spiralStairs) {
      for (const st of layout.spiralStairs) {
        if (feetCheckMinY >= st.yTop + 1.05 || headCheckMaxY <= st.yBottom) continue;
        let dx = px - st.cx;
        let dz = pz - st.cz;
        let r = Math.hypot(dx, dz);

        // Central spiral column (solid cylinder from floor to rooftop handrail height)
        const minPoleR = st.innerR + radius;
        if (r < minPoleR) {
          if (r > 1e-4) {
            px = st.cx + (dx / r) * minPoleR;
            pz = st.cz + (dz / r) * minPoleR;
          } else {
            const cfg = getSpiralConfig(st);
            px = st.cx + Math.cos(cfg.aStart) * minPoleR;
            pz = st.cz + Math.sin(cfg.aStart) * minPoleR;
          }
          dx = px - st.cx;
          dz = pz - st.cz;
          r = minPoleR;
        }

        if (r <= st.outerR + radius) {
          const { rel, dir, aStart } = getSpiralRelativeAngle(st, dx, dz);
          const sweepAbs = 1.5 * Math.PI;
          if (rel <= sweepAbs) {
            const u = rel / sweepAbs;
            const surfY = st.yBottom + (st.yTop - st.yBottom) * u;
            if (surfY > y + 0.65) {
              // Ground-level player trying to walk into the underside of elevated spiral steps
              if (u > 0.72 && r < st.outerR) {
                // Push back cleanly across the aEnd under-stair partition wall into open Landing Quadrant
                const safeRel = sweepAbs + Math.min(0.45, radius / Math.max(st.innerR, r));
                const safeTheta = aStart + dir * safeRel;
                px = st.cx + Math.cos(safeTheta) * r;
                pz = st.cz + Math.sin(safeTheta) * r;
              } else {
                // Push radially outside the spiral footprint
                const outR = st.outerR + radius;
                px = st.cx + (dx / r) * outR;
                pz = st.cz + (dz / r) * outR;
              }
            } else if (u >= 0.08 && y < st.yTop - 0.15) {
              // Player actively climbing ON the stairs: keep safely inside outer curved handrail
              const maxClimbR = st.outerR - 0.14 - radius;
              if (r > maxClimbR) {
                px = st.cx + (dx / r) * maxClimbR;
                pz = st.cz + (dz / r) * maxClimbR;
              }
            }
          } else if (y < st.yTop - 0.65 && r < st.outerR) {
            // Player on ground floor inside Landing Quadrant approaching the high aEnd under-stair wall
            const minSafeRel = sweepAbs + Math.min(0.55, radius / Math.max(st.innerR, r));
            if (rel < minSafeRel) {
              const safeTheta = aStart + dir * minSafeRel;
              px = st.cx + Math.cos(safeTheta) * r;
              pz = st.cz + Math.sin(safeTheta) * r;
            }
          }
        }
      }
    }

    px = Math.max(-limit, Math.min(limit, px));
    pz = Math.max(-limit, Math.min(limit, pz));
  }

  return { x: px, z: pz };
}

export function resolveSweptCollision(
  layout: MapLayoutSpec,
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  y: number,
  playerHeight: number = 1.75,
  radius: number = 0.55,
  extraColliders?: SolidBoxCollider[]
): { x: number; z: number } {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.0001) {
    return resolveHorizontalCollision(layout, toX, y, toZ, playerHeight, radius, extraColliders);
  }

  const steps = Math.max(1, Math.min(12, Math.ceil(dist / 0.18)));
  let currX = fromX;
  let currZ = fromZ;

  for (let i = 1; i <= steps; i++) {
    const stepFrac = 1 / (steps - i + 1);
    const targetX = currX + (toX - currX) * stepFrac;
    const targetZ = currZ + (toZ - currZ) * stepFrac;
    const res = resolveHorizontalCollision(layout, targetX, y, targetZ, playerHeight, radius, extraColliders);
    currX = res.x;
    currZ = res.z;
  }

  return { x: currX, z: currZ };
}

export function isPointBlocked(layout: MapLayoutSpec, x: number, y: number, z: number, radius: number = 0.85): boolean {
  const limit = layout.halfExtent - 3.5;
  if (Math.abs(x) > limit || Math.abs(z) > limit) return true;
  for (const c of layout.colliders) {
    if (y + 1.7 <= c.minY || y >= c.maxY) continue;
    if (x >= c.minX - radius && x <= c.maxX + radius && z >= c.minZ - radius && z <= c.maxZ + radius) {
      return true;
    }
  }
  if (layout.spiralStairs) {
    for (const st of layout.spiralStairs) {
      if (y < st.yTop + 1.0 && Math.hypot(x - st.cx, z - st.cz) < st.innerR + radius) {
        return true;
      }
    }
  }
  return false;
}

export function raycastLayoutDistance(
  layout: MapLayoutSpec,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  extraColliders?: SolidBoxCollider[]
): number {
  let closest = maxDist;
  const invX = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
  const invY = Math.abs(dy) > 1e-6 ? 1 / dy : 1e9;
  const invZ = Math.abs(dz) > 1e-6 ? 1 / dz : 1e9;

  const testBox = (b: SolidBoxCollider) => {
    const tx1 = (b.minX - ox) * invX;
    const tx2 = (b.maxX - ox) * invX;
    let tmin = Math.min(tx1, tx2);
    let tmax = Math.max(tx1, tx2);

    const ty1 = (b.minY - oy) * invY;
    const ty2 = (b.maxY - oy) * invY;
    tmin = Math.max(tmin, Math.min(ty1, ty2));
    tmax = Math.min(tmax, Math.max(ty1, ty2));

    const tz1 = (b.minZ - oz) * invZ;
    const tz2 = (b.maxZ - oz) * invZ;
    tmin = Math.max(tmin, Math.min(tz1, tz2));
    tmax = Math.min(tmax, Math.max(tz1, tz2));

    if (tmax >= Math.max(0, tmin) && tmin < closest) {
      closest = tmin;
    }
  };

  for (const b of layout.colliders) {
    testBox(b);
  }
  if (extraColliders) {
    for (const b of extraColliders) {
      testBox(b);
    }
  }
  if (layout.spiralStairs) {
    for (const st of layout.spiralStairs) {
      testBox({
        minX: st.cx - st.innerR,
        maxX: st.cx + st.innerR,
        minY: st.yBottom,
        maxY: st.yTop + 1.05,
        minZ: st.cz - st.innerR,
        maxZ: st.cz + st.innerR,
      });
    }
  }

  return closest;
}
