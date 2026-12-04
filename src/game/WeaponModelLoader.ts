import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  createResilientGltfLoader,
  enqueueGlbLoad,
  sanitizeSceneMaterialsAndGeometry,
} from './gltfHelper.ts';

export const FN_M4A1_CARBINE_URL = '/models/weapons/fn-m4a1_carbine.glb';
export const AK_103_URL = '/models/weapons/ak-103.glb';
export const HK416_URL = '/models/weapons/hk416.glb';
export const FN_SCAR_L_URL = '/models/weapons/fn-scar_l.glb';
export const FAMAS_URL = '/models/weapons/famas_with_camo_pattern.glb';

// Minimum distance (meters) from camera eye to rearmost sight/optic housing face
// Keeps all viewmodel geometry >= 4-5x safely beyond camera.near (0.05m) even at peak ADS recoil (+0.045m)
export const MIN_OPTIC_REAR_CLEARANCE = 0.26;
export const MIN_IRONSIGHT_REAR_CLEARANCE = 0.20;
const ADS_FOV_RAD = THREE.MathUtils.degToRad(48);
const TARGET_APERTURE_SCREEN_RATIO = 0.145;

export type GlbSightType = 'glass' | 'scope_aperture' | 'iron';

export interface CustomGlbWeaponConfig {
  id: string;
  groupName: string;
  url: string;
  /** Desired overall barrel-to-stock length in meters */
  targetLength: number;
  /** Y rotation (radians) that aims the muzzle straight down -Z and ejection port toward +X */
  yaw: number;
  /** Optional node name substrings to strip (e.g. baked laser beams) */
  stripNodePatterns?: string[];
  /** Optional node names to fold/hide only while in FPP ADS (e.g. rear backup iron sight behind magnifier) */
  hideInAdsNodeNames?: string[];
  /** Optional preferred upper optic glass mesh name for reticle placement when weapon has dual lenses */
  preferReticleGlassNodeName?: string;
  /** Optional exact object names for fine anchor overrides */
  bodyNodeName?: string;
  gripNodeName?: string;
  triggerNodeName?: string;
  muzzleNodeName?: string;
  ejectNodeName?: string;
  /** Force iron-sight calibration even if specular lens nodes exist */
  preferIronSights?: boolean;
  /** Desired target grip Z in normalized weapon space (defaults near tactical right hand +0.06m) */
  targetGripZ?: number;
  /** Optional explicit pistol-grip Z in aligned raw model coordinates when model has merged body meshes */
  gripZAligned?: number;
  /** Optional explicit ejection port [y, z] in aligned raw model coordinates (e.g. bullpup rear magwell) */
  ejectYZAligned?: [number, number];
  /** Optional planar sight glass extraction for GLBs whose reflex lens triangles were baked into an opaque mesh */
  extractEmbeddedGlass?: {
    min: [number, number, number];
    max: [number, number, number];
    minNormalZ?: number;
  };
  /** Desired target sight height Y above hand grip origin (defaults +0.086m) */
  targetSightY?: number;
  /** Target vertical FOV in degrees when ADS (48 for reflex/iron, 32 for ACOG/DMR) */
  adsFovDeg?: number;
}

export interface WeaponTemplateMetadata {
  gltf: GLTF;
  config: CustomGlbWeaponConfig;
  scale: number;
  yaw: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  muzzlePos: [number, number, number];
  ejectPos: [number, number, number];
  opticPos: [number, number, number];
  opticRearZ: number;
  adsEyeRelief: number;
  sightType: GlbSightType;
  apertureHeight: number;
}

export const GLB_WEAPON_CONFIGS: Record<string, CustomGlbWeaponConfig> = {
  m4a1: {
    id: 'm4a1',
    groupName: 'fn_m4a1_carbine_glb',
    url: FN_M4A1_CARBINE_URL,
    targetLength: 1.38,
    yaw: -1.52459,
    stripNodePatterns: ['laser'],
    muzzleNodeName: 'Cylinder.014_1001_0',
    targetSightY: 0.086,
  },
  ak103: {
    id: 'ak103',
    groupName: 'ak_103_glb',
    url: AK_103_URL,
    targetLength: 1.18,
    yaw: Math.PI / 2,
    bodyNodeName: 'AK_103_Default_Material.001_0',
    triggerNodeName: 'Trigger_AK_Default_Material.001_0',
    ejectNodeName: 'Gate_AK_Default_Material.001_0',
    preferIronSights: true,
    targetGripZ: 0.04,
    targetSightY: 0.086,
  },
  hk416: {
    id: 'hk416',
    groupName: 'hk416_glb',
    url: HK416_URL,
    targetLength: 1.24,
    yaw: Math.PI / 2,
    bodyNodeName: 'Plane.017_Gun_0',
    gripNodeName: 'Circle.023_Gun_0',
    triggerNodeName: 'Plane.022_Gun_0',
    muzzleNodeName: 'Circle.026_Gun_0',
    ejectNodeName: 'Circle.008_Gun_0',
    targetGripZ: 0.08,
  },
  scar_l: {
    id: 'scar_l',
    groupName: 'fn_scar_l_glb',
    url: FN_SCAR_L_URL,
    targetLength: 1.26,
    yaw: Math.PI,
    gripNodeName: 'z3s9jp_low_ruchka_0',
    hideInAdsNodeNames: ['z3s9jp_low.001_main_0'],
    preferReticleGlassNodeName: 'z3s9jp_low_Glass 2.4_0',
    targetGripZ: 0.05,
    targetSightY: 0.086,
  },
  famas: {
    id: 'famas',
    groupName: 'famas_glb',
    url: FAMAS_URL,
    targetLength: 1.06,
    yaw: 0,
    extractEmbeddedGlass: {
      min: [-0.43, 3.60, -1.228],
      max: [0.26, 4.42, -1.208],
      minNormalZ: 0.99,
    },
    gripZAligned: -0.06,
    ejectYZAligned: [1.8, 3.1],
    targetGripZ: 0.04,
    targetSightY: 0.086,
  },
};

