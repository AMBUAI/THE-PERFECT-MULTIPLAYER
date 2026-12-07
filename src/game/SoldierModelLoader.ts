import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import {
  createResilientGltfLoader,
  enqueueGlbLoad,
  sanitizeSceneMaterialsAndGeometry,
} from './gltfHelper.ts';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CamoPattern } from '../../shared/types.ts';
import {
  MIXAMO_ANIMATION_REGISTRY,
  type AnimationAssetEntry,
  type RetargetedAnimationMeta,
} from './AnimationManifest.ts';
import { retargetMixamoClipToSoldier } from './MixamoRetargeter.ts';

export const CUSTOM_SOLDIER_MODEL_URL =
  '/models/characters/soldier_full_tactical_gear.glb';

export const JUMP_ANIM_MODEL_URL =
  '/models/animations/movement/jump_up.fbx';

const TARGET_OPERATOR_HEIGHT = 1.82;

export interface BoneAxisBinding {
  bone: THREE.Object3D;
  restQuat: THREE.Quaternion;
  pitchAxis: THREE.Vector3; // Character +X (lateral axis -> forward/back swing)
  yawAxis: THREE.Vector3;   // Character +Y (vertical axis -> left/right turn)
  rollAxis: THREE.Vector3;  // Character +Z (forward axis -> lateral tilt)
}

export interface SoldierRigBindings {
  hips?: BoneAxisBinding;
  hipsRestPos?: THREE.Vector3;
  spine?: BoneAxisBinding;
  spineUpper?: BoneAxisBinding;
  head?: BoneAxisBinding;
  leftThigh?: BoneAxisBinding;
  leftCalf?: BoneAxisBinding;
  rightThigh?: BoneAxisBinding;
  rightCalf?: BoneAxisBinding;
  leftUpperArm?: BoneAxisBinding;
  leftForearm?: BoneAxisBinding;
  rightUpperArm?: BoneAxisBinding;
  rightForearm?: BoneAxisBinding;
  leftHand?: THREE.Object3D;
  rightHand?: THREE.Object3D;
  leftFoot?: THREE.Object3D;
  rightFoot?: THREE.Object3D;
}

export interface SoldierMeshGroups {
  kitel: THREE.Mesh[];
  plate: THREE.Mesh[];
  pants: THREE.Mesh[];
  gloves: THREE.Mesh[];
  boots: THREE.Mesh[];
  helmet: THREE.Mesh[];
  helmetStrap: THREE.Mesh[];
  sunglasses: THREE.Mesh[];
  frontPouches: THREE.Mesh[];
  backPouches: THREE.Mesh[];
  legPouch: THREE.Mesh[];
  headMasked: THREE.Mesh[];
}

export interface SoldierCosmeticMounts {
  head: THREE.Group;
  eyes: THREE.Group;
  spineUpper: THREE.Group;
  backpack: THREE.Group;
  spine: THREE.Group;
  hips: THREE.Group;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  leftFoot: THREE.Group;
  rightFoot: THREE.Group;
  leftCalf: THREE.Group;
  rightCalf: THREE.Group;
}

interface RetargetedClipEntry {
  clip: THREE.AnimationClip;
  dropY: number;
  meta: RetargetedAnimationMeta;
}

interface TemplateMetadata {
  gltf: GLTF;
  normalizedScale: number;
  snappedFacingYaw: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  jumpClip: THREE.AnimationClip | null;
  retargetedClips: Map<string, RetargetedClipEntry>;
  retargetReports: RetargetedAnimationMeta[];
}

let cachedTemplate: TemplateMetadata | null = null;
let loadPromise: Promise<TemplateMetadata | null> | null = null;
let fbxAnimationPromises = new Map<string, Promise<THREE.Group | null>>();
let loadFailed = false;
let maxAnisotropy = 4;

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _box = new THREE.Box3();
const _qWorld = new THREE.Quaternion();
const _qInv = new THREE.Quaternion();
const _scale = new THREE.Vector3();

export function setSoldierTextureAnisotropy(anisotropy: number) {
  maxAnisotropy = Math.max(1, anisotropy);
  if (cachedTemplate) {
    applyTextureQuality(cachedTemplate.gltf.scene);
  }
}

function applyTextureQuality(root: THREE.Object3D) {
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
    }
  });
}

function findBoneByKeywords(root: THREE.Object3D, patterns: string[]): THREE.Object3D | undefined {
  let found: THREE.Object3D | undefined;
  root.traverse((obj) => {
    if (found) return;
    const lower = obj.name.toLowerCase();
    for (const pat of patterns) {
      if (lower.includes(pat.toLowerCase())) {
        found = obj;
        return;
      }
    }
  });
  return found;
}

