import { FoodItemDef, WeaponAttachmentId, WeaponData } from './types.ts';

export const WEAPON_CATALOG: Record<string, WeaponData> = {
  // 1. Assault Rifles
  m4a1: {
    id: 'm4a1',
    name: 'M4A1 Carbine',
    category: 'assault_rifle',
    rarity: 'uncommon',
    damage: 32,
    headshotMultiplier: 2.2,
    fireRate: 750,
    magazineSize: 30,
    reserveAmmo: 120,
    reloadTime: 2.1,
    recoil: 0.22,
    spread: 0.02,
    range: 120,
    bulletSpeed: 380,
    isAutomatic: true,
    description: 'Versatile military-standard carbine with balanced fire rate and controllable recoil.',
  },
  ak103: {
    id: 'ak103',
    name: 'AK-103 Assault',
    category: 'assault_rifle',
    rarity: 'rare',
    damage: 42,
    headshotMultiplier: 2.2,
    fireRate: 600,
    magazineSize: 30,
    reserveAmmo: 120,
    reloadTime: 2.4,
    recoil: 0.35,
    spread: 0.028,
    range: 110,
    bulletSpeed: 360,
    isAutomatic: true,
    description: 'Heavy 7.62mm modern assault rifle boasting stopping power at mid-ranges.',
  },
  hk416: {
    id: 'hk416',
    name: 'HK416 Special',
    category: 'assault_rifle',
    rarity: 'epic',
    damage: 35,
    headshotMultiplier: 2.3,
    fireRate: 850,
    magazineSize: 30,
    reserveAmmo: 120,
    reloadTime: 1.9,
    recoil: 0.18,
    spread: 0.016,
    range: 130,
    bulletSpeed: 400,
    isAutomatic: true,
    description: 'Tier-one piston-driven rifle with surgical precision and blistering rate of fire.',
  },
  scar_l: {
    id: 'scar_l',
    name: 'FN SCAR-L',
    category: 'assault_rifle',
    rarity: 'rare',
    damage: 38,
    headshotMultiplier: 2.2,
    fireRate: 625,
    magazineSize: 30,
    reserveAmmo: 120,
    reloadTime: 2.2,
    recoil: 0.24,
    spread: 0.018,
    range: 125,
    bulletSpeed: 390,
    isAutomatic: true,
    description: 'Rugged modular combat rifle known for exceptional group tightness.',
  },
  famas: {
    id: 'famas',
    name: 'FAMAS F1 Bullpup',
    category: 'assault_rifle',
    rarity: 'uncommon',
    damage: 29,
    headshotMultiplier: 2.1,
    fireRate: 900,
    magazineSize: 25,
    reserveAmmo: 100,
    reloadTime: 2.3,
    recoil: 0.28,
    spread: 0.024,
    range: 100,
    bulletSpeed: 370,
    isAutomatic: true,
    description: 'Bullpup configuration yielding high burst capability in tight corridors.',
  },
  akm: {
    id: 'akm',
    name: 'AKM Assault Rifle',
    category: 'assault_rifle',
    rarity: 'rare',
    damage: 44,
    headshotMultiplier: 2.2,
    fireRate: 600,
    magazineSize: 30,
    reserveAmmo: 120,
    reloadTime: 2.4,
    recoil: 0.36,
    spread: 0.029,
    range: 112,
    bulletSpeed: 365,
    isAutomatic: true,
    description: 'Classic stamped-receiver 7.62x39mm assault rifle delivering heavy stopping power.',
  },
  m16a4: {
    id: 'm16a4',
    name: 'M16A4 Rifle',
    category: 'assault_rifle',
    rarity: 'rare',
    damage: 34,
    headshotMultiplier: 2.3,
    fireRate: 700,
    magazineSize: 30,
    reserveAmmo: 120,
    reloadTime: 2.0,
    recoil: 0.19,
    spread: 0.015,
    range: 140,
    bulletSpeed: 410,
    isAutomatic: true,
    burstCount: 3,
    description: 'Full-length 20-inch barrel service rifle prized for crisp mid-to-long range accuracy.',
  },
  aug_a3: {
    id: 'aug_a3',
    name: 'Steyr AUG A3',
    category: 'assault_rifle',
    rarity: 'epic',
    damage: 34,
    headshotMultiplier: 2.2,
    fireRate: 740,
    magazineSize: 30,
    reserveAmmo: 120,
    reloadTime: 2.1,
    recoil: 0.17,
    spread: 0.016,
    range: 132,
    bulletSpeed: 405,
    isAutomatic: true,
    description: 'Modular Austrian bullpup with rail-mounted optics and balanced full-auto control.',
  },
  g36c: {
    id: 'g36c',
    name: 'HK G36C',
    category: 'assault_rifle',
    rarity: 'epic',
    damage: 33,
    headshotMultiplier: 2.2,
    fireRate: 800,
    magazineSize: 30,
    reserveAmmo: 120,
    reloadTime: 1.9,
    recoil: 0.18,
    spread: 0.017,
    range: 122,
    bulletSpeed: 390,
    isAutomatic: true,
    description: 'Compact polymer special-operations carbine combining rapid handling with low recoil.',
  },
  qbz95: {
    id: 'qbz95',
    name: 'QBZ-95',
    category: 'assault_rifle',
    rarity: 'rare',
    damage: 33,
    headshotMultiplier: 2.2,
    fireRate: 680,
    magazineSize: 30,
    reserveAmmo: 120,
    reloadTime: 2.2,
    recoil: 0.21,
    spread: 0.019,
    range: 120,
    bulletSpeed: 385,
    isAutomatic: true,
    description: 'Compact 5.8mm bullpup service rifle engineered for high velocity and maneuverability.',
  },
  galil_ace32: {
    id: 'galil_ace32',
    name: 'Galil ACE 32',
    category: 'assault_rifle',
    rarity: 'uncommon',
    damage: 39,
    headshotMultiplier: 2.2,
    fireRate: 650,
    magazineSize: 30,
    reserveAmmo: 120,
    reloadTime: 2.3,
    recoil: 0.29,
    spread: 0.023,
    range: 115,
    bulletSpeed: 370,
    isAutomatic: true,
    description: 'Modernized 7.62mm assault platform pairing rugged reliability with railed ergonomics.',
  },
  fnc: {
    id: 'fnc',
    name: 'FN FNC',
    category: 'assault_rifle',
    rarity: 'uncommon',
    damage: 31,
    headshotMultiplier: 2.1,
    fireRate: 700,
    magazineSize: 30,
    reserveAmmo: 120,
    reloadTime: 2.1,
    recoil: 0.22,
    spread: 0.021,
    range: 118,
    bulletSpeed: 378,
    isAutomatic: true,
    description: 'Dependable folding-stock 5.56mm NATO rifle built for sustained all-weather skirmishes.',
  },

  // 2. Submachine Guns
  mp5: {
    id: 'mp5',
    name: 'MP5 Tactical',
    category: 'smg',
    rarity: 'common',
    damage: 26,
    headshotMultiplier: 2.0,
    fireRate: 800,
    magazineSize: 30,
    reserveAmmo: 150,
    reloadTime: 1.8,
    recoil: 0.15,
    spread: 0.025,
    range: 70,
    bulletSpeed: 320,
    isAutomatic: true,
    description: 'Smooth roller-delayed submachine gun perfect for aggressive room clearing.',
  },
  ump45: {
    id: 'ump45',
    name: 'UMP-45',
    category: 'smg',
    rarity: 'uncommon',
    damage: 36,
    headshotMultiplier: 2.0,
    fireRate: 600,
    magazineSize: 25,
    reserveAmmo: 125,
    reloadTime: 1.9,
    recoil: 0.22,
    spread: 0.028,
    range: 65,
    bulletSpeed: 300,
    isAutomatic: true,
    description: '.45 ACP heavy hitting submachine gun with high flinch capability.',
  },
  p90: {
    id: 'p90',
    name: 'P90 PDW',
    category: 'smg',
    rarity: 'rare',
    damage: 24,
    headshotMultiplier: 2.1,
    fireRate: 950,
    magazineSize: 50,
    reserveAmmo: 150,
    reloadTime: 2.6,
    recoil: 0.16,
    spread: 0.028,
    range: 80,
    bulletSpeed: 340,
    isAutomatic: true,
    description: 'Massive 50-round horizontal magazine and armor-piercing 5.7mm rounds.',
  },
  pp19: {
    id: 'pp19',
    name: 'PP-19 Vityaz',
    category: 'smg',
    rarity: 'uncommon',
    damage: 28,
    headshotMultiplier: 2.0,
    fireRate: 720,
    magazineSize: 30,
    reserveAmmo: 120,
    reloadTime: 2.0,
    recoil: 0.18,
    spread: 0.026,
    range: 75,
    bulletSpeed: 310,
    isAutomatic: true,
    description: 'Eastern-bloc 9mm assault platform modified for close-quarter tactical raids.',
  },
  kriss_vector: {
    id: 'kriss_vector',
    name: 'KRISS Vector Super V',
    category: 'smg',
    rarity: 'legendary',
    damage: 27,
    headshotMultiplier: 2.2,
    fireRate: 1100,
    magazineSize: 33,
    reserveAmmo: 132,
    reloadTime: 1.7,
    recoil: 0.12,
    spread: 0.02,
    range: 70,
    bulletSpeed: 350,
    isAutomatic: true,
    description: 'Down-angled recoil mitigation mechanism giving laser-like point-blank destruction.',
  },
  uzi: {
    id: 'uzi',
    name: 'Uzi',
    category: 'smg',
    rarity: 'common',
    damage: 24,
    headshotMultiplier: 2.0,
    fireRate: 650,
    magazineSize: 32,
    reserveAmmo: 128,
    reloadTime: 1.8,
    recoil: 0.18,
    spread: 0.032,
    range: 62,
    bulletSpeed: 300,
    isAutomatic: true,
    description: 'Iconic compact open-bolt submachine gun favoring agile close-quarters strafing.',
  },
  mp7: {
    id: 'mp7',
    name: 'MP7',
    category: 'smg',
    rarity: 'epic',
    damage: 27,
    headshotMultiplier: 2.2,
    fireRate: 950,
    magazineSize: 40,
    reserveAmmo: 160,
    reloadTime: 1.7,
    recoil: 0.14,
    spread: 0.019,
    range: 85,
    bulletSpeed: 360,
    isAutomatic: true,
    description: 'High-velocity 4.6mm personal defense weapon shredding targets with razor precision.',
  },
  mac10: {
    id: 'mac10',
    name: 'MAC-10',
    category: 'smg',
    rarity: 'uncommon',
    damage: 25,
    headshotMultiplier: 2.0,
    fireRate: 1090,
    magazineSize: 30,
    reserveAmmo: 120,
    reloadTime: 1.8,
    recoil: 0.25,
    spread: 0.036,
    range: 55,
    bulletSpeed: 295,
    isAutomatic: true,
    description: 'Pocket bullet hose dumping .45 ACP magazines in a blinding close-range burst.',
  },
  pp19_bizon: {
    id: 'pp19_bizon',
    name: 'PP-19 Bizon',
    category: 'smg',
    rarity: 'rare',
    damage: 25,
    headshotMultiplier: 2.0,
    fireRate: 700,
    magazineSize: 64,
    reserveAmmo: 192,
    reloadTime: 2.5,
    recoil: 0.17,
    spread: 0.026,
    range: 74,
    bulletSpeed: 315,
    isAutomatic: true,
    description: 'Helical 64-round under-barrel magazine engineered for non-stop squad room clearing.',
  },
  scorpion_evo3: {
    id: 'scorpion_evo3',
    name: 'CZ Scorpion EVO 3',
    category: 'smg',
    rarity: 'epic',
    damage: 29,
    headshotMultiplier: 2.1,
    fireRate: 1050,
    magazineSize: 30,
    reserveAmmo: 150,
    reloadTime: 1.6,
    recoil: 0.15,
    spread: 0.021,
    range: 78,
    bulletSpeed: 345,
    isAutomatic: true,
    description: 'Crisp modern 9mm carbine-style SMG boasting blistering cycle rate and fast reloads.',
  },

  // 3. Shotguns
  remington870: {
    id: 'remington870',
    name: 'Remington 870 Express',
    category: 'shotgun',
    rarity: 'common',
    damage: 18, // per pellet
    headshotMultiplier: 1.8,
    fireRate: 75,
    magazineSize: 6,
    reserveAmmo: 36,
    reloadTime: 2.8,
    recoil: 0.55,
    spread: 0.08,
    range: 35,
    bulletSpeed: 280,
    isAutomatic: false,
    pellets: 8,
    description: 'Classic pump-action 12-gauge shotgun devastating at point-blank range.',
  },
  benelli_m4: {
    id: 'benelli_m4',
    name: 'Benelli M4 Super 90',
    category: 'shotgun',
    rarity: 'rare',
    damage: 16,
    headshotMultiplier: 1.8,
    fireRate: 200,
    magazineSize: 8,
    reserveAmmo: 40,
    reloadTime: 3.0,
    recoil: 0.48,
    spread: 0.075,
    range: 40,
    bulletSpeed: 290,
    isAutomatic: false,
    pellets: 8,
    description: 'Auto-regulating gas-operated semi-automatic combat shotgun.',
  },
  keltec_ksg: {
    id: 'keltec_ksg',
    name: 'Kel-Tec KSG Dual-Tube',
    category: 'shotgun',
    rarity: 'epic',
    damage: 17,
    headshotMultiplier: 1.9,
    fireRate: 90,
    magazineSize: 14,
    reserveAmmo: 42,
    reloadTime: 3.6,
    recoil: 0.5,
    spread: 0.07,
    range: 42,
    bulletSpeed: 300,
    isAutomatic: false,
    pellets: 9,
    description: 'Twin-tube bullpup holding an overwhelming 14 rounds of buckshot.',
  },
  spas12: {
    id: 'spas12',
    name: 'SPAS-12',
    category: 'shotgun',
    rarity: 'epic',
    damage: 19,
    headshotMultiplier: 1.9,
    fireRate: 185,
    magazineSize: 8,
    reserveAmmo: 40,
    reloadTime: 3.1,
    recoil: 0.52,
    spread: 0.068,
    range: 42,
    bulletSpeed: 305,
    isAutomatic: false,
    pellets: 9,
    description: 'Legendary dual-mode Italian combat shotgun delivering bone-rattling buckshot volleys.',
  },
  saiga12: {
    id: 'saiga12',
    name: 'Saiga-12',
    category: 'shotgun',
    rarity: 'rare',
    damage: 15,
    headshotMultiplier: 1.8,
    fireRate: 240,
    magazineSize: 8,
    reserveAmmo: 40,
    reloadTime: 2.3,
    recoil: 0.46,
    spread: 0.078,
    range: 38,
    bulletSpeed: 290,
    isAutomatic: true,
    pellets: 8,
    description: 'Kalashnikov-pattern magazine-fed 12-gauge shotgun built for rapid bunker breaches.',
  },
  mossberg500: {
    id: 'mossberg500',
    name: 'Mossberg 500',
    category: 'shotgun',
    rarity: 'uncommon',
    damage: 18,
    headshotMultiplier: 1.85,
    fireRate: 80,
    magazineSize: 6,
    reserveAmmo: 36,
    reloadTime: 2.7,
    recoil: 0.53,
    spread: 0.075,
    range: 38,
    bulletSpeed: 285,
    isAutomatic: false,
    pellets: 8,
    description: 'Dependable pump-action tactical cruiser with crisp tight buckshot patterns.',
  },

  // 4. Sniper Rifles
  awm: {
    id: 'awm',
    name: 'AWM .338 Magnum',
    category: 'sniper',
    rarity: 'legendary',
    damage: 120,
    headshotMultiplier: 2.5,
    fireRate: 40,
    magazineSize: 5,
    reserveAmmo: 25,
    reloadTime: 3.2,
    recoil: 0.7,
    spread: 0.002,
    range: 250,
    bulletSpeed: 600,
    isAutomatic: false,
    description: 'Extreme-range bolt action precision rifle. One shot to head eliminates target instantly.',
  },
  barrett_m82: {
    id: 'barrett_m82',
    name: 'Barrett M82 .50 Cal',
    category: 'sniper',
    rarity: 'legendary',
    damage: 135,
    headshotMultiplier: 2.5,
    fireRate: 60,
    magazineSize: 10,
    reserveAmmo: 30,
    reloadTime: 3.8,
    recoil: 0.85,
    spread: 0.005,
    range: 280,
    bulletSpeed: 650,
    isAutomatic: false,
    description: 'Anti-materiel semi-automatic rifle capable of punching through reinforced cover.',
  },
  m24: {
    id: 'm24',
    name: 'M24 Sniper Weapon System',
    category: 'sniper',
    rarity: 'rare',
    damage: 95,
    headshotMultiplier: 2.5,
    fireRate: 48,
    magazineSize: 5,
    reserveAmmo: 30,
    reloadTime: 2.7,
    recoil: 0.55,
    spread: 0.003,
    range: 220,
    bulletSpeed: 550,
    isAutomatic: false,
    description: 'Standard military scout sniper rifle with fast cycle and high velocity.',
  },
  kar98k: {
    id: 'kar98k',
    name: 'Karabiner 98k',
    category: 'sniper',
    rarity: 'rare',
    damage: 98,
    headshotMultiplier: 2.6,
    fireRate: 45,
    magazineSize: 5,
    reserveAmmo: 30,
    reloadTime: 2.8,
    recoil: 0.58,
    spread: 0.0025,
    range: 230,
    bulletSpeed: 560,
    isAutomatic: false,
    description: 'Classic 7.92mm Mauser bolt-action precision rifle with lethal headshot multipliers.',
  },
  mosin_nagant: {
    id: 'mosin_nagant',
    name: 'Mosin-Nagant',
    category: 'sniper',
    rarity: 'uncommon',
    damage: 88,
    headshotMultiplier: 2.5,
    fireRate: 44,
    magazineSize: 5,
    reserveAmmo: 30,
    reloadTime: 2.9,
    recoil: 0.6,
    spread: 0.004,
    range: 215,
    bulletSpeed: 530,
    isAutomatic: false,
    description: 'Hard-hitting 7.62x54mmR bolt-action workhorse prized for rugged long-range punch.',
  },
  l96a1: {
    id: 'l96a1',
    name: 'Accuracy International L96A1',
    category: 'sniper',
    rarity: 'epic',
    damage: 112,
    headshotMultiplier: 2.5,
    fireRate: 44,
    magazineSize: 10,
    reserveAmmo: 30,
    reloadTime: 2.9,
    recoil: 0.62,
    spread: 0.002,
    range: 245,
    bulletSpeed: 590,
    isAutomatic: false,
    description: 'Iconic green-chassis precision sniper rifle built for cold-bore pinpoint dominance.',
  },

  // 5. Light Machine Guns
  m249: {
    id: 'm249',
    name: 'M249 SAW Belt-Fed',
    category: 'lmg',
    rarity: 'rare',
    damage: 33,
    headshotMultiplier: 2.0,
    fireRate: 780,
    magazineSize: 100,
    reserveAmmo: 200,
    reloadTime: 4.8,
    recoil: 0.38,
    spread: 0.035,
    range: 130,
    bulletSpeed: 380,
    isAutomatic: true,
    description: 'Belt-fed squad automatic weapon engineered to provide relentless suppression fire.',
  },
  pkm: {
    id: 'pkm',
    name: 'PKM Heavy Machine Gun',
    category: 'lmg',
    rarity: 'epic',
    damage: 44,
    headshotMultiplier: 2.1,
    fireRate: 650,
    magazineSize: 100,
    reserveAmmo: 200,
    reloadTime: 5.2,
    recoil: 0.45,
    spread: 0.04,
    range: 140,
    bulletSpeed: 390,
    isAutomatic: true,
    description: 'Rugged Soviet-era machine gun with unmatched penetration against enemy positions.',
  },
  m60: {
    id: 'm60',
    name: 'M60 "The Pig"',
    category: 'lmg',
    rarity: 'rare',
    damage: 45,
    headshotMultiplier: 2.0,
    fireRate: 550,
    magazineSize: 100,
    reserveAmmo: 200,
    reloadTime: 5.0,
    recoil: 0.42,
    spread: 0.038,
    range: 135,
    bulletSpeed: 375,
    isAutomatic: true,
    description: 'Thumping 7.62mm classic sustained fire weapon with high stopping impact.',
  },
  dp28: {
    id: 'dp28',
    name: 'DP-28',
    category: 'lmg',
    rarity: 'rare',
    damage: 46,
    headshotMultiplier: 2.1,
    fireRate: 550,
    magazineSize: 47,
    reserveAmmo: 141,
    reloadTime: 3.9,
    recoil: 0.36,
    spread: 0.032,
    range: 135,
    bulletSpeed: 380,
    isAutomatic: true,
    description: 'Top-pan-fed 7.62x54mmR light machine gun with surprisingly steady horizontal recoil.',
  },
  rpk: {
    id: 'rpk',
    name: 'RPK',
    category: 'lmg',
    rarity: 'uncommon',
    damage: 40,
    headshotMultiplier: 2.1,
    fireRate: 600,
    magazineSize: 45,
    reserveAmmo: 180,
    reloadTime: 3.1,
    recoil: 0.34,
    spread: 0.03,
    range: 128,
    bulletSpeed: 375,
    isAutomatic: true,
    description: 'Heavy-barrel squad support Kalashnikov offering fast reloads and rifle-like handling.',
  },
  mg3: {
    id: 'mg3',
    name: 'MG3',
    category: 'lmg',
    rarity: 'epic',
    damage: 36,
    headshotMultiplier: 2.0,
    fireRate: 1100,
    magazineSize: 100,
    reserveAmmo: 200,
    reloadTime: 5.1,
    recoil: 0.44,
    spread: 0.038,
    range: 140,
    bulletSpeed: 400,
    isAutomatic: true,
    description: 'Blistering 1100 RPM general-purpose belt-fed machine gun capable of shredding squads.',
  },

  // 6. Pistols
  glock17: {
    id: 'glock17',
    name: 'Glock 17 Tactical',
    category: 'pistol',
    rarity: 'common',
    damage: 25,
    headshotMultiplier: 2.2,
    fireRate: 450,
    magazineSize: 17,
    reserveAmmo: 68,
    reloadTime: 1.4,
    recoil: 0.14,
    spread: 0.02,
    range: 50,
    bulletSpeed: 310,
    isAutomatic: false,
    description: 'Trusty starter sidearm with generous magazine and fast draw speed.',
  },
  beretta_m9: {
    id: 'beretta_m9',
    name: 'Beretta M9 Military',
    category: 'pistol',
    rarity: 'common',
    damage: 26,
    headshotMultiplier: 2.2,
    fireRate: 420,
    magazineSize: 15,
    reserveAmmo: 60,
    reloadTime: 1.5,
    recoil: 0.16,
    spread: 0.018,
    range: 55,
    bulletSpeed: 320,
    isAutomatic: false,
    description: 'Standard military sidearm offering smooth trigger reset and dependable cycling.',
  },
  desert_eagle: {
    id: 'desert_eagle',
    name: 'Desert Eagle .50 AE',
    category: 'pistol',
    rarity: 'rare',
    damage: 68,
    headshotMultiplier: 2.5,
    fireRate: 240,
    magazineSize: 7,
    reserveAmmo: 35,
    reloadTime: 2.1,
    recoil: 0.65,
    spread: 0.03,
    range: 65,
    bulletSpeed: 370,
    isAutomatic: false,
    description: 'Hand cannon firing mammoth .50 Action Express rounds. High recoil, lethal.',
  },
  sig_p226: {
    id: 'sig_p226',
    name: 'SIG P226 Navy',
    category: 'pistol',
    rarity: 'uncommon',
    damage: 28,
    headshotMultiplier: 2.2,
    fireRate: 440,
    magazineSize: 15,
    reserveAmmo: 60,
    reloadTime: 1.4,
    recoil: 0.15,
    spread: 0.017,
    range: 55,
    bulletSpeed: 325,
    isAutomatic: false,
    description: 'Naval special warfare pistol tuned for rapid target engagement.',
  },
  m1911: {
    id: 'm1911',
    name: 'Colt M1911',
    category: 'pistol',
    rarity: 'uncommon',
    damage: 38,
    headshotMultiplier: 2.3,
    fireRate: 340,
    magazineSize: 7,
    reserveAmmo: 42,
    reloadTime: 1.5,
    recoil: 0.24,
    spread: 0.019,
    range: 52,
    bulletSpeed: 315,
    isAutomatic: false,
    description: 'Time-tested .45 ACP single-stack sidearm packing crisp close-range stopping power.',
  },
  five_seven: {
    id: 'five_seven',
    name: 'FN Five-seveN',
    category: 'pistol',
    rarity: 'rare',
    damage: 30,
    headshotMultiplier: 2.3,
    fireRate: 460,
    magazineSize: 20,
    reserveAmmo: 80,
    reloadTime: 1.4,
    recoil: 0.13,
    spread: 0.014,
    range: 65,
    bulletSpeed: 365,
    isAutomatic: false,
    description: 'Flat-shooting 5.7x28mm tactical pistol with a 20-round magazine and tight grouping.',
  },
  cz75: {
    id: 'cz75',
    name: 'CZ 75',
    category: 'pistol',
    rarity: 'common',
    damage: 27,
    headshotMultiplier: 2.2,
    fireRate: 430,
    magazineSize: 16,
    reserveAmmo: 64,
    reloadTime: 1.45,
    recoil: 0.15,
    spread: 0.018,
    range: 52,
    bulletSpeed: 315,
    isAutomatic: false,
    description: 'All-steel ergonomic 9mm service pistol celebrated for natural pointability.',
  },
  tt33: {
    id: 'tt33',
    name: 'Tokarev TT-33',
    category: 'pistol',
    rarity: 'uncommon',
    damage: 34,
    headshotMultiplier: 2.2,
    fireRate: 380,
    magazineSize: 8,
    reserveAmmo: 48,
    reloadTime: 1.5,
    recoil: 0.21,
    spread: 0.02,
    range: 58,
    bulletSpeed: 350,
    isAutomatic: false,
    description: 'High-velocity 7.62x25mm military sidearm with snappy muzzle speed.',
  },

  // 7. Melee Weapons
  combat_knife: {
    id: 'combat_knife',
    name: 'Combat Knife',
    category: 'melee',
    rarity: 'common',
    damage: 55,
    headshotMultiplier: 2.0,
    fireRate: 110,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadTime: 0.1,
    recoil: 0.05,
    spread: 0.0,
    range: 2.8,
    bulletSpeed: 100,
    isAutomatic: false,
    description: 'Razor-sharp serrated tactical blade for instant silent takedowns.',
  },
  tactical_hatchet: {
    id: 'tactical_hatchet',
    name: 'Tactical Hatchet',
    category: 'melee',
    rarity: 'uncommon',
    damage: 75,
    headshotMultiplier: 2.0,
    fireRate: 85,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadTime: 0.1,
    recoil: 0.08,
    spread: 0.0,
    range: 3.0,
    bulletSpeed: 100,
    isAutomatic: false,
    description: 'Weighted breaching axe capable of smashing wooden barricades and enemy armor.',
  },
  folding_shovel: {
    id: 'folding_shovel',
    name: 'Entrenching Shovel',
    category: 'melee',
    rarity: 'uncommon',
    damage: 65,
    headshotMultiplier: 2.0,
    fireRate: 90,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadTime: 0.1,
    recoil: 0.06,
    spread: 0.0,
    range: 3.1,
    bulletSpeed: 100,
    isAutomatic: false,
    description: 'Rugged military steel shovel sharpened on both edges.',
  },
  bayonet: {
    id: 'bayonet',
    name: 'M9 Bayonet',
    category: 'melee',
    rarity: 'rare',
    damage: 60,
    headshotMultiplier: 2.2,
    fireRate: 105,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadTime: 0.1,
    recoil: 0.05,
    spread: 0.0,
    range: 2.9,
    bulletSpeed: 100,
    isAutomatic: false,
    description: 'Reinforced spear-point blade with rapid thrust recovery.',
  },
  crowbar: {
    id: 'crowbar',
    name: 'Titanium Crowbar',
    category: 'melee',
    rarity: 'common',
    damage: 50,
    headshotMultiplier: 1.8,
    fireRate: 95,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadTime: 0.1,
    recoil: 0.07,
    spread: 0.0,
    range: 3.2,
    bulletSpeed: 100,
    isAutomatic: false,
    description: 'Heavy prying tool effective for bludgeoning opponents and breaching crates.',
  },
  kukri: {
    id: 'kukri',
    name: 'Gurkha Kukri / Khukuri',
    category: 'melee',
    rarity: 'epic',
    damage: 80,
    headshotMultiplier: 2.2,
    fireRate: 95,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadTime: 0.1,
    recoil: 0.07,
    spread: 0.0,
    range: 3.1,
    bulletSpeed: 100,
    isAutomatic: false,
    description: 'Forward-curved Nepalese Gurkha blade delivering devastating chopping strikes.',
  },
  kora: {
    id: 'kora',
    name: 'Kora Sword',
    category: 'melee',
    rarity: 'legendary',
    damage: 92,
    headshotMultiplier: 2.3,
    fireRate: 82,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadTime: 0.1,
    recoil: 0.08,
    spread: 0.0,
    range: 3.5,
    bulletSpeed: 100,
    isAutomatic: false,
    description: 'Distinctive broad-tipped Himalayan battle sword forged for sweeping cleaves.',
  },
  khunda: {
    id: 'khunda',
    name: 'Khunda Sword',
    category: 'melee',
    rarity: 'epic',
    damage: 85,
    headshotMultiplier: 2.1,
    fireRate: 86,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadTime: 0.1,
    recoil: 0.08,
    spread: 0.0,
    range: 3.4,
    bulletSpeed: 100,
    isAutomatic: false,
    description: 'Heavy flared-tip ceremonial battle blade carrying tremendous close-combat momentum.',
  },
  khadga: {
    id: 'khadga',
    name: 'Khadga Sword',
    category: 'melee',
    rarity: 'legendary',
    damage: 94,
    headshotMultiplier: 2.3,
    fireRate: 84,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadTime: 0.1,
    recoil: 0.08,
    spread: 0.0,
    range: 3.5,
    bulletSpeed: 100,
    isAutomatic: false,
    description: 'Double-edged Himalayan warrior sword balanced for lethal thrusts and slashes.',
  },
  katana: {
    id: 'katana',
    name: 'Japanese Katana',
    category: 'melee',
    rarity: 'legendary',
    damage: 90,
    headshotMultiplier: 2.4,
    fireRate: 92,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadTime: 0.1,
    recoil: 0.06,
    spread: 0.0,
    range: 3.6,
    bulletSpeed: 100,
    isAutomatic: false,
    description: 'Razor-honed curved Japanese longblade boasting unmatched reach and lightning slashes.',
  },
  wakizashi: {
    id: 'wakizashi',
    name: 'Wakizashi',
    category: 'melee',
    rarity: 'epic',
    damage: 76,
    headshotMultiplier: 2.2,
    fireRate: 104,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadTime: 0.1,
    recoil: 0.05,
    spread: 0.0,
    range: 3.2,
    bulletSpeed: 100,
    isAutomatic: false,
    description: 'Agile curved companion short sword built for rapid indoor corridor engagements.',
  },
  tanto: {
    id: 'tanto',
    name: 'Japanese Tanto',
    category: 'melee',
    rarity: 'rare',
    damage: 66,
    headshotMultiplier: 2.3,
    fireRate: 115,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadTime: 0.1,
    recoil: 0.04,
    spread: 0.0,
    range: 2.85,
    bulletSpeed: 100,
    isAutomatic: false,
    description: 'Reinforced armor-piercing chisel-tip dagger with blinding thrust recovery.',
  },
  dao: {
    id: 'dao',
    name: 'Chinese Dao Sword',
    category: 'melee',
    rarity: 'epic',
    damage: 82,
    headshotMultiplier: 2.2,
    fireRate: 90,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadTime: 0.1,
    recoil: 0.07,
    spread: 0.0,
    range: 3.45,
    bulletSpeed: 100,
    isAutomatic: false,
    description: 'Broad single-edged Chinese sabre crafted for fluid, relentless slashing arcs.',
  },
  machete: {
    id: 'machete',
    name: 'Machete',
    category: 'melee',
    rarity: 'uncommon',
    damage: 68,
    headshotMultiplier: 2.0,
    fireRate: 98,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadTime: 0.1,
    recoil: 0.06,
    spread: 0.0,
    range: 3.25,
    bulletSpeed: 100,
    isAutomatic: false,
    description: 'Tough steel utility blade ideal for close-quarters bushcraft and rapid chops.',
  },
  bolo: {
    id: 'bolo',
    name: 'Filipino Bolo',
    category: 'melee',
    rarity: 'rare',
    damage: 74,
    headshotMultiplier: 2.1,
    fireRate: 94,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadTime: 0.1,
    recoil: 0.07,
    spread: 0.0,
    range: 3.25,
    bulletSpeed: 100,
    isAutomatic: false,
    description: 'Weight-forward belly blade engineered for deep, decisive close-combat strikes.',
  },

  // 8. Grenades and Explosives
  frag_grenade: {
    id: 'frag_grenade',
    name: 'M67 Frag Grenade',
    category: 'grenade',
    rarity: 'rare',
    damage: 130,
    headshotMultiplier: 1.0,
    fireRate: 40,
    magazineSize: 1,
    reserveAmmo: 3,
    reloadTime: 1.2,
    recoil: 0.1,
    spread: 0.0,
    range: 45,
    bulletSpeed: 30,
    isAutomatic: false,
    splashRadius: 7.5,
    description: 'High-explosive fragmentation grenade clearing rooms with shrapnel.',
  },
  smoke_grenade: {
    id: 'smoke_grenade',
    name: 'M18 Smoke Screen',
    category: 'grenade',
    rarity: 'uncommon',
    damage: 5,
    headshotMultiplier: 1.0,
    fireRate: 40,
    magazineSize: 1,
    reserveAmmo: 3,
    reloadTime: 1.2,
    recoil: 0.1,
    spread: 0.0,
    range: 45,
    bulletSpeed: 30,
    isAutomatic: false,
    splashRadius: 10,
    description: 'Dense aerosol smoke providing concealment across open terrain.',
  },
  flash_grenade: {
    id: 'flash_grenade',
    name: 'M84 Flashbang Stun',
    category: 'grenade',
    rarity: 'uncommon',
    damage: 15,
    headshotMultiplier: 1.0,
    fireRate: 40,
    magazineSize: 1,
    reserveAmmo: 3,
    reloadTime: 1.2,
    recoil: 0.1,
    spread: 0.0,
    range: 45,
    bulletSpeed: 30,
    isAutomatic: false,
    splashRadius: 8,
    description: 'Deafening concussion flash that disorients and disrupts vision.',
  },

  // 9. Designated Marksman Rifles (DMRs)
  m14_ebr: {
    id: 'm14_ebr',
    name: 'Mk 14 EBR Mod 1',
    category: 'dmr',
    rarity: 'rare',
    damage: 62,
    headshotMultiplier: 2.4,
    fireRate: 350,
    magazineSize: 20,
    reserveAmmo: 80,
    reloadTime: 2.4,
    recoil: 0.42,
    spread: 0.008,
    range: 170,
    bulletSpeed: 480,
    isAutomatic: false,
    description: 'Enhanced battle rifle in modern aluminum chassis, supreme at mid-to-long ranges.',
  },
  sr25: {
    id: 'sr25',
    name: 'SR-25 Match Sniper',
    category: 'dmr',
    rarity: 'epic',
    damage: 72,
    headshotMultiplier: 2.4,
    fireRate: 280,
    magazineSize: 20,
    reserveAmmo: 80,
    reloadTime: 2.3,
    recoil: 0.38,
    spread: 0.006,
    range: 190,
    bulletSpeed: 500,
    isAutomatic: false,
    description: 'Match-grade semi-automatic sniper platform delivering two-tap body eliminations.',
  },
  svd: {
    id: 'svd',
    name: 'Dragunov SVD Sniper',
    category: 'dmr',
    rarity: 'rare',
    damage: 68,
    headshotMultiplier: 2.4,
    fireRate: 300,
    magazineSize: 10,
    reserveAmmo: 50,
    reloadTime: 2.6,
    recoil: 0.46,
    spread: 0.007,
    range: 180,
    bulletSpeed: 490,
    isAutomatic: false,
    description: 'Legendary gas-operated marksman rifle with distinctive wooden thumbhole stock.',
  },
  sks: {
    id: 'sks',
    name: 'SKS Rifle',
    category: 'dmr',
    rarity: 'uncommon',
    damage: 54,
    headshotMultiplier: 2.3,
    fireRate: 340,
    magazineSize: 10,
    reserveAmmo: 60,
    reloadTime: 2.3,
    recoil: 0.36,
    spread: 0.01,
    range: 155,
    bulletSpeed: 450,
    isAutomatic: false,
    description: 'Dependable semi-automatic 7.62mm carbine delivering crisp follow-up shots.',
  },
  mini14: {
    id: 'mini14',
    name: 'Ruger Mini-14',
    category: 'dmr',
    rarity: 'rare',
    damage: 48,
    headshotMultiplier: 2.3,
    fireRate: 400,
    magazineSize: 20,
    reserveAmmo: 80,
    reloadTime: 2.1,
    recoil: 0.28,
    spread: 0.008,
    range: 165,
    bulletSpeed: 480,
    isAutomatic: false,
    description: 'Light, fast-handling 5.56mm marksman carbine with flat trajectory at medium-long range.',
  },
  l1a1_slr: {
    id: 'l1a1_slr',
    name: 'L1A1 Self-Loading Rifle',
    category: 'dmr',
    rarity: 'epic',
    damage: 70,
    headshotMultiplier: 2.4,
    fireRate: 290,
    magazineSize: 20,
    reserveAmmo: 80,
    reloadTime: 2.4,
    recoil: 0.42,
    spread: 0.0065,
    range: 188,
    bulletSpeed: 505,
    isAutomatic: false,
    description: 'Full-power 7.62 NATO battle rifle revered for authoritative long-range two-tap stops.',
  },

  // 10. Rocket Launchers
  rpg7: {
    id: 'rpg7',
    name: 'RPG-7 Rocket Grenade',
    category: 'rocket_launcher',
    rarity: 'epic',
    damage: 160,
    headshotMultiplier: 1.0,
    fireRate: 25,
    magazineSize: 1,
    reserveAmmo: 4,
    reloadTime: 4.2,
    recoil: 0.6,
    spread: 0.02,
    range: 160,
    bulletSpeed: 90,
    isAutomatic: false,
    splashRadius: 9.0,
    description: 'Shoulder-fired rocket capable of wiping fortified bunker doors and clusters of foes.',
  },
  m72_law: {
    id: 'm72_law',
    name: 'M72 LAW Launcher',
    category: 'rocket_launcher',
    rarity: 'rare',
    damage: 140,
    headshotMultiplier: 1.0,
    fireRate: 30,
    magazineSize: 1,
    reserveAmmo: 4,
    reloadTime: 3.8,
    recoil: 0.5,
    spread: 0.015,
    range: 150,
    bulletSpeed: 100,
    isAutomatic: false,
    splashRadius: 8.0,
    description: 'Light disposable anti-structure missile with rapid deployment tube.',
  },
  carl_gustaf: {
    id: 'carl_gustaf',
    name: 'Carl Gustaf M4 Recoilless',
    category: 'rocket_launcher',
    rarity: 'legendary',
    damage: 180,
    headshotMultiplier: 1.0,
    fireRate: 20,
    magazineSize: 1,
    reserveAmmo: 4,
    reloadTime: 4.5,
    recoil: 0.7,
    spread: 0.01,
    range: 200,
    bulletSpeed: 110,
    isAutomatic: false,
    splashRadius: 10.5,
    description: 'Multi-role 84mm recoilless heavy rifle delivering devastating area shockwaves.',
  },
  at4: {
    id: 'at4',
    name: 'AT4',
    category: 'rocket_launcher',
    rarity: 'epic',
    damage: 165,
    headshotMultiplier: 1.0,
    fireRate: 26,
    magazineSize: 1,
    reserveAmmo: 4,
    reloadTime: 4.0,
    recoil: 0.62,
    spread: 0.012,
    range: 175,
    bulletSpeed: 115,
    isAutomatic: false,
    splashRadius: 9.0,
    description: 'High-velocity 84mm anti-armor smoothbore launcher built for rapid direct strikes.',
  },
  rpg26: {
    id: 'rpg26',
    name: 'RPG-26',
    category: 'rocket_launcher',
    rarity: 'rare',
    damage: 145,
    headshotMultiplier: 1.0,
    fireRate: 30,
    magazineSize: 1,
    reserveAmmo: 4,
    reloadTime: 3.7,
    recoil: 0.52,
    spread: 0.016,
    range: 155,
    bulletSpeed: 105,
    isAutomatic: false,
    splashRadius: 8.2,
    description: 'Compact disposable anti-tank rocket tube offering fast shoulder deployment.',
  },
  javelin: {
    id: 'javelin',
    name: 'FGM-148 Javelin',
    category: 'rocket_launcher',
    rarity: 'legendary',
    damage: 200,
    headshotMultiplier: 1.0,
    fireRate: 18,
    magazineSize: 1,
    reserveAmmo: 3,
    reloadTime: 4.8,
    recoil: 0.68,
    spread: 0.005,
    range: 240,
    bulletSpeed: 125,
    isAutomatic: false,
    splashRadius: 11.5,
    description: 'Top-tier precision anti-armor missile system annihilating heavily fortified positions.',
  },

  // 11. Grenade Launchers
  m79: {
    id: 'm79',
    name: 'M79 Grenade Launcher',
    category: 'grenade_launcher',
    rarity: 'rare',
    damage: 125,
    headshotMultiplier: 1.0,
    fireRate: 38,
    magazineSize: 1,
    reserveAmmo: 6,
    reloadTime: 2.8,
    recoil: 0.48,
    spread: 0.014,
    range: 115,
    bulletSpeed: 95,
    isAutomatic: false,
    splashRadius: 7.5,
    description: 'Break-action 40mm "Thumper" grenade launcher lobbing explosive rounds into cover.',
  },
  milkor_mgl: {
    id: 'milkor_mgl',
    name: 'Milkor MGL',
    category: 'grenade_launcher',
    rarity: 'legendary',
    damage: 115,
    headshotMultiplier: 1.0,
    fireRate: 150,
    magazineSize: 6,
    reserveAmmo: 12,
    reloadTime: 4.4,
    recoil: 0.52,
    spread: 0.018,
    range: 125,
    bulletSpeed: 100,
    isAutomatic: false,
    splashRadius: 7.0,
    description: 'Six-shot revolving 40mm grenade launcher carpeting bunkers in rapid-fire blasts.',
  },
};

