import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  createResilientGltfLoader,
  enqueueGlbLoad,
  sanitizeSceneMaterialsAndGeometry,
} from './gltfHelper.ts';

export const WOODEN_MILITARY_CRATE_URL =
  '/models/props/wooden_military_crate.glb';

export const SUPPLY_CRATE_URL =
  '/models/props/supply_crate.glb';

export const AMMO_HEALTH_BOX_URL =
  '/models/props/ammo__healthbox.glb';

export const OIL_DRUM_URL =
  '/models/props/freerusty_oil_drum.glb';

export const TIRE_STACK_URL =
  '/models/props/tyres.glb';

export const MILITARY_TRUCK_URL =
  '/models/vehicles/military_truck_12_ton.glb';

export const AMMO_BOX_LARGE_URL =
  '/models/props/ammo_box_large.glb';

export const SHIP_CONTAINER_URL =
  '/models/environments/ship_container.glb';

export const WOODEN_PALLET_URL =
  '/models/props/low_poly_wodden_pallet.glb';

export const SCIFI_CRATE_URL =
  '/models/props/scifi_-_crate.glb';

export const KEYCARD_URL =
  '/models/props/key_card.glb';

export const DEATH_CRATE_URL =
  '/models/props/crate.glb';

export const MEDICINE_POUCH_URL =
  '/models/props/medicine_pouch_-_pbr_game_ready_asset.glb';

export const AMMO_DROP_BOX_URL =
  '/models/props/ammo_box.glb';

export const MRE_RATION_URL =
  '/models/props/mre_sealed_package.glb';

const MILITARY_CRATE_TARGET_WIDTH = 1.52;
const SUPPLY_BOX_TARGET_WIDTH = 1.28;
const MEDICAL_CHEST_TARGET_WIDTH = 1.06;
const AMMO_CHEST_TARGET_WIDTH = 0.94;
const AMMO_LOOT_TARGET_WIDTH = 0.62;
const OIL_DRUM_TARGET_HEIGHT = 1.32;
const TIRE_STACK_TARGET_SPAN = 1.58;
const MILITARY_TRUCK_TARGET_LENGTH = 6.2;
const AMMO_BOX_LARGE_TARGET_WIDTH = 1.05;
const WOODEN_PALLET_TARGET_WIDTH = 1.48;
const WEAPON_DROP_TARGET_WIDTH = 0.88;
const KEYCARD_TARGET_HEIGHT = 0.54;
const DEATH_CRATE_TARGET_WIDTH = 1.18;
const MEDICINE_POUCH_TARGET_WIDTH = 0.56;
const AMMO_DROP_BOX_TARGET_WIDTH = 0.62;
const MRE_RATION_TARGET_WIDTH = 0.56;

interface PropTemplateMetadata {
  gltf: GLTF;
  scale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  normalizedSize: THREE.Vector3;
  lidHingePos: THREE.Vector3 | null;
}

interface UnitBoxMeta {
  unitScale: number;
  unitOffset: THREE.Vector3;
  unitSize: THREE.Vector3;
}

interface AmmoHealthTemplateMetadata {
  gltf: GLTF;
  health: UnitBoxMeta | null;
  ammo: UnitBoxMeta | null;
}

let crateTemplate: PropTemplateMetadata | null = null;
let crateLoadPromise: Promise<PropTemplateMetadata | null> | null = null;
let crateLoadFailed = false;

let supplyTemplate: PropTemplateMetadata | null = null;
let supplyLoadPromise: Promise<PropTemplateMetadata | null> | null = null;
let supplyLoadFailed = false;

let ammoHealthTemplate: AmmoHealthTemplateMetadata | null = null;
let ammoHealthLoadPromise: Promise<AmmoHealthTemplateMetadata | null> | null = null;
let ammoHealthLoadFailed = false;

let oilDrumTemplate: PropTemplateMetadata | null = null;
let oilDrumLoadPromise: Promise<PropTemplateMetadata | null> | null = null;
let oilDrumLoadFailed = false;

let tireStackTemplate: PropTemplateMetadata | null = null;
let tireStackLoadPromise: Promise<PropTemplateMetadata | null> | null = null;
let tireStackLoadFailed = false;

let militaryTruckTemplate: PropTemplateMetadata | null = null;
let militaryTruckLoadPromise: Promise<PropTemplateMetadata | null> | null = null;
let militaryTruckLoadFailed = false;

let ammoBoxLargeTemplate: PropTemplateMetadata | null = null;
let ammoBoxLargeLoadPromise: Promise<PropTemplateMetadata | null> | null = null;
let ammoBoxLargeLoadFailed = false;

interface ShipContainerTemplateMetadata {
  gltf: GLTF;
  rawSize: THREE.Vector3;
  rawCenter: THREE.Vector3;
  rawMinY: number;
}

let shipContainerTemplate: ShipContainerTemplateMetadata | null = null;
let shipContainerLoadPromise: Promise<ShipContainerTemplateMetadata | null> | null = null;
let shipContainerLoadFailed = false;

let woodenPalletTemplate: PropTemplateMetadata | null = null;
let woodenPalletLoadPromise: Promise<PropTemplateMetadata | null> | null = null;
let woodenPalletLoadFailed = false;

let sciFiCrateTemplate: PropTemplateMetadata | null = null;
let sciFiCrateLoadPromise: Promise<PropTemplateMetadata | null> | null = null;
let sciFiCrateLoadFailed = false;

let keycardTemplate: PropTemplateMetadata | null = null;
let keycardLoadPromise: Promise<PropTemplateMetadata | null> | null = null;
let keycardLoadFailed = false;

let deathCrateTemplate: PropTemplateMetadata | null = null;
let deathCrateLoadPromise: Promise<PropTemplateMetadata | null> | null = null;
let deathCrateLoadFailed = false;

let medicinePouchTemplate: PropTemplateMetadata | null = null;
let medicinePouchLoadPromise: Promise<PropTemplateMetadata | null> | null = null;
let medicinePouchLoadFailed = false;

let ammoDropBoxTemplate: PropTemplateMetadata | null = null;
let ammoDropBoxLoadPromise: Promise<PropTemplateMetadata | null> | null = null;
let ammoDropBoxLoadFailed = false;

let mreRationTemplate: PropTemplateMetadata | null = null;
let mreRationLoadPromise: Promise<PropTemplateMetadata | null> | null = null;
let mreRationLoadFailed = false;

let maxAnisotropy = 4;

function loadPropGltf(url: string): Promise<GLTF> {
  return enqueueGlbLoad(() => createResilientGltfLoader().loadAsync(url));
}