function createBoneBinding(
  bone: THREE.Object3D | undefined,
  rootWorldQuat: THREE.Quaternion
): BoneAxisBinding | undefined {
  if (!bone) return undefined;
  bone.getWorldQuaternion(_qWorld);
  // Transform character-root axes into bone-local space: (boneWorld)^-1 * rootWorld
  const rootToBone = _qInv.copy(_qWorld).invert().multiply(rootWorldQuat);
  const pitchAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(rootToBone).normalize();
  const yawAxis = new THREE.Vector3(0, 1, 0).applyQuaternion(rootToBone).normalize();
  const rollAxis = new THREE.Vector3(0, 0, 1).applyQuaternion(rootToBone).normalize();

  return {
    bone,
    restQuat: bone.quaternion.clone(),
    pitchAxis,
    yawAxis,
    rollAxis,
  };
}

function computeSkinnedBoundingBox(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const vertex = new THREE.Vector3();

  root.traverse((obj) => {
    const skinned = obj as THREE.SkinnedMesh;
    const mesh = obj as THREE.Mesh;
    if (skinned.isSkinnedMesh && skinned.geometry) {
      skinned.skeleton.update();
      const posAttr = skinned.geometry.attributes.position;
      if (!posAttr) return;
      const step = Math.max(1, Math.floor(posAttr.count / 1200));
      for (let i = 0; i < posAttr.count; i += step) {
        skinned.getVertexPosition(i, vertex);
        vertex.applyMatrix4(skinned.matrixWorld);
        box.expandByPoint(vertex);
      }
    } else if (mesh.isMesh && mesh.geometry) {
      mesh.geometry.computeBoundingBox();
      if (mesh.geometry.boundingBox) {
        const subBox = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
        box.union(subBox);
      }
    }
  });

  if (box.isEmpty()) {
    box.setFromObject(root);
  }
  return box;
}

function detectFacingYaw(sceneRoot: THREE.Object3D): number {
  sceneRoot.updateMatrixWorld(true);

  const lFoot = findBoneByKeywords(sceneRoot, ['l_foot', 'leftfoot']);
  const lToe = findBoneByKeywords(sceneRoot, ['l_toebase_0', 'l_toebase', 'lefttoebase']);
  if (lFoot && lToe) {
    lFoot.getWorldPosition(_vA);
    lToe.getWorldPosition(_vB);
    _vB.sub(_vA);
    _vB.y = 0;
    if (_vB.lengthSq() > 1e-6) {
      _vB.normalize();
      const rawYaw = Math.atan2(-_vB.x, _vB.z);
      return Math.round(rawYaw / (Math.PI / 2)) * (Math.PI / 2);
    }
  }

  const lShoulder = findBoneByKeywords(sceneRoot, ['l_upperarm', 'leftarm']);
  const rShoulder = findBoneByKeywords(sceneRoot, ['r_upperarm', 'rightarm']);
  if (lShoulder && rShoulder) {
    lShoulder.getWorldPosition(_vA);
    rShoulder.getWorldPosition(_vB);
    // Character facing +Z has LeftArm at +X and RightArm at -X
    const lateral = _vA.sub(_vB);
    lateral.y = 0;
    if (lateral.lengthSq() > 1e-6) {
      lateral.normalize();
      // Forward (+Z) is (-lateral.z, lateral.x) in right-handed Y-up when +X is left
      const fwdX = -lateral.z;
      const fwdZ = lateral.x;
      const rawYaw = Math.atan2(-fwdX, fwdZ);
      return Math.round(rawYaw / (Math.PI / 2)) * (Math.PI / 2);
    }
  }

  return 0;
}

function getCamoTintHex(camo: CamoPattern): number | null {
  switch (camo) {
    case 'woodland':
      return null; // Preserve original Mark_1_Olive textures untouched
    case 'desert':
      return 0xd4b68c;
    case 'arctic':
      return 0xa4b4c4;
    case 'urban':
      return 0x8e99a6;
    case 'black_ops':
      return 0x525861;
    default:
      return null;
  }
}