const templateCache = new Map<string, WeaponTemplateMetadata>();
const loadingPromises = new Map<string, Promise<WeaponTemplateMetadata | null>>();
const failedLoads = new Set<string>();

let maxAnisotropy = 4;

export function setWeaponTextureAnisotropy(anisotropy: number) {
  maxAnisotropy = Math.max(1, anisotropy);
  for (const tpl of templateCache.values()) {
    applyWeaponTextureQuality(tpl.gltf.scene);
  }
}

function applyWeaponTextureQuality(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    if (mesh.geometry) {
      mesh.geometry.userData.__sharedGltfResource = true;
    }
    if (!mesh.material) return;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      mat.userData.__sharedGltfResource = true;
      const matName = (mat.name || '').toLowerCase();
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
        if (std.normalMap) {
          std.normalMap.anisotropy = maxAnisotropy;
        }
        if (std.roughnessMap) {
          std.roughnessMap.anisotropy = maxAnisotropy;
        }
        if (std.metalnessMap) {
          std.metalnessMap.anisotropy = maxAnisotropy;
        }

        if (matName.includes('glass') || matName.includes('lens')) {
          std.transparent = true;
          std.opacity = 0.24;
          std.depthWrite = false;
          std.roughness = 0.06;
          std.metalness = 0.22;
          std.envMapIntensity = 1.25;
          mesh.renderOrder = 2;
        } else {
          std.envMapIntensity = Math.max(std.envMapIntensity ?? 1, 1.35);
        }
        std.needsUpdate = true;
      }
    }
  });
}

function isTransparentGlassMesh(mesh: THREE.Mesh): boolean {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return mats.some((m) => {
    if (!m) return false;
    const matName = (m.name || '').toLowerCase();
    return Boolean(m.transparent || matName.includes('glass') || matName.includes('lens'));
  });
}

/**
 * Separates planar sight-lens triangles baked inside an opaque mesh into a
 * dedicated transparent optical-glass sibling mesh so ADS looks cleanly through
 * the reflex housing without occlusion.
 */
