import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type {
  AnimationAssetEntry,
  AnimationLoopMode,
  RetargetedAnimationMeta,
} from './AnimationManifest.ts';

/**
 * Canonical mapping between target Character Creator (CC_Base_*) skeleton bones
 * and Mixamo bone names (covers both animation-only FBX `mixamorigHips` and
 * numbered/colon-prefixed GLB variants like `mixamorig:Hips_01` or `mixamorigHips_01`).
 *
 * Tuple: [targetCCBone, canonicalMixamoBone, targetChildForSwing, canonicalMixamoChildForSwing]
 */
export const MIXAMO_TO_CC_BONE_MAP: ReadonlyArray<
  readonly [string, string, string | null, string | null]
> = [
  ['CC_Base_Hip_01', 'hips', 'CC_Base_Spine02_035', 'spine2'],
  ['CC_Base_Waist_033', 'spine', 'CC_Base_Spine01_034', 'spine1'],
  ['CC_Base_Spine01_034', 'spine1', 'CC_Base_Spine02_035', 'spine2'],
  ['CC_Base_Spine02_035', 'spine2', 'CC_Base_NeckTwist01_036', 'neck'],
  ['CC_Base_NeckTwist01_036', 'neck', 'CC_Base_Head_038', 'head'],
  ['CC_Base_Head_038', 'head', null, null],

  ['CC_Base_L_Clavicle_049', 'leftshoulder', 'CC_Base_L_Upperarm_050', 'leftarm'],
  ['CC_Base_L_Upperarm_050', 'leftarm', 'CC_Base_L_Forearm_051', 'leftforearm'],
  ['CC_Base_L_Forearm_051', 'leftforearm', 'CC_Base_L_Hand_055', 'lefthand'],
  ['CC_Base_L_Hand_055', 'lefthand', 'CC_Base_L_Mid1_056', 'lefthandmiddle1'],
  ['CC_Base_L_Thumb1_068', 'lefthandthumb1', 'CC_Base_L_Thumb2_069', 'lefthandthumb2'],
  ['CC_Base_L_Thumb2_069', 'lefthandthumb2', 'CC_Base_L_Thumb3_070', 'lefthandthumb3'],
  ['CC_Base_L_Thumb3_070', 'lefthandthumb3', null, null],
  ['CC_Base_L_Index1_059', 'lefthandindex1', 'CC_Base_L_Index2_060', 'lefthandindex2'],
  ['CC_Base_L_Index2_060', 'lefthandindex2', 'CC_Base_L_Index3_061', 'lefthandindex3'],
  ['CC_Base_L_Index3_061', 'lefthandindex3', null, null],
  ['CC_Base_L_Mid1_056', 'lefthandmiddle1', 'CC_Base_L_Mid2_057', 'lefthandmiddle2'],
  ['CC_Base_L_Mid2_057', 'lefthandmiddle2', 'CC_Base_L_Mid3_058', 'lefthandmiddle3'],
  ['CC_Base_L_Mid3_058', 'lefthandmiddle3', null, null],
  ['CC_Base_L_Ring1_062', 'lefthandring1', 'CC_Base_L_Ring2_063', 'lefthandring2'],
  ['CC_Base_L_Ring2_063', 'lefthandring2', 'CC_Base_L_Ring3_064', 'lefthandring3'],
  ['CC_Base_L_Ring3_064', 'lefthandring3', null, null],
  ['CC_Base_L_Pinky1_065', 'lefthandpinky1', 'CC_Base_L_Pinky2_066', 'lefthandpinky2'],
  ['CC_Base_L_Pinky2_066', 'lefthandpinky2', 'CC_Base_L_Pinky3_067', 'lefthandpinky3'],
  ['CC_Base_L_Pinky3_067', 'lefthandpinky3', null, null],

  ['CC_Base_R_Clavicle_073', 'rightshoulder', 'CC_Base_R_Upperarm_074', 'rightarm'],
  ['CC_Base_R_Upperarm_074', 'rightarm', 'CC_Base_R_Forearm_077', 'rightforearm'],
  ['CC_Base_R_Forearm_077', 'rightforearm', 'CC_Base_R_Hand_081', 'righthand'],
  ['CC_Base_R_Hand_081', 'righthand', 'CC_Base_R_Mid1_082', 'righthandmiddle1'],
  ['CC_Base_R_Thumb1_088', 'righthandthumb1', 'CC_Base_R_Thumb2_089', 'righthandthumb2'],
  ['CC_Base_R_Thumb2_089', 'righthandthumb2', 'CC_Base_R_Thumb3_090', 'righthandthumb3'],
  ['CC_Base_R_Thumb3_090', 'righthandthumb3', null, null],
  ['CC_Base_R_Index1_091', 'righthandindex1', 'CC_Base_R_Index2_092', 'righthandindex2'],
  ['CC_Base_R_Index2_092', 'righthandindex2', 'CC_Base_R_Index3_093', 'righthandindex3'],
  ['CC_Base_R_Index3_093', 'righthandindex3', null, null],
  ['CC_Base_R_Mid1_082', 'righthandmiddle1', 'CC_Base_R_Mid2_083', 'righthandmiddle2'],
  ['CC_Base_R_Mid2_083', 'righthandmiddle2', 'CC_Base_R_Mid3_084', 'righthandmiddle3'],
  ['CC_Base_R_Mid3_084', 'righthandmiddle3', null, null],
  ['CC_Base_R_Ring1_085', 'righthandring1', 'CC_Base_R_Ring2_086', 'righthandring2'],
  ['CC_Base_R_Ring2_086', 'righthandring2', 'CC_Base_R_Ring3_087', 'righthandring3'],
  ['CC_Base_R_Ring3_087', 'righthandring3', null, null],
  ['CC_Base_R_Pinky1_094', 'righthandpinky1', 'CC_Base_R_Pinky2_095', 'righthandpinky2'],
  ['CC_Base_R_Pinky2_095', 'righthandpinky2', 'CC_Base_R_Pinky3_096', 'righthandpinky3'],
  ['CC_Base_R_Pinky3_096', 'righthandpinky3', null, null],

  ['CC_Base_L_Thigh_03', 'leftupleg', 'CC_Base_L_Calf_04', 'leftleg'],
  ['CC_Base_L_Calf_04', 'leftleg', 'CC_Base_L_Foot_05', 'leftfoot'],
  ['CC_Base_L_Foot_05', 'leftfoot', 'CC_Base_L_ToeBase_07', 'lefttoebase'],
  ['CC_Base_L_ToeBase_07', 'lefttoebase', null, null],

  ['CC_Base_R_Thigh_018', 'rightupleg', 'CC_Base_R_Calf_021', 'rightleg'],
  ['CC_Base_R_Calf_021', 'rightleg', 'CC_Base_R_Foot_022', 'rightfoot'],
  ['CC_Base_R_Foot_022', 'rightfoot', 'CC_Base_R_ToeBase_023', 'righttoebase'],
  ['CC_Base_R_ToeBase_023', 'righttoebase', null, null],
];