function configureCharacterMaterials(
  modelRoot: THREE.Object3D,
  camo: CamoPattern,
  outClonedMaterials: THREE.Material[]
) {
  const camoTint = getCamoTintHex(camo);

  modelRoot.traverse((obj) => {
    // Prevent premature frustum culling on FBX-scaled SkinnedMeshes
    obj.frustumCulled = false;

    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    if (mesh.geometry) {
      mesh.geometry.userData.__sharedGltfResource = true;
    }

    const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const resolvedMats: THREE.Material[] = origMats.map((srcMat) => {
      if (!srcMat) return srcMat;
      srcMat.userData.__sharedGltfResource = true;

      const matName = (srcMat.name || '').toLowerCase();
      const isGlass = matName.includes('sungluss') || matName.includes('glass');
      const isEye = matName.includes('eye');
      const isHeadOrSkin = matName.includes('head') || matName.includes('face') || matName.includes('skin');
      const isFabricCloth =
        matName.includes('kitel') ||
        matName.includes('pants') ||
        matName.includes('pouch') ||
        matName.includes('glove');
      const isGearUniform =
        isFabricCloth ||
        matName.includes('helmet') ||
        matName.includes('plate');

      // Clone material so each character/camo/glass adjustment stays isolated and safely disposable
      const mat = srcMat.clone();
      mat.userData.__clonedGltfMaterial = true;
      outClonedMaterials.push(mat);

      const std = mat as THREE.MeshStandardMaterial;
      if (std.isMeshStandardMaterial) {
        if (std.map) {
          std.map.colorSpace = THREE.SRGBColorSpace;
          std.map.anisotropy = maxAnisotropy;
        }
        if (std.emissiveMap) {
          std.emissiveMap.colorSpace = THREE.SRGBColorSpace;
          std.emissiveMap.anisotropy = maxAnisotropy;
        }

        // Preserve baseline texture/PBR properties before camo tinting so cosmetics can cleanly swap or revert
        mat.userData.__origMap = std.map || null;
        mat.userData.__origRoughness = std.roughness;
        mat.userData.__origMetalness = std.metalness;
        mat.userData.__origOpacity = std.opacity;
        mat.userData.__origTransparent = std.transparent;
        mat.userData.__origEmissive = std.emissive ? std.emissive.clone() : new THREE.Color(0x000000);
        mat.userData.__origEmissiveIntensity = std.emissiveIntensity;

        if (isGlass) {
          std.color.setHex(0x111820);
          std.transparent = true;
          std.opacity = 0.78;
          std.depthWrite = false;
          std.roughness = 0.08;
          std.metalness = 0.85;
          std.envMapIntensity = 1.1;
          mesh.renderOrder = 2;
        } else if (isEye) {
          std.roughness = 0.14;
          std.metalness = 0.05;
          std.envMapIntensity = 0.85;
        } else {
          // Ensure non-reflective matte finish on soldier clothes & tactical pouches (zero plastic/white glare)
          if (!std.emissiveMap) {
            std.emissive.setHex(0x000000);
            std.emissiveIntensity = 0;
          }
          if (isFabricCloth) {
            std.metalness = Math.min(std.metalness, 0.08);
            std.roughness = Math.max(std.roughness, 0.82);
            std.envMapIntensity = camo === 'arctic' ? 0.28 : 0.42;
          } else if (isGearUniform) {
            std.metalness = Math.min(std.metalness, 0.22);
            std.roughness = Math.max(std.roughness, 0.68);
            std.envMapIntensity = camo === 'arctic' ? 0.34 : 0.52;
          } else {
            if (std.roughness < 0.05) {
              std.roughness = 0.72;
            }
            std.envMapIntensity = isHeadOrSkin ? 0.55 : 0.65;
          }

          if (camoTint !== null && isGearUniform) {
            const tintColor = new THREE.Color(
              camo === 'arctic' && !isFabricCloth ? 0x7f90a2 : camoTint
            );
            std.color.multiply(tintColor);
          }
        }
        mat.userData.__baseCamoColor = std.color.clone();
        mat.userData.__baseCamoRoughness = std.roughness;
        mat.userData.__baseCamoMetalness = std.metalness;
        mat.userData.__baseCamoEnvMapIntensity = std.envMapIntensity;
        std.needsUpdate = true;
      }

      return mat;
    });

    mesh.material = Array.isArray(mesh.material) ? resolvedMats : resolvedMats[0];

    const primaryName = (origMats[0]?.name || '').toLowerCase();
    const isGlassMesh = primaryName.includes('sungluss') || primaryName.includes('glass');
    mesh.castShadow = !isGlassMesh;
    mesh.receiveShadow = !isGlassMesh;
  });
}

function disposeTempScene(scene: THREE.Object3D) {
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !mesh.geometry.userData?.__sharedGltfResource) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m || m.userData?.__sharedGltfResource) continue;
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.normalMap?.dispose();
        std.roughnessMap?.dispose();
        std.metalnessMap?.dispose();
        std.emissiveMap?.dispose();
        std.aoMap?.dispose();
        m.dispose();
      }
    }
  });
}