export const STARTER_WEAPON_ID = 'm4a1';
export const STARTER_SECONDARY_ID = 'mp5';
export const STARTER_PISTOL_ID = 'glock17';
export const STARTER_MELEE_ID = 'combat_knife';

/**
 * Enforces category-to-slot architecture:
 * - Slot 1 (0) & Slot 2 (1): Big guns (assault_rifle, smg, shotgun, sniper, lmg, dmr, rocket_launcher)
 * - Slot 3 (2): Small guns (pistol)
 * - Slot 4 (3): Melee weapons (melee)
 */
export function getValidSlotsForWeapon(category: WeaponData['category']): number[] {
  if (category === 'pistol') return [2];
  if (category === 'melee') return [3];
  return [0, 1];
}

export function getWeaponHotbarShortLabel(weaponId: string): string {
  const explicit: Record<string, string> = {
    m4a1: 'M4A1',
    ak103: 'AK-103',
    hk416: 'HK416',
    scar_l: 'SCAR-L',
    famas: 'FAMAS',
    akm: 'AKM',
    m16a4: 'M16A4',
    aug_a3: 'AUG A3',
    g36c: 'G36C',
    qbz95: 'QBZ-95',
    galil_ace32: 'GALIL',
    fnc: 'FN FNC',
    mp5: 'MP5',
    ump45: 'UMP-45',
    p90: 'P90',
    kriss_vector: 'VECTOR',
    uzi: 'UZI',
    mp7: 'MP7',
    pp19: 'PP-19',
    pp19_bizon: 'BIZON',
    scorpion_evo3: 'EVO-3',
    mac10: 'MAC-10',
    remington870: 'R870',
    benelli_m4: 'M4 BEN',
    spas12: 'SPAS12',
    saiga12: 'SAIGA',
    mossberg500: 'M500',
    keltec_ksg: 'KSG',
    awm: 'AWM',
    barrett_m82: 'M82 .50',
    kar98k: 'KAR98K',
    m24: 'M24',
    l96a1: 'L96A1',
    mosin_nagant: 'MOSIN',
    m249: 'M249',
    pkm: 'PKM',
    rpk: 'RPK',
    mg3: 'MG3',
    m60: 'M60',
    dp28: 'DP-28',
    m14_ebr: 'MK14',
    svd: 'SVD',
    sr25: 'SR-25',
    sks: 'SKS',
    mini14: 'MINI14',
    l1a1_slr: 'L1A1',
    glock17: 'G17',
    desert_eagle: 'DEAGLE',
    beretta_m9: 'M9',
    sig_p226: 'P226',
    five_seven: '5.7',
    m1911: 'M1911',
    cz75: 'CZ-75',
    tt33: 'TT-33',
    rpg7: 'RPG-7',
    at4: 'AT4',
    carl_gustaf: 'GUSTAF',
    m72_law: 'M72 LAW',
    rpg26: 'RPG-26',
    javelin: 'JAVELIN',
    m79: 'M79',
    milkor_mgl: 'MGL',
    combat_knife: 'KNIFE',
    tactical_hatchet: 'HATCHET',
    folding_shovel: 'SHOVEL',
    crowbar: 'CROWBAR',
    katana: 'KATANA',
    wakizashi: 'WAKIZA',
    kukri: 'KUKRI',
    kora: 'KORA',
    khadga: 'KHADGA',
    karambit: 'KARAMB',
    machete: 'MACHET',
    tomahawk: 'TOMAHK',
    bayonet: 'BAYONT',
    bowie_knife: 'BOWIE',
    tactical_axe: 'TAC AXE',
  };
  if (explicit[weaponId]) return explicit[weaponId];
  const wep = WEAPON_CATALOG[weaponId];
  if (!wep) return weaponId.slice(0, 6).toUpperCase();
  return wep.name.split(' ')[0].slice(0, 7).toUpperCase();
}

