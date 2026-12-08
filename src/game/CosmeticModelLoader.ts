import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CosmeticItemDef } from '../../shared/cosmetics.ts';
import {
  createResilientGltfLoader,
  enqueueGlbLoad,
  sanitizeSceneMaterialsAndGeometry,
} from './gltfHelper.ts';

export const MILITARY_BACKPACK_URL =
  '/models/cosmetics/military_backpack_italian_army.glb';
export const SMALL_BACKPACK_URL =
  '/models/cosmetics/smal_backpack.glb';
export const DUFFEL_BAG_URL =
  '/models/cosmetics/duffel_bag.glb';
export const FUTURISTIC_WINGS_BACKPACK_URL =
  '/models/cosmetics/futuristic_wings_backpack.glb';
export const PICNIC_BASKET_URL =
  '/models/cosmetics/picnic_basket.glb';

// Large / standard military packs use the Italian Army GLB; small & thin packs use smal_backpack.glb
const MILITARY_BACKPACK_ARCHETYPES = new Set<string>([
  'assault_pack',
  'large_rucksack',
  'molle_pack',
  'ammo_pack',
  'roll_top_pack',
  'frame_pack',
  'jump_pack',
  'bedroll_pack',
  'radio_pack',
  'medic_pack',
  'fishing_pack',
]);

const SMALL_BACKPACK_ARCHETYPES = new Set<string>([
  'compact_daypack',
  'hydration_pack',
  'drawstring_bag',
  'school_pack',
  'camera_pack',
  'roller_pack',
  'cooler_pack',
  'toolbox_pack',
  'parachute_pack',
]);

const SMALL_BACKPACK_IDS = new Set<string>([
  'pack_beach_cooler_backpack',
  'pack_chefs_ingredient_pack',
  'pack_toolbox_backpack',
]);

export function isMilitaryBackpackArchetype(archetype: string): boolean {
  return MILITARY_BACKPACK_ARCHETYPES.has(archetype);
}

export function isSmallBackpackItem(item: CosmeticItemDef): boolean {
  if (item.category !== 'backpack') return false;
  if (SMALL_BACKPACK_IDS.has(item.id)) return true;
  return SMALL_BACKPACK_ARCHETYPES.has(item.archetype);
}

export function isDuffelBackpackItem(item: CosmeticItemDef): boolean {
  return item.category === 'backpack' && item.archetype === 'duffel_bag';
}

export function isFuturisticWingsBackpackItem(item: CosmeticItemDef): boolean {
  return (
    item.category === 'backpack' &&
    (item.archetype === 'led_pack' || item.archetype === 'hardshell_tech')
  );
}

export function isPicnicBasketBackpackItem(item: CosmeticItemDef): boolean {
  return (
    item.category === 'backpack' &&
    item.archetype === 'picnic_basket' &&
    !SMALL_BACKPACK_IDS.has(item.id)
  );
}

interface BackpackTemplate {
  gltf: GLTF;
}

let militaryBackpackTemplate: BackpackTemplate | null = null;
let militaryBackpackPromise: Promise<BackpackTemplate | null> | null = null;
let militaryBackpackFailed = false;

let smallBackpackTemplate: BackpackTemplate | null = null;
let smallBackpackPromise: Promise<BackpackTemplate | null> | null = null;
let smallBackpackFailed = false;

let duffelBackpackTemplate: BackpackTemplate | null = null;
let duffelBackpackPromise: Promise<BackpackTemplate | null> | null = null;
let duffelBackpackFailed = false;

let futuristicWingsTemplate: BackpackTemplate | null = null;
let futuristicWingsPromise: Promise<BackpackTemplate | null> | null = null;
let futuristicWingsFailed = false;

let picnicBasketTemplate: BackpackTemplate | null = null;
let picnicBasketPromise: Promise<BackpackTemplate | null> | null = null;
let picnicBasketFailed = false;

let maxAnisotropy = 4;

const readyListeners = new Set<() => void>();

export function subscribeCosmeticModelReady(listener: () => void): () => void {
  readyListeners.add(listener);
  return () => {
    readyListeners.delete(listener);
  };
}