function extractEmbeddedOpticGlass(
  root: THREE.Object3D,
  config: CustomGlbWeaponConfig
): void {
  const spec = config.extractEmbeddedGlass;
  if (!spec) return;

  const minNormalZ = spec.minNormalZ ?? 0.9;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const triNormal = new THREE.Vector3();

  const additions: { parent: THREE.Object3D; glassMesh: THREE.Mesh }[] = [];

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    if (isTransparentGlassMesh(mesh)) return;

    const geom = mesh.geometry;
    const pos = geom.getAttribute('position');
    if (!pos) return;

    const idx = geom.getIndex();
    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    const keepIndices: number[] = [];
    const glassIndices: number[] = [];

    for (let i = 0; i < triCount; i++) {
      const i0 = idx ? idx.getX(i * 3) : i * 3;
      const i1 = idx ? idx.getX(i * 3 + 1) : i * 3 + 1;
      const i2 = idx ? idx.getX(i * 3 + 2) : i * 3 + 2;

      a.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);

      e1.subVectors(b, a);
      e2.subVectors(c, a);
      triNormal.crossVectors(e1, e2).normalize();

      const minX = Math.min(a.x, b.x, c.x);
      const maxX = Math.max(a.x, b.x, c.x);
      const minY = Math.min(a.y, b.y, c.y);
      const maxY = Math.max(a.y, b.y, c.y);
      const minZ = Math.min(a.z, b.z, c.z);
      const maxZ = Math.max(a.z, b.z, c.z);

      const inBox =
        minX >= spec.min[0] &&
        maxX <= spec.max[0] &&
        minY >= spec.min[1] &&
        maxY <= spec.max[1] &&
        minZ >= spec.min[2] &&
        maxZ <= spec.max[2];

      if (inBox && Math.abs(triNormal.z) >= minNormalZ) {
        glassIndices.push(i0, i1, i2);
      } else {
        keepIndices.push(i0, i1, i2);
      }
    }

    if (glassIndices.length === 0) return;

    const keepGeom = geom.clone();
    keepGeom.setIndex(keepIndices);
    keepGeom.computeBoundingBox();
    keepGeom.computeBoundingSphere();
    mesh.geometry = keepGeom;

    // Build a compact BufferGeometry containing ONLY the glass vertices so
    // Three.js Box3.setFromObject() computes exact lens bounds (not full-gun bounds).
    const glassGeom = new THREE.BufferGeometry();
    const remap = new Map<number, number>();
    const compactIndices: number[] = [];
    const orderedOrigIndices: number[] = [];
    for (const origIdx of glassIndices) {
      let mapped = remap.get(origIdx);
      if (mapped === undefined) {
        mapped = orderedOrigIndices.length;
        remap.set(origIdx, mapped);
        orderedOrigIndices.push(origIdx);
      }
      compactIndices.push(mapped);
    }

    for (const [attrName, attr] of Object.entries(geom.attributes)) {
      const itemSize = attr.itemSize;
      const dstArr = new Float32Array(orderedOrigIndices.length * itemSize);
      for (let vIdx = 0; vIdx < orderedOrigIndices.length; vIdx++) {
        const origIdx = orderedOrigIndices[vIdx];
        const dstOff = vIdx * itemSize;
        if (itemSize >= 1) dstArr[dstOff] = attr.getX(origIdx);
        if (itemSize >= 2) dstArr[dstOff + 1] = attr.getY(origIdx);
        if (itemSize >= 3) dstArr[dstOff + 2] = attr.getZ(origIdx);
        if (itemSize >= 4) dstArr[dstOff + 3] = attr.getW(origIdx);
      }
      glassGeom.setAttribute(attrName, new THREE.BufferAttribute(dstArr, itemSize));
    }
    glassGeom.setIndex(compactIndices);
    glassGeom.computeBoundingBox();
    glassGeom.computeBoundingSphere();

    const glassMat = new THREE.MeshStandardMaterial({
      name: 'glass_optic',
      color: 0x6ba8c7,
      roughness: 0.06,
      metalness: 0.22,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      envMapIntensity: 1.3,
      side: THREE.DoubleSide,
    });

    const glassMesh = new THREE.Mesh(glassGeom, glassMat);
    glassMesh.name = `${config.id}_embedded_glass`;
    glassMesh.position.copy(mesh.position);
    glassMesh.quaternion.copy(mesh.quaternion);
    glassMesh.scale.copy(mesh.scale);
    glassMesh.renderOrder = 2;

    if (mesh.parent) {
      additions.push({ parent: mesh.parent, glassMesh });
    }
  });

  for (const { parent, glassMesh } of additions) {
    parent.add(glassMesh);
    glassMesh.updateMatrixWorld(true);
  }
}

/**
 * Raycast-driven automated sight & eye-relief calibrator for any oriented weapon GLB.
 * Works identically for holographic/red-dot glass optics (M4A1), open scope hoods without
 * transparent glass (HK416), iron-sight notches/posts (AK-103), and any future GLB models.
 */