function applyPropTextureQuality(root: THREE.Object3D, capEmissive = false) {
  sanitizeSceneMaterialsAndGeometry(root);
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    mesh.castShadow = true;
    mesh.receiveShadow = true;

    if (mesh.geometry) {
      mesh.geometry.userData.__sharedGltfResource = true;
    }
    if (!mesh.material) return;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      mat.userData.__sharedGltfResource = true;
      const std = mat as THREE.MeshStandardMaterial;
      if (std.isMeshStandardMaterial) {
        if (std.map) {
          std.map.colorSpace = THREE.SRGBColorSpace;
          std.map.anisotropy = maxAnisotropy;
          std.map.needsUpdate = true;
        }
        if (std.emissiveMap) {
          std.emissiveMap.colorSpace = THREE.SRGBColorSpace;
          std.emissiveMap.anisotropy = maxAnisotropy;
        }
        if (capEmissive && std.emissiveIntensity > 2.4) {
          std.emissiveIntensity = 2.4;
        }
        if (std.normalMap) std.normalMap.anisotropy = maxAnisotropy;
        if (std.roughnessMap) std.roughnessMap.anisotropy = maxAnisotropy;
        if (std.metalnessMap) std.metalnessMap.anisotropy = maxAnisotropy;
        if (std.aoMap) std.aoMap.anisotropy = maxAnisotropy;
        std.envMapIntensity = 1.2;
        std.needsUpdate = true;
      }
    }
  });
}

export function setPropTextureAnisotropy(anisotropy: number) {
  maxAnisotropy = Math.max(1, anisotropy);
  if (crateTemplate) {
    applyPropTextureQuality(crateTemplate.gltf.scene);
  }
  if (supplyTemplate) {
    applyPropTextureQuality(supplyTemplate.gltf.scene, true);
  }
  if (ammoHealthTemplate) {
    applyPropTextureQuality(ammoHealthTemplate.gltf.scene);
  }
  if (oilDrumTemplate) {
    applyPropTextureQuality(oilDrumTemplate.gltf.scene);
  }
  if (tireStackTemplate) {
    applyPropTextureQuality(tireStackTemplate.gltf.scene);
  }
  if (militaryTruckTemplate) {
    applyPropTextureQuality(militaryTruckTemplate.gltf.scene);
  }
  if (ammoBoxLargeTemplate) {
    applyPropTextureQuality(ammoBoxLargeTemplate.gltf.scene);
  }
  if (shipContainerTemplate) {
    applyPropTextureQuality(shipContainerTemplate.gltf.scene);
  }
  if (woodenPalletTemplate) {
    applyPropTextureQuality(woodenPalletTemplate.gltf.scene);
  }
  if (sciFiCrateTemplate) {
    applyPropTextureQuality(sciFiCrateTemplate.gltf.scene, true);
  }
  if (keycardTemplate) {
    applyPropTextureQuality(keycardTemplate.gltf.scene, true);
  }
  if (deathCrateTemplate) {
    applyPropTextureQuality(deathCrateTemplate.gltf.scene);
  }
  if (medicinePouchTemplate) {
    applyPropTextureQuality(medicinePouchTemplate.gltf.scene);
  }
  if (ammoDropBoxTemplate) {
    applyPropTextureQuality(ammoDropBoxTemplate.gltf.scene);
  }
  if (mreRationTemplate) {
    applyPropTextureQuality(mreRationTemplate.gltf.scene);
  }
}

export function isWoodenMilitaryCrateReady(): boolean {
  return crateTemplate !== null;
}

export function isSupplyCrateReady(): boolean {
  return supplyTemplate !== null;
}

export function isAmmoHealthBoxReady(): boolean {
  return ammoHealthTemplate !== null;
}

export function isOilDrumReady(): boolean {
  return oilDrumTemplate !== null;
}

export function isTireStackReady(): boolean {
  return tireStackTemplate !== null;
}

export function isMilitaryTruckReady(): boolean {
  return militaryTruckTemplate !== null;
}

export function isAmmoBoxLargeReady(): boolean {
  return ammoBoxLargeTemplate !== null;
}

export function isShipContainerReady(): boolean {
  return shipContainerTemplate !== null;
}

export function isWoodenPalletReady(): boolean {
  return woodenPalletTemplate !== null;
}

export function isSciFiCrateReady(): boolean {
  return sciFiCrateTemplate !== null;
}

export function isKeycardReady(): boolean {
  return keycardTemplate !== null;
}

export function isDeathCrateReady(): boolean {
  return deathCrateTemplate !== null;
}

export function isMedicinePouchReady(): boolean {
  return medicinePouchTemplate !== null;
}

export function isAmmoDropBoxReady(): boolean {
  return ammoDropBoxTemplate !== null;
}

export function isMreRationReady(): boolean {
  return mreRationTemplate !== null;
}

export async function loadWoodenMilitaryCrateTemplate(): Promise<PropTemplateMetadata | null> {
  if (crateTemplate) return crateTemplate;
  if (crateLoadFailed) return null;
  if (crateLoadPromise) return crateLoadPromise;

  crateLoadPromise = (async () => {
    try {
      const gltf = await loadPropGltf(WOODEN_MILITARY_CRATE_URL);
      const root = gltf.scene;
      applyPropTextureQuality(root);
      root.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = size.x > 0.01 ? MILITARY_CRATE_TARGET_WIDTH / size.x : 1.22;
      const offsetX = -center.x * scale;
      const offsetY = -box.min.y * scale;
      const offsetZ = -center.z * scale;

      let lidHingePos: THREE.Vector3 | null = null;
      const lidNode = root.getObjectByName('lid');
      if (lidNode) {
        const worldPos = new THREE.Vector3();
        lidNode.getWorldPosition(worldPos);
        lidHingePos = new THREE.Vector3(
          worldPos.x * scale + offsetX,
          worldPos.y * scale + offsetY,
          worldPos.z * scale + offsetZ
        );
      }

      crateTemplate = {
        gltf,
        scale,
        offsetX,
        offsetY,
        offsetZ,
        normalizedSize: size.multiplyScalar(scale),
        lidHingePos,
      };
      return crateTemplate;
    } catch (err) {
      console.warn('[PropModelLoader] Failed to load wooden military crate GLB:', err);
      crateLoadFailed = true;
      return null;
    } finally {
      crateLoadPromise = null;
    }
  })();

  return crateLoadPromise;
}