function loadMixamoFbxSource(url: string): Promise<THREE.Group | null> {
  const existing = fbxAnimationPromises.get(url);
  if (existing) return existing;
  const loader = new FBXLoader();
  const promise = enqueueGlbLoad(() => loader.loadAsync(url)).catch((err) => {
    console.warn(`Failed to load Mixamo animation FBX (${url}):`, err);
    return null;
  });
  fbxAnimationPromises.set(url, promise);
  return promise;
}

function retargetAndRegisterSource(
  template: TemplateMetadata,
  sourceScene: THREE.Object3D,
  sourceClip: THREE.AnimationClip | undefined | null,
  entry: AnimationAssetEntry
) {
  const res = retargetMixamoClipToSoldier(
    {
      scene: template.gltf.scene,
      idleClip: template.gltf.animations?.[0] ?? null,
      normalizedScale: template.normalizedScale,
      offsetX: template.offsetX,
      offsetY: template.offsetY,
      offsetZ: template.offsetZ,
      measureSkinnedBounds: computeSkinnedBoundingBox,
    },
    sourceScene,
    sourceClip,
    {
      clipName: entry.name,
      loopMode: entry.loopMode,
      preservePelvisY: entry.preservePelvisY,
      stripRootXZ: entry.stripRootXZ,
      measureGroundedDropY: false,
      entryMeta: entry,
    }
  );

  template.retargetReports.push(res.meta);
  if (res.clip) {
    template.retargetedClips.set(entry.id, {
      clip: res.clip,
      dropY: res.dropY,
      meta: res.meta,
    });
    if (entry.id === 'jump_up') {
      template.jumpClip = res.clip;
    }
  } else if (res.meta.reason) {
    console.warn(`Animation ${entry.id} (${entry.url}) skipped: ${res.meta.reason}`);
  }
}

export function isSoldierModelReady(): boolean {
  return cachedTemplate !== null;
}

export function isSoldierModelFailed(): boolean {
  return loadFailed;
}

export function getJumpAnimationData(): {
  clip: THREE.AnimationClip | null;
  meta: RetargetedAnimationMeta | null;
} {
  const entry = cachedTemplate?.retargetedClips.get('jump_up');
  return {
    clip: cachedTemplate?.jumpClip ?? entry?.clip ?? null,
    meta: entry?.meta ?? null,
  };
}

export function getRetargetedAnimationReport(): RetargetedAnimationMeta[] {
  return cachedTemplate ? [...cachedTemplate.retargetReports] : [];
}

export function loadSoldierModelTemplate(): Promise<TemplateMetadata | null> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (loadPromise) return loadPromise;

  // Kick off auxiliary animation loads via shared concurrency queue (non-blocking)
  const fbxEntries = MIXAMO_ANIMATION_REGISTRY.filter((e) => e.format === 'fbx');

  const fbxFetches = fbxEntries.map((entry) => ({
    entry,
    promise: loadMixamoFbxSource(entry.url),
  }));

  loadPromise = (async () => {
    try {
      const gltf = await enqueueGlbLoad(() =>
        createResilientGltfLoader().loadAsync(CUSTOM_SOLDIER_MODEL_URL)
      );

      sanitizeSceneMaterialsAndGeometry(gltf.scene);
      applyTextureQuality(gltf.scene);

      // Step idle pose at t=0 so skeleton bounds are measured in true posed state
      if (gltf.animations && gltf.animations.length > 0) {
        const tempMixer = new THREE.AnimationMixer(gltf.scene);
        const action = tempMixer.clipAction(gltf.animations[0]);
        action.play();
        tempMixer.update(0);
        tempMixer.stopAllAction();
      }

      const snappedFacingYaw = detectFacingYaw(gltf.scene);
      const pivot = new THREE.Group();
      gltf.scene.rotation.y += snappedFacingYaw;
      pivot.add(gltf.scene);

      const rawBox = computeSkinnedBoundingBox(pivot);
      const rawSize = rawBox.getSize(new THREE.Vector3());
      const normalizedScale = TARGET_OPERATOR_HEIGHT / Math.max(0.001, rawSize.y);

      pivot.scale.setScalar(normalizedScale);
      const scaledBox = computeSkinnedBoundingBox(pivot);
      const center = scaledBox.getCenter(new THREE.Vector3());

      cachedTemplate = {
        gltf,
        normalizedScale,
        snappedFacingYaw,
        offsetX: -center.x,
        offsetY: -scaledBox.min.y,
        offsetZ: -center.z,
        jumpClip: null,
        retargetedClips: new Map(),
        retargetReports: [],
      };
      loadFailed = false;

      // Retarget all registered animation-only Mixamo FBX clips once loaded
      for (const { entry, promise } of fbxFetches) {
        promise.then((fbxGroup) => {
          if (!fbxGroup || !cachedTemplate) return;
          try {
            const srcClip = fbxGroup.animations?.[entry.embeddedClipIndex ?? 0];
            retargetAndRegisterSource(cachedTemplate, fbxGroup, srcClip, entry);
          } catch (err) {
            console.warn(`FBX animation retargeting failed (${entry.id}):`, err);
          } finally {
            disposeTempScene(fbxGroup);
          }
        });
      }

      return cachedTemplate;
    } catch (err) {
      console.warn('Failed to load or process custom soldier GLB:', err);
      loadFailed = true;
      return null;
    }
  })();

  return loadPromise;
}