function notifyCosmeticModelsReady() {
  for (const listener of readyListeners) {
    try {
      listener();
    } catch {
      // Ignore listener callback errors
    }
  }
}

function applyBackpackTextureQuality(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial;
      if (std.map) {
        std.map.colorSpace = THREE.SRGBColorSpace;
        std.map.anisotropy = maxAnisotropy;
        std.map.needsUpdate = true;
      }
      if (std.normalMap) std.normalMap.anisotropy = maxAnisotropy;
      if (std.roughnessMap) std.roughnessMap.anisotropy = maxAnisotropy;
      if (std.metalnessMap) std.metalnessMap.anisotropy = maxAnisotropy;
      if (std.aoMap) std.aoMap.anisotropy = maxAnisotropy;
    }
  });
}

function markSharedGltfResources(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry) {
      mesh.geometry.userData.__sharedGltfResource = true;
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (m) m.userData.__sharedGltfResource = true;
    }
  });
}

export function setCosmeticModelAnisotropy(anisotropy: number) {
  maxAnisotropy = Math.max(1, anisotropy);
  if (militaryBackpackTemplate) {
    applyBackpackTextureQuality(militaryBackpackTemplate.gltf.scene);
  }
  if (smallBackpackTemplate) {
    applyBackpackTextureQuality(smallBackpackTemplate.gltf.scene);
  }
  if (duffelBackpackTemplate) {
    applyBackpackTextureQuality(duffelBackpackTemplate.gltf.scene);
  }
  if (futuristicWingsTemplate) {
    applyBackpackTextureQuality(futuristicWingsTemplate.gltf.scene);
  }
  if (picnicBasketTemplate) {
    applyBackpackTextureQuality(picnicBasketTemplate.gltf.scene);
  }
}

export function isMilitaryBackpackModelReady(): boolean {
  return militaryBackpackTemplate !== null;
}

export function isMilitaryBackpackModelFailed(): boolean {
  return militaryBackpackFailed;
}

export function isSmallBackpackModelReady(): boolean {
  return smallBackpackTemplate !== null;
}

export function isSmallBackpackModelFailed(): boolean {
  return smallBackpackFailed;
}

export function isDuffelBackpackModelReady(): boolean {
  return duffelBackpackTemplate !== null;
}

export function isDuffelBackpackModelFailed(): boolean {
  return duffelBackpackFailed;
}

export function isFuturisticWingsBackpackModelReady(): boolean {
  return futuristicWingsTemplate !== null;
}

export function isFuturisticWingsBackpackModelFailed(): boolean {
  return futuristicWingsFailed;
}

export function isPicnicBasketModelReady(): boolean {
  return picnicBasketTemplate !== null;
}

export function isPicnicBasketModelFailed(): boolean {
  return picnicBasketFailed;
}

export function loadMilitaryBackpackTemplate(): Promise<BackpackTemplate | null> {
  if (militaryBackpackTemplate) return Promise.resolve(militaryBackpackTemplate);
  if (militaryBackpackPromise) return militaryBackpackPromise;

  militaryBackpackPromise = enqueueGlbLoad(() =>
    createResilientGltfLoader().loadAsync(MILITARY_BACKPACK_URL)
  )
    .then((gltf) => {
      sanitizeSceneMaterialsAndGeometry(gltf.scene);
      applyBackpackTextureQuality(gltf.scene);
      markSharedGltfResources(gltf.scene);

      militaryBackpackTemplate = { gltf };
      militaryBackpackFailed = false;
      notifyCosmeticModelsReady();
      return militaryBackpackTemplate;
    })
    .catch((err) => {
      console.warn('Failed to load military backpack GLB:', err);
      militaryBackpackFailed = true;
      return null;
    });

  return militaryBackpackPromise;
}