export async function loadSupplyCrateTemplate(): Promise<PropTemplateMetadata | null> {
  if (supplyTemplate) return supplyTemplate;
  if (supplyLoadFailed) return null;
  if (supplyLoadPromise) return supplyLoadPromise;

  supplyLoadPromise = (async () => {
    try {
      const gltf = await loadPropGltf(SUPPLY_CRATE_URL);
      const root = gltf.scene;
      applyPropTextureQuality(root, true);

      const dupClosed = root.getObjectByName('CrateBase_Low.001') || root.getObjectByName('CrateBase_Low001');
      if (dupClosed) {
        dupClosed.visible = false;
      }

      root.updateMatrixWorld(true);

      const baseNode = root.getObjectByName('CrateBase_Low');
      const baseBox = new THREE.Box3();
      if (baseNode) {
        baseBox.setFromObject(baseNode);
      } else {
        baseBox.setFromObject(root);
      }

      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      baseBox.getSize(size);
      baseBox.getCenter(center);

      const scale = size.x > 0.01 ? SUPPLY_BOX_TARGET_WIDTH / size.x : 1.23;
      const offsetX = center.x * scale;
      const offsetY = -baseBox.min.y * scale;
      const offsetZ = center.z * scale;

      let lidHingePos: THREE.Vector3 | null = null;
      const lidNode = root.getObjectByName('CrateLid_Low');
      if (lidNode) {
        const worldPos = new THREE.Vector3();
        lidNode.getWorldPosition(worldPos);
        lidHingePos = new THREE.Vector3(
          -worldPos.x * scale + offsetX,
          worldPos.y * scale + offsetY,
          -worldPos.z * scale + offsetZ
        );
      }

      supplyTemplate = {
        gltf,
        scale,
        offsetX,
        offsetY,
        offsetZ,
        normalizedSize: new THREE.Vector3(size.x * scale, 0.68 * scale, size.z * scale),
        lidHingePos,
      };
      return supplyTemplate;
    } catch (err) {
      console.warn('[PropModelLoader] Failed to load supply crate GLB:', err);
      supplyLoadFailed = true;
      return null;
    } finally {
      supplyLoadPromise = null;
    }
  })();

  return supplyLoadPromise;
}

function measureUnitBox(root: THREE.Object3D, nodeName: string): UnitBoxMeta | null {
  const target = root.getObjectByName(nodeName);
  if (!target) return null;

  const box = new THREE.Box3().setFromObject(target);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const unitScale = size.x > 0.001 ? 1.0 / size.x : 0.01;
  return {
    unitScale,
    unitOffset: new THREE.Vector3(
      -center.x * unitScale,
      -box.min.y * unitScale,
      -center.z * unitScale
    ),
    unitSize: size.multiplyScalar(unitScale),
  };
}

export async function loadAmmoHealthBoxTemplate(): Promise<AmmoHealthTemplateMetadata | null> {
  if (ammoHealthTemplate) return ammoHealthTemplate;
  if (ammoHealthLoadFailed) return null;
  if (ammoHealthLoadPromise) return ammoHealthLoadPromise;

  ammoHealthLoadPromise = (async () => {
    try {
      const gltf = await loadPropGltf(AMMO_HEALTH_BOX_URL);
      const root = gltf.scene;
      applyPropTextureQuality(root);

      // Measure both sub-boxes after rotating 90 deg around Y so widest horizontal face aligns along X
      root.rotation.y = Math.PI / 2;
      root.updateMatrixWorld(true);
      const health = measureUnitBox(root, 'healthbox');
      const ammo = measureUnitBox(root, 'ammobox');
      root.rotation.y = 0;
      root.updateMatrixWorld(true);

      ammoHealthTemplate = { gltf, health, ammo };
      return ammoHealthTemplate;
    } catch (err) {
      console.warn('[PropModelLoader] Failed to load ammo/health box GLB:', err);
      ammoHealthLoadFailed = true;
      return null;
    } finally {
      ammoHealthLoadPromise = null;
    }
  })();

  return ammoHealthLoadPromise;
}

export async function loadOilDrumTemplate(): Promise<PropTemplateMetadata | null> {
  if (oilDrumTemplate) return oilDrumTemplate;
  if (oilDrumLoadFailed) return null;
  if (oilDrumLoadPromise) return oilDrumLoadPromise;

  oilDrumLoadPromise = (async () => {
    try {
      const gltf = await loadPropGltf(OIL_DRUM_URL);
      const root = gltf.scene;
      applyPropTextureQuality(root);
      root.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = size.y > 0.01 ? OIL_DRUM_TARGET_HEIGHT / size.y : 1.0;
      const offsetX = -center.x * scale;
      const offsetY = -box.min.y * scale;
      const offsetZ = -center.z * scale;

      oilDrumTemplate = {
        gltf,
        scale,
        offsetX,
        offsetY,
        offsetZ,
        normalizedSize: size.multiplyScalar(scale),
        lidHingePos: null,
      };
      return oilDrumTemplate;
    } catch (err) {
      console.warn('[PropModelLoader] Failed to load oil drum GLB:', err);
      oilDrumLoadFailed = true;
      return null;
    } finally {
      oilDrumLoadPromise = null;
    }
  })();

  return oilDrumLoadPromise;
}

export async function loadTireStackTemplate(): Promise<PropTemplateMetadata | null> {
  if (tireStackTemplate) return tireStackTemplate;
  if (tireStackLoadFailed) return null;
  if (tireStackLoadPromise) return tireStackLoadPromise;

  tireStackLoadPromise = (async () => {
    try {
      const gltf = await loadPropGltf(TIRE_STACK_URL);
      const root = gltf.scene;
      applyPropTextureQuality(root);
      root.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const maxHorizontal = Math.max(size.x, size.z);
      const scale = maxHorizontal > 0.01 ? TIRE_STACK_TARGET_SPAN / maxHorizontal : 0.01;
      const offsetX = -center.x * scale;
      const offsetY = -box.min.y * scale;
      const offsetZ = -center.z * scale;

      tireStackTemplate = {
        gltf,
        scale,
        offsetX,
        offsetY,
        offsetZ,
        normalizedSize: size.multiplyScalar(scale),
        lidHingePos: null,
      };
      return tireStackTemplate;
    } catch (err) {
      console.warn('[PropModelLoader] Failed to load tire stack GLB:', err);
      tireStackLoadFailed = true;
      return null;
    } finally {
      tireStackLoadPromise = null;
    }
  })();

  return tireStackLoadPromise;
}