const CANONICAL_MIXAMO_KEYS = new Set(MIXAMO_TO_CC_BONE_MAP.map((row) => row[1]));

/**
 * Normalizes any Mixamo bone identifier (`mixamorigHips`, `mixamorig:Hips_01`,
 * `mixamorigLeftFoot_00`, `Hips`) into its canonical lowercase key (`hips`, `leftfoot`, ...).
 */
export function normalizeMixamoBoneName(rawName: string): string {
  const sanitized = THREE.PropertyBinding.sanitizeNodeName(rawName || '');
  return sanitized
    .replace(/^mixamorig[:_]?/i, '')
    .replace(/_\d+$/, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();
}

export interface TargetSoldierRigSpec {
  scene: THREE.Object3D;
  idleClip?: THREE.AnimationClip | null;
  normalizedScale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  measureSkinnedBounds?: (root: THREE.Object3D) => THREE.Box3;
}

export interface RetargetOptions {
  clipName: string;
  loopMode?: AnimationLoopMode;
  preservePelvisY?: boolean;
  stripRootXZ?: boolean;
  sampleFps?: number;
  measureGroundedDropY?: boolean;
  entryMeta?: AnimationAssetEntry;
}

export interface RetargetResult {
  clip: THREE.AnimationClip | null;
  dropY: number;
  meta: RetargetedAnimationMeta;
}

interface BindPoseEntry {
  bone: THREE.Object3D;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
}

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

/**
 * Extracts world bind-pose transforms for every bone in a source scene:
 * - Uses `SkinnedMesh.skeleton.boneInverses` when a skinned mesh exists (GLB bundles).
 * - Falls back cleanly to traversing bone rest transforms when no mesh/skin is present
 *   (animation-only Mixamo FBX files).
 */
export function extractSourceSkeletonBindPose(
  sourceRoot: THREE.Object3D
): Map<string, BindPoseEntry> {
  const bindMap = new Map<string, BindPoseEntry>();
  sourceRoot.updateMatrixWorld(true);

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
      if (
        !Number.isFinite(pos.x) ||
        !Number.isFinite(pos.y) ||
        !Number.isFinite(pos.z) ||
        !Number.isFinite(quat.w)
      ) {
        continue;
      }
      const key = normalizeMixamoBoneName(bone.name);
      if (key && !bindMap.has(key)) {
        bindMap.set(key, {
          bone,
          pos: pos.clone(),
          quat: quat.clone().normalize(),
        });
      }
    }
  }

  // Fallback / supplement: animation-only FBX bone hierarchy (no SkinnedMesh)
  if (bindMap.size === 0) {
    const wp = new THREE.Vector3();
    const wq = new THREE.Quaternion();
    sourceRoot.traverse((obj) => {
      const key = normalizeMixamoBoneName(obj.name);
      if (!key) return;
      const isBoneLike =
        (obj as THREE.Bone).isBone === true || CANONICAL_MIXAMO_KEYS.has(key);
      if (!isBoneLike || bindMap.has(key)) return;

      obj.getWorldPosition(wp);
      obj.getWorldQuaternion(wq);
      if (
        Number.isFinite(wp.x) &&
        Number.isFinite(wp.y) &&
        Number.isFinite(wp.z) &&
        Number.isFinite(wq.w)
      ) {
        bindMap.set(key, {
          bone: obj,
          pos: wp.clone(),
          quat: wq.clone().normalize(),
        });
      }
    });
  }

  return bindMap;
}