export function loadSmallBackpackTemplate(): Promise<BackpackTemplate | null> {
  if (smallBackpackTemplate) return Promise.resolve(smallBackpackTemplate);
  if (smallBackpackPromise) return smallBackpackPromise;

  smallBackpackPromise = enqueueGlbLoad(() =>
    createResilientGltfLoader().loadAsync(SMALL_BACKPACK_URL)
  )
    .then((gltf) => {
      sanitizeSceneMaterialsAndGeometry(gltf.scene);
      applyBackpackTextureQuality(gltf.scene);
      markSharedGltfResources(gltf.scene);

      smallBackpackTemplate = { gltf };
      smallBackpackFailed = false;
      notifyCosmeticModelsReady();
      return smallBackpackTemplate;
    })
    .catch((err) => {
      console.warn('Failed to load small backpack GLB:', err);
      smallBackpackFailed = true;
      return null;
    });

  return smallBackpackPromise;
}

export function loadDuffelBackpackTemplate(): Promise<BackpackTemplate | null> {
  if (duffelBackpackTemplate) return Promise.resolve(duffelBackpackTemplate);
  if (duffelBackpackPromise) return duffelBackpackPromise;

  duffelBackpackPromise = enqueueGlbLoad(() =>
    createResilientGltfLoader().loadAsync(DUFFEL_BAG_URL)
  )
    .then((gltf) => {
      sanitizeSceneMaterialsAndGeometry(gltf.scene);
      applyBackpackTextureQuality(gltf.scene);
      markSharedGltfResources(gltf.scene);

      duffelBackpackTemplate = { gltf };
      duffelBackpackFailed = false;
      notifyCosmeticModelsReady();
      return duffelBackpackTemplate;
    })
    .catch((err) => {
      console.warn('Failed to load duffel bag GLB:', err);
      duffelBackpackFailed = true;
      return null;
    });

  return duffelBackpackPromise;
}

export function loadFuturisticWingsBackpackTemplate(): Promise<BackpackTemplate | null> {
  if (futuristicWingsTemplate) return Promise.resolve(futuristicWingsTemplate);
  if (futuristicWingsPromise) return futuristicWingsPromise;

  futuristicWingsPromise = enqueueGlbLoad(() =>
    createResilientGltfLoader().loadAsync(FUTURISTIC_WINGS_BACKPACK_URL)
  )
    .then((gltf) => {
      sanitizeSceneMaterialsAndGeometry(gltf.scene);
      applyBackpackTextureQuality(gltf.scene);
      markSharedGltfResources(gltf.scene);

      futuristicWingsTemplate = { gltf };
      futuristicWingsFailed = false;
      notifyCosmeticModelsReady();
      return futuristicWingsTemplate;
    })
    .catch((err) => {
      console.warn('Failed to load futuristic wings backpack GLB:', err);
      futuristicWingsFailed = true;
      return null;
    });

  return futuristicWingsPromise;
}

export function loadPicnicBasketTemplate(): Promise<BackpackTemplate | null> {
  if (picnicBasketTemplate) return Promise.resolve(picnicBasketTemplate);
  if (picnicBasketPromise) return picnicBasketPromise;

  picnicBasketPromise = enqueueGlbLoad(() =>
    createResilientGltfLoader().loadAsync(PICNIC_BASKET_URL)
  )
    .then((gltf) => {
      sanitizeSceneMaterialsAndGeometry(gltf.scene);
      applyBackpackTextureQuality(gltf.scene);
      markSharedGltfResources(gltf.scene);

      picnicBasketTemplate = { gltf };
      picnicBasketFailed = false;
      notifyCosmeticModelsReady();
      return picnicBasketTemplate;
    })
    .catch((err) => {
      console.warn('Failed to load picnic basket GLB:', err);
      picnicBasketFailed = true;
      return null;
    });

  return picnicBasketPromise;
}

const _white = new THREE.Color(0xffffff);
const _primaryTint = new THREE.Color();
const _secondaryTint = new THREE.Color();

/**
 * Instantiates the Italian Army tactical backpack GLB oriented and scaled cleanly
 * for attachment onto SoldierModelLoader's `cosmeticMounts.backpack`.
 *
 * Raw GLB bounds: X[-0.675, +0.675], Y[-1.0, +1.0], Z[-0.714, +0.714]
 * where -Z is the padded back plate (Poggia_Schiena_low_48) and +Z is the outer pocket (Front_Bag_low_32).
 * Rotating 180deg around Y aligns the padded back toward +Z (the soldier's plate carrier) and outer face toward -Z.
 */