export interface InstantiatedGltfSoldier {
  bodyPivot: THREE.Group;
  basePivotPos: THREE.Vector3;
  weaponMount: THREE.Group;
  standingWeaponPos: THREE.Vector3;
  standingWeaponQuat: THREE.Quaternion;
  mixer: THREE.AnimationMixer | null;
  idleAction: THREE.AnimationAction | null;
  jumpAction: THREE.AnimationAction | null;
  rig: SoldierRigBindings;
  materials: THREE.Material[];
  meshGroups: SoldierMeshGroups;
  cosmeticMounts: SoldierCosmeticMounts;
}

function measureMeshWorldBox(mesh: THREE.Mesh): THREE.Box3 {
  const box = new THREE.Box3();
  const skinned = mesh as THREE.SkinnedMesh;
  if (skinned.isSkinnedMesh && skinned.geometry) {
    skinned.skeleton?.update();
    const posAttr = skinned.geometry.attributes.position;
    if (posAttr) {
      const v = new THREE.Vector3();
      const step = Math.max(1, Math.floor(posAttr.count / 300));
      for (let i = 0; i < posAttr.count; i += step) {
        skinned.getVertexPosition(i, v);
        v.applyMatrix4(skinned.matrixWorld);
        box.expandByPoint(v);
      }
      return box;
    }
  }
  box.setFromObject(mesh);
  return box;
}

function classifySoldierMeshes(modelRoot: THREE.Object3D, rootInvMatrix?: THREE.Matrix4): SoldierMeshGroups {
  const groups: SoldierMeshGroups = {
    kitel: [],
    plate: [],
    pants: [],
    gloves: [],
    boots: [],
    helmet: [],
    helmetStrap: [],
    sunglasses: [],
    frontPouches: [],
    backPouches: [],
    legPouch: [],
    headMasked: [],
  };

  const toRootCenter = (mesh: THREE.Mesh): THREE.Vector3 | null => {
    const box = measureMeshWorldBox(mesh);
    if (box.isEmpty()) return null;
    if (rootInvMatrix) box.applyMatrix4(rootInvMatrix);
    return box.getCenter(_vA);
  };

  modelRoot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const meshName = (mesh.name || '').toLowerCase();
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const matName = mats.map((m) => (m?.name || '').toLowerCase()).join(' ');

    if (matName.includes('kitel')) {
      groups.kitel.push(mesh);
    } else if (matName.includes('plate')) {
      groups.plate.push(mesh);
    } else if (matName.includes('pants')) {
      groups.pants.push(mesh);
    } else if (matName.includes('glove')) {
      groups.gloves.push(mesh);
    } else if (matName.includes('boot')) {
      groups.boots.push(mesh);
    } else if (matName.includes('helmet')) {
      const center = toRootCenter(mesh);
      if (center && center.y < 1.50) {
        // Plane_008 sits at chest/neck height (~1.33-1.44m) despite sharing Mark_Helmet1 material;
        // keep it with upper plate gear so it never drags the head mount down into the neck.
        groups.plate.push(mesh);
      } else {
        groups.helmet.push(mesh);
      }
    } else if (matName.includes('sungluss') || matName.includes('glass')) {
      groups.sunglasses.push(mesh);
    } else if (matName.includes('headmask') || meshName.includes('headmask')) {
      groups.headMasked.push(mesh);
    } else if (matName.includes('pouch') || meshName.includes('retopo')) {
      if (meshName.includes('015')) {
        groups.helmetStrap.push(mesh);
      } else if (meshName.includes('014.010') || meshName.includes('014_010') || meshName.includes('014.018') || meshName.includes('014_018')) {
        groups.backPouches.push(mesh);
      } else if (meshName.includes('014.013') || meshName.includes('014_013')) {
        groups.legPouch.push(mesh);
      } else {
        const center = toRootCenter(mesh);
        if (center) {
          if (center.y > 1.54) {
            groups.helmetStrap.push(mesh);
          } else if (center.z < -0.05) {
            groups.backPouches.push(mesh);
          } else if (center.y < 0.94) {
            groups.legPouch.push(mesh);
          } else {
            groups.frontPouches.push(mesh);
          }
        } else {
          groups.frontPouches.push(mesh);
        }
      }
    }
  });

  return groups;
}