/**
 * Retargets any Mixamo skeletal clip (GLB with skin OR animation-only FBX without mesh)
 * onto the existing `soldier_full_tactical_gear.glb` CC_Base skeleton without altering the
 * target soldier model, proportions, textures, or materials.
 */
export function retargetMixamoClipToSoldier(
  targetSpec: TargetSoldierRigSpec,
  sourceScene: THREE.Object3D,
  sourceClip: THREE.AnimationClip | undefined | null,
  options: RetargetOptions
): RetargetResult {
  const loopMode: AnimationLoopMode = options.loopMode ?? 'repeat';
  const entry = options.entryMeta;
  const makeFail = (reason: string, totalSourceBones = 0): RetargetResult => ({
    clip: null,
    dropY: -0.44,
    meta: {
      id: entry?.id ?? options.clipName.toLowerCase(),
      name: options.clipName,
      category: entry?.category ?? 'other',
      state: entry?.state ?? 'idle',
      url: entry?.url ?? '',
      format: entry?.format ?? 'fbx',
      duration: sourceClip?.duration ?? 0,
      mappedBones: 0,
      totalSourceBones,
      trackCount: sourceClip?.tracks?.length ?? 0,
      loopMode,
      clampWhenFinished: loopMode === 'once',
      fadeIn: entry?.fadeIn ?? 0.1,
      fadeOut: entry?.fadeOut ?? 0.12,
      priority: entry?.priority ?? 1,
      pelvisDropOffsetY: 0,
      compatible: false,
      reason,
    },
  });

  if (!sourceClip || !sourceClip.tracks || sourceClip.tracks.length === 0) {
    return makeFail('Animation clip contains zero skeletal keyframe tracks');
  }
  if (!Number.isFinite(sourceClip.duration) || sourceClip.duration <= 0.01) {
    return makeFail(`Invalid animation clip duration (${sourceClip.duration})`);
  }

  // Extract source rest/bind pose BEFORE any AnimationMixer modifies the source bones
  sourceScene.updateMatrixWorld(true);
  const sourceBind = extractSourceSkeletonBindPose(sourceScene);
  if (sourceBind.size < 10) {
    return makeFail(
      `Insufficient recognizable skeletal bones in source (${sourceBind.size} found)`,
      sourceBind.size
    );
  }

  // Build offscreen clone of the exact original soldier rig and step its idle frame t=0
  // so rest orientations match the exact normalized 1.82m operator rig.
  const targetClone = SkeletonUtils.clone(targetSpec.scene);
  const targetPivot = new THREE.Group();
  targetPivot.scale.setScalar(targetSpec.normalizedScale);
  targetPivot.position.set(targetSpec.offsetX, targetSpec.offsetY, targetSpec.offsetZ);
  targetPivot.add(targetClone);

  if (targetSpec.idleClip) {
    const idleMixer = new THREE.AnimationMixer(targetClone);
    idleMixer.clipAction(targetSpec.idleClip).play();
    idleMixer.update(0);
    idleMixer.stopAllAction();
  }
  targetPivot.updateMatrixWorld(true);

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

  for (const [tName, canonSrc, tChildName, canonSrcChild] of MIXAMO_TO_CC_BONE_MAP) {
    const tBone = findObjectFlexible(targetClone, tName);
    const sBindEntry = sourceBind.get(canonSrc);
    if (!tBone || !sBindEntry) continue;

    tBone.getWorldQuaternion(qTgtRest);
    sAlign.identity();

    if (tChildName && canonSrcChild) {
      const tChild = findObjectFlexible(targetClone, tChildName);
      const sChildBind = sourceBind.get(canonSrcChild);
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
      .multiply(qTgtRest)
      .normalize();

    bindings.push({
      tName,
      tBone,
      sBone: sBindEntry.bone,
      offset,
    });
  }

  if (bindings.length < 10) {
    return makeFail(
      `Too few skeleton bones matched target soldier (${bindings.length} < 10)`,
      sourceBind.size
    );
  }

  const hipBone = findObjectFlexible(targetClone, 'CC_Base_Hip_01');
  const hipRestPos = hipBone ? hipBone.position.clone() : null;
  const srcHipEntry = sourceBind.get('hips');

  // Measure target-to-source vertical hip height scale so Mixamo cm root Y transfers cleanly to 1.82m meters
  let hipScaleRatio = 0.01;
  const targetHipWorldY = new THREE.Vector3();
  if (hipBone && srcHipEntry && srcHipEntry.pos.y > 0.05) {
    hipBone.getWorldPosition(targetHipWorldY);
    hipScaleRatio = THREE.MathUtils.clamp(
      targetHipWorldY.y / srcHipEntry.pos.y,
      0.002,
      2.5
    );
  }

  // Inverse of hip parent world matrix (linear part only) to convert meters Y offset -> CC_Base_Hip_01 local pos
  const invHipParentLinear = new THREE.Matrix4();
  if (hipBone && hipBone.parent) {
    hipBone.parent.updateMatrixWorld(true);
    invHipParentLinear.copy(hipBone.parent.matrixWorld).invert();
    invHipParentLinear.setPosition(0, 0, 0);
  }

  const duration = Math.max(0.1, sourceClip.duration);
  const fps = Math.max(18, options.sampleFps ?? 32);
  const sampleCount = Math.max(16, Math.min(96, Math.round(duration * fps)));
  const times = new Float32Array(sampleCount + 1);
  const trackBuffers = new Map<string, Float32Array>();
  for (const b of bindings) {
    trackBuffers.set(b.tName, new Float32Array((sampleCount + 1) * 4));
  }
  const hipPosBuffer =
    hipBone && hipRestPos && options.preservePelvisY
      ? new Float32Array((sampleCount + 1) * 3)
      : null;

  const sourceMixer = new THREE.AnimationMixer(sourceScene);
  const sourceAction = sourceMixer.clipAction(sourceClip);
  if (loopMode === 'once') {
    sourceAction.setLoop(THREE.LoopOnce, 1);
    sourceAction.clampWhenFinished = true;
  } else {
    sourceAction.setLoop(THREE.LoopRepeat, Infinity);
  }
  sourceAction.play();

  const qParentWorld = new THREE.Quaternion();
  const qSrcWorld = new THREE.Quaternion();
  const qTgtWorld = new THREE.Quaternion();
  const qLocal = new THREE.Quaternion();
  const srcHipPosTmp = new THREE.Vector3();
  const worldDeltaTmp = new THREE.Vector3();
  const localDeltaTmp = new THREE.Vector3();
  let crouchDropY = -0.44;
  let sourceHipFrame0Y: number | null = null;

  for (let i = 0; i <= sampleCount; i++) {
    // For seamless looping clips duplicate frame 0 at the end; for one-shot clips hold final frame
    const sampleT =
      i === sampleCount && loopMode === 'repeat'
        ? 0
        : Math.min(duration, (i / sampleCount) * duration);
    times[i] = i === sampleCount ? duration : (i / sampleCount) * duration;

    sourceMixer.setTime(sampleT);
    sourceScene.updateMatrixWorld(true);

    if (hipPosBuffer && srcHipEntry && hipBone && hipRestPos) {
      srcHipEntry.bone.getWorldPosition(srcHipPosTmp);
      if (sourceHipFrame0Y === null) {
        sourceHipFrame0Y = srcHipPosTmp.y;
      }
      // Transfer scaled vertical pelvis motion while stripping XZ horizontal sliding
      const deltaWorldY = THREE.MathUtils.clamp(
        (srcHipPosTmp.y - sourceHipFrame0Y) * hipScaleRatio,
        -0.38,
        0.55
      );
      worldDeltaTmp.set(0, deltaWorldY, 0);
      localDeltaTmp.copy(worldDeltaTmp).applyMatrix4(invHipParentLinear);
      const basePos = i * 3;
      hipPosBuffer[basePos] = hipRestPos.x + localDeltaTmp.x;
      hipPosBuffer[basePos + 1] = hipRestPos.y + localDeltaTmp.y;
      hipPosBuffer[basePos + 2] = hipRestPos.z + localDeltaTmp.z;
    }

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

      if (
        !Number.isFinite(qLocal.x) ||
        !Number.isFinite(qLocal.y) ||
        !Number.isFinite(qLocal.z) ||
        !Number.isFinite(qLocal.w)
      ) {
        qLocal.copy(b.tBone.quaternion);
      }

      b.tBone.quaternion.copy(qLocal);
      b.tBone.updateMatrixWorld(true);

      const buf = trackBuffers.get(b.tName)!;
      const base = i * 4;
      buf[base] = qLocal.x;
      buf[base + 1] = qLocal.y;
      buf[base + 2] = qLocal.z;
      buf[base + 3] = qLocal.w;
    }

    if (i === 0 && options.measureGroundedDropY && targetSpec.measureSkinnedBounds) {
      const posedBox = targetSpec.measureSkinnedBounds(targetPivot);
      if (Number.isFinite(posedBox.min.y)) {
        crouchDropY = THREE.MathUtils.clamp(-posedBox.min.y, -0.6, -0.28);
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
    if (hipPosBuffer) {
      tracks.push(
        new THREE.VectorKeyframeTrack('CC_Base_Hip_01.position', times, hipPosBuffer)
      );
    } else {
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
  }

  const clip = new THREE.AnimationClip(options.clipName, duration, tracks);
  return {
    clip,
    dropY: crouchDropY,
    meta: {
      id: entry?.id ?? options.clipName.toLowerCase(),
      name: options.clipName,
      category: entry?.category ?? 'other',
      state: entry?.state ?? 'idle',
      url: entry?.url ?? '',
      format: entry?.format ?? 'fbx',
      duration,
      mappedBones: bindings.length,
      totalSourceBones: sourceBind.size,
      trackCount: tracks.length,
      loopMode,
      clampWhenFinished: loopMode === 'once',
      fadeIn: entry?.fadeIn ?? 0.1,
      fadeOut: entry?.fadeOut ?? 0.12,
      priority: entry?.priority ?? 1,
      pelvisDropOffsetY: options.measureGroundedDropY ? crouchDropY : 0,
      compatible: true,
    },
  };
}