function autoAnalyzeSightAndHousing(
  alignGroup: THREE.Group,
  root: THREE.Object3D,
  fullBox: THREE.Box3,
  scale: number,
  config: CustomGlbWeaponConfig
): {
  sightType: GlbSightType;
  openX: number;
  openY: number;
  openZ: number;
  opticRearZAligned: number;
  apertureHeightMeters: number;
} {
  const rc = new THREE.Raycaster();
  const fullSize = new THREE.Vector3();
  const fullCenter = new THREE.Vector3();
  fullBox.getSize(fullSize);
  fullBox.getCenter(fullCenter);

  const glassCandidates: { mesh: THREE.Mesh; box: THREE.Box3; center: THREE.Vector3 }[] = [];
  const opticCandidates: { mesh: THREE.Mesh; box: THREE.Box3; center: THREE.Vector3 }[] = [];
  const opaqueMeshes: THREE.Mesh[] = [];
  const originalSides = new Map<THREE.Material, THREE.Side>();
  const hideInAdsSet = new Set(
    (config.hideInAdsNodeNames || []).map((n) => n.toLowerCase())
  );

  const hasNameMatch = (obj: THREE.Object3D, nameSet: Set<string>): boolean => {
    let curr: THREE.Object3D | null = obj;
    while (curr) {
      if (curr.name && nameSet.has(curr.name.toLowerCase())) return true;
      curr = curr.parent;
    }
    return false;
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    // Temporarily test double-sided so back-facing inside faces also occlude accurately
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (m && !originalSides.has(m)) {
        originalSides.set(m, m.side);
        m.side = THREE.DoubleSide;
      }
    }

    const box = new THREE.Box3().setFromObject(mesh);
    const center = new THREE.Vector3();
    box.getCenter(center);

    const isGlass = isTransparentGlassMesh(mesh);
    const isHiddenInAds = hideInAdsSet.size > 0 && hasNameMatch(mesh, hideInAdsSet);
    if (!isGlass && !isHiddenInAds) {
      opaqueMeshes.push(mesh);
    }

    const combinedName = `${mesh.name} ${mats.map((m) => m?.name || '').join(' ')}`.toLowerCase();
    if (box.max.y > fullBox.min.y + fullSize.y * 0.62) {
      if (isGlass && center.y > fullBox.min.y + fullSize.y * 0.5) {
        glassCandidates.push({ mesh, box, center });
      } else if (
        !isGlass &&
        !isHiddenInAds &&
        center.y > fullBox.min.y + fullSize.y * 0.52 &&
        (combinedName.includes('scope') ||
          combinedName.includes('optic') ||
          combinedName.includes('holo') ||
          combinedName.includes('reddot') ||
          combinedName.includes('sight') ||
          combinedName.includes('hood') ||
          combinedName.includes('acog'))
      ) {
        opticCandidates.push({ mesh, box, center });
      }
    }
  });

  const restoreMaterialSides = () => {
    for (const [m, side] of originalSides.entries()) {
      m.side = side;
    }
  };

  let sightType: GlbSightType = 'iron';
  let openX = fullCenter.x;
  let openY = fullBox.max.y - 0.002 / scale;
  let openZ = fullCenter.z;
  let apertureHeightMeters = 0.028;
  let opticRearZAligned = fullBox.min.z + fullSize.z * 0.6;

  try {
    if (glassCandidates.length > 0 && !config.preferIronSights) {
      sightType = 'glass';
      // Prefer rearmost upper optic glass (or named override) so sight aperture frames cleanly
      glassCandidates.sort((a, b) => b.box.max.z - a.box.max.z);
      const glass = glassCandidates[0];
      const reticleGlass = config.preferReticleGlassNodeName
        ? glassCandidates.find(
            (g) =>
              g.mesh.name.toLowerCase().includes(config.preferReticleGlassNodeName!.toLowerCase()) ||
              g.mesh.parent?.name.toLowerCase().includes(config.preferReticleGlassNodeName!.toLowerCase())
          ) || glass
        : glass;

      const gx0 = glass.box.min.x;
      const gx1 = glass.box.max.x;
      const gy0 = Math.max(glass.box.min.y, fullBox.min.y + fullSize.y * 0.62);
      const gy1 = glass.box.max.y;

      let sumX = 0;
      let sumY = 0;
      let cnt = 0;
      let minOpenY = Infinity;
      let maxOpenY = -Infinity;

      for (let ix = 1; ix <= 9; ix++) {
        const x = gx0 + (gx1 - gx0) * (ix / 10);
        for (let iy = 1; iy <= 13; iy++) {
          const y = gy0 + (gy1 - gy0) * (iy / 14);
          rc.set(new THREE.Vector3(x, y, fullBox.max.z + 1.0), new THREE.Vector3(0, 0, -1));
          if (rc.intersectObjects(opaqueMeshes, false).length === 0) {
            sumX += x;
            sumY += y;
            cnt++;
            minOpenY = Math.min(minOpenY, y);
            maxOpenY = Math.max(maxOpenY, y);
          }
        }
      }

      openX = cnt > 0 ? sumX / cnt : glass.center.x;
      openY = cnt > 0 ? sumY / cnt : glass.center.y;

      // Guarantee zero occlusion on the exact center column (handles lower-1/3 co-witnessed front posts)
      rc.set(new THREE.Vector3(openX, openY, fullBox.max.z + 1.0), new THREE.Vector3(0, 0, -1));
      if (rc.intersectObjects(opaqueMeshes, false).length > 0) {
        let colSumY = 0;
        let colCnt = 0;
        for (let iy = 1; iy <= 29; iy++) {
          const y = gy0 + (gy1 - gy0) * (iy / 30);
          rc.set(new THREE.Vector3(openX, y, fullBox.max.z + 1.0), new THREE.Vector3(0, 0, -1));
          if (rc.intersectObjects(opaqueMeshes, false).length === 0) {
            colSumY += y;
            colCnt++;
          }
        }
        if (colCnt > 0) {
          openY = colSumY / colCnt;
        }
      }

      openZ = reticleGlass.center.z;
      const rawApHeight = cnt > 0 ? Math.max(maxOpenY - minOpenY, (gy1 - gy0) * 0.6) : gy1 - gy0;
      apertureHeightMeters = rawApHeight * scale;

      // Measure rearmost visible-in-ADS housing mesh enclosing/bordering the upper optic glass
      let rearZ = glass.box.max.z;
      for (const m of opaqueMeshes) {
        const mb = new THREE.Box3().setFromObject(m);
        const lenMeters = (mb.max.z - mb.min.z) * scale;
        if (
          lenMeters < 0.45 &&
          mb.max.y >= gy0 &&
          mb.min.y <= gy1 &&
          mb.min.z <= glass.box.max.z + 0.05 / scale &&
          mb.max.z >= glass.box.min.z - 0.05 / scale
        ) {
          rearZ = Math.max(rearZ, mb.max.z);
        }
      }
      opticRearZAligned = rearZ;
    } else if (opticCandidates.length > 0 && !config.preferIronSights) {
      sightType = 'scope_aperture';
      const opticBox = new THREE.Box3();
      for (const c of opticCandidates) {
        opticBox.union(c.box);
      }
      const ox0 = opticBox.min.x;
      const ox1 = opticBox.max.x;
      const oy0 = opticBox.min.y + (opticBox.max.y - opticBox.min.y) * 0.4;
      const oy1 = opticBox.max.y;

      const cols = 15;
      const rows = 15;
      const grid: boolean[][] = [];
      for (let r = 0; r < rows; r++) {
        const y = oy0 + (oy1 - oy0) * ((r + 0.5) / rows);
        const rowArr: boolean[] = [];
        for (let c = 0; c < cols; c++) {
          const x = ox0 + (ox1 - ox0) * ((c + 0.5) / cols);
          rc.set(new THREE.Vector3(x, y, fullBox.max.z + 1.0), new THREE.Vector3(0, 0, -1));
          rowArr.push(rc.intersectObjects(opaqueMeshes, false).length === 0);
        }
        grid.push(rowArr);
      }

      // Select only enclosed interior aperture cells bounded on left, right, and top
      let sumX = 0;
      let sumY = 0;
      let cnt = 0;
      let minOpenY = Infinity;
      let maxOpenY = -Infinity;
      for (let r = 0; r < rows; r++) {
        const y = oy0 + (oy1 - oy0) * ((r + 0.5) / rows);
        for (let c = 0; c < cols; c++) {
          if (!grid[r][c]) continue;
          let hasLeft = false;
          let hasRight = false;
          let hasTop = false;
          for (let cc = 0; cc < c; cc++) if (!grid[r][cc]) { hasLeft = true; break; }
          for (let cc = c + 1; cc < cols; cc++) if (!grid[r][cc]) { hasRight = true; break; }
          for (let rr = r + 1; rr < rows; rr++) if (!grid[rr][c]) { hasTop = true; break; }
          if (hasLeft && hasRight && hasTop) {
            const x = ox0 + (ox1 - ox0) * ((c + 0.5) / cols);
            sumX += x;
            sumY += y;
            cnt++;
            minOpenY = Math.min(minOpenY, y);
            maxOpenY = Math.max(maxOpenY, y);
          }
        }
      }

      const opticCenter = new THREE.Vector3();
      opticBox.getCenter(opticCenter);
      openX = cnt > 0 ? sumX / cnt : opticCenter.x;
      openY = cnt > 0 ? sumY / cnt : opticBox.min.y + (opticBox.max.y - opticBox.min.y) * 0.72;
      apertureHeightMeters = cnt > 0 ? Math.max((maxOpenY - minOpenY) * scale, 0.022) : 0.028;

      // Place Z inside the specific aperture frame/hood enclosing openY
      const enclosingHood = opticCandidates.find(
        (m) => openY >= m.box.min.y && openY <= m.box.max.y && (m.box.max.z - m.box.min.z) * scale < 0.12
      );
      openZ = enclosingHood ? enclosingHood.center.z : opticCenter.z;
      opticRearZAligned = opticBox.max.z;
    } else {
      sightType = 'iron';
      // Determine horizontal symmetry plane of main body/receiver
      const bodyObj = config.bodyNodeName ? root.getObjectByName(config.bodyNodeName) : undefined;
      if (bodyObj) {
        const bb = new THREE.Box3().setFromObject(bodyObj);
        const bc = new THREE.Vector3();
        bb.getCenter(bc);
        openX = bc.x;
      } else {
        openX = fullCenter.x;
      }

      // Scan downward vertically near max.y to find the lowest completely unobstructed iron-sight notch height
      const yTop = fullBox.max.y;
      const yBottom = Math.max(fullBox.min.y + fullSize.y * 0.75, yTop - 0.035 / scale);
      const steps = 40;
      let lowestClearY = yTop - 0.001 / scale;
      for (let i = 0; i <= steps; i++) {
        const y = yBottom + (yTop - yBottom) * (i / steps);
        rc.set(new THREE.Vector3(openX, y, fullBox.max.z + 1.0), new THREE.Vector3(0, 0, -1));
        if (rc.intersectObjects(opaqueMeshes, false).length === 0) {
          lowestClearY = y + 0.0004 / scale; // Tiny lift so the top of front post sits cleanly at crosshair center
          break;
        }
      }
      openY = lowestClearY;

      // Locate rear-sight peak Z and upper-receiver/dust-cover rearmost Z near sight level
      let peakZ = fullCenter.z - fullSize.z * 0.15;
      let peakY = -Infinity;
      let dustCoverRearZ = fullCenter.z + fullSize.z * 0.1;
      const rearHalf = fullBox.max.z - fullSize.z * 0.25;
      for (let iz = 0; iz <= 24; iz++) {
        const z = fullBox.min.z + fullSize.z * (0.2 + 0.65 * (iz / 24));
        rc.set(new THREE.Vector3(openX, yTop + 0.2 / scale, z), new THREE.Vector3(0, -1, 0));
        const downHits = rc.intersectObjects(opaqueMeshes, false);
        if (downHits.length > 0) {
          const hitY = downHits[0].point.y;
          if (z < rearHalf && hitY > peakY && hitY < openY + 0.002 / scale) {
            peakY = hitY;
            peakZ = z;
          }
          if (hitY >= openY - 0.032 / scale) {
            dustCoverRearZ = Math.max(dustCoverRearZ, z);
          }
        }
      }
      openZ = peakZ;
      opticRearZAligned = dustCoverRearZ;
      apertureHeightMeters = 0.028;
    }
  } finally {
    restoreMaterialSides();
  }

  return {
    sightType,
    openX,
    openY,
    openZ,
    opticRearZAligned,
    apertureHeightMeters,
  };
}