function createMetricBoneMount(
  name: string,
  bone: THREE.Object3D | undefined,
  rootWorldQuat: THREE.Quaternion,
  fallbackParent: THREE.Object3D,
  charSpaceOffset: THREE.Vector3
): THREE.Group {
  const mount = new THREE.Group();
  mount.name = name;
  if (bone) {
    bone.getWorldScale(_scale);
    const invScale = 1 / Math.max(0.0001, _scale.y);
    mount.scale.setScalar(invScale);

    bone.getWorldQuaternion(_qWorld);
    const charToBone = _qWorld.clone().invert().multiply(rootWorldQuat);
    mount.quaternion.copy(charToBone);

    mount.position.copy(charSpaceOffset).applyQuaternion(charToBone).multiplyScalar(invScale);
    bone.add(mount);
  } else {
    mount.position.copy(charSpaceOffset);
    fallbackParent.add(mount);
  }
  return mount;
}

function computeGroupCenterInRootSpace(meshes: THREE.Mesh[], rootInvMatrix: THREE.Matrix4): THREE.Box3 | null {
  if (meshes.length === 0) return null;
  const total = new THREE.Box3();
  for (const m of meshes) {
    const b = measureMeshWorldBox(m);
    if (!b.isEmpty()) {
      b.applyMatrix4(rootInvMatrix);
      total.union(b);
    }
  }
  return total.isEmpty() ? null : total;
}

