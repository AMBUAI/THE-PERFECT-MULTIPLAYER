import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  createResilientGltfLoader,
  enqueueGlbLoad,
  sanitizeSceneMaterialsAndGeometry,
} from './gltfHelper.ts';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CamoPattern } from '../../shared/types.ts';

export const CUSTOM_SOLDIER_MODEL_URL =
  '/models/characters/soldier_full_tactical_gear.glb';

export const CROUCH_ANIM_MODEL_URL =
  '/models/characters/soldier_crouched_alert_anim.glb';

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
}

interface TemplateMetadata {
  gltf: GLTF;
  normalizedScale: number;
  snappedFacingYaw: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  crouchClip: THREE.AnimationClip | null;
  crouchDropY: number;
}

let cachedTemplate: TemplateMetadata | null = null;
let loadPromise: Promise<TemplateMetadata | null> | null = null;
let crouchGltfPromise: Promise<GLTF | null> | null = null;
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

// [targetCCBaseBone, sourceMixamoBone, targetChildBoneForDirection, sourceChildBoneForDirection]
const CROUCH_RETARGET_MAP: ReadonlyArray<
  readonly [string, string, string | null, string | null]
> = [
  ['CC_Base_Hip_01', 'mixamorigHips_01', 'CC_Base_Spine02_035', 'mixamorigSpine2_04'],
  ['CC_Base_Waist_033', 'mixamorigSpine_02', 'CC_Base_Spine01_034', 'mixamorigSpine1_03'],
  ['CC_Base_Spine01_034', 'mixamorigSpine1_03', 'CC_Base_Spine02_035', 'mixamorigSpine2_04'],
  ['CC_Base_Spine02_035', 'mixamorigSpine2_04', 'CC_Base_NeckTwist01_036', 'mixamorigNeck_05'],
  ['CC_Base_NeckTwist01_036', 'mixamorigNeck_05', 'CC_Base_Head_038', 'mixamorigHead_06'],
  ['CC_Base_Head_038', 'mixamorigHead_06', null, null],

  ['CC_Base_L_Clavicle_049', 'mixamorigLeftShoulder_08', 'CC_Base_L_Upperarm_050', 'mixamorigLeftArm_09'],
  ['CC_Base_L_Upperarm_050', 'mixamorigLeftArm_09', 'CC_Base_L_Forearm_051', 'mixamorigLeftForeArm_010'],
  ['CC_Base_L_Forearm_051', 'mixamorigLeftForeArm_010', 'CC_Base_L_Hand_055', 'mixamorigLeftHand_011'],
  ['CC_Base_L_Hand_055', 'mixamorigLeftHand_011', 'CC_Base_L_Mid1_056', 'mixamorigLeftHandMiddle1_020'],
  ['CC_Base_L_Thumb1_068', 'mixamorigLeftHandThumb1_012', 'CC_Base_L_Thumb2_069', 'mixamorigLeftHandThumb2_013'],
  ['CC_Base_L_Thumb2_069', 'mixamorigLeftHandThumb2_013', 'CC_Base_L_Thumb3_070', 'mixamorigLeftHandThumb3_014'],
  ['CC_Base_L_Thumb3_070', 'mixamorigLeftHandThumb3_014', null, null],
  ['CC_Base_L_Index1_059', 'mixamorigLeftHandIndex1_016', 'CC_Base_L_Index2_060', 'mixamorigLeftHandIndex2_017'],
  ['CC_Base_L_Index2_060', 'mixamorigLeftHandIndex2_017', 'CC_Base_L_Index3_061', 'mixamorigLeftHandIndex3_018'],
  ['CC_Base_L_Index3_061', 'mixamorigLeftHandIndex3_018', null, null],
  ['CC_Base_L_Mid1_056', 'mixamorigLeftHandMiddle1_020', 'CC_Base_L_Mid2_057', 'mixamorigLeftHandMiddle2_021'],
  ['CC_Base_L_Mid2_057', 'mixamorigLeftHandMiddle2_021', 'CC_Base_L_Mid3_058', 'mixamorigLeftHandMiddle3_022'],
  ['CC_Base_L_Mid3_058', 'mixamorigLeftHandMiddle3_022', null, null],
  ['CC_Base_L_Ring1_062', 'mixamorigLeftHandRing1_024', 'CC_Base_L_Ring2_063', 'mixamorigLeftHandRing2_025'],
  ['CC_Base_L_Ring2_063', 'mixamorigLeftHandRing2_025', 'CC_Base_L_Ring3_064', 'mixamorigLeftHandRing3_026'],
  ['CC_Base_L_Ring3_064', 'mixamorigLeftHandRing3_026', null, null],
  ['CC_Base_L_Pinky1_065', 'mixamorigLeftHandPinky1_028', 'CC_Base_L_Pinky2_066', 'mixamorigLeftHandPinky2_029'],
  ['CC_Base_L_Pinky2_066', 'mixamorigLeftHandPinky2_029', 'CC_Base_L_Pinky3_067', 'mixamorigLeftHandPinky3_030'],
  ['CC_Base_L_Pinky3_067', 'mixamorigLeftHandPinky3_030', null, null],

  ['CC_Base_R_Clavicle_073', 'mixamorigRightShoulder_032', 'CC_Base_R_Upperarm_074', 'mixamorigRightArm_033'],
  ['CC_Base_R_Upperarm_074', 'mixamorigRightArm_033', 'CC_Base_R_Forearm_077', 'mixamorigRightForeArm_034'],
  ['CC_Base_R_Forearm_077', 'mixamorigRightForeArm_034', 'CC_Base_R_Hand_081', 'mixamorigRightHand_035'],
  ['CC_Base_R_Hand_081', 'mixamorigRightHand_035', 'CC_Base_R_Mid1_082', 'mixamorigRightHandMiddle1_044'],
  ['CC_Base_R_Thumb1_088', 'mixamorigRightHandThumb1_036', 'CC_Base_R_Thumb2_089', 'mixamorigRightHandThumb2_037'],
  ['CC_Base_R_Thumb2_089', 'mixamorigRightHandThumb2_037', 'CC_Base_R_Thumb3_090', 'mixamorigRightHandThumb3_038'],
  ['CC_Base_R_Thumb3_090', 'mixamorigRightHandThumb3_038', null, null],
  ['CC_Base_R_Index1_091', 'mixamorigRightHandIndex1_040', 'CC_Base_R_Index2_092', 'mixamorigRightHandIndex2_041'],
  ['CC_Base_R_Index2_092', 'mixamorigRightHandIndex2_041', 'CC_Base_R_Index3_093', 'mixamorigRightHandIndex3_042'],
  ['CC_Base_R_Index3_093', 'mixamorigRightHandIndex3_042', null, null],
  ['CC_Base_R_Mid1_082', 'mixamorigRightHandMiddle1_044', 'CC_Base_R_Mid2_083', 'mixamorigRightHandMiddle2_045'],
  ['CC_Base_R_Mid2_083', 'mixamorigRightHandMiddle2_045', 'CC_Base_R_Mid3_084', 'mixamorigRightHandMiddle3_046'],
  ['CC_Base_R_Mid3_084', 'mixamorigRightHandMiddle3_046', null, null],
  ['CC_Base_R_Ring1_085', 'mixamorigRightHandRing1_048', 'CC_Base_R_Ring2_086', 'mixamorigRightHandRing2_049'],
  ['CC_Base_R_Ring2_086', 'mixamorigRightHandRing2_049', 'CC_Base_R_Ring3_087', 'mixamorigRightHandRing3_050'],
  ['CC_Base_R_Ring3_087', 'mixamorigRightHandRing3_050', null, null],
  ['CC_Base_R_Pinky1_094', 'mixamorigRightHandPinky1_052', 'CC_Base_R_Pinky2_095', 'mixamorigRightHandPinky2_053'],
  ['CC_Base_R_Pinky2_095', 'mixamorigRightHandPinky2_053', 'CC_Base_R_Pinky3_096', 'mixamorigRightHandPinky3_054'],
  ['CC_Base_R_Pinky3_096', 'mixamorigRightHandPinky3_054', null, null],

  ['CC_Base_L_Thigh_03', 'mixamorigLeftUpLeg_056', 'CC_Base_L_Calf_04', 'mixamorigLeftLeg_057'],
  ['CC_Base_L_Calf_04', 'mixamorigLeftLeg_057', 'CC_Base_L_Foot_05', 'mixamorigLeftFoot_00'],
  ['CC_Base_L_Foot_05', 'mixamorigLeftFoot_00', 'CC_Base_L_ToeBase_07', 'mixamorigLeftToeBase_058'],
  ['CC_Base_L_ToeBase_07', 'mixamorigLeftToeBase_058', null, null],

  ['CC_Base_R_Thigh_018', 'mixamorigRightUpLeg_060', 'CC_Base_R_Calf_021', 'mixamorigRightLeg_061'],
  ['CC_Base_R_Calf_021', 'mixamorigRightLeg_061', 'CC_Base_R_Foot_022', 'mixamorigRightFoot_062'],
  ['CC_Base_R_Foot_022', 'mixamorigRightFoot_062', 'CC_Base_R_ToeBase_023', 'mixamorigRightToeBase_063'],
  ['CC_Base_R_ToeBase_023', 'mixamorigRightToeBase_063', null, null],
];


