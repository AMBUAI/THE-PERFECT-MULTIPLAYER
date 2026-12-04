import { MapId, MapMetadata } from './types.ts';

export const MAPS_CATALOG: Record<MapId, MapMetadata> = {
  military_base: {
    id: 'military_base',
    name: 'Sector 4: Military Base',
    theme: 'Fortified barracks, armored motor pool, watchtowers, razor wire perimeters and central bunker.',
    description: 'A heavily fortified perimeter base with elevated watchtowers, vehicle depots, and an underground bunker.',
    size: 'large',
    halfExtent: 95,
    wallHeight: 8.5,
    fogColor: '#444d42',
    groundColor: '#3d4439',
    skyColor: '#6e7a68',
    lightIntensity: 1.2,
  },
  abandoned_city: {
    id: 'abandoned_city',
    name: 'District 9: Abandoned City',
    theme: 'Decaying concrete high-rises, collapsed roads, narrow sniper alleys and storefront interiors.',
    description: 'Expansive urban ruins where broken streets, apartments, and precinct halls provide flanking ambushes.',
    size: 'large',
    halfExtent: 93,
    wallHeight: 8.5,
    fogColor: '#3a3c3d',
    groundColor: '#303233',
    skyColor: '#5a6266',
    lightIntensity: 1.1,
  },
  desert_outpost: {
    id: 'desert_outpost',
    name: 'Al-Kharid: Desert Outpost',
    theme: 'Sun-bleached dunes, sandstone canyon walls, radar mast, supply tents and open sightlines.',
    description: 'Blistering desert compound with sandstone boulders, long sniper lanes, radar bay, and fortified redoubts.',
    size: 'large',
    halfExtent: 95,
    wallHeight: 8.5,
    fogColor: '#c49a6c',
    groundColor: '#bfa068',
    skyColor: '#e0c896',
    lightIntensity: 1.5,
  },
  dense_forest: {
    id: 'dense_forest',
    name: 'Blackwood: Dense Forest',
    theme: 'Towering pine canopy, misty tree lines, mossy boulders, ranger cabin and logging yard.',
    description: 'Expansive woodland compound with ranger cabins, timber logistics bay, watchtowers, and pine clearings.',
    size: 'large',
    halfExtent: 92,
    wallHeight: 8.5,
    fogColor: '#2b382d',
    groundColor: '#253026',
    skyColor: '#4d5d4d',
    lightIntensity: 0.95,
  },
  snow_base: {
    id: 'snow_base',
    name: 'Outpost Zero: Arctic Base',
    theme: 'Sub-zero blizzards, icy shipping containers, frozen radar domes and snow-drifted research wings.',
    description: 'Massive sub-zero stronghold with insulated research wings, cryo hangars, watchtowers, and arctic cover.',
    size: 'large',
    halfExtent: 93,
    wallHeight: 8.5,
    fogColor: '#6d8296',
    groundColor: '#7f93a6',
    skyColor: '#566f87',
    lightIntensity: 0.92,
  },
  army_trench: {
    id: 'army_trench',
    name: 'No Man\'s Land: Army Trench',
    theme: 'Zig-zag muddy trench lines, timber dugouts, casemate armory, firing steps and observation towers.',
    description: 'Full-scale battlefield sector with fortified timber dugouts, artillery casemates, and CQB trench mazes.',
    size: 'large',
    halfExtent: 92,
    wallHeight: 8.0,
    fogColor: '#423b32',
    groundColor: '#3b3228',
    skyColor: '#6e6255',
    lightIntensity: 1.0,
  },
  warehouse: {
    id: 'warehouse',
    name: 'Depot 12: Industrial Warehouse',
    theme: 'Multi-tiered steel pallet halls, shipping containers, overhead crane catwalks and loading docks.',
    description: 'Giant industrial complex with twin freight halls, container terminal, catwalks, and indoor crate mazes.',
    size: 'large',
    halfExtent: 90,
    wallHeight: 9.0,
    fogColor: '#33373b',
    groundColor: '#292b2e',
    skyColor: '#474d54',
    lightIntensity: 1.1,
  },
  destroyed_city: {
    id: 'destroyed_city',
    name: 'Grozny: Destroyed War City',
    theme: 'Artillery craters, shattered reinforced concrete buildings, scorched vehicle frames and fallen rubble.',
    description: 'High-intensity warzone with breached apartment shells, municipal halls, convoy wreckage, and sniper towers.',
    size: 'large',
    halfExtent: 94,
    wallHeight: 8.5,
    fogColor: '#423f40',
    groundColor: '#302e2f',
    skyColor: '#5c5758',
    lightIntensity: 1.15,
  },
  training_ground: {
    id: 'training_ground',
    name: 'Camp Bravo: Training Ground',
    theme: 'Clean tactical shooting lanes, pop-up target stations, modular kill-houses, drill towers and convoy course.',
    description: 'Full-scale military academy with breach barracks, ordnance hangar, CQB shoot-house, and firing lanes.',
    size: 'large',
    halfExtent: 91,
    wallHeight: 8.0,
    fogColor: '#4f574d',
    groundColor: '#454d42',
    skyColor: '#7a8576',
    lightIntensity: 1.3,
  },
  underground_bunker: {
    id: 'underground_bunker',
    name: 'Vault-07: Subterranean Complex',
    theme: 'Blast doors, fluorescent reactor rooms, subterranean corridors, coolant silos and puzzle-locked armory.',
    description: 'Massive subterranean facility with reactor wings, command bays, catwalk decks, and fortified vault.',
    size: 'large',
    halfExtent: 90,
    wallHeight: 9.5,
    fogColor: '#1e2124',
    groundColor: '#1c1d1f',
    skyColor: '#2f343a',
    lightIntensity: 0.9,
  },
};

export const ALL_MAP_IDS: MapId[] = [
  'military_base',
  'abandoned_city',
  'desert_outpost',
  'dense_forest',
  'snow_base',
  'army_trench',
  'warehouse',
  'destroyed_city',
  'training_ground',
  'underground_bunker',
];

/**
 * Resolves the leading/selected map from active player votes.
 * Picks the map with the highest vote count. On ties, prefers `preferredMap`
 * (e.g. the newly cast vote) if tied for first, otherwise `fallbackMap` if tied,
 * otherwise the first tied map in catalog order.
 */
export function resolveWinningMap(
  mapVotes?: Record<string, MapId | string>,
  fallbackMap: MapId = 'military_base',
  preferredMap?: MapId,
  randomTieBreak: boolean = false
): MapId {
  const safeFallback: MapId = ALL_MAP_IDS.includes(fallbackMap) ? fallbackMap : 'military_base';
  if (!mapVotes) return safeFallback;

  const counts: Record<string, number> = {};
  let maxVotes = 0;

  for (const voted of Object.values(mapVotes)) {
    if (ALL_MAP_IDS.includes(voted as MapId)) {
      counts[voted] = (counts[voted] || 0) + 1;
      if (counts[voted] > maxVotes) {
        maxVotes = counts[voted];
      }
    }
  }

  if (maxVotes === 0) return safeFallback;

  const tiedLeaders = ALL_MAP_IDS.filter((id) => counts[id] === maxVotes);
  if (randomTieBreak && tiedLeaders.length > 1) {
    return tiedLeaders[Math.floor(Math.random() * tiedLeaders.length)];
  }
  if (preferredMap && tiedLeaders.includes(preferredMap)) {
    return preferredMap;
  }
  if (tiedLeaders.includes(safeFallback)) {
    return safeFallback;
  }
  return tiedLeaders[0] || safeFallback;
}