export async function loadMilitaryTruckTemplate(): Promise<PropTemplateMetadata | null> {
  if (militaryTruckTemplate) return militaryTruckTemplate;
  if (militaryTruckLoadFailed) return null;
  if (militaryTruckLoadPromise) return militaryTruckLoadPromise;

  militaryTruckLoadPromise = (async () => {
    try {
      const gltf = await loadPropGltf(MILITARY_TRUCK_URL);
      const root = gltf.scene;
      applyPropTextureQuality(root);
      root.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = size.z > 0.01 ? MILITARY_TRUCK_TARGET_LENGTH / size.z : 0.00915;
      const offsetX = -center.x * scale;
      const offsetY = -box.min.y * scale;
      const offsetZ = -center.z * scale;

      militaryTruckTemplate = {
        gltf,
        scale,
        offsetX,
        offsetY,
        offsetZ,
        normalizedSize: size.multiplyScalar(scale),
        lidHingePos: null,
      };
      return militaryTruckTemplate;
    } catch (err) {
      console.warn('[PropModelLoader] Failed to load military truck GLB:', err);
      militaryTruckLoadFailed = true;
      return null;
    } finally {
      militaryTruckLoadPromise = null;
    }
  })();

  return militaryTruckLoadPromise;
}

export async function loadAmmoBoxLargeTemplate(): Promise<PropTemplateMetadata | null> {
  if (ammoBoxLargeTemplate) return ammoBoxLargeTemplate;
  if (ammoBoxLargeLoadFailed) return null;
  if (ammoBoxLargeLoadPromise) return ammoBoxLargeLoadPromise;

  ammoBoxLargeLoadPromise = (async () => {
    try {
      const gltf = await loadPropGltf(AMMO_BOX_LARGE_URL);
      const root = gltf.scene;
      applyPropTextureQuality(root);
      root.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = size.x > 0.01 ? AMMO_BOX_LARGE_TARGET_WIDTH / size.x : 1.14;
      const offsetX = -center.x * scale;
      const offsetY = -box.min.y * scale;
      const offsetZ = -center.z * scale;

      ammoBoxLargeTemplate = {
        gltf,
        scale,
        offsetX,
        offsetY,
        offsetZ,
        normalizedSize: size.multiplyScalar(scale),
        lidHingePos: null,
      };
      return ammoBoxLargeTemplate;
    } catch (err) {
      console.warn('[PropModelLoader] Failed to load large ammo box GLB:', err);
      ammoBoxLargeLoadFailed = true;
      return null;
    } finally {
      ammoBoxLargeLoadPromise = null;
    }
  })();

  return ammoBoxLargeLoadPromise;
}

export async function loadShipContainerTemplate(): Promise<ShipContainerTemplateMetadata | null> {
  if (shipContainerTemplate) return shipContainerTemplate;
  if (shipContainerLoadFailed) return null;
  if (shipContainerLoadPromise) return shipContainerLoadPromise;

  shipContainerLoadPromise = (async () => {
    try {
      const gltf = await loadPropGltf(SHIP_CONTAINER_URL);
      const root = gltf.scene;
      applyPropTextureQuality(root);
      root.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      shipContainerTemplate = {
        gltf,
        rawSize: size,
        rawCenter: center,
        rawMinY: box.min.y,
      };
      return shipContainerTemplate;
    } catch (err) {
      console.warn('[PropModelLoader] Failed to load ship container GLB:', err);
      shipContainerLoadFailed = true;
      return null;
    } finally {
      shipContainerLoadPromise = null;
    }
  })();

  return shipContainerLoadPromise;
}

export async function loadWoodenPalletTemplate(): Promise<PropTemplateMetadata | null> {
  if (woodenPalletTemplate) return woodenPalletTemplate;
  if (woodenPalletLoadFailed) return null;
  if (woodenPalletLoadPromise) return woodenPalletLoadPromise;

  woodenPalletLoadPromise = (async () => {
    try {
      const gltf = await loadPropGltf(WOODEN_PALLET_URL);
      const root = gltf.scene;
      applyPropTextureQuality(root);
      root.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = size.x > 0.01 ? WOODEN_PALLET_TARGET_WIDTH / size.x : 1.48;
      const offsetX = -center.x * scale;
      const offsetY = -box.min.y * scale;
      const offsetZ = -center.z * scale;

      woodenPalletTemplate = {
        gltf,
        scale,
        offsetX,
        offsetY,
        offsetZ,
        normalizedSize: size.multiplyScalar(scale),
        lidHingePos: null,
      };
      return woodenPalletTemplate;
    } catch (err) {
      console.warn('[PropModelLoader] Failed to load wooden pallet GLB:', err);
      woodenPalletLoadFailed = true;
      return null;
    } finally {
      woodenPalletLoadPromise = null;
    }
  })();

  return woodenPalletLoadPromise;
}

export async function loadSciFiCrateTemplate(): Promise<PropTemplateMetadata | null> {
  if (sciFiCrateTemplate) return sciFiCrateTemplate;
  if (sciFiCrateLoadFailed) return null;
  if (sciFiCrateLoadPromise) return sciFiCrateLoadPromise;

  sciFiCrateLoadPromise = (async () => {
    try {
      const gltf = await loadPropGltf(SCIFI_CRATE_URL);
      const root = gltf.scene;

      // Strip studio backdrop ground plane & sprawling cloth tarp before measuring crate bounds
      for (const extraName of ['ground_low', 'cloth_low']) {
        const extraNode = root.getObjectByName(extraName);
        if (extraNode) {
          extraNode.parent?.remove(extraNode);
        }
      }

      applyPropTextureQuality(root, true);
      root.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = size.x > 0.01 ? WEAPON_DROP_TARGET_WIDTH / size.x : 0.154;
      const offsetX = -center.x * scale;
      const offsetY = -box.min.y * scale;
      const offsetZ = -center.z * scale;

      sciFiCrateTemplate = {
        gltf,
        scale,
        offsetX,
        offsetY,
        offsetZ,
        normalizedSize: size.multiplyScalar(scale),
        lidHingePos: null,
      };
      return sciFiCrateTemplate;
    } catch (err) {
      console.warn('[PropModelLoader] Failed to load sci-fi crate GLB:', err);
      sciFiCrateLoadFailed = true;
      return null;
    } finally {
      sciFiCrateLoadPromise = null;
    }
  })();

  return sciFiCrateLoadPromise;
}

export async function loadKeycardTemplate(): Promise<PropTemplateMetadata | null> {
  if (keycardTemplate) return keycardTemplate;
  if (keycardLoadFailed) return null;
  if (keycardLoadPromise) return keycardLoadPromise;

  keycardLoadPromise = (async () => {
    try {
      const gltf = await loadPropGltf(KEYCARD_URL);
      const root = gltf.scene;
      applyPropTextureQuality(root, true);
      root.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = size.y > 0.01 ? KEYCARD_TARGET_HEIGHT / size.y : 0.00133;
      const offsetX = -center.x * scale;
      const offsetY = -box.min.y * scale + 0.035;
      const offsetZ = -center.z * scale;

      keycardTemplate = {
        gltf,
        scale,
        offsetX,
        offsetY,
        offsetZ,
        normalizedSize: size.multiplyScalar(scale),
        lidHingePos: null,
      };
      return keycardTemplate;
    } catch (err) {
      console.warn('[PropModelLoader] Failed to load keycard GLB:', err);
      keycardLoadFailed = true;
      return null;
    } finally {
      keycardLoadPromise = null;
    }
  })();

  return keycardLoadPromise;
}