export function createMilitaryBackpackInstance(item: CosmeticItemDef): THREE.Group | null {
  if (!militaryBackpackTemplate) return null;

  const model = militaryBackpackTemplate.gltf.scene.clone(true);
  const keepOriginalTexture = item.id === 'pack_standard_assault_backpack';

  if (!keepOriginalTexture) {
    _primaryTint.set(item.colors.primary).lerp(_white, 0.28);
    _secondaryTint.set(item.colors.secondary).lerp(_white, 0.24);

    model.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const clonedMats = origMats.map((src) => {
        if (!src) return src;
        const mat = src.clone();
        // Allow disposeCosmeticObject to free cloned material wrappers without touching shared GLB textures
        delete mat.userData.__sharedGltfResource;
        mat.userData.__clonedCosmeticMaterial = true;
        const std = mat as THREE.MeshStandardMaterial;
        if (std.isMeshStandardMaterial) {
          const matName = (std.name || '').toLowerCase();
          std.color.copy(matName.includes('strip') ? _secondaryTint : _primaryTint);
          if (item.materialFinish === 'brushed_metal') {
            std.metalness = Math.max(std.metalness, 0.35);
            std.roughness = Math.min(std.roughness, 0.52);
          } else if (item.materialFinish === 'neoprene') {
            std.roughness = Math.min(std.roughness, 0.56);
          }
          std.needsUpdate = true;
        }
        return mat;
      });
      mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
    });
  }

  let sx = 0.24;
  let sy = 0.24;
  let sz = 0.24;
  let yOffset = -0.015;
  let zOffset = -0.098;

  if (item.archetype === 'large_rucksack') {
    sx = 0.265;
    sy = 0.265;
    sz = 0.265;
    yOffset = -0.025;
    zOffset = -0.108;
  } else if (item.archetype === 'jump_pack') {
    sx = 0.225;
    sy = 0.23;
    sz = 0.22;
    yOffset = -0.01;
    zOffset = -0.09;
  }

  model.rotation.y = Math.PI;
  model.scale.set(sx, sy, sz);
  model.position.set(0, yOffset, zOffset);

  const wrapper = new THREE.Group();
  wrapper.name = `glb_backpack_${item.id}`;
  wrapper.add(model);
  return wrapper;
}

type SmallPackPartRole = 'shell' | 'frontPocket' | 'strapOrBack' | 'zipper';

function classifySmallPackMesh(meshName: string): SmallPackPartRole {
  if (/zipper/i.test(meshName)) return 'zipper';
  // Padded rear panels + shoulder straps
  if (/82427|82428|709905|713977|7141250|7141251|7143889|7143890/.test(meshName)) {
    return 'strapOrBack';
  }
  // Outer front pocket + front vertical/bottom piping trim
  if (/63915|63917|63920|38110|38111|52627|52628/.test(meshName)) {
    return 'frontPocket';
  }
  return 'shell';
}

interface SmallPackColors {
  shell: string;
  frontPocket: string;
  strapOrBack: string;
  zipper: string;
  roughnessScale?: number;
}

function resolveSmallPackPalette(item: CosmeticItemDef): SmallPackColors {
  if (item.id === 'pack_beach_cooler_backpack') {
    return {
      shell: '#0284c7',       // Crisp ocean cooler blue
      frontPocket: '#0ea5e9', // Brighter sky-blue front pocket
      strapOrBack: '#0369a1', // Deep marine-blue straps & back pad
      zipper: '#e0f2fe',      // Light ice-blue/silver zippers
      roughnessScale: 0.72,
    };
  }
  if (item.id === 'pack_chefs_ingredient_pack') {
    return {
      shell: '#f8fafc',       // Clean white
      frontPocket: '#f1f5f9', // Crisp off-white pocket
      strapOrBack: '#e2e8f0', // Soft light-gray/white straps & padding
      zipper: '#94a3b8',      // Brushed stainless zipper hardware
      roughnessScale: 0.85,
    };
  }
  if (item.id === 'pack_toolbox_backpack') {
    return {
      shell: '#dc2626',       // Bold red main body
      frontPocket: '#14171c', // Jet black outer front pocket & piping
      strapOrBack: '#14171c', // Jet black shoulder straps & back panel
      zipper: '#1f2937',      // Dark matte hardware zippers
      roughnessScale: 0.78,
    };
  }
  return {
    shell: item.colors.primary,
    frontPocket: item.colors.secondary,
    strapOrBack: item.colors.secondary,
    zipper: item.colors.accent,
  };
}

