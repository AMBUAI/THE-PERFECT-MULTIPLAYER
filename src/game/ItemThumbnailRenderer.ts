import * as THREE from 'three';
import { WEAPON_CATALOG } from '../../shared/weapons.ts';
import { COSMETIC_CATALOG } from '../../shared/cosmetics.ts';
import { buildCosmeticThumbnailMesh } from './CosmeticMeshFactory.ts';
import {
  createAmmoDropBoxInstance,
  createKeycardInstance,
  createMedicinePouchInstance,
  createMreRationInstance,
  loadAmmoDropBoxTemplate,
  loadKeycardTemplate,
  loadMedicinePouchTemplate,
  loadMreRationTemplate,
} from './PropModelLoader.ts';
import { WeaponRenderer } from './WeaponRenderer.ts';
import { loadGlbWeaponTemplate } from './WeaponModelLoader.ts';
import {
  isDuffelBackpackItem,
  isFuturisticWingsBackpackItem,
  isMilitaryBackpackArchetype,
  isPicnicBasketBackpackItem,
  isSmallBackpackItem,
  loadDuffelBackpackTemplate,
  loadFuturisticWingsBackpackTemplate,
  loadMilitaryBackpackTemplate,
  loadPicnicBasketTemplate,
  loadSmallBackpackTemplate,
} from './CosmeticModelLoader.ts';
import {
  getWebGLCapabilities,
  isRendererContextHealthy,
  safeDisposeRenderer,
} from './webglCapabilities.ts';

const thumbnailCache = new Map<string, string>();
const failedIds = new Set<string>();
const pendingQueue: string[] = [];
const queuedOrActive = new Set<string>();
const listeners = new Set<() => void>();

let isProcessingQueue = false;
let sharedThumbRenderer: THREE.WebGLRenderer | null = null;
let sharedThumbContextLost = false;

const RENDER_SIZE = 128;

function detectSoftwareGl(): boolean {
  const caps = getWebGLCapabilities();
  return !caps.webglSupported || caps.isSoftwareGl;
}

function getOrCreateThumbnailRenderer(): THREE.WebGLRenderer | null {
  if (sharedThumbContextLost && sharedThumbRenderer && !isRendererContextHealthy(sharedThumbRenderer)) {
    safeDisposeRenderer(sharedThumbRenderer);
    sharedThumbRenderer = null;
    sharedThumbContextLost = false;
  }

  if (!sharedThumbRenderer) {
    try {
      const r = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        preserveDrawingBuffer: true,
        powerPreference: 'low-power',
      });
      r.setPixelRatio(1);
      r.setSize(RENDER_SIZE, RENDER_SIZE, false);
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.25;
      r.setClearColor(0x000000, 0);

      r.domElement.addEventListener(
        'webglcontextlost',
        (e) => {
          e.preventDefault();
          sharedThumbContextLost = true;
        },
        false
      );
      r.domElement.addEventListener(
        'webglcontextrestored',
        () => {
          sharedThumbContextLost = false;
        },
        false
      );

      sharedThumbRenderer = r;
    } catch {
      return null;
    }
  }

  if (!isRendererContextHealthy(sharedThumbRenderer)) {
    return null;
  }
  return sharedThumbRenderer;
}

function notifySubscribers() {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore listener errors
    }
  }
}

export function subscribeItemThumbnails(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getCachedItemThumbnail(itemId: string): string | null {
  return thumbnailCache.get(itemId) || null;
}

function isRenderable3DItem(itemId: string): boolean {
  if (WEAPON_CATALOG[itemId] || COSMETIC_CATALOG[itemId]) return true;
  return itemId === 'medkit' || itemId === 'ammo_box' || itemId === 'keycard' || itemId === 'mre_ration';
}

export function requestItemThumbnail(itemId: string) {
  if (!itemId || thumbnailCache.has(itemId) || failedIds.has(itemId) || queuedOrActive.has(itemId)) {
    return;
  }
  if (!isRenderable3DItem(itemId)) {
    return;
  }
  if (detectSoftwareGl()) {
    return;
  }

  queuedOrActive.add(itemId);
  pendingQueue.push(itemId);
  if (!isProcessingQueue) {
    void processThumbnailQueue();
  }
}

function disposeTransientObject(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !mesh.geometry.userData?.__sharedGltfResource) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        // Keep shared GLB materials and ProceduralTextures maps untouched
        if (!m.userData?.__sharedGltfResource) {
          m.dispose();
        }
      }
    }
  });
}