export async function loadDeathCrateTemplate(): Promise<PropTemplateMetadata | null> {
  if (deathCrateTemplate) return deathCrateTemplate;
  if (deathCrateLoadFailed) return null;
  if (deathCrateLoadPromise) return deathCrateLoadPromise;

  deathCrateLoadPromise = (async () => {
    try {
      const gltf = await loadPropGltf(DEATH_CRATE_URL);
      const root = gltf.scene;
      applyPropTextureQuality(root);
      root.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = size.x > 0.01 ? DEATH_CRATE_TARGET_WIDTH / size.x : 0.98;
      const offsetX = -center.x * scale;
      const offsetY = -box.min.y * scale;
      const offsetZ = -center.z * scale;

      deathCrateTemplate = {
        gltf,
        scale,
        offsetX,
        offsetY,
        offsetZ,
        normalizedSize: size.multiplyScalar(scale),
        lidHingePos: null,
      };
      return deathCrateTemplate;
    } catch (err) {
      console.warn('[PropModelLoader] Failed to load death crate GLB:', err);
      deathCrateLoadFailed = true;
      return null;
    } finally {
      deathCrateLoadPromise = null;
    }
  })();

  return deathCrateLoadPromise;
}

export async function loadMedicinePouchTemplate(): Promise<PropTemplateMetadata | null> {
  if (medicinePouchTemplate) return medicinePouchTemplate;
  if (medicinePouchLoadFailed) return null;
  if (medicinePouchLoadPromise) return medicinePouchLoadPromise;

  medicinePouchLoadPromise = (async () => {
    try {
      const gltf = await loadPropGltf(MEDICINE_POUCH_URL);
      const root = gltf.scene;
      applyPropTextureQuality(root);
      root.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = size.x > 0.01 ? MEDICINE_POUCH_TARGET_WIDTH / size.x : 0.72;
      const offsetX = -center.x * scale;
      const offsetY = -box.min.y * scale + 0.03;
      const offsetZ = -center.z * scale;

      medicinePouchTemplate = {
        gltf,
        scale,
        offsetX,
        offsetY,
        offsetZ,
        normalizedSize: size.multiplyScalar(scale),
        lidHingePos: null,
      };
      return medicinePouchTemplate;
    } catch (err) {
      console.warn('[PropModelLoader] Failed to load medicine pouch GLB:', err);
      medicinePouchLoadFailed = true;
      return null;
    } finally {
      medicinePouchLoadPromise = null;
    }
  })();

  return medicinePouchLoadPromise;
}

export async function loadAmmoDropBoxTemplate(): Promise<PropTemplateMetadata | null> {
  if (ammoDropBoxTemplate) return ammoDropBoxTemplate;
  if (ammoDropBoxLoadFailed) return null;
  if (ammoDropBoxLoadPromise) return ammoDropBoxLoadPromise;

  ammoDropBoxLoadPromise = (async () => {
    try {
      const gltf = await loadPropGltf(AMMO_DROP_BOX_URL);
      const root = gltf.scene;
      applyPropTextureQuality(root);
      root.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = size.x > 0.01 ? AMMO_DROP_BOX_TARGET_WIDTH / size.x : 0.019;
      const offsetX = -center.x * scale;
      const offsetY = -box.min.y * scale + 0.03;
      const offsetZ = -center.z * scale;

      ammoDropBoxTemplate = {
        gltf,
        scale,
        offsetX,
        offsetY,
        offsetZ,
        normalizedSize: size.multiplyScalar(scale),
        lidHingePos: null,
      };
      return ammoDropBoxTemplate;
    } catch (err) {
      console.warn('[PropModelLoader] Failed to load ammo drop box GLB:', err);
      ammoDropBoxLoadFailed = true;
      return null;
    } finally {
      ammoDropBoxLoadPromise = null;
    }
  })();

  return ammoDropBoxLoadPromise;
}

export async function loadMreRationTemplate(): Promise<PropTemplateMetadata | null> {
  if (mreRationTemplate) return mreRationTemplate;
  if (mreRationLoadFailed) return null;
  if (mreRationLoadPromise) return mreRationLoadPromise;

  mreRationLoadPromise = (async () => {
    try {
      const gltf = await loadPropGltf(MRE_RATION_URL);
      const root = gltf.scene;
      applyPropTextureQuality(root);
      root.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = size.x > 0.01 ? MRE_RATION_TARGET_WIDTH / size.x : 0.0216;
      const offsetX = -center.x * scale;
      const offsetY = -box.min.y * scale + 0.035;
      const offsetZ = -center.z * scale;

      mreRationTemplate = {
        gltf,
        scale,
        offsetX,
        offsetY,
        offsetZ,
        normalizedSize: size.multiplyScalar(scale),
        lidHingePos: null,
      };
      return mreRationTemplate;
    } catch (err) {
      console.warn('[PropModelLoader] Failed to load MRE ration GLB:', err);
      mreRationLoadFailed = true;
      return null;
    } finally {
      mreRationLoadPromise = null;
    }
  })();

  return mreRationLoadPromise;
}

export async function preloadAllPropModels(): Promise<boolean> {
  const essentialPromise = Promise.all([
    loadShipContainerTemplate(),
    loadKeycardTemplate(),
    loadWoodenMilitaryCrateTemplate(),
    loadSupplyCrateTemplate(),
    loadAmmoHealthBoxTemplate(),
    loadOilDrumTemplate(),
    loadMilitaryTruckTemplate(),
    loadAmmoBoxLargeTemplate(),
    loadWoodenPalletTemplate(),
    loadTireStackTemplate(),
    loadSciFiCrateTemplate(),
  ]);

  // Queue pickup/drop props behind essential world props via shared concurrency limiter
  void loadMedicinePouchTemplate();
  void loadAmmoDropBoxTemplate();
  void loadMreRationTemplate();
  void loadDeathCrateTemplate();

  const results = await essentialPromise;
  return results.some((r) => r !== null);
}