/**
 * Instantiates the compact daypack GLB (`smal_backpack.glb`) oriented and scaled cleanly
 * for attachment onto SoldierModelLoader's `cosmeticMounts.backpack`.
 *
 * Raw world bounds: X[-0.2003, +0.1925], Y[1.1402, 1.6566], Z[-0.0746, +0.2743]
 * Center: [-0.0039, 1.3984, +0.0999], where -Z is the shoulder straps and +Z is the outer pocket.
 * Shifting by (-center) and rotating 180deg around Y aligns straps toward +Z (shoulders)
 * and outer pocket toward -Z (behind the soldier).
 */
export function createSmallBackpackInstance(item: CosmeticItemDef): THREE.Group | null {
  if (!smallBackpackTemplate) return null;

  const model = smallBackpackTemplate.gltf.scene.clone(true);
  const palette = resolveSmallPackPalette(item);

  // Cache one cloned material per part role so 64 meshes share 4 clean PBR materials
  const roleMats = new Map<SmallPackPartRole, THREE.Material[]>();

  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const role = classifySmallPackMesh(mesh.name || '');

    let clonedMats = roleMats.get(role);
    if (!clonedMats) {
      const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      clonedMats = origMats.map((src) => {
        if (!src) return src;
        const mat = src.clone();
        delete mat.userData.__sharedGltfResource;
        mat.userData.__clonedCosmeticMaterial = true;
        const std = mat as THREE.MeshStandardMaterial;
        if (std.isMeshStandardMaterial) {
          // Clear dark charcoal albedo map so white, blue, red+black, and vibrant packs render true to color
          // while preserving the GLB's fabric normalMap & metallicRoughnessMap detail
          std.map = null;
          std.color.set(palette[role]);
          if (role === 'zipper') {
            std.metalness = Math.max(std.metalness, 0.45);
            std.roughness = Math.min(std.roughness, 0.42);
          } else if (palette.roughnessScale !== undefined) {
            std.roughness = Math.min(1, std.roughness * palette.roughnessScale);
          }
          std.needsUpdate = true;
        }
        return mat;
      });
      roleMats.set(role, clonedMats);
    }

    mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
  });

  // Center raw mesh at local origin before Y-180 rotation
  model.position.set(0.0039, -1.3984, -0.0999);

  const centeredPivot = new THREE.Group();
  centeredPivot.add(model);

  let sx = 0.76;
  let sy = 0.75;
  let sz = 0.76;
  let yOffset = 0.015;
  let zOffset = -0.042;

  if (item.archetype === 'hydration_pack' || item.archetype === 'drawstring_bag') {
    // Slim / thin profile
    sx = 0.69;
    sy = 0.74;
    sz = 0.56;
    yOffset = 0.02;
    zOffset = -0.032;
  } else if (item.archetype === 'compact_daypack') {
    sx = 0.72;
    sy = 0.72;
    sz = 0.68;
    yOffset = 0.018;
    zOffset = -0.038;
  } else if (item.id === 'pack_beach_cooler_backpack') {
    sx = 0.79;
    sy = 0.76;
    sz = 0.79;
    yOffset = 0.015;
    zOffset = -0.044;
  }

  centeredPivot.rotation.y = Math.PI;
  centeredPivot.scale.set(sx, sy, sz);
  centeredPivot.position.set(0, yOffset, zOffset);

  const wrapper = new THREE.Group();
  wrapper.name = `glb_small_backpack_${item.id}`;
  wrapper.add(centeredPivot);
  return wrapper;
}