async function buildPreviewMesh(itemId: string): Promise<THREE.Object3D | null> {
  if (itemId === 'medkit') {
    await loadMedicinePouchTemplate();
    const inst = createMedicinePouchInstance();
    if (!inst) return null;
    inst.modelGroup.rotation.set(0.28, -0.58, 0.08);
    return inst.modelGroup;
  }
  if (itemId === 'ammo_box') {
    await loadAmmoDropBoxTemplate();
    const inst = createAmmoDropBoxInstance();
    if (!inst) return null;
    inst.modelGroup.rotation.set(0.22, -0.62, 0.06);
    return inst.modelGroup;
  }
  if (itemId === 'keycard') {
    await loadKeycardTemplate();
    const inst = createKeycardInstance();
    if (!inst) return null;
    inst.modelGroup.rotation.set(0.18, -0.45, -0.14);
    return inst.modelGroup;
  }
  if (itemId === 'mre_ration') {
    await loadMreRationTemplate();
    const inst = createMreRationInstance();
    if (!inst) return null;
    inst.modelGroup.rotation.set(0.32, -0.52, 0.1);
    return inst.modelGroup;
  }

  const wep = WEAPON_CATALOG[itemId];
  if (wep) {
    await loadGlbWeaponTemplate(wep.id);
    const mesh = WeaponRenderer.createWeaponMesh(wep, false, 'woodland');
    // Profile angle showing silhouette clearly in square slot
    if (wep.category === 'melee') {
      mesh.rotation.set(0.45, Math.PI * 0.44, -0.55);
    } else if (wep.category === 'grenade') {
      mesh.rotation.set(0.3, Math.PI * 0.35, -0.2);
    } else if (wep.category === 'pistol') {
      mesh.rotation.set(0.12, Math.PI * 0.42, 0.1);
    } else {
      mesh.rotation.set(0.1, Math.PI * 0.44, 0.14);
    }
    return mesh;
  }

  const cosmetic = COSMETIC_CATALOG[itemId];
  if (cosmetic) {
    if (cosmetic.category === 'backpack') {
      if (isMilitaryBackpackArchetype(cosmetic.archetype)) {
        await loadMilitaryBackpackTemplate();
      } else if (isSmallBackpackItem(cosmetic)) {
        await loadSmallBackpackTemplate();
      } else if (isDuffelBackpackItem(cosmetic)) {
        await loadDuffelBackpackTemplate();
      } else if (isFuturisticWingsBackpackItem(cosmetic)) {
        await loadFuturisticWingsBackpackTemplate();
      } else if (isPicnicBasketBackpackItem(cosmetic)) {
        await loadPicnicBasketTemplate();
      }
    }
    return buildCosmeticThumbnailMesh(cosmetic);
  }

  return null;
}

async function processThumbnailQueue() {
  if (isProcessingQueue) return;
  isProcessingQueue = true;

  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;

  try {
    const renderer = getOrCreateThumbnailRenderer();
    if (!renderer) {
      pendingQueue.length = 0;
      queuedOrActive.clear();
      return;
    }

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(32, 1, 0.02, 50);

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.85);
    const keyLight = new THREE.DirectionalLight(0xfffbeb, 2.35);
    keyLight.position.set(2.5, 3.6, 3.2);
    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.15);
    rimLight.position.set(-2.8, 1.4, -2.5);
    scene.add(hemi, keyLight, rimLight);

    const box = new THREE.Box3();
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();

    while (pendingQueue.length > 0) {
      if (sharedThumbContextLost || !isRendererContextHealthy(renderer)) {
        break;
      }

      const itemId = pendingQueue.shift()!;
      queuedOrActive.delete(itemId);

      if (thumbnailCache.has(itemId) || failedIds.has(itemId)) {
        continue;
      }

      let previewObj: THREE.Object3D | null = null;
      try {
        previewObj = await buildPreviewMesh(itemId);
        if (!previewObj) {
          failedIds.add(itemId);
          continue;
        }

        if (sharedThumbContextLost || !isRendererContextHealthy(renderer)) {
          break;
        }

        scene.add(previewObj);
        previewObj.updateMatrixWorld(true);
        box.setFromObject(previewObj);
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z, 0.08);
        const fovRad = THREE.MathUtils.degToRad(camera.fov);
        const fitDist = (maxDim / 2 / Math.tan(fovRad / 2)) * 1.42;

        camera.position.set(center.x, center.y + maxDim * 0.08, center.z + fitDist);
        camera.lookAt(center);
        camera.updateProjectionMatrix();

        renderer.clear();
        renderer.render(scene, camera);

        if (sharedThumbContextLost || !isRendererContextHealthy(renderer)) {
          break;
        }

        const dataUrl = renderer.domElement.toDataURL('image/png');
        if (dataUrl && dataUrl.startsWith('data:image/png')) {
          thumbnailCache.set(itemId, dataUrl);
          notifySubscribers();
        } else {
          failedIds.add(itemId);
        }
      } catch {
        failedIds.add(itemId);
      } finally {
        if (previewObj && scene) {
          scene.remove(previewObj);
          disposeTransientObject(previewObj);
        }
      }

      // Yield briefly to keep main thread frame pacing smooth during gameplay
      await new Promise((resolve) => setTimeout(resolve, 16));
    }
  } catch {
    // Graceful degradation to built-in vector art
  } finally {
    scene = null;
    camera = null;
    isProcessingQueue = false;
  }
}