export function createWoodenMilitaryCrateInstance(
  isOpen: boolean
): { modelGroup: THREE.Group; size: THREE.Vector3 } | null {
  if (!crateTemplate) return null;

  const wrapper = new THREE.Group();
  wrapper.name = 'wooden_military_crate_glb';

  const clonedScene = crateTemplate.gltf.scene.clone(true);
  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  const modelOffset = new THREE.Group();
  modelOffset.scale.setScalar(crateTemplate.scale);
  modelOffset.position.set(
    crateTemplate.offsetX,
    crateTemplate.offsetY,
    crateTemplate.offsetZ
  );
  modelOffset.add(clonedScene);
  wrapper.add(modelOffset);

  wrapper.updateMatrixWorld(true);
  const lidNode = clonedScene.getObjectByName('lid');
  const lidPivot = new THREE.Group();
  lidPivot.name = 'lid_pivot';

  if (lidNode) {
    const hingePos = crateTemplate.lidHingePos
      ? crateTemplate.lidHingePos.clone()
      : new THREE.Vector3(
          0,
          crateTemplate.normalizedSize.y * 0.89,
          -crateTemplate.normalizedSize.z * 0.45
        );
    lidPivot.position.copy(hingePos);
    wrapper.add(lidPivot);
    lidPivot.attach(lidNode);
  } else {
    wrapper.add(lidPivot);
  }

  const closedRotX = 0;
  const openRotX = -1.35;
  const targetRot = isOpen ? openRotX : closedRotX;
  lidPivot.rotation.x = targetRot;
  (lidPivot as any).closedRotX = closedRotX;
  (lidPivot as any).openRotX = openRotX;
  (lidPivot as any).targetRotX = targetRot;

  return {
    modelGroup: wrapper,
    size: crateTemplate.normalizedSize.clone(),
  };
}

export function createSupplyCrateInstance(
  isOpen: boolean,
  targetWidth?: number
): { modelGroup: THREE.Group; size: THREE.Vector3 } | null {
  if (!supplyTemplate) return null;

  const wrapper = new THREE.Group();
  wrapper.name = 'supply_crate_glb';

  const clonedScene = supplyTemplate.gltf.scene.clone(true);
  const dupClosed =
    clonedScene.getObjectByName('CrateBase_Low.001') ||
    clonedScene.getObjectByName('CrateBase_Low001');
  if (dupClosed) {
    dupClosed.parent?.remove(dupClosed);
  }

  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  const modelOffset = new THREE.Group();
  modelOffset.rotation.y = Math.PI;
  modelOffset.scale.setScalar(supplyTemplate.scale);
  modelOffset.position.set(
    supplyTemplate.offsetX,
    supplyTemplate.offsetY,
    supplyTemplate.offsetZ
  );
  modelOffset.add(clonedScene);
  wrapper.add(modelOffset);

  wrapper.updateMatrixWorld(true);
  const lidNode = clonedScene.getObjectByName('CrateLid_Low');
  const lidPivot = new THREE.Group();
  lidPivot.name = 'lid_pivot';

  if (lidNode) {
    const hingePos = supplyTemplate.lidHingePos
      ? supplyTemplate.lidHingePos.clone()
      : new THREE.Vector3(
          0,
          supplyTemplate.normalizedSize.y * 0.68,
          -supplyTemplate.normalizedSize.z * 0.48
        );
    lidPivot.position.copy(hingePos);
    wrapper.add(lidPivot);
    lidPivot.attach(lidNode);
  } else {
    wrapper.add(lidPivot);
  }

  const closedRotX = Math.PI / 2;
  const openRotX = -0.15;
  const targetRot = isOpen ? openRotX : closedRotX;
  lidPivot.rotation.x = targetRot;
  (lidPivot as any).closedRotX = closedRotX;
  (lidPivot as any).openRotX = openRotX;
  (lidPivot as any).targetRotX = targetRot;

  const widthMul =
    targetWidth && supplyTemplate.normalizedSize.x > 0.01
      ? targetWidth / supplyTemplate.normalizedSize.x
      : 1;
  if (widthMul !== 1) {
    wrapper.scale.setScalar(widthMul);
  }

  return {
    modelGroup: wrapper,
    size: supplyTemplate.normalizedSize.clone().multiplyScalar(widthMul),
  };
}

function createAmmoHealthSubInstance(
  keepNodeName: 'healthbox' | 'ammobox',
  removeNodeName: 'ammobox' | 'healthbox',
  meta: UnitBoxMeta | null,
  targetWidth: number
): { modelGroup: THREE.Group; size: THREE.Vector3 } | null {
  if (!ammoHealthTemplate || !meta) return null;

  const wrapper = new THREE.Group();
  wrapper.name = `${keepNodeName}_glb`;

  const clonedScene = ammoHealthTemplate.gltf.scene.clone(true);
  const sibling = clonedScene.getObjectByName(removeNodeName);
  if (sibling) {
    sibling.parent?.remove(sibling);
  }

  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  const modelOffset = new THREE.Group();
  modelOffset.rotation.y = Math.PI / 2;
  modelOffset.scale.setScalar(meta.unitScale * targetWidth);
  modelOffset.position.set(
    meta.unitOffset.x * targetWidth,
    meta.unitOffset.y * targetWidth,
    meta.unitOffset.z * targetWidth
  );
  modelOffset.add(clonedScene);
  wrapper.add(modelOffset);

  return {
    modelGroup: wrapper,
    size: meta.unitSize.clone().multiplyScalar(targetWidth),
  };
}

export function createHealthBoxInstance(
  variant: 'chest' | 'loot' = 'chest'
): { modelGroup: THREE.Group; size: THREE.Vector3 } | null {
  if (!ammoHealthTemplate?.health) return null;
  const width = variant === 'chest' ? MEDICAL_CHEST_TARGET_WIDTH : MEDICINE_POUCH_TARGET_WIDTH;
  return createAmmoHealthSubInstance('healthbox', 'ammobox', ammoHealthTemplate.health, width);
}

export function createAmmoBoxInstance(
  variant: 'chest' | 'loot'
): { modelGroup: THREE.Group; size: THREE.Vector3 } | null {
  if (!ammoHealthTemplate?.ammo) return null;
  const width = variant === 'chest' ? AMMO_CHEST_TARGET_WIDTH : AMMO_LOOT_TARGET_WIDTH;
  return createAmmoHealthSubInstance('ammobox', 'healthbox', ammoHealthTemplate.ammo, width);
}