export function instantiateGltfSoldier(
  root: THREE.Group,
  camo: CamoPattern
): InstantiatedGltfSoldier | null {
  if (!cachedTemplate) return null;

  const { gltf, normalizedScale, offsetX, offsetY, offsetZ, jumpClip } =
    cachedTemplate;
  const clonedScene = SkeletonUtils.clone(gltf.scene);

  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'gltf_soldier_pivot';
  bodyPivot.scale.setScalar(normalizedScale);
  bodyPivot.position.set(offsetX, offsetY, offsetZ);
  bodyPivot.add(clonedScene);
  root.add(bodyPivot);

  const materials: THREE.Material[] = [];
  configureCharacterMaterials(clonedScene, camo, materials);

  let mixer: THREE.AnimationMixer | null = null;
  let idleAction: THREE.AnimationAction | null = null;
  let jumpAction: THREE.AnimationAction | null = null;

  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(clonedScene);
    idleAction = mixer.clipAction(gltf.animations[0]);
    idleAction.setEffectiveWeight(1);
    idleAction.play();

    if (jumpClip) {
      jumpAction = mixer.clipAction(jumpClip);
      jumpAction.setLoop(THREE.LoopOnce, 1);
      jumpAction.clampWhenFinished = true;
      jumpAction.setEffectiveWeight(0);
      jumpAction.play();
    }

    mixer.update(0);
  }

  root.updateMatrixWorld(true);
  const rootWorldQuat = new THREE.Quaternion();
  root.getWorldQuaternion(rootWorldQuat);
  const rootInvMatrix = root.matrixWorld.clone().invert();

  const hipsBone = findBoneByKeywords(clonedScene, ['cc_base_hip', 'hips', 'pelvis']);
  const spineBone = findBoneByKeywords(clonedScene, ['cc_base_spine01', 'spine1', 'spine']);
  const spineUpperBone = findBoneByKeywords(clonedScene, ['cc_base_spine02', 'spine2', 'chest']);
  const headBone = findBoneByKeywords(clonedScene, ['cc_base_head', 'head']);
  const leftThighBone = findBoneByKeywords(clonedScene, ['cc_base_l_thigh_0', 'cc_base_l_thigh', 'leftupleg']);
  const leftCalfBone = findBoneByKeywords(clonedScene, ['cc_base_l_calf_04', 'cc_base_l_calf', 'leftleg']);
  const rightThighBone = findBoneByKeywords(clonedScene, ['cc_base_r_thigh_018', 'cc_base_r_thigh', 'rightupleg']);
  const rightCalfBone = findBoneByKeywords(clonedScene, ['cc_base_r_calf_021', 'cc_base_r_calf', 'rightleg']);
  const leftUpperArmBone = findBoneByKeywords(clonedScene, ['cc_base_l_upperarm_050', 'cc_base_l_upperarm', 'leftarm']);
  const leftForearmBone = findBoneByKeywords(clonedScene, ['cc_base_l_forearm_051', 'cc_base_l_forearm', 'leftforearm']);
  const rightUpperArmBone = findBoneByKeywords(clonedScene, ['cc_base_r_upperarm_074', 'cc_base_r_upperarm', 'rightarm']);
  const rightForearmBone = findBoneByKeywords(clonedScene, ['cc_base_r_forearm_077', 'cc_base_r_forearm', 'rightforearm']);
  const leftHandBone = findBoneByKeywords(clonedScene, ['cc_base_l_hand_055', 'cc_base_l_hand', 'lefthand']);
  const rightHandBone = findBoneByKeywords(clonedScene, ['cc_base_r_hand_081', 'cc_base_r_hand', 'righthand']);
  const leftFootBone = findBoneByKeywords(clonedScene, ['cc_base_l_foot', 'leftfoot']);
  const rightFootBone = findBoneByKeywords(clonedScene, ['cc_base_r_foot', 'rightfoot']);

  const rig: SoldierRigBindings = {
    hips: createBoneBinding(hipsBone, rootWorldQuat),
    hipsRestPos: hipsBone ? hipsBone.position.clone() : undefined,
    spine: createBoneBinding(spineBone, rootWorldQuat),
    spineUpper: createBoneBinding(spineUpperBone, rootWorldQuat),
    head: createBoneBinding(headBone, rootWorldQuat),
    leftThigh: createBoneBinding(leftThighBone, rootWorldQuat),
    leftCalf: createBoneBinding(leftCalfBone, rootWorldQuat),
    rightThigh: createBoneBinding(rightThighBone, rootWorldQuat),
    rightCalf: createBoneBinding(rightCalfBone, rootWorldQuat),
    leftUpperArm: createBoneBinding(leftUpperArmBone, rootWorldQuat),
    leftForearm: createBoneBinding(leftForearmBone, rootWorldQuat),
    rightUpperArm: createBoneBinding(rightUpperArmBone, rootWorldQuat),
    rightForearm: createBoneBinding(rightForearmBone, rootWorldQuat),
    leftHand: leftHandBone,
    rightHand: rightHandBone,
    leftFoot: leftFootBone,
    rightFoot: rightFootBone,
  };

  // Classify GLB meshes and measure exact anatomical anchors in meters at t=0
  const meshGroups = classifySoldierMeshes(clonedScene, rootInvMatrix);
  const boneInRootSpace = (b?: THREE.Object3D): THREE.Vector3 | null => {
    if (!b) return null;
    b.getWorldPosition(_vA);
    return _vA.clone().applyMatrix4(rootInvMatrix);
  };

  const headBonePos = boneInRootSpace(headBone) || new THREE.Vector3(0, 1.56, 0);
  const spineUpperPos = boneInRootSpace(spineUpperBone) || new THREE.Vector3(0, 1.28, 0);
  const leftFootPos = boneInRootSpace(leftFootBone) || new THREE.Vector3(-0.12, 0.08, 0);
  const rightFootPos = boneInRootSpace(rightFootBone) || new THREE.Vector3(0.12, 0.08, 0);

  const headMaskedBox = computeGroupCenterInRootSpace(meshGroups.headMasked, rootInvMatrix);
  const helmetBox = computeGroupCenterInRootSpace(meshGroups.helmet, rootInvMatrix);
  const sunglassBox = computeGroupCenterInRootSpace(meshGroups.sunglasses, rootInvMatrix);

  // Anchor caps/hats/helmets at the forehead hatband line (~9.5cm below top of skull, cleanly above eyes/sunglasses)
  const skullTopY = headMaskedBox
    ? headMaskedBox.max.y
    : helmetBox
      ? helmetBox.max.y - 0.02
      : headBonePos.y + 0.23;
  const minHatbandY = sunglassBox ? sunglassBox.max.y + 0.022 : headBonePos.y + 0.12;
  const hatbandY = Math.max(minHatbandY, skullTopY - 0.095);

  const headCenterX = helmetBox
    ? helmetBox.getCenter(_vB).x
    : headMaskedBox
      ? headMaskedBox.getCenter(_vB).x
      : headBonePos.x;
  const headCenterZ = helmetBox
    ? helmetBox.getCenter(_vB).z + 0.008
    : headBonePos.z + 0.012;

  const headCrownOffset = new THREE.Vector3(
    headCenterX - headBonePos.x,
    hatbandY - headBonePos.y,
    headCenterZ - headBonePos.z
  );

  const eyeOffset = sunglassBox
    ? new THREE.Vector3(
        sunglassBox.getCenter(_vB).x - headBonePos.x,
        sunglassBox.getCenter(_vB).y - headBonePos.y,
        sunglassBox.getCenter(_vB).z - headBonePos.z
      )
    : new THREE.Vector3(0, 0.105, 0.092);

  const plateBox = computeGroupCenterInRootSpace(meshGroups.plate, rootInvMatrix);
  const backAnchorOffset = plateBox
    ? new THREE.Vector3(
        0,
        plateBox.getCenter(_vB).y - spineUpperPos.y,
        plateBox.min.z - spineUpperPos.z
      )
    : new THREE.Vector3(0, 0.02, -0.14);

  const bootBox = computeGroupCenterInRootSpace(meshGroups.boots, rootInvMatrix);
  const leftSoleOffset = bootBox
    ? new THREE.Vector3(0, bootBox.min.y - leftFootPos.y, 0.045)
    : new THREE.Vector3(0, -0.075, 0.045);
  const rightSoleOffset = bootBox
    ? new THREE.Vector3(0, bootBox.min.y - rightFootPos.y, 0.045)
    : new THREE.Vector3(0, -0.075, 0.045);

  const cosmeticMounts: SoldierCosmeticMounts = {
    head: createMetricBoneMount('cosmetic_head', headBone, rootWorldQuat, bodyPivot, headCrownOffset),
    eyes: createMetricBoneMount('cosmetic_eyes', headBone, rootWorldQuat, bodyPivot, eyeOffset),
    spineUpper: createMetricBoneMount('cosmetic_spine_upper', spineUpperBone, rootWorldQuat, bodyPivot, new THREE.Vector3(0, 0, 0)),
    backpack: createMetricBoneMount('cosmetic_backpack', spineUpperBone, rootWorldQuat, bodyPivot, backAnchorOffset),
    spine: createMetricBoneMount('cosmetic_spine', spineBone, rootWorldQuat, bodyPivot, new THREE.Vector3(0, 0, 0)),
    hips: createMetricBoneMount('cosmetic_hips', hipsBone, rootWorldQuat, bodyPivot, new THREE.Vector3(0, 0, 0)),
    leftHand: createMetricBoneMount('cosmetic_l_hand', leftHandBone, rootWorldQuat, bodyPivot, new THREE.Vector3(0, -0.02, 0.03)),
    rightHand: createMetricBoneMount('cosmetic_r_hand', rightHandBone, rootWorldQuat, bodyPivot, new THREE.Vector3(0, -0.02, 0.03)),
    leftFoot: createMetricBoneMount('cosmetic_l_foot', leftFootBone, rootWorldQuat, bodyPivot, leftSoleOffset),
    rightFoot: createMetricBoneMount('cosmetic_r_foot', rightFootBone, rootWorldQuat, bodyPivot, rightSoleOffset),
    leftCalf: createMetricBoneMount('cosmetic_l_calf', leftCalfBone, rootWorldQuat, bodyPivot, new THREE.Vector3(0, 0, 0)),
    rightCalf: createMetricBoneMount('cosmetic_r_calf', rightCalfBone, rootWorldQuat, bodyPivot, new THREE.Vector3(0, 0, 0)),
  };

  // Create weaponMount attached cleanly to rightHand bone (compensated for bone world scale)
  const weaponMount = new THREE.Group();
  weaponMount.name = 'weapon_mount';

  if (rightHandBone) {
    rightHandBone.getWorldScale(_scale);
    const invScale = 1 / Math.max(0.0001, _scale.y);
    weaponMount.scale.setScalar(invScale);

    // Align weapon barrel (WeaponRenderer points barrel along -Z, so rotate local mount so -Z maps to character +Z)
    rightHandBone.getWorldQuaternion(_qWorld);
    const handToCharForward = _qWorld.clone().invert().multiply(rootWorldQuat);
    const flipZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
    weaponMount.quaternion.copy(handToCharForward).multiply(flipZ);

    // Small palm offset in character-space converted to hand local space
    const palmOffset = new THREE.Vector3(0, -0.025, 0.08)
      .applyQuaternion(_qWorld.clone().invert().multiply(rootWorldQuat))
      .multiplyScalar(invScale);
    weaponMount.position.copy(palmOffset);
    rightHandBone.add(weaponMount);
  } else {
    weaponMount.position.set(0.24, 1.05, 0.25);
    weaponMount.rotation.y = Math.PI;
    bodyPivot.add(weaponMount);
  }

  return {
    bodyPivot,
    basePivotPos: bodyPivot.position.clone(),
    weaponMount,
    standingWeaponPos: weaponMount.position.clone(),
    standingWeaponQuat: weaponMount.quaternion.clone(),
    mixer,
    idleAction,
    jumpAction,
    rig,
    materials,
    meshGroups,
    cosmeticMounts,
  };
}