function findObjectFlexible(root: THREE.Object3D, name: string): THREE.Object3D | undefined {
  const direct = root.getObjectByName(name);
  if (direct) return direct;
  const sanitized = THREE.PropertyBinding.sanitizeNodeName(name);
  if (sanitized !== name) {
    const bySanitized = root.getObjectByName(sanitized);
    if (bySanitized) return bySanitized;
  }
  const stripped = name.replace(/:/g, '');
  let matched: THREE.Object3D | undefined;
  root.traverse((obj) => {
    if (matched) return;
    if (obj.name.replace(/:/g, '') === stripped) {
      matched = obj;
    }
  });
  return matched;
}

function extractSourceBindWorld(
  sourceRoot: THREE.Object3D
): Map<string, { pos: THREE.Vector3; quat: THREE.Quaternion }> {
  const bindMap = new Map<string, { pos: THREE.Vector3; quat: THREE.Quaternion }>();
  let foundSkeleton: THREE.Skeleton | null = null;

  sourceRoot.traverse((obj) => {
    if (foundSkeleton) return;
    const skinned = obj as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh && skinned.skeleton && skinned.skeleton.bones.length > 0) {
      foundSkeleton = skinned.skeleton;
    }
  });

  if (foundSkeleton) {
    const skel = foundSkeleton as THREE.Skeleton;
    const matWorld = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    for (let i = 0; i < skel.bones.length; i++) {
      const bone = skel.bones[i];
      const inv = skel.boneInverses[i];
      if (!bone || !inv) continue;
      matWorld.copy(inv).invert();
      matWorld.decompose(pos, quat, scl);
      bindMap.set(bone.name, { pos: pos.clone(), quat: quat.clone() });
    }
  }
  return bindMap;
}