export function createOilDrumInstance(): {
  modelGroup: THREE.Group;
  size: THREE.Vector3;
  primaryMat?: THREE.MeshStandardMaterial;
} | null {
  if (!oilDrumTemplate) return null;

  const wrapper = new THREE.Group();
  wrapper.name = 'oil_drum_glb';

  const clonedScene = oilDrumTemplate.gltf.scene.clone(true);
  let primaryMat: THREE.MeshStandardMaterial | undefined;

  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    // Clone material per barrel instance so individual damage charring doesn't darken other drums
    if (!Array.isArray(mesh.material) && (mesh.material as THREE.MeshStandardMaterial)?.isMeshStandardMaterial) {
      const clonedMat = (mesh.material as THREE.MeshStandardMaterial).clone();
      mesh.material = clonedMat;
      if (!primaryMat) {
        primaryMat = clonedMat;
      }
    }
  });

  const modelOffset = new THREE.Group();
  modelOffset.scale.setScalar(oilDrumTemplate.scale);
  modelOffset.position.set(
    oilDrumTemplate.offsetX,
    oilDrumTemplate.offsetY,
    oilDrumTemplate.offsetZ
  );
  modelOffset.add(clonedScene);
  wrapper.add(modelOffset);

  return {
    modelGroup: wrapper,
    size: oilDrumTemplate.normalizedSize.clone(),
    primaryMat,
  };
}

export function createTireStackInstance(): {
  modelGroup: THREE.Group;
  size: THREE.Vector3;
} | null {
  if (!tireStackTemplate) return null;

  const wrapper = new THREE.Group();
  wrapper.name = 'tire_stack_glb';

  const clonedScene = tireStackTemplate.gltf.scene.clone(true);
  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });

  const modelOffset = new THREE.Group();
  modelOffset.scale.setScalar(tireStackTemplate.scale);
  modelOffset.position.set(
    tireStackTemplate.offsetX,
    tireStackTemplate.offsetY,
    tireStackTemplate.offsetZ
  );
  modelOffset.add(clonedScene);
  wrapper.add(modelOffset);

  return {
    modelGroup: wrapper,
    size: tireStackTemplate.normalizedSize.clone(),
  };
}

export function createMilitaryTruckInstance(): {
  modelGroup: THREE.Group;
  size: THREE.Vector3;
} | null {
  if (!militaryTruckTemplate) return null;

  const wrapper = new THREE.Group();
  wrapper.name = 'military_truck_glb';

  const clonedScene = militaryTruckTemplate.gltf.scene.clone(true);
  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });

  const modelOffset = new THREE.Group();
  modelOffset.scale.setScalar(militaryTruckTemplate.scale);
  modelOffset.position.set(
    militaryTruckTemplate.offsetX,
    militaryTruckTemplate.offsetY,
    militaryTruckTemplate.offsetZ
  );
  modelOffset.add(clonedScene);
  wrapper.add(modelOffset);

  return {
    modelGroup: wrapper,
    size: militaryTruckTemplate.normalizedSize.clone(),
  };
}

export function createAmmoBoxLargeInstance(): {
  modelGroup: THREE.Group;
  size: THREE.Vector3;
} | null {
  if (!ammoBoxLargeTemplate) return null;

  const wrapper = new THREE.Group();
  wrapper.name = 'ammo_box_large_glb';

  const clonedScene = ammoBoxLargeTemplate.gltf.scene.clone(true);
  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });

  const modelOffset = new THREE.Group();
  modelOffset.scale.setScalar(ammoBoxLargeTemplate.scale);
  modelOffset.position.set(
    ammoBoxLargeTemplate.offsetX,
    ammoBoxLargeTemplate.offsetY,
    ammoBoxLargeTemplate.offsetZ
  );
  modelOffset.add(clonedScene);
  wrapper.add(modelOffset);

  return {
    modelGroup: wrapper,
    size: ammoBoxLargeTemplate.normalizedSize.clone(),
  };
}

export function createShipContainerInstance(
  targetW: number,
  targetH: number,
  targetD: number
): {
  modelGroup: THREE.Group;
  size: THREE.Vector3;
} | null {
  if (!shipContainerTemplate) return null;

  const wrapper = new THREE.Group();
  wrapper.name = 'ship_container_glb';

  const clonedScene = shipContainerTemplate.gltf.scene.clone(true);
  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });

  const { rawSize, rawCenter, rawMinY } = shipContainerTemplate;
  const orientedAlongX = targetW > targetD;
  const localTargetW = orientedAlongX ? targetD : targetW;
  const localTargetD = orientedAlongX ? targetW : targetD;

  const sx = rawSize.x > 0.01 ? localTargetW / rawSize.x : 1;
  const sy = rawSize.y > 0.01 ? targetH / rawSize.y : 1;
  const sz = rawSize.z > 0.01 ? localTargetD / rawSize.z : 1;

  const modelOffset = new THREE.Group();
  modelOffset.scale.set(sx, sy, sz);
  modelOffset.position.set(-rawCenter.x * sx, -rawMinY * sy, -rawCenter.z * sz);
  modelOffset.add(clonedScene);
  wrapper.add(modelOffset);

  if (orientedAlongX) {
    wrapper.rotation.y = Math.PI / 2;
  }

  return {
    modelGroup: wrapper,
    size: new THREE.Vector3(targetW, targetH, targetD),
  };
}

export function createWoodenPalletStackInstance(tiers = 5): {
  modelGroup: THREE.Group;
  size: THREE.Vector3;
} | null {
  if (!woodenPalletTemplate) return null;

  const stackGroup = new THREE.Group();
  stackGroup.name = 'wooden_pallet_stack_glb';
  const unitH = woodenPalletTemplate.normalizedSize.y || 0.238;

  for (let tier = 0; tier < tiers; tier++) {
    const clonedScene = woodenPalletTemplate.gltf.scene.clone(true);
    clonedScene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    });

    const tierPivot = new THREE.Group();
    const jitterX = tier === 0 ? 0 : (tier % 2 === 0 ? 0.015 : -0.018);
    const jitterZ = tier === 0 ? 0 : (tier % 2 === 0 ? -0.015 : 0.016);
    const jitterRotY =
      tier === 0 ? 0 : (tier % 2 === 0 ? 0.05 : -0.06) + (tier === tiers - 1 ? 0.07 : 0);

    tierPivot.position.set(jitterX, tier * unitH, jitterZ);
    tierPivot.rotation.y = jitterRotY;

    const modelOffset = new THREE.Group();
    modelOffset.scale.setScalar(woodenPalletTemplate.scale);
    modelOffset.position.set(
      woodenPalletTemplate.offsetX,
      woodenPalletTemplate.offsetY,
      woodenPalletTemplate.offsetZ
    );
    modelOffset.add(clonedScene);
    tierPivot.add(modelOffset);
    stackGroup.add(tierPivot);
  }

  return {
    modelGroup: stackGroup,
    size: new THREE.Vector3(
      woodenPalletTemplate.normalizedSize.x,
      unitH * tiers,
      woodenPalletTemplate.normalizedSize.z
    ),
  };
}