/**
 * Calibrate orientation, realistic scale, grip placement, sight alignment,
 * near-plane clearance, muzzle tip, and ejection port for any GLB weapon.
 */
function calibrateWeaponTemplate(gltf: GLTF, config: CustomGlbWeaponConfig): WeaponTemplateMetadata {
  const root = gltf.scene;

  if (config.stripNodePatterns && config.stripNodePatterns.length > 0) {
    const patterns = config.stripNodePatterns.map((p) => p.toLowerCase());
    const toRemove: THREE.Object3D[] = [];
    root.traverse((obj) => {
      const lower = obj.name.toLowerCase();
      if (patterns.some((pat) => lower.includes(pat))) {
        toRemove.push(obj);
      }
    });
    for (const node of toRemove) {
      node.parent?.remove(node);
    }
  }

  const alignGroup = new THREE.Group();
  alignGroup.rotation.y = config.yaw;
  alignGroup.add(root);
  alignGroup.updateMatrixWorld(true);

  extractEmbeddedOpticGlass(root, config);
  sanitizeSceneMaterialsAndGeometry(root);
  applyWeaponTextureQuality(root);
  alignGroup.updateMatrixWorld(true);

  const fullBox = new THREE.Box3().setFromObject(alignGroup);
  const fullSize = new THREE.Vector3();
  const fullCenter = new THREE.Vector3();
  fullBox.getSize(fullSize);
  fullBox.getCenter(fullCenter);

  const scale = fullSize.z > 0.01 ? config.targetLength / fullSize.z : 1.0;

  // 1. Auto-analyze optical sight / glass / aperture / iron notch
  const sightInfo = autoAnalyzeSightAndHousing(alignGroup, root, fullBox, scale, config);

  // 2. Center the true unobstructed sightline strictly on X = 0
  const offsetX = -sightInfo.openX * scale;

  // 3. Position vertical height via targetSightY OR trigger grip anchor
  let offsetY: number;
  if (typeof config.targetSightY === 'number') {
    offsetY = config.targetSightY - sightInfo.openY * scale;
  } else if (config.triggerNodeName && root.getObjectByName(config.triggerNodeName)) {
    const trigBox = new THREE.Box3().setFromObject(root.getObjectByName(config.triggerNodeName)!);
    const trigCenter = new THREE.Vector3();
    trigBox.getCenter(trigCenter);
    offsetY = -0.075 - trigCenter.y * scale;
  } else {
    offsetY = 0.086 - sightInfo.openY * scale;
  }

  // 4. Position longitudinal Z via grip/trigger anchor in tactical right hand
  let anchorZAligned = fullCenter.z + fullSize.z * 0.12;
  let hasExplicitGripAnchor = false;
  if (typeof config.gripZAligned === 'number') {
    anchorZAligned = config.gripZAligned;
    hasExplicitGripAnchor = true;
  } else if (config.gripNodeName && root.getObjectByName(config.gripNodeName)) {
    const gBox = new THREE.Box3().setFromObject(root.getObjectByName(config.gripNodeName)!);
    const gc = new THREE.Vector3();
    gBox.getCenter(gc);
    anchorZAligned = gc.z;
    hasExplicitGripAnchor = true;
  } else if (config.triggerNodeName && root.getObjectByName(config.triggerNodeName)) {
    const tBox = new THREE.Box3().setFromObject(root.getObjectByName(config.triggerNodeName)!);
    const tc = new THREE.Vector3();
    tBox.getCenter(tc);
    anchorZAligned = tc.z;
    hasExplicitGripAnchor = true;
  }

  let offsetZ: number;
  if (sightInfo.sightType === 'glass' && !hasExplicitGripAnchor) {
    offsetZ = -0.14 - sightInfo.openZ * scale;
  } else {
    const targetGripZ = config.targetGripZ ?? 0.06;
    offsetZ = targetGripZ - anchorZAligned * scale;
  }

  const opticY = sightInfo.openY * scale + offsetY;
  const opticZ = sightInfo.openZ * scale + offsetZ;
  const opticRearZ = sightInfo.opticRearZAligned * scale + offsetZ;

  // 5. Mathematical ADS Eye Relief & Mandatory Rear-Housing Clearance
  const fovRad = config.adsFovDeg ? THREE.MathUtils.degToRad(config.adsFovDeg) : ADS_FOV_RAD;
  const halfTan = Math.tan(fovRad * 0.5);
  const desiredApertureDist = THREE.MathUtils.clamp(
    sightInfo.apertureHeightMeters / (TARGET_APERTURE_SCREEN_RATIO * 2 * halfTan),
    sightInfo.sightType === 'scope_aperture' ? 0.27 : 0.32,
    0.44
  );
  const minRearClearance =
    sightInfo.sightType === 'iron' ? MIN_IRONSIGHT_REAR_CLEARANCE : MIN_OPTIC_REAR_CLEARANCE;
  const minSafeDistForRear = minRearClearance + Math.max(0, opticRearZ - opticZ);
  const adsEyeRelief = Math.max(desiredApertureDist, minSafeDistForRear);

  // 6. Measure Muzzle Bore Tip along -Z (automatically from vertices near min.z if no named muzzle node)
  let muzzleY = opticY - 0.08;
  let muzzleZ = fullBox.min.z * scale + offsetZ - 0.015;
  if (config.muzzleNodeName && root.getObjectByName(config.muzzleNodeName)) {
    const mBox = new THREE.Box3().setFromObject(root.getObjectByName(config.muzzleNodeName)!);
    const mCenter = new THREE.Vector3();
    mBox.getCenter(mCenter);
    muzzleY = mCenter.y * scale + offsetY;
    muzzleZ = mBox.min.z * scale + offsetZ - 0.015;
  } else {
    const v = new THREE.Vector3();
    const zThreshold = fullBox.min.z + fullSize.z * 0.025;
    let tipSumY = 0;
    let tipCount = 0;
    alignGroup.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      const posAttr = mesh.geometry.getAttribute('position');
      if (!posAttr) return;
      for (let i = 0; i < posAttr.count; i++) {
        v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
        if (v.z <= zThreshold) {
          tipSumY += v.y;
          tipCount++;
        }
      }
    });
    muzzleY =
      (tipCount > 0 ? tipSumY / tipCount : fullBox.min.y + fullSize.y * 0.52) * scale + offsetY;
  }

  // 7. Measure Right-Side Ejection Port
  let ejectPos: [number, number, number] = [0.038, muzzleY + 0.012, opticZ + 0.04];
  if (config.ejectYZAligned) {
    ejectPos = [
      0.038,
      config.ejectYZAligned[0] * scale + offsetY,
      config.ejectYZAligned[1] * scale + offsetZ,
    ];
  } else if (config.ejectNodeName && root.getObjectByName(config.ejectNodeName)) {
    const pBox = new THREE.Box3().setFromObject(root.getObjectByName(config.ejectNodeName)!);
    const pCenter = new THREE.Vector3();
    pBox.getCenter(pCenter);
    ejectPos = [
      pBox.max.x * scale + offsetX + 0.008,
      pCenter.y * scale + offsetY,
      pCenter.z * scale + offsetZ,
    ];
  }

  alignGroup.remove(root);

  return {
    gltf,
    config,
    scale,
    yaw: config.yaw,
    offsetX,
    offsetY,
    offsetZ,
    muzzlePos: [0, muzzleY, muzzleZ],
    ejectPos,
    opticPos: [0, opticY, opticZ],
    opticRearZ,
    adsEyeRelief,
    sightType: sightInfo.sightType,
    apertureHeight: sightInfo.apertureHeightMeters,
  };
}