/**
 * Instantiates the sports duffel bag GLB (`duffel_bag.glb`) oriented and scaled cleanly
 * for attachment onto SoldierModelLoader's `cosmeticMounts.backpack`.
 *
 * Raw world bounds: X[-0.2925, +0.2902], Y[0.8186, 1.4834], Z[-0.3306, +0.1270],
 * where the duffel rests across the lower back (-Z) and its crossbody strap loops over
 * the shoulder and chest (+Z). Preserves its authentic stitched charcoal fabric, zipper,
 * and TRUENO barcode label textures.
 */
export function createDuffelBackpackInstance(item: CosmeticItemDef): THREE.Group | null {
  if (!duffelBackpackTemplate) return null;

  const model = duffelBackpackTemplate.gltf.scene.clone(true);
  model.scale.setScalar(0.9);
  model.position.set(0, -1.11, 0.11);

  const wrapper = new THREE.Group();
  wrapper.name = `glb_duffel_backpack_${item.id}`;
  wrapper.add(model);
  return wrapper;
}

/**
 * Instantiates the futuristic flying backpack with digital wings GLB
 * (`futuristic_wings_backpack.glb`) for `led_pack` (Futuristic LED Backpack)
 * and `hardshell_tech` (Hard-Shell Tech Backpack).
 *
 * Raw world bounds: X[-0.6602, +0.6617], Y[-0.9031, +0.8880], Z[-0.4165, +0.4136],
 * where -Z is the split shoulder-strap side and +Z is the outer wing shell.
 * Rotating 180deg around Y aligns straps toward +Z (shoulders) and glowing wings toward -Z.
 */
export function createFuturisticWingsBackpackInstance(item: CosmeticItemDef): THREE.Group | null {
  if (!futuristicWingsTemplate) return null;

  const model = futuristicWingsTemplate.gltf.scene.clone(true);

  if (item.archetype === 'led_pack') {
    model.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const clonedMats = origMats.map((src) => {
        if (!src) return src;
        const mat = src.clone();
        delete mat.userData.__sharedGltfResource;
        mat.userData.__clonedCosmeticMaterial = true;
        const std = mat as THREE.MeshStandardMaterial;
        if (std.isMeshStandardMaterial && std.map) {
          std.emissive.set('#22d3ee');
          std.emissiveMap = std.map;
          std.emissiveIntensity = 0.28;
          std.needsUpdate = true;
        }
        return mat;
      });
      mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
    });
  }

  model.rotation.y = Math.PI;
  model.scale.setScalar(0.34);
  model.position.set(0, 0.025, -0.065);

  const wrapper = new THREE.Group();
  wrapper.name = `glb_futuristic_backpack_${item.id}`;
  wrapper.add(model);
  return wrapper;
}

/**
 * Instantiates the woven rattan picnic basket GLB (`picnic_basket.glb`)
 * for `pack_picnic_basket_backpack`, complete with shoulder harness straps.
 *
 * Raw world bounds: X[-18.43, +18.43], Y[-0.48, +37.36], Z[-16.29, +16.29] (cm),
 * upright handle along +Y and basket width along X.
 */
export function createPicnicBasketInstance(item: CosmeticItemDef): THREE.Group | null {
  if (!picnicBasketTemplate) return null;

  const model = picnicBasketTemplate.gltf.scene.clone(true);
  model.scale.set(0.0086, 0.009, 0.0072);
  model.position.set(0, -0.165, -0.135);

  const wrapper = new THREE.Group();
  wrapper.name = `glb_picnic_basket_${item.id}`;
  wrapper.add(model);

  const strapMat = new THREE.MeshStandardMaterial({
    color: 0x3f2a1d,
    roughness: 0.78,
    metalness: 0.05,
  });
  for (const s of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.24, 0.055), strapMat);
    strap.position.set(s * 0.11, 0.05, 0.025);
    wrapper.add(strap);
  }

  return wrapper;
}