export function getRandomWeaponByRarity(
  allowedRarities: Array<'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'>,
  categoryFilter?: string[],
  excludeIds?: Set<string>
): WeaponData {
  const matchesAll = Object.values(WEAPON_CATALOG).filter((w) => {
    if (!allowedRarities.includes(w.rarity)) return false;
    if (categoryFilter && !categoryFilter.includes(w.category)) return false;
    return true;
  });

  const nonExcluded = excludeIds ? matchesAll.filter((w) => !excludeIds.has(w.id)) : matchesAll;
  const pool = nonExcluded.length > 0 ? nonExcluded : matchesAll;

  if (pool.length === 0) {
    const fallbackPool = Object.values(WEAPON_CATALOG).filter(
      (w) => (!categoryFilter || categoryFilter.includes(w.category)) && (!excludeIds || !excludeIds.has(w.id))
    );
    if (fallbackPool.length > 0) {
      return fallbackPool[Math.floor(Math.random() * fallbackPool.length)];
    }
    return WEAPON_CATALOG[STARTER_WEAPON_ID];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export function getRandomWeightedWeapon(options?: {
  excludeIds?: Set<string>;
  categoryFilter?: WeaponData['category'][];
  boostTier?: number;
}): WeaponData {
  const boost = options?.boostTier ?? 0;
  const roll = Math.min(0.999, Math.random() + boost);
  let rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
  if (roll < 0.14) rarity = 'common';
  else if (roll < 0.42) rarity = 'uncommon';
  else if (roll < 0.76) rarity = 'rare';
  else if (roll < 0.93) rarity = 'epic';
  else rarity = 'legendary';

  const baseCandidates = Object.values(WEAPON_CATALOG).filter((w) => {
    if (w.category === 'melee' || w.category === 'grenade') return false;
    if (options?.categoryFilter && !options.categoryFilter.includes(w.category)) return false;
    return true;
  });

  const freshCandidates = options?.excludeIds
    ? baseCandidates.filter((w) => !options.excludeIds!.has(w.id))
    : baseCandidates;
  const activePool = freshCandidates.length > 0 ? freshCandidates : baseCandidates;

  const rarityMatches = activePool.filter((w) => w.rarity === rarity);
  if (rarityMatches.length > 0) {
    return rarityMatches[Math.floor(Math.random() * rarityMatches.length)];
  }
  if (activePool.length > 0) {
    return activePool[Math.floor(Math.random() * activePool.length)];
  }
  return WEAPON_CATALOG[STARTER_WEAPON_ID];
}

export function generateStarterLoadout(): [string, string, string, string] {
  // Slot 1: Primary big gun, Slot 2: Secondary big gun, Slot 3: Sidearm pistol, Slot 4: Melee weapon
  return [STARTER_WEAPON_ID, STARTER_SECONDARY_ID, STARTER_PISTOL_ID, STARTER_MELEE_ID];
}

function pickRandomFromCategories(
  categories: WeaponData['category'][],
  excludeIds: Set<string>
): WeaponData | null {
  const availableCategories = categories.filter((cat) =>
    Object.values(WEAPON_CATALOG).some((w) => w.category === cat && !excludeIds.has(w.id))
  );
  const chosenCategories = availableCategories.length > 0 ? availableCategories : categories;
  const chosenCat = chosenCategories[Math.floor(Math.random() * chosenCategories.length)];
  const catWeapons = Object.values(WEAPON_CATALOG).filter((w) => w.category === chosenCat);
  const fresh = catWeapons.filter((w) => !excludeIds.has(w.id));
  const pool = fresh.length > 0 ? fresh : catWeapons;
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function generateRandomPlayerLoadout(
  previousLoadout?: [string, string, string, string]
): [string, string, string, string] {
  const prevSlot0 = previousLoadout?.[0];
  const prevSlot1 = previousLoadout?.[1];
  const prevSlot2 = previousLoadout?.[2];
  const prevSlot3 = previousLoadout?.[3];

  // Slot 1: Balanced pick across all 6 bullet primary categories (AR, SMG, Shotgun, Sniper, DMR, LMG)
  const slot1Categories: WeaponData['category'][] = [
    'assault_rifle',
    'smg',
    'shotgun',
    'sniper',
    'dmr',
    'lmg',
  ];
  const slot1Exclude = new Set<string>(prevSlot0 ? [prevSlot0] : []);
  const slot1 =
    pickRandomFromCategories(slot1Categories, slot1Exclude) || WEAPON_CATALOG[STARTER_WEAPON_ID];

  // Slot 2: Distinct category across all big guns (including launchers) and never same weapon or prior Slot 2
  const slot2Categories: WeaponData['category'][] = (
    [
      'assault_rifle',
      'smg',
      'shotgun',
      'sniper',
      'dmr',
      'lmg',
      'rocket_launcher',
      'grenade_launcher',
    ] as WeaponData['category'][]
  ).filter((cat) => cat !== slot1.category);
  const slot2Exclude = new Set<string>([slot1.id, ...(prevSlot1 ? [prevSlot1] : [])]);
  const slot2 =
    pickRandomFromCategories(slot2Categories, slot2Exclude) || WEAPON_CATALOG[STARTER_SECONDARY_ID];

  // Slot 3: Randomized pistol (avoid repeating previous pistol when alternatives exist)
  const pistols = Object.values(WEAPON_CATALOG).filter((w) => w.category === 'pistol');
  const freshPistols = prevSlot2 ? pistols.filter((w) => w.id !== prevSlot2) : pistols;
  const pistolPool = freshPistols.length > 0 ? freshPistols : pistols;
  const slot3 =
    pistolPool.length > 0
      ? pistolPool[Math.floor(Math.random() * pistolPool.length)]
      : WEAPON_CATALOG[STARTER_PISTOL_ID];

  // Slot 4: Randomized melee weapon (avoid repeating previous melee when alternatives exist)
  const melees = Object.values(WEAPON_CATALOG).filter((w) => w.category === 'melee');
  const freshMelees = prevSlot3 ? melees.filter((w) => w.id !== prevSlot3) : melees;
  const meleePool = freshMelees.length > 0 ? freshMelees : melees;
  const slot4 =
    meleePool.length > 0
      ? meleePool[Math.floor(Math.random() * meleePool.length)]
      : WEAPON_CATALOG[STARTER_MELEE_ID];

  return [slot1.id, slot2.id, slot3.id, slot4.id];
}

export function rollWeightedRarity(boostTier: number = 0): 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' {
  const roll = Math.min(0.999, Math.random() + boostTier);
  if (roll < 0.25) return 'common';
  if (roll < 0.58) return 'uncommon';
  if (roll < 0.84) return 'rare';
  if (roll < 0.96) return 'epic';
  return 'legendary';
}

export const FOOD_CATALOG: Record<string, FoodItemDef> = {
  mre_ration: {
    id: 'mre_ration',
    name: 'MRE Field Ration',
    shortName: 'MRE',
    category: 'food',
    rarity: 'rare',
    healAmount: 30,
    modelStyle: 'ration_pouch',
    accentColor: '#9c7c52',
    description: 'Standard military Meal Ready-to-Eat pouch restoring +30 HP.',
  },
  ration_pack: {
    id: 'ration_pack',
    name: 'Emergency Ration Pack',
    shortName: 'PACK',
    category: 'food',
    rarity: 'epic',
    healAmount: 35,
    modelStyle: 'ration_pouch',
    accentColor: '#4d6b43',
    description: 'High-calorie dense survival ration pack restoring +35 HP.',
  },
  canned_stew: {
    id: 'canned_stew',
    name: 'Canned Beef Stew',
    shortName: 'STEW',
    category: 'food',
    rarity: 'uncommon',
    healAmount: 25,
    modelStyle: 'tin_can',
    accentColor: '#b83b28',
    description: 'Sealed corrugated tin field stew restoring +25 HP.',
  },
  instant_noodles: {
    id: 'instant_noodles',
    name: 'Tactical Instant Cup',
    shortName: 'NOODLE',
    category: 'food',
    rarity: 'common',
    healAmount: 24,
    modelStyle: 'cup',
    accentColor: '#d97706',
    description: 'Fast hot field noodles restoring +24 HP.',
  },
  chocolate_bar: {
    id: 'chocolate_bar',
    name: 'Combat Chocolate Bar',
    shortName: 'CHOCO',
    category: 'food',
    rarity: 'common',
    healAmount: 15,
    modelStyle: 'bar',
    accentColor: '#6d3b22',
    description: 'Pocket high-energy chocolate ration restoring +15 HP.',
  },
  energy_drink: {
    id: 'energy_drink',
    name: 'Volt Energy Drink',
    shortName: 'VOLT',
    category: 'drink',
    rarity: 'rare',
    healAmount: 18,
    speedBoostMultiplier: 1.12,
    speedBoostSeconds: 6,
    modelStyle: 'tall_can',
    accentColor: '#22d3ee',
    description: 'Stimulant beverage restoring +18 HP with a 6s +12% combat sprint cadence.',
  },
  water_bottle: {
    id: 'water_bottle',
    name: 'Purified Water Canteen',
    shortName: 'WATER',
    category: 'drink',
    rarity: 'common',
    healAmount: 20,
    speedBoostMultiplier: 1.07,
    speedBoostSeconds: 4,
    modelStyle: 'bottle',
    accentColor: '#38bdf8',
    description: 'Clean hydration bottle restoring +20 HP and +7% stride speed for 4s.',
  },
  coffee_thermos: {
    id: 'coffee_thermos',
    name: 'Field Coffee Thermos',
    shortName: 'COFFEE',
    category: 'drink',
    rarity: 'uncommon',
    healAmount: 22,
    speedBoostMultiplier: 1.1,
    speedBoostSeconds: 5,
    modelStyle: 'thermos',
    accentColor: '#a16207',
    description: 'Insulated hot espresso flask restoring +22 HP and +10% speed for 5s.',
  },
};

export function getRandomWeightedFood(): FoodItemDef {
  const roll = Math.random();
  let rarity: 'common' | 'uncommon' | 'rare' | 'epic';
  if (roll < 0.42) rarity = 'common';
  else if (roll < 0.72) rarity = 'uncommon';
  else if (roll < 0.92) rarity = 'rare';
  else rarity = 'epic';

  const matches = Object.values(FOOD_CATALOG).filter((f) => f.rarity === rarity);
  if (matches.length > 0) {
    return matches[Math.floor(Math.random() * matches.length)];
  }
  return FOOD_CATALOG['mre_ration'];
}

export function generateChestLootContents(
  containerType: 'military_crate' | 'weapon_case' | 'medical_crate' | 'ammo_box' | 'supply_box' | 'armory_stash',
  bunkerArchetype?: 'sniper' | 'heavy' | 'cqb',
  bunkerPuzzleCode?: string,
  usedWeaponIds?: Set<string>
): {
  name: string;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
  rewardWeaponId?: string;
  rewardAmmo: number;
  rewardMedkits: number;
  rewardGrenades: number;
  rewardFoodId?: string;
  rewardFoodCount?: number;
  rewardKeycard: boolean;
  rewardClueCode?: string;
  rewardAttachment?: WeaponAttachmentId;
} {
  const recordWeapon = (wep: WeaponData) => {
    usedWeaponIds?.add(wep.id);
    return wep;
  };

  if (containerType === 'armory_stash') {
    const archetype = bunkerArchetype || 'sniper';
    const reward = getRandomBunkerChestReward(archetype, usedWeaponIds);
    recordWeapon(reward.weapon);
    const label =
      archetype === 'sniper'
        ? 'B-3 Sniper Armory Stash'
        : archetype === 'heavy'
        ? 'B-3 Heavy Ordnance Stash'
        : 'B-3 Spec-Ops CQB Stash';
    return {
      name: label,
      rarity: reward.weapon.rarity,
      rewardWeaponId: reward.weapon.id,
      rewardAmmo: reward.ammo,
      rewardMedkits: reward.medkits,
      rewardGrenades: 1,
      rewardFoodId: 'ration_pack',
      rewardFoodCount: 1,
      rewardKeycard: false,
    };
  }

  if (containerType === 'medical_crate') {
    const wep = recordWeapon(
      getRandomWeightedWeapon({
        excludeIds: usedWeaponIds,
        categoryFilter: ['pistol', 'smg', 'shotgun'],
        boostTier: 0.14,
      })
    );
    const rarity = wep.rarity === 'common' ? rollWeightedRarity(0.1) : wep.rarity;
    const medkits = rarity === 'epic' || rarity === 'legendary' ? 2 : 1;
    const food = getRandomWeightedFood();
    return {
      name: 'Field Medical Crate',
      rarity,
      rewardWeaponId: wep.id,
      rewardAmmo: Math.max(18, wep.magazineSize),
      rewardMedkits: medkits,
      rewardGrenades: 0,
      rewardFoodId: food.id,
      rewardFoodCount: 1,
      rewardKeycard: false,
    };
  }

  if (containerType === 'ammo_box') {
    const wep = recordWeapon(
      getRandomWeightedWeapon({
        excludeIds: usedWeaponIds,
        categoryFilter: ['smg', 'shotgun', 'assault_rifle', 'dmr', 'pistol'],
        boostTier: 0.14,
      })
    );
    const rarity = wep.rarity;
    const ammoByRarity = { common: 45, uncommon: 60, rare: 90, epic: 120, legendary: 150 };
    const hasNade = rarity === 'rare' || rarity === 'epic' || rarity === 'legendary' || Math.random() < 0.45;
    const food = Math.random() < 0.45 ? getRandomWeightedFood() : undefined;
    return {
      name: 'Munitions Ammo Box',
      rarity,
      rewardWeaponId: wep.id,
      rewardAmmo: Math.max(ammoByRarity[rarity], wep.magazineSize * 2),
      rewardMedkits: 0,
      rewardGrenades: hasNade ? 1 : 0,
      rewardFoodId: food?.id,
      rewardFoodCount: food ? 1 : 0,
      rewardKeycard: false,
    };
  }

  if (containerType === 'weapon_case') {
    const wep = recordWeapon(
      getRandomWeightedWeapon({
        excludeIds: usedWeaponIds,
        categoryFilter: ['assault_rifle', 'sniper', 'dmr', 'smg', 'shotgun', 'lmg', 'rocket_launcher', 'grenade_launcher'],
        boostTier: 0.28,
      })
    );
    return {
      name: 'Tactical Weapon Case',
      rarity: wep.rarity,
      rewardWeaponId: wep.id,
      rewardAmmo: Math.max(30, wep.magazineSize * 2),
      rewardMedkits: 0,
      rewardGrenades: 0,
      rewardFoodId: undefined,
      rewardFoodCount: 0,
      rewardKeycard: false,
    };
  }

  if (containerType === 'supply_box') {
    const wep = recordWeapon(
      getRandomWeightedWeapon({
        excludeIds: usedWeaponIds,
        categoryFilter: ['assault_rifle', 'smg', 'dmr', 'shotgun', 'sniper', 'pistol'],
        boostTier: 0.18,
      })
    );
    const dropsKeycard = Math.random() < 0.45;
    const dropsClue = !dropsKeycard && !!bunkerPuzzleCode;
    const food = getRandomWeightedFood();
    return {
      name: 'Recon Supply Box',
      rarity: wep.rarity,
      rewardWeaponId: wep.id,
      rewardAmmo: Math.max(45, wep.magazineSize * 2),
      rewardMedkits: 1,
      rewardGrenades: 1,
      rewardFoodId: food.id,
      rewardFoodCount: Math.random() < 0.35 ? 2 : 1,
      rewardKeycard: dropsKeycard,
      rewardClueCode: dropsClue ? bunkerPuzzleCode : undefined,
    };
  }

  // military_crate: balanced multi-item crate (weapon + ammo + food + chance of medkit/grenade)
  const wep = recordWeapon(
    getRandomWeightedWeapon({
      excludeIds: usedWeaponIds,
      categoryFilter: ['assault_rifle', 'lmg', 'shotgun', 'dmr', 'smg', 'sniper', 'rocket_launcher', 'grenade_launcher'],
      boostTier: 0.2,
    })
  );
  const food = getRandomWeightedFood();
  return {
    name: 'Military Supply Crate',
    rarity: wep.rarity,
    rewardWeaponId: wep.id,
    rewardAmmo: Math.max(30, Math.round(wep.reserveAmmo * 0.5)),
    rewardMedkits: Math.random() < 0.45 ? 1 : 0,
    rewardGrenades: Math.random() < 0.35 ? 1 : 0,
    rewardFoodId: food.id,
    rewardFoodCount: 1,
    rewardKeycard: false,
  };
}

export function getRandomBunkerChestReward(
  chestType: 'sniper' | 'heavy' | 'cqb',
  excludeIds?: Set<string>
): {
  weapon: WeaponData;
  ammo: number;
  medkits: number;
} {
  if (chestType === 'sniper') {
    const snipers = ['awm', 'barrett_m82', 'l96a1', 'sr25', 'l1a1_slr', 'm24', 'kar98k', 'm14_ebr', 'svd'];
    const fresh = excludeIds ? snipers.filter((id) => !excludeIds.has(id)) : snipers;
    const pool = fresh.length > 0 ? fresh : snipers;
    const id = pool[Math.floor(Math.random() * pool.length)];
    const wep = WEAPON_CATALOG[id] || WEAPON_CATALOG['awm'];
    return { weapon: wep, ammo: wep.reserveAmmo, medkits: 1 };
  } else if (chestType === 'heavy') {
    const heavies = ['carl_gustaf', 'javelin', 'milkor_mgl', 'rpg7', 'at4', 'mg3', 'pkm', 'm249', 'm60'];
    const fresh = excludeIds ? heavies.filter((id) => !excludeIds.has(id)) : heavies;
    const pool = fresh.length > 0 ? fresh : heavies;
    const id = pool[Math.floor(Math.random() * pool.length)];
    const wep = WEAPON_CATALOG[id] || WEAPON_CATALOG['carl_gustaf'];
    return { weapon: wep, ammo: wep.reserveAmmo, medkits: 1 };
  } else {
    const cqb = ['kriss_vector', 'hk416', 'aug_a3', 'g36c', 'mp7', 'scorpion_evo3', 'spas12', 'keltec_ksg', 'benelli_m4', 'p90'];
    const fresh = excludeIds ? cqb.filter((id) => !excludeIds.has(id)) : cqb;
    const pool = fresh.length > 0 ? fresh : cqb;
    const id = pool[Math.floor(Math.random() * pool.length)];
    const wep = WEAPON_CATALOG[id] || WEAPON_CATALOG['kriss_vector'];
    return { weapon: wep, ammo: wep.reserveAmmo, medkits: 2 };
  }
}

export interface WeaponAttachmentDef {
  id: WeaponAttachmentId;
  name: string;
  shortName: string;
  spreadMultiplier: number;
  recoilMultiplier: number;
  magMultiplier: number;
  noiseRangeMultiplier: number;
  adsFovBonusDeg: number;
  description: string;
}

export const ATTACHMENT_CATALOG: Record<WeaponAttachmentId, WeaponAttachmentDef> = {
  suppressor: {
    id: 'suppressor',
    name: 'Tactical Suppressor',
    shortName: 'SUPP',
    spreadMultiplier: 0.92,
    recoilMultiplier: 0.9,
    magMultiplier: 1.0,
    noiseRangeMultiplier: 0.45,
    adsFovBonusDeg: 0,
    description: 'Muffles muzzle blast report and dampens recoil impulse.',
  },
  extended_mag: {
    id: 'extended_mag',
    name: 'Extended Magazine',
    shortName: 'EXT MAG',
    spreadMultiplier: 1.0,
    recoilMultiplier: 1.0,
    magMultiplier: 1.35,
    noiseRangeMultiplier: 1.0,
    adsFovBonusDeg: 0,
    description: 'Increases firearm magazine capacity by 35%.',
  },
  holo_sight: {
    id: 'holo_sight',
    name: 'Holographic Sight',
    shortName: 'HOLO',
    spreadMultiplier: 0.85,
    recoilMultiplier: 0.94,
    magMultiplier: 1.0,
    noiseRangeMultiplier: 1.0,
    adsFovBonusDeg: -4,
    description: 'Sharpens ADS zoom and tightens aim-down-sight dispersion.',
  },
  tactical_grip: {
    id: 'tactical_grip',
    name: 'Angled Tactical Grip',
    shortName: 'GRIP',
    spreadMultiplier: 0.88,
    recoilMultiplier: 0.78,
    magMultiplier: 1.0,
    noiseRangeMultiplier: 1.0,
    adsFovBonusDeg: 0,
    description: 'Reduces vertical kick and stabilizes sustained fire.',
  },
};

export const ALL_ATTACHMENT_IDS: WeaponAttachmentId[] = [
  'suppressor',
  'extended_mag',
  'holo_sight',
  'tactical_grip',
];

export function rollRandomAttachment(): WeaponAttachmentId {
  return ALL_ATTACHMENT_IDS[Math.floor(Math.random() * ALL_ATTACHMENT_IDS.length)];
}