export async function loadGlbWeaponTemplate(weaponId: string): Promise<WeaponTemplateMetadata | null> {
  const config = GLB_WEAPON_CONFIGS[weaponId];
  if (!config) return null;
  if (templateCache.has(weaponId)) return templateCache.get(weaponId)!;
  if (failedLoads.has(weaponId)) return null;
  if (loadingPromises.has(weaponId)) return loadingPromises.get(weaponId)!;

  const promise = (async () => {
    try {
      const gltf = await enqueueGlbLoad(() =>
        createResilientGltfLoader().loadAsync(config.url)
      );
      const tpl = calibrateWeaponTemplate(gltf, config);
      templateCache.set(weaponId, tpl);
      return tpl;
    } catch (err) {
      console.warn(`[WeaponModelLoader] Failed to load GLB for "${weaponId}":`, err);
      failedLoads.add(weaponId);
      return null;
    } finally {
      loadingPromises.delete(weaponId);
    }
  })();

  loadingPromises.set(weaponId, promise);
  return promise;
}

function createWeaponInstanceFromTemplate(
  tpl: WeaponTemplateMetadata,
  isViewModel: boolean
): {
  modelGroup: THREE.Group;
  muzzlePos: [number, number, number];
  ejectPos: [number, number, number];
  opticPos: [number, number, number];
  opticRearZ: number;
  adsEyeRelief: number;
  sightType: GlbSightType;
  apertureHeight: number;
} {
  const wrapper = new THREE.Group();
  wrapper.name = tpl.config.groupName;

  const hideInAdsSet = new Set(
    (tpl.config.hideInAdsNodeNames || []).map((n) => n.toLowerCase())
  );

  const clonedScene = tpl.gltf.scene.clone(true);
  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    const isGlass = isTransparentGlassMesh(mesh);
    mesh.castShadow = !isViewModel && !isGlass;
    mesh.receiveShadow = !isGlass;
    if (isGlass) {
      mesh.renderOrder = 2;
    }

    if (isViewModel && hideInAdsSet.size > 0) {
      let curr: THREE.Object3D | null = mesh;
      while (curr) {
        if (curr.name && hideInAdsSet.has(curr.name.toLowerCase())) {
          mesh.userData.hideInAds = true;
          break;
        }
        curr = curr.parent;
      }
    }
  });

  const pivot = new THREE.Group();
  pivot.position.set(tpl.offsetX, tpl.offsetY, tpl.offsetZ);
  pivot.scale.setScalar(tpl.scale);
  pivot.rotation.y = tpl.yaw;
  pivot.add(clonedScene);
  wrapper.add(pivot);

  return {
    modelGroup: wrapper,
    muzzlePos: [...tpl.muzzlePos] as [number, number, number],
    ejectPos: [...tpl.ejectPos] as [number, number, number],
    opticPos: [...tpl.opticPos] as [number, number, number],
    opticRearZ: tpl.opticRearZ,
    adsEyeRelief: tpl.adsEyeRelief,
    sightType: tpl.sightType,
    apertureHeight: tpl.apertureHeight,
  };
}