export function createWeaponDropCaseInstance(targetWidth?: number): {
  modelGroup: THREE.Group;
  size: THREE.Vector3;
} | null {
  if (!sciFiCrateTemplate) return null;

  const wrapper = new THREE.Group();
  wrapper.name = 'weapon_drop_case_glb';

  const clonedScene = sciFiCrateTemplate.gltf.scene.clone(true);
  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });

  const widthMul =
    targetWidth && sciFiCrateTemplate.normalizedSize.x > 0.01
      ? targetWidth / sciFiCrateTemplate.normalizedSize.x
      : 1;

  const modelOffset = new THREE.Group();
  modelOffset.scale.setScalar(sciFiCrateTemplate.scale * widthMul);
  modelOffset.position.set(
    sciFiCrateTemplate.offsetX * widthMul,
    sciFiCrateTemplate.offsetY * widthMul,
    sciFiCrateTemplate.offsetZ * widthMul
  );
  modelOffset.add(clonedScene);
  wrapper.add(modelOffset);

  return {
    modelGroup: wrapper,
    size: sciFiCrateTemplate.normalizedSize.clone().multiplyScalar(widthMul),
  };
}

export function createCoverCrateInstance(
  targetW = 2.0,
  targetH = 1.6,
  targetD = 2.0
): {
  modelGroup: THREE.Group;
  size: THREE.Vector3;
} | null {
  if (!crateTemplate) return null;

  const wrapper = new THREE.Group();
  wrapper.name = 'cover_crate_glb';

  const clonedScene = crateTemplate.gltf.scene.clone(true);
  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });

  const baseSize = crateTemplate.normalizedSize;
  const mulX = baseSize.x > 0.01 ? targetW / baseSize.x : 1.3;
  const mulY = baseSize.y > 0.01 ? targetH / baseSize.y : 1.5;
  const mulZ = baseSize.z > 0.01 ? targetD / baseSize.z : 1.6;

  const modelOffset = new THREE.Group();
  modelOffset.scale.set(
    crateTemplate.scale * mulX,
    crateTemplate.scale * mulY,
    crateTemplate.scale * mulZ
  );
  modelOffset.position.set(
    crateTemplate.offsetX * mulX,
    crateTemplate.offsetY * mulY,
    crateTemplate.offsetZ * mulZ
  );
  modelOffset.add(clonedScene);
  wrapper.add(modelOffset);

  return {
    modelGroup: wrapper,
    size: new THREE.Vector3(targetW, targetH, targetD),
  };
}

export function createKeycardInstance(): {
  modelGroup: THREE.Group;
  size: THREE.Vector3;
} | null {
  if (!keycardTemplate) return null;

  const wrapper = new THREE.Group();
  wrapper.name = 'keycard_glb';

  const clonedScene = keycardTemplate.gltf.scene.clone(true);
  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });

  const modelOffset = new THREE.Group();
  modelOffset.scale.setScalar(keycardTemplate.scale);
  modelOffset.position.set(
    keycardTemplate.offsetX,
    keycardTemplate.offsetY,
    keycardTemplate.offsetZ
  );
  modelOffset.add(clonedScene);
  wrapper.add(modelOffset);

  return {
    modelGroup: wrapper,
    size: keycardTemplate.normalizedSize.clone(),
  };
}

export function createDeathCrateInstance(): {
  modelGroup: THREE.Group;
  size: THREE.Vector3;
} | null {
  if (!deathCrateTemplate) return null;

  const wrapper = new THREE.Group();
  wrapper.name = 'death_crate_glb';

  const clonedScene = deathCrateTemplate.gltf.scene.clone(true);
  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });

  const modelOffset = new THREE.Group();
  modelOffset.scale.setScalar(deathCrateTemplate.scale);
  modelOffset.position.set(
    deathCrateTemplate.offsetX,
    deathCrateTemplate.offsetY,
    deathCrateTemplate.offsetZ
  );
  modelOffset.add(clonedScene);
  wrapper.add(modelOffset);

  return {
    modelGroup: wrapper,
    size: deathCrateTemplate.normalizedSize.clone(),
  };
}

export function createMedicinePouchInstance(): {
  modelGroup: THREE.Group;
  size: THREE.Vector3;
} | null {
  if (!medicinePouchTemplate) return null;

  const wrapper = new THREE.Group();
  wrapper.name = 'medicine_pouch_glb';

  const clonedScene = medicinePouchTemplate.gltf.scene.clone(true);
  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });

  const modelOffset = new THREE.Group();
  modelOffset.scale.setScalar(medicinePouchTemplate.scale);
  modelOffset.position.set(
    medicinePouchTemplate.offsetX,
    medicinePouchTemplate.offsetY,
    medicinePouchTemplate.offsetZ
  );
  modelOffset.add(clonedScene);
  wrapper.add(modelOffset);

  return {
    modelGroup: wrapper,
    size: medicinePouchTemplate.normalizedSize.clone(),
  };
}

export function createAmmoDropBoxInstance(): {
  modelGroup: THREE.Group;
  size: THREE.Vector3;
} | null {
  if (!ammoDropBoxTemplate) return null;

  const wrapper = new THREE.Group();
  wrapper.name = 'ammo_drop_box_glb';

  const clonedScene = ammoDropBoxTemplate.gltf.scene.clone(true);
  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });

  const modelOffset = new THREE.Group();
  modelOffset.scale.setScalar(ammoDropBoxTemplate.scale);
  modelOffset.position.set(
    ammoDropBoxTemplate.offsetX,
    ammoDropBoxTemplate.offsetY,
    ammoDropBoxTemplate.offsetZ
  );
  modelOffset.add(clonedScene);
  wrapper.add(modelOffset);

  return {
    modelGroup: wrapper,
    size: ammoDropBoxTemplate.normalizedSize.clone(),
  };
}

export function createMreRationInstance(): {
  modelGroup: THREE.Group;
  size: THREE.Vector3;
} | null {
  if (!mreRationTemplate) return null;

  const wrapper = new THREE.Group();
  wrapper.name = 'mre_ration_glb';

  const clonedScene = mreRationTemplate.gltf.scene.clone(true);
  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });

  const modelOffset = new THREE.Group();
  modelOffset.scale.setScalar(mreRationTemplate.scale);
  modelOffset.position.set(
    mreRationTemplate.offsetX,
    mreRationTemplate.offsetY,
    mreRationTemplate.offsetZ
  );
  modelOffset.add(clonedScene);
  wrapper.add(modelOffset);

  return {
    modelGroup: wrapper,
    size: mreRationTemplate.normalizedSize.clone(),
  };
}