function disposeTempGltf(scene: THREE.Object3D) {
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

function buildRetargetedCrouchClip(
  template: TemplateMetadata,
  crouchGltf: GLTF
): { clip: THREE.AnimationClip; dropY: number } | null {
  const sourceClip = crouchGltf.animations?.[0];
  if (!sourceClip) return null;

  // Offscreen clone of the ORIGINAL soldier rig so bind/rest frames match 100%
  const targetClone = SkeletonUtils.clone(template.gltf.scene);
  const targetPivot = new THREE.Group();
  targetPivot.scale.setScalar(template.normalizedScale);
  targetPivot.position.set(template.offsetX, template.offsetY, template.offsetZ);
  targetPivot.add(targetClone);

  if (template.gltf.animations && template.gltf.animations.length > 0) {
    const idleMixer = new THREE.AnimationMixer(targetClone);
    idleMixer.clipAction(template.gltf.animations[0]).play();
    idleMixer.update(0);
    idleMixer.stopAllAction();
  }
  targetPivot.updateMatrixWorld(true);

  const sourceScene = crouchGltf.scene;
  sourceScene.updateMatrixWorld(true);
  const sourceBind = extractSourceBindWorld(sourceScene);
  if (sourceBind.size === 0) return null;

  // Compute exact per-bone world-space offset:
  // offset = Q_src_bind^-1 * Swing(tgtRestDir -> srcBindDir) * Q_tgt_rest
  // This aligns A-pose arm/leg angles between Mixamo and CC_Base so limbs aim identically with zero twist.
  const bindings: Array<{
    tName: string;
    tBone: THREE.Object3D;
    sBone: THREE.Object3D;
    offset: THREE.Quaternion;
  }> = [];

  const qTgtRest = new THREE.Quaternion();
  const pT = new THREE.Vector3();
  const pTc = new THREE.Vector3();
  const dT = new THREE.Vector3();
  const dS = new THREE.Vector3();
  const sAlign = new THREE.Quaternion();

  for (const [tName, sName, tChildName, sChildName] of CROUCH_RETARGET_MAP) {
    const tBone = findObjectFlexible(targetClone, tName);
    const sBone = findObjectFlexible(sourceScene, sName);
    const sBindEntry = sourceBind.get(sBone?.name || sName);
    if (!tBone || !sBone || !sBindEntry) continue;

    tBone.getWorldQuaternion(qTgtRest);
    sAlign.identity();

    if (tChildName && sChildName) {
      const tChild = findObjectFlexible(targetClone, tChildName);
      const sChildBone = findObjectFlexible(sourceScene, sChildName);
      const sChildBind = sourceBind.get(sChildBone?.name || sChildName);
      if (tChild && sChildBind) {
        tBone.getWorldPosition(pT);
        tChild.getWorldPosition(pTc);
        dT.copy(pTc).sub(pT);
        dS.copy(sChildBind.pos).sub(sBindEntry.pos);
        if (dT.lengthSq() > 1e-6 && dS.lengthSq() > 1e-6) {
          dT.normalize();
          dS.normalize();
          sAlign.setFromUnitVectors(dT, dS);
        }
      }
    }

    const offset = sBindEntry.quat
      .clone()
      .invert()
      .multiply(sAlign)
      .multiply(qTgtRest);

    bindings.push({ tName, tBone, sBone, offset });
  }

  if (bindings.length < 10) return null;

  const hipBone = findObjectFlexible(targetClone, 'CC_Base_Hip_01');
  const hipRestPos = hipBone ? hipBone.position.clone() : null;

  const duration = Math.max(0.5, sourceClip.duration || 2.533);
  const sampleCount = 44; // ~17.5 FPS sampled smoothly onto quaternion SLERP tracks
  const times = new Float32Array(sampleCount + 1);
  const trackBuffers = new Map<string, Float32Array>();
  for (const b of bindings) {
    trackBuffers.set(b.tName, new Float32Array((sampleCount + 1) * 4));
  }

  const sourceMixer = new THREE.AnimationMixer(sourceScene);
  const sourceAction = sourceMixer.clipAction(sourceClip);
  sourceAction.play();

  const qParentWorld = new THREE.Quaternion();
  const qSrcWorld = new THREE.Quaternion();
  const qTgtWorld = new THREE.Quaternion();
  const qLocal = new THREE.Quaternion();
  let crouchDropY = -0.44;

  for (let i = 0; i <= sampleCount; i++) {
    // Duplicate frame 0 on final sample for seamless loop wrap
    const t = i === sampleCount ? 0 : (i / sampleCount) * duration;
    times[i] = i === sampleCount ? duration : t;

    sourceMixer.setTime(t);
    sourceScene.updateMatrixWorld(true);

    for (const b of bindings) {
      if (b.tBone.parent) {
        b.tBone.parent.updateMatrixWorld(true);
        b.tBone.parent.getWorldQuaternion(qParentWorld);
      } else {
        qParentWorld.identity();
      }
      b.sBone.getWorldQuaternion(qSrcWorld);
      qTgtWorld.copy(qSrcWorld).multiply(b.offset);
      qLocal.copy(qParentWorld).invert().multiply(qTgtWorld).normalize();
      b.tBone.quaternion.copy(qLocal);
      b.tBone.updateMatrixWorld(true);

      const buf = trackBuffers.get(b.tName)!;
      const base = i * 4;
      buf[base] = qLocal.x;
      buf[base + 1] = qLocal.y;
      buf[base + 2] = qLocal.z;
      buf[base + 3] = qLocal.w;
    }

    // At frame 0, measure the skinned mesh's lowest point so crouched feet/knee sit grounded at y = 0
    if (i === 0) {
      const crouchBox = computeSkinnedBoundingBox(targetPivot);
      if (Number.isFinite(crouchBox.min.y)) {
        // Clamp to realistic human crouch drop range (-0.30m to -0.60m)
        crouchDropY = THREE.MathUtils.clamp(-crouchBox.min.y, -0.60, -0.28);
      }
    }
  }

  sourceMixer.stopAllAction();

  const tracks: THREE.KeyframeTrack[] = [];
  for (const b of bindings) {
    const buf = trackBuffers.get(b.tName)!;
    // Enforce shortest-arc hemisphere continuity across consecutive quaternion keys
    for (let i = 1; i <= sampleCount; i++) {
      const prev = (i - 1) * 4;
      const curr = i * 4;
      const dot =
        buf[prev] * buf[curr] +
        buf[prev + 1] * buf[curr + 1] +
        buf[prev + 2] * buf[curr + 2] +
        buf[prev + 3] * buf[curr + 3];
      if (dot < 0) {
        buf[curr] = -buf[curr];
        buf[curr + 1] = -buf[curr + 1];
        buf[curr + 2] = -buf[curr + 2];
        buf[curr + 3] = -buf[curr + 3];
      }
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${b.tName}.quaternion`, times, buf));
  }

  if (hipBone && hipRestPos) {
    tracks.push(
      new THREE.VectorKeyframeTrack(
        'CC_Base_Hip_01.position',
        new Float32Array([0, duration]),
        new Float32Array([
          hipRestPos.x,
          hipRestPos.y,
          hipRestPos.z,
          hipRestPos.x,
          hipRestPos.y,
          hipRestPos.z,
        ])
      )
    );
  }

  const retargeted = new THREE.AnimationClip('Crouch_Alert', duration, tracks);
  return { clip: retargeted, dropY: crouchDropY };
}

function loadCrouchSourceGltf(): Promise<GLTF | null> {
  if (crouchGltfPromise) return crouchGltfPromise;
  crouchGltfPromise = enqueueGlbLoad(() =>
    createResilientGltfLoader({ skipTextures: true }).loadAsync(CROUCH_ANIM_MODEL_URL)
  ).catch((err) => {
    console.warn('Failed to load crouch animation GLB:', err);
    return null;
  });
  return crouchGltfPromise;
}

export function isSoldierModelReady(): boolean {
  return cachedTemplate !== null;
}

export function isSoldierModelFailed(): boolean {
  return loadFailed;
}

export function getCrouchAnimationData(): {
  clip: THREE.AnimationClip | null;
  dropY: number;
} {
  return {
    clip: cachedTemplate?.crouchClip ?? null,
    dropY: cachedTemplate?.crouchDropY ?? -0.44,
  };
}

export function loadSoldierModelTemplate(): Promise<TemplateMetadata | null> {
  if (cachedTemplate) return Promise.resolve(cachedTemplate);
  if (loadPromise) return loadPromise;

  // Fetch crouch reference clip via shared concurrency queue (textures skipped)
  const crouchFetch = loadCrouchSourceGltf();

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
        crouchClip: null,
        crouchDropY: -0.44,
      };
      loadFailed = false;

      // Attach retargeted crouch clip onto cachedTemplate as soon as crouch GLB finishes
      crouchFetch.then((crouchGltf) => {
        if (!crouchGltf || !cachedTemplate) return;
        try {
          const baked = buildRetargetedCrouchClip(cachedTemplate, crouchGltf);
          if (baked) {
            cachedTemplate.crouchClip = baked.clip;
            cachedTemplate.crouchDropY = baked.dropY;
          }
        } catch (err) {
          console.warn('Crouch animation retargeting failed:', err);
        } finally {
          // Never render or retain the crouch source model meshes—only keep the retargeted clip
          disposeTempGltf(crouchGltf.scene);
        }
      });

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
  crouchAction: THREE.AnimationAction | null;
  crouchDropY: number;
  rig: SoldierRigBindings;
  materials: THREE.Material[];
}

export function instantiateGltfSoldier(
  root: THREE.Group,
  camo: CamoPattern
): InstantiatedGltfSoldier | null {
  if (!cachedTemplate) return null;

  const { gltf, normalizedScale, offsetX, offsetY, offsetZ, crouchClip, crouchDropY } =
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
  let crouchAction: THREE.AnimationAction | null = null;

  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(clonedScene);
    idleAction = mixer.clipAction(gltf.animations[0]);
    idleAction.setEffectiveWeight(1);
    idleAction.play();

    if (crouchClip) {
      crouchAction = mixer.clipAction(crouchClip);
      crouchAction.setLoop(THREE.LoopRepeat, Infinity);
      crouchAction.setEffectiveWeight(0);
      crouchAction.play();
    }

    mixer.update(0);
  }

  root.updateMatrixWorld(true);
  const rootWorldQuat = new THREE.Quaternion();
  root.getWorldQuaternion(rootWorldQuat);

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
    crouchAction,
    crouchDropY,
    rig,
    materials,
  };
}