export function isGlbWeaponReady(weaponId: string): boolean {
  return templateCache.has(weaponId);
}

export function createGlbWeaponInstance(weaponId: string, isViewModel: boolean) {
  const tpl = templateCache.get(weaponId);
  if (!tpl) return null;
  return createWeaponInstanceFromTemplate(tpl, isViewModel);
}

// Backwards-compatible named helpers for existing imports
export const isM4a1ModelReady = () => isGlbWeaponReady('m4a1');
export const isAk103ModelReady = () => isGlbWeaponReady('ak103');
export const isHk416ModelReady = () => isGlbWeaponReady('hk416');
export const isScarLModelReady = () => isGlbWeaponReady('scar_l');
export const isFamasModelReady = () => isGlbWeaponReady('famas');

export const loadM4a1ModelTemplate = () => loadGlbWeaponTemplate('m4a1');
export const loadAk103ModelTemplate = () => loadGlbWeaponTemplate('ak103');
export const loadHk416ModelTemplate = () => loadGlbWeaponTemplate('hk416');
export const loadScarLModelTemplate = () => loadGlbWeaponTemplate('scar_l');
export const loadFamasModelTemplate = () => loadGlbWeaponTemplate('famas');

export const createM4a1ModelInstance = (isViewModel: boolean) => createGlbWeaponInstance('m4a1', isViewModel);
export const createAk103ModelInstance = (isViewModel: boolean) => createGlbWeaponInstance('ak103', isViewModel);
export const createHk416ModelInstance = (isViewModel: boolean) => createGlbWeaponInstance('hk416', isViewModel);
export const createScarLModelInstance = (isViewModel: boolean) => createGlbWeaponInstance('scar_l', isViewModel);
export const createFamasModelInstance = (isViewModel: boolean) => createGlbWeaponInstance('famas', isViewModel);

export function preloadAllWeaponModels(): Promise<void> {
  return Promise.allSettled(
    Object.keys(GLB_WEAPON_CONFIGS).map((id) => loadGlbWeaponTemplate(id))
  ).then(() => undefined);
}
