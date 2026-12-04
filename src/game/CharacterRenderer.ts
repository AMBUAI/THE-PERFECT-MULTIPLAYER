import * as THREE from 'three';
import { CamoPattern } from '../../shared/types.ts';
import { ProceduralTextures } from './ProceduralTextures.ts';
import {
  instantiateGltfSoldier,
  getCrouchAnimationData,
  getJumpAnimationData,
  BoneAxisBinding,
  SoldierRigBindings,
} from './SoldierModelLoader.ts';
import type { SoldierAnimState } from './AnimationManifest.ts';

export interface OperatorCharacter {
  root: THREE.Group;
  head: THREE.Group;
  torso: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weaponMount: THREE.Group;
  materials: THREE.Material[];
  isGltf: boolean;
  bodyPivot?: THREE.Group;
  basePivotPos?: THREE.Vector3;
  mixer?: THREE.AnimationMixer | null;
  idleAction?: THREE.AnimationAction | null;
  crouchAction?: THREE.AnimationAction | null;
  jumpAction?: THREE.AnimationAction | null;
  animState?: SoldierAnimState;
  crouchBlend?: number;
  jumpBlend?: number;
  wasJumping?: boolean;
  crouchDropY?: number;
  standingWeaponPos?: THREE.Vector3;
  standingWeaponQuat?: THREE.Quaternion;
  rig?: SoldierRigBindings;
  lastAnimTime?: number;
  lodAccumulator?: number;
}

const _qDelta = new THREE.Quaternion();
const _vLeftHand = new THREE.Vector3();
const _vRightHand = new THREE.Vector3();
const _vBarrelDir = new THREE.Vector3();
const _vCharUp = new THREE.Vector3();
const _vBasisX = new THREE.Vector3();
const _vBasisY = new THREE.Vector3();
const _vBasisZ = new THREE.Vector3();
const _mWeaponBasis = new THREE.Matrix4();
const _qRootWorld = new THREE.Quaternion();
const _qHandWorld = new THREE.Quaternion();
const _qCrouchWeaponWorld = new THREE.Quaternion();
const _qCrouchWeaponLocal = new THREE.Quaternion();
const _vCrouchWeaponPos = new THREE.Vector3();

function applyBoneAdditive(
  binding: BoneAxisBinding | undefined,
  pitchRad: number,
  yawRad: number = 0,
  rollRad: number = 0
) {
  if (!binding) return;
  if (Math.abs(pitchRad) > 1e-4) {
    _qDelta.setFromAxisAngle(binding.pitchAxis, pitchRad);
    binding.bone.quaternion.multiply(_qDelta);
  }
  if (Math.abs(yawRad) > 1e-4) {
    _qDelta.setFromAxisAngle(binding.yawAxis, yawRad);
    binding.bone.quaternion.multiply(_qDelta);
  }
  if (Math.abs(rollRad) > 1e-4) {
    _qDelta.setFromAxisAngle(binding.rollAxis, rollRad);
    binding.bone.quaternion.multiply(_qDelta);
  }
}

/**
 * Tactical Operator Character Renderer
 * Uses the custom GLTF/GLB tactical soldier asset (normalized 1.82m height, PBR materials,
 * skeletal AnimationMixer + additive procedural locomotion), with procedural fallback while loading.
 */
export class CharacterRenderer {
  public static createCharacter(camo: CamoPattern = 'woodland'): OperatorCharacter {
    const root = new THREE.Group();
    root.name = 'operator_root';

    const gltfSoldier = instantiateGltfSoldier(root, camo);
    if (gltfSoldier) {
      const dummyTorso = new THREE.Mesh();
      const dummyGroup = new THREE.Group();
      return {
        root,
        head: dummyGroup,
        torso: dummyTorso,
        leftArm: dummyGroup,
        rightArm: dummyGroup,
        leftLeg: dummyGroup,
        rightLeg: dummyGroup,
        weaponMount: gltfSoldier.weaponMount,
        materials: gltfSoldier.materials,
        isGltf: true,
        bodyPivot: gltfSoldier.bodyPivot,
        basePivotPos: gltfSoldier.basePivotPos,
        mixer: gltfSoldier.mixer,
        idleAction: gltfSoldier.idleAction,
        crouchAction: gltfSoldier.crouchAction,
        jumpAction: gltfSoldier.jumpAction,
        animState: 'idle',
        crouchBlend: 0,
        jumpBlend: 0,
        wasJumping: false,
        crouchDropY: gltfSoldier.crouchDropY,
        standingWeaponPos: gltfSoldier.standingWeaponPos,
        standingWeaponQuat: gltfSoldier.standingWeaponQuat,
        rig: gltfSoldier.rig,
        lastAnimTime: 0,
        lodAccumulator: 0,
      };
    }

    const camoTex = ProceduralTextures.getCamoTexture(camo);
    camoTex.repeat.set(2, 2);
    const fabricNormal = ProceduralTextures.getFabricNormalMap();
    fabricNormal.repeat.set(3, 3);
    const armorNormal = ProceduralTextures.getArmorPlateNormalMap();
    armorNormal.repeat.set(2, 2);

    const uniformMat = new THREE.MeshStandardMaterial({
      map: camoTex,
      normalMap: fabricNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: camo === 'arctic' ? 0.26 : 0.42,
    });

    const vestTex = ProceduralTextures.getCamoTexture(camo);
    vestTex.repeat.set(3, 3);
    const vestMat = new THREE.MeshStandardMaterial({
      map: vestTex,
      normalMap: armorNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.8,
      metalness: 0.08,
      envMapIntensity: camo === 'arctic' ? 0.3 : 0.48,
    });

    const armorPlateColor =
      camo === 'desert' ? 0x8f7958 : camo === 'arctic' ? 0x4c5d6e : camo === 'woodland' ? 0x2f3a2a : 0x202429;
    const armorPlateMat = new THREE.MeshStandardMaterial({
      color: armorPlateColor,
      normalMap: armorNormal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.64,
      metalness: 0.2,
      envMapIntensity: 0.45,
    });

    const polymerMat = new THREE.MeshStandardMaterial({
      color: 0x1a1d21,
      roughness: 0.56,
      metalness: 0.28,
    });

    const bootSoleMat = new THREE.MeshStandardMaterial({
      color: 0x101113,
      roughness: 0.92,
      metalness: 0.05,
    });

    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x525860,
      roughness: 0.26,
      metalness: 0.9,
    });

    const lensTex = ProceduralTextures.getGogglesLensTexture();
    const gogglesMat = new THREE.MeshStandardMaterial({
      map: lensTex,
      roughness: 0.08,
      metalness: 0.84,
      envMapIntensity: 1.25,
    });

    const nvgPhosphorMat = new THREE.MeshStandardMaterial({
      color: 0x125444,
      emissive: 0x00ffbb,
      emissiveIntensity: 2.2,
      roughness: 0.12,
      metalness: 0.45,
      toneMapped: false,
    });

    const strobeLedMat = new THREE.MeshStandardMaterial({
      color: 0x22ff77,
      emissive: 0x22ff77,
      emissiveIntensity: 1.85,
      toneMapped: false,
    });

    const materials = [
      uniformMat,
      vestMat,
      armorPlateMat,
      polymerMat,
      bootSoleMat,
      metalMat,
      gogglesMat,
      nvgPhosphorMat,
      strobeLedMat,
    ];

    // 1. Contoured Torso & Layered Ballistic Plate Carrier Vest
    const torsoGeo = new THREE.CylinderGeometry(0.24, 0.20, 0.7, 14);
    const torso = new THREE.Mesh(torsoGeo, uniformMat);
    torso.scale.set(1.18, 1.0, 0.74);
    torso.position.y = 1.05;
    torso.castShadow = true;
    root.add(torso);

    // Tactical Waist Battle Belt + Cobra Quick-Release Buckle
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.218, 0.218, 0.095, 14), polymerMat);
    belt.scale.set(1.18, 1.0, 0.76);
    belt.position.y = -0.3;
    torso.add(belt);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.072, 0.045), metalMat);
    buckle.position.set(0, -0.3, 0.175);
    torso.add(buckle);

    // Cummerbund Plate Carrier Base
    const plateCarrier = new THREE.Mesh(new THREE.CylinderGeometry(0.258, 0.232, 0.52, 14), vestMat);
    plateCarrier.scale.set(1.14, 1.0, 0.82);
    plateCarrier.position.set(0, 0.04, 0);
    plateCarrier.castShadow = true;
    torso.add(plateCarrier);

    // Layered Front & Back Chamfered SAPI Ceramic Armor Plates
    for (const zDir of [1, -1]) {
      const sapiPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.055), armorPlateMat);
      sapiPlate.position.set(0, 0.05, zDir * 0.185);
      sapiPlate.castShadow = true;
      torso.add(sapiPlate);

      const sapiUpper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.05), armorPlateMat);
      sapiUpper.position.set(0, 0.25, zDir * 0.175);
      torso.add(sapiUpper);
    }

    // Side Cummerbund Side-Armor Panels
    for (const side of [-1, 1]) {
      const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.22), armorPlateMat);
      sidePanel.position.set(side * 0.27, -0.04, 0.0);
      torso.add(sidePanel);
    }

    // Chest Tactical Admin Pouch + Velcro Morale/Callsign Patch
    const adminPouch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.05), polymerMat);
    adminPouch.position.set(0, 0.16, 0.215);
    torso.add(adminPouch);

    const moralePatch = new THREE.Mesh(
      new THREE.BoxGeometry(0.095, 0.045, 0.012),
      new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.75, metalness: 0.1 })
    );
    moralePatch.position.set(0, 0.17, 0.244);
    torso.add(moralePatch);

    // Padded Shoulder Straps + Right Hydration Hose
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.125, 0.25), polymerMat);
      strap.position.set(side * 0.15, 0.33, 0);
      torso.add(strap);
    }
    const hydroTube = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.32, 8), polymerMat);
    hydroTube.rotation.x = 0.42;
    hydroTube.position.set(0.18, 0.27, 0.08);
    torso.add(hydroTube);

    // Front MOLLE Triple Mag Pouches + Curved Magazine Tops
    for (let p = -1; p <= 1; p++) {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.17, 0.095), vestMat);
      pouch.position.set(p * 0.125, -0.075, 0.225);
      torso.add(pouch);

      const pouchFlap = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.04, 0.1), polymerMat);
      pouchFlap.position.set(p * 0.125, -0.005, 0.225);
      torso.add(pouchFlap);

      const magTop = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.045, 0.055), metalMat);
      magTop.position.set(p * 0.125, 0.03, 0.225);
      torso.add(magTop);
    }

    // Tactical Squad Radio + Whip Antenna + LED on Left Shoulder
    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.15, 0.07), polymerMat);
    radio.position.set(-0.22, 0.2, 0.14);
    torso.add(radio);

    const radioLed = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.012), strobeLedMat);
    radioLed.position.set(-0.22, 0.255, 0.176);
    torso.add(radioLed);

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.007, 0.24, 6), metalMat);
    antenna.position.set(-0.22, 0.38, 0.14);
    torso.add(antenna);

    // Tactical IFAK Medical Pouch on Right Waist
    const ifak = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.08), polymerMat);
    ifak.position.set(0.24, -0.1, 0.08);
    torso.add(ifak);
    const redCross = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.055, 0.012),
      new THREE.MeshBasicMaterial({ color: 0xdd2222 })
    );
    redCross.position.set(0.24, -0.1, 0.125);
    torso.add(redCross);

    // Multi-Part Assault Backpack + Compression Straps + Bedroll
    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 0.18), vestMat);
    backpack.position.set(0, 0.04, -0.255);
    backpack.castShadow = true;
    torso.add(backpack);

    const packArmorPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.05), armorPlateMat);
    packArmorPlate.position.set(0, 0.02, -0.34);
    torso.add(packArmorPlate);

    const topPack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.16), polymerMat);
    topPack.position.set(0, 0.24, -0.26);
    torso.add(topPack);

    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.4, 12), polymerMat);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, -0.26, -0.255);
    torso.add(bedroll);

    // 2. Articulated Head, Balaclava & Domed FAST Helmet with NVGs, Counterweight & IR Strobe
    const head = new THREE.Group();
    head.position.set(0, 0.48, 0);
    torso.add(head);

    // Neck & Contoured Balaclava Head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.14, 10), polymerMat);
    neck.position.y = -0.06;
    head.add(neck);

    const balaclavaSkull = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), polymerMat);
    balaclavaSkull.scale.set(0.92, 1.08, 0.98);
    balaclavaSkull.position.y = 0.08;
    head.add(balaclavaSkull);

    // Contoured Domed FAST Ballistic Helmet
    const helmetDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.186, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      vestMat
    );
    helmetDome.scale.set(0.98, 1.0, 1.08);
    helmetDome.position.set(0, 0.13, -0.01);
    helmetDome.castShadow = true;
    head.add(helmetDome);

    // Helmet Top Crown IR Strobe Beacon + Rear Battery Counterweight Pack
    const strobeBase = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, 0.065), polymerMat);
    strobeBase.position.set(0, 0.315, -0.02);
    head.add(strobeBase);

    const strobeBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), strobeLedMat);
    strobeBeacon.position.set(0, 0.33, -0.02);
    head.add(strobeBeacon);

    const counterweight = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.075, 0.055), armorPlateMat);
    counterweight.position.set(0, 0.15, -0.195);
    head.add(counterweight);

    // Helmet ARC Side Rails + NVG Bungee Retention Cords
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.035, 0.22), polymerMat);
      rail.position.set(side * 0.175, 0.14, 0.02);
      head.add(rail);

      const bungee = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 6), metalMat);
      bungee.rotation.x = 0.85;
      bungee.rotation.z = side * 0.32;
      bungee.position.set(side * 0.11, 0.19, 0.15);
      head.add(bungee);
    }

    // NVG Shroud Mount + Dual-Tube PVS-31 Night Vision Goggles
    const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.075, 0.04), metalMat);
    nvgMount.position.set(0, 0.18, 0.185);
    head.add(nvgMount);

    const nvgBridge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.032, 0.065), polymerMat);
    nvgBridge.position.set(0, 0.23, 0.24);
    head.add(nvgBridge);

    for (const side of [-1, 1]) {
      const nvgTube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.14, 12), metalMat);
      nvgTube.rotation.x = Math.PI / 2;
      nvgTube.position.set(side * 0.062, 0.23, 0.28);
      head.add(nvgTube);

      const nvgRing = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.004, 6, 12), polymerMat);
      nvgRing.position.set(side * 0.062, 0.23, 0.348);
      head.add(nvgRing);

      const nvgLens = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.01, 10), nvgPhosphorMat);
      nvgLens.rotation.x = Math.PI / 2;
      nvgLens.position.set(side * 0.062, 0.23, 0.35);
      head.add(nvgLens);
    }

    // Peltor Tactical Headset Earcups + Comms Boom Mic
    for (const side of [-1, 1]) {
      const earcup = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.055, 12), polymerMat);
      earcup.rotation.z = Math.PI / 2;
      earcup.position.set(side * 0.175, 0.08, 0.0);
      head.add(earcup);
    }

    const micBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.18, 6), metalMat);
    micBoom.rotation.z = -0.5;
    micBoom.rotation.y = 0.4;
    micBoom.position.set(-0.14, 0.02, 0.13);
    head.add(micBoom);

    // Wrap-Around Ballistic Goggles Visor + Frame
    const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.082, 0.07), polymerMat);
    visorFrame.position.set(0, 0.095, 0.14);
    head.add(visorFrame);

    const goggles = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.068, 14, 1, false, -0.72, 1.44), gogglesMat);
    goggles.position.set(0, 0.095, 0.055);
    head.add(goggles);

    // 3. Articulated Multi-Part Arms (Shoulder Pauldron, Brassard Pocket, Elbow Pad, Knuckle Gloves, Watch)
    const buildArm = (isLeft: boolean) => {
      const arm = new THREE.Group();
      const side = isLeft ? -1 : 1;
      arm.position.set(side * 0.33, 0.25, 0);

      // Shoulder Deltoid Pauldron + Upper Arm Utility Pocket
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 10), uniformMat);
      shoulder.castShadow = true;
      arm.add(shoulder);

      const brassard = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.1), armorPlateMat);
      brassard.position.set(side * 0.075, -0.1, 0);
      arm.add(brassard);

      // Upper Sleeve
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.074, 0.26, 10), uniformMat);
      upperArm.position.y = -0.13;
      upperArm.castShadow = true;
      arm.add(upperArm);

      // Hard-Shell Elbow Pad
      const elbowPad = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), polymerMat);
      elbowPad.scale.set(1.0, 0.9, 1.15);
      elbowPad.position.set(0, -0.26, 0.03);
      arm.add(elbowPad);

      // Forearm
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.062, 0.23, 10), uniformMat);
      forearm.position.y = -0.35;
      forearm.castShadow = true;
      arm.add(forearm);

      // Knuckle-Plated Shooter Glove
      const glove = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.12), polymerMat);
      glove.position.y = -0.49;
      arm.add(glove);

      const knucklePlate = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.04, 0.045), armorPlateMat);
      knucklePlate.position.set(0, -0.46, 0.055);
      arm.add(knucklePlate);

      if (isLeft) {
        const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 12), metalMat);
        watch.position.set(0, -0.41, 0.065);
        arm.add(watch);
      }
      return arm;
    };

    const leftArm = buildArm(true);
    torso.add(leftArm);

    const rightArm = buildArm(false);
    torso.add(rightArm);

    // Weapon mount attached to right arm (WeaponRenderer barrel is along -Z, so rotate Y by PI to face +Z)
    const weaponMount = new THREE.Group();
    weaponMount.position.set(0, -0.46, 0.14);
    weaponMount.rotation.y = Math.PI;
    rightArm.add(weaponMount);

    // 4. Articulated Multi-Part Legs (Thigh, Cargo Pocket, Drop-Leg Holster, Knee Pad, Shin, Combat Boot)
    const buildLeg = (isLeft: boolean) => {
      const leg = new THREE.Group();
      const side = isLeft ? -1 : 1;
      leg.position.set(side * 0.145, -0.35, 0);

      // Upper Thigh
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.36, 10), uniformMat);
      thigh.position.y = -0.18;
      thigh.castShadow = true;
      leg.add(thigh);

      // Tactical Cargo Pocket / Drop-Leg Holster on Outer Thigh
      const cargoPocket = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.17, 0.13), vestMat);
      cargoPocket.position.set(side * 0.09, -0.18, 0);
      leg.add(cargoPocket);

      if (!isLeft) {
        const holster = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.19, 0.12), polymerMat);
        holster.position.set(0.105, -0.18, 0.02);
        leg.add(holster);
      }

      // Hard-Shell Knee Pad
      const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.075), polymerMat);
      kneePad.position.set(0, -0.35, 0.085);
      leg.add(kneePad);

      // Lower Shin
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.078, 0.32, 10), uniformMat);
      shin.position.y = -0.49;
      shin.castShadow = true;
      leg.add(shin);

      // Lace-Up Combat Boot (Ankle Collar, Upper Boot, Rounded Toe Cap, Lugged Sole)
      const bootCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.084, 0.14, 10), polymerMat);
      bootCuff.position.set(0, -0.59, 0);
      leg.add(bootCuff);

      const bootBody = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.24), polymerMat);
      bootBody.position.set(0, -0.66, 0.035);
      leg.add(bootBody);

      const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), polymerMat);
      bootToe.scale.set(1.0, 0.72, 1.1);
      bootToe.position.set(0, -0.66, 0.135);
      leg.add(bootToe);

      const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.038, 0.29), bootSoleMat);
      bootSole.position.set(0, -0.71, 0.05);
      leg.add(bootSole);

      return leg;
    };

    const leftLeg = buildLeg(true);
    torso.add(leftLeg);

    const rightLeg = buildLeg(false);
    torso.add(rightLeg);

    return {
      root,
      head,
      torso,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      weaponMount,
      materials,
      isGltf: false,
    };
  }

  public static resolveAnimState(
    speed: number,
    isSprinting: boolean,
    options: {
      isCrouching?: boolean;
      isProne?: boolean;
      isJumping?: boolean;
    }
  ): SoldierAnimState {
    if (options.isProne) return 'prone';
    if (options.isJumping) return 'jump';
    if (options.isCrouching) return 'crouch';
    if (speed > 0.05) return isSprinting ? 'sprint' : 'walk';
    return 'idle';
  }

  public static animateLocomotion(
    char: OperatorCharacter,
    speed: number,
    time: number,
    isSprinting: boolean = false,
    options: {
      isCrouching?: boolean;
      isProne?: boolean;
      isJumping?: boolean;
      isShooting?: boolean;
      isAiming?: boolean;
      pitch?: number;
      dt?: number;
      distanceSq?: number;
    } = {}
  ) {
    const pitch = options.pitch ?? 0;
    const isMoving = speed > 0.05;
    const recoilKick = options.isShooting ? Math.abs(Math.sin(time * 36)) * 0.18 : 0;

    if (char.isGltf && char.rig && char.bodyPivot && char.basePivotPos) {
      const dt =
        options.dt !== undefined
          ? Math.min(options.dt, 0.05)
          : char.lastAnimTime && time >= char.lastAnimTime
          ? Math.min(time - char.lastAnimTime, 0.05)
          : 0.016;
      char.lastAnimTime = time;

      // Lazily attach the retargeted Crouch_Alert and Jump_Up clips once background downloads finish
      if (char.mixer && !char.crouchAction) {
        const { clip, dropY } = getCrouchAnimationData();
        if (clip) {
          const crouchAction = char.mixer.clipAction(clip);
          crouchAction.setLoop(THREE.LoopRepeat, Infinity);
          crouchAction.setEffectiveWeight(0);
          crouchAction.play();
          char.crouchAction = crouchAction;
          char.crouchDropY = dropY;
        }
      }
      if (char.mixer && !char.jumpAction) {
        const { clip } = getJumpAnimationData();
        if (clip) {
          const jumpAction = char.mixer.clipAction(clip);
          jumpAction.setLoop(THREE.LoopOnce, 1);
          jumpAction.clampWhenFinished = true;
          jumpAction.setEffectiveWeight(0);
          jumpAction.play();
          char.jumpAction = jumpAction;
        }
      }

      const activeState = CharacterRenderer.resolveAnimState(speed, isSprinting, options);
      char.animState = activeState;

      // Restart one-shot Jump_Up clip strictly on grounded -> airborne transition
      const isJumpState = activeState === 'jump';
      if (isJumpState && !char.wasJumping && char.jumpAction) {
        char.jumpAction.reset();
        char.jumpAction.setLoop(THREE.LoopOnce, 1);
        char.jumpAction.clampWhenFinished = true;
        char.jumpAction.play();
      }
      char.wasJumping = isJumpState;

      const hasJumpClip = Boolean(char.jumpAction);
      const hasCrouchClip = Boolean(char.crouchAction);

      const targetJumpBlend = isJumpState && hasJumpClip ? 1 : 0;
      const jumpBlend = THREE.MathUtils.damp(
        char.jumpBlend ?? 0,
        targetJumpBlend,
        isJumpState ? 20 : 14,
        dt
      );
      char.jumpBlend = jumpBlend;

      const targetCrouchBlend = activeState === 'crouch' ? 1 : 0;
      const crouchBlend = THREE.MathUtils.damp(
        char.crouchBlend ?? 0,
        targetCrouchBlend,
        14,
        dt
      );
      char.crouchBlend = crouchBlend;

      // Partition normalized mixer weights cleanly across (jump, crouch, idle) so sum === 1.0
      const jumpWeight = hasJumpClip ? jumpBlend : 0;
      const crouchWeight = (hasCrouchClip ? crouchBlend : 0) * (1 - jumpWeight);
      const idleWeight = Math.max(0, 1 - jumpWeight - crouchWeight);

      if (char.idleAction) {
        char.idleAction.setEffectiveWeight(idleWeight);
      }
      if (char.crouchAction) {
        char.crouchAction.timeScale = isMoving ? 0.65 : 1.0;
        char.crouchAction.setEffectiveWeight(crouchWeight);
      }
      if (char.jumpAction) {
        char.jumpAction.setEffectiveWeight(jumpWeight);
      }

      // Advance AnimationMixer (with gentle LOD throttling for distant peers > 38m)
      if (char.mixer) {
        const isDistant = options.distanceSq !== undefined && options.distanceSq > 38 * 38;
        if (isDistant && !isJumpState) {
          char.lodAccumulator = (char.lodAccumulator ?? 0) + dt;
          if (char.lodAccumulator >= 0.04) {
            char.mixer.update(char.lodAccumulator);
            char.lodAccumulator = 0;
          }
        } else {
          const stepDt = dt + (char.lodAccumulator ?? 0);
          char.lodAccumulator = 0;
          char.mixer.update(stepDt);
        }
      }

      const { rig, bodyPivot, basePivotPos } = char;

      // Reset bodyPivot transform to calibrated resting base before stance offsets
      bodyPivot.position.copy(basePivotPos);
      bodyPivot.rotation.set(0, 0, 0);

      // Smoothly align rifle into two-handed grip between RightHand -> LeftHand during crouch
      if (
        char.standingWeaponPos &&
        char.standingWeaponQuat &&
        rig.rightHand &&
        rig.leftHand
      ) {
        if (crouchWeight > 0.01) {
          char.root.updateMatrixWorld(true);
          char.root.getWorldQuaternion(_qRootWorld);
          rig.rightHand.getWorldPosition(_vRightHand);
          rig.leftHand.getWorldPosition(_vLeftHand);
          rig.rightHand.getWorldQuaternion(_qHandWorld);

          _vBarrelDir.copy(_vLeftHand).sub(_vRightHand);
          if (_vBarrelDir.lengthSq() > 1e-6) {
            _vBarrelDir.normalize();
            _vCharUp.set(0, 1, 0).applyQuaternion(_qRootWorld).normalize();
            // WeaponRenderer points barrel along -Z, so weapon +Z = -barrelDir
            _vBasisZ.copy(_vBarrelDir).negate();
            _vBasisX.crossVectors(_vCharUp, _vBasisZ);
            if (_vBasisX.lengthSq() < 1e-6) {
              _vBasisX.set(1, 0, 0).applyQuaternion(_qRootWorld);
            }
            _vBasisX.normalize();
            _vBasisY.crossVectors(_vBasisZ, _vBasisX).normalize();

            _mWeaponBasis.makeBasis(_vBasisX, _vBasisY, _vBasisZ);
            _qCrouchWeaponWorld.setFromRotationMatrix(_mWeaponBasis);
            _qCrouchWeaponLocal
              .copy(_qHandWorld)
              .invert()
              .multiply(_qCrouchWeaponWorld)
              .normalize();

            char.weaponMount.quaternion
              .copy(char.standingWeaponQuat)
              .slerp(_qCrouchWeaponLocal, crouchWeight);

            // Center pistol grip inside R_Hand while barrel aims directly through L_Hand
            _vCrouchWeaponPos.set(0, 0, 0);
            char.weaponMount.position
              .copy(char.standingWeaponPos)
              .lerp(_vCrouchWeaponPos, crouchWeight);
          }
        } else {
          char.weaponMount.quaternion.copy(char.standingWeaponQuat);
          char.weaponMount.position.copy(char.standingWeaponPos);
        }
      }

      // 1. PRONE POSTURE
      if (options.isProne) {
        bodyPivot.rotation.x = Math.PI * 0.46;
        bodyPivot.position.y = basePivotPos.y + 0.24 + (isMoving ? Math.abs(Math.sin(time * 7)) * 0.02 : 0);
        applyBoneAdditive(rig.head, -Math.PI * 0.36 - pitch * 0.3);

        const crawl = isMoving ? Math.sin(time * 7) * 0.28 : 0;
        applyBoneAdditive(rig.leftThigh, crawl);
        applyBoneAdditive(rig.rightThigh, -crawl);
        applyBoneAdditive(rig.leftUpperArm, -0.45 - crawl * 0.5, 0, 0.22);
        applyBoneAdditive(rig.rightUpperArm, -0.52 + crawl * 0.5 - recoilKick, 0, -0.15);
        return;
      }

      // Head vertical aim tracking
      applyBoneAdditive(rig.head, -pitch * 0.42);

      // 2. AIRBORNE / JUMP POSE (Driven by retargeted Mixamo Jump_Up FBX when loaded)
      if (options.isJumping) {
        if (hasJumpClip && jumpWeight > 0.05) {
          // Retargeted Jump_Up clip already drives pelvis + legs + torso jump arc; layer aim/shoot on upper body only
          if (options.isShooting || options.isAiming) {
            applyBoneAdditive(rig.spineUpper, -pitch * 0.35 - recoilKick * 0.2);
            applyBoneAdditive(rig.rightUpperArm, -0.52 - pitch * 0.48 - recoilKick, 0.14);
            applyBoneAdditive(rig.rightForearm, -0.25);
            applyBoneAdditive(rig.leftUpperArm, -0.48 - pitch * 0.4, -0.28);
            applyBoneAdditive(rig.leftForearm, -0.32);
          }
        } else {
          // Procedural airborne fallback strictly while Jump_Up FBX is downloading
          bodyPivot.position.y = basePivotPos.y + 0.06;
          applyBoneAdditive(rig.spine, 0.1);
          applyBoneAdditive(rig.leftThigh, -0.42);
          applyBoneAdditive(rig.leftCalf, 0.68);
          applyBoneAdditive(rig.rightThigh, 0.22);
          applyBoneAdditive(rig.rightCalf, 0.35);

          if (options.isShooting || options.isAiming) {
            applyBoneAdditive(rig.rightUpperArm, -0.82 - pitch * 0.55 - recoilKick, 0.18);
            applyBoneAdditive(rig.rightForearm, -0.35);
            applyBoneAdditive(rig.leftUpperArm, -0.78 - pitch * 0.45, -0.35);
            applyBoneAdditive(rig.leftForearm, -0.42);
          } else {
            applyBoneAdditive(rig.leftUpperArm, -0.42, 0, 0.22);
            applyBoneAdditive(rig.rightUpperArm, -0.48, 0, -0.18);
          }
        }
        return;
      }

      const standingFactor = Math.max(0, 1 - crouchWeight - jumpWeight);

      // 3. CROUCHING vs WALKING / SPRINTING vs IDLE
      if (hasCrouchClip && crouchWeight > 0.01) {
        // Apply calibrated hip-to-ground offset for the retargeted Crouch_Alert pose
        const dropY = char.crouchDropY ?? -0.44;
        const crouchWalkBob = isMoving ? Math.abs(Math.sin(time * 9.0)) * 0.022 : 0;
        bodyPivot.position.y = basePivotPos.y + dropY * crouchWeight + crouchWalkBob * crouchWeight;

        // Keep crouched legs stepping subtly when moving while crouched; stationary stays 100% faithful to Crouch_Alert
        if (isMoving) {
          const swing = Math.sin(time * 9.0) * 0.34 * crouchWeight;
          applyBoneAdditive(rig.leftThigh, swing);
          applyBoneAdditive(rig.leftCalf, Math.max(0, -swing) * 0.55);
          applyBoneAdditive(rig.rightThigh, -swing);
          applyBoneAdditive(rig.rightCalf, Math.max(0, swing) * 0.55);
        }

        // Subtle torso pitch & recoil kick on top of Crouch_Alert without fighting the two-handed crouch stance
        if (Math.abs(pitch) > 1e-3 || recoilKick > 1e-3) {
          applyBoneAdditive(rig.spineUpper, (-pitch * 0.35 - recoilKick * 0.22) * crouchWeight);
        }
      } else if (options.isCrouching) {
        // Fallback procedural crouch only while crouch GLB is still downloading
        const freq = 9.0;
        const swing = isMoving ? Math.sin(time * freq) * 0.32 : 0;
        bodyPivot.position.y =
          basePivotPos.y - 0.36 + (isMoving ? Math.abs(Math.sin(time * freq)) * 0.025 : 0);
        applyBoneAdditive(rig.spine, 0.14);
        applyBoneAdditive(rig.spineUpper, 0.08);
        applyBoneAdditive(rig.leftThigh, -0.68 + swing);
        applyBoneAdditive(rig.leftCalf, 1.05 - swing * 0.45);
        applyBoneAdditive(rig.rightThigh, -0.52 - swing);
        applyBoneAdditive(rig.rightCalf, 0.88 + swing * 0.45);
      } else if (isMoving && standingFactor > 0.02) {
        const freq = isSprinting ? 16.5 : 10.5;
        const amp = (isSprinting ? 0.66 : 0.42) * standingFactor;
        const swing = Math.sin(time * freq) * amp;

        bodyPivot.position.y =
          basePivotPos.y +
          (isSprinting ? Math.abs(Math.sin(time * freq)) * 0.04 : Math.abs(Math.sin(time * freq)) * 0.016) *
            standingFactor;

        // Lean torso subtly into stride
        applyBoneAdditive(rig.spine, (isSprinting ? 0.14 : 0.04) * standingFactor);
        applyBoneAdditive(
          rig.spineUpper,
          (isSprinting ? 0.08 : 0.02) * standingFactor,
          Math.cos(time * freq) * 0.05 * standingFactor
        );

        // Swing thighs and flex knees naturally on backswing
        applyBoneAdditive(rig.leftThigh, swing);
        applyBoneAdditive(rig.leftCalf, (Math.max(0, -swing) * 0.85 + 0.1) * standingFactor);
        applyBoneAdditive(rig.rightThigh, -swing);
        applyBoneAdditive(rig.rightCalf, (Math.max(0, swing) * 0.85 + 0.1) * standingFactor);
      }

      // 4. ARMS & WEAPON POSTURE (scaled down by standingFactor when Crouch_Alert or Jump_Up owns the upper-body pose)
      if (standingFactor > 0.02) {
        const armSwing = isMoving
          ? Math.sin(time * (isSprinting ? 16.5 : 10.5)) * (isSprinting ? 0.48 : 0.18)
          : 0;
        if (options.isShooting || options.isAiming) {
          applyBoneAdditive(
            rig.rightUpperArm,
            (-0.88 - pitch * 0.6 - recoilKick) * standingFactor,
            0.14 * standingFactor
          );
          applyBoneAdditive(rig.rightForearm, -0.32 * standingFactor);
          applyBoneAdditive(
            rig.leftUpperArm,
            (-0.78 - pitch * 0.5) * standingFactor,
            -0.32 * standingFactor
          );
          applyBoneAdditive(rig.leftForearm, -0.45 * standingFactor);
        } else if (isSprinting && isMoving) {
          applyBoneAdditive(rig.leftUpperArm, -armSwing * 0.9 * standingFactor);
          applyBoneAdditive(rig.leftForearm, -0.48 * standingFactor);
          applyBoneAdditive(rig.rightUpperArm, (-0.36 + armSwing * 0.35) * standingFactor);
          applyBoneAdditive(rig.rightForearm, -0.45 * standingFactor);
        } else if (isMoving) {
          applyBoneAdditive(rig.leftUpperArm, -armSwing * 0.55 * standingFactor);
          applyBoneAdditive(rig.rightUpperArm, armSwing * 0.35 * standingFactor);
        }
      }
      return;
    }

    // PROCEDURAL FALLBACK LOCOMOTION (Active while GLB asset is downloading or offline)
    // 1. PRONE POSTURE
    if (options.isProne) {
      char.torso.rotation.x = Math.PI * 0.48;
      char.torso.position.y = 0.28 + (isMoving ? Math.abs(Math.sin(time * 7)) * 0.025 : 0);
      char.head.rotation.x = -Math.PI * 0.36 - pitch * 0.25;

      const crawlSwing = isMoving ? Math.sin(time * 7) * 0.28 : 0;
      char.leftLeg.rotation.x = crawlSwing;
      char.rightLeg.rotation.x = -crawlSwing;
      char.leftArm.rotation.x = -0.45 - crawlSwing * 0.6;
      char.leftArm.rotation.z = 0.35;
      char.rightArm.rotation.x = -0.55 + crawlSwing * 0.6 - recoilKick;
      char.rightArm.rotation.z = 0;
      char.weaponMount.rotation.x = -char.rightArm.rotation.x - Math.PI * 0.42;
      return;
    }

    char.head.rotation.x = -pitch * 0.45;
    char.leftArm.rotation.z = 0;
    char.rightArm.rotation.z = 0;

    // 2. AIRBORNE / JUMP POSE
    if (options.isJumping) {
      char.torso.position.y = 1.1;
      char.torso.rotation.x = 0.08;
      char.leftLeg.rotation.x = 0.42;
      char.rightLeg.rotation.x = -0.35;
      if (options.isShooting || options.isAiming) {
        char.rightArm.rotation.x = -1.42 - pitch * 0.6 - recoilKick;
        char.leftArm.rotation.x = -1.28 - pitch * 0.5;
        char.leftArm.rotation.z = 0.4;
      } else {
        char.leftArm.rotation.x = -0.65;
        char.rightArm.rotation.x = -0.82;
      }
      char.weaponMount.rotation.x = -char.rightArm.rotation.x - pitch * 0.4;
      return;
    }

    // 3. CROUCHING vs STANDING LEGS & TORSO
    if (options.isCrouching) {
      const freq = 9.0;
      const swing = isMoving ? Math.sin(time * freq) * 0.34 : 0;
      char.torso.position.y =
        0.74 + (isMoving ? Math.abs(Math.sin(time * freq)) * 0.03 : Math.sin(time * 2.2) * 0.01);
      char.torso.rotation.x = 0.16;
      char.leftLeg.rotation.x = (isMoving ? -0.45 : -0.55) + swing;
      char.rightLeg.rotation.x = (isMoving ? -0.45 : -0.28) - swing;
    } else if (isMoving) {
      const freq = isSprinting ? 18 : 11.5;
      const amp = isSprinting ? 0.68 : 0.42;
      const swing = Math.sin(time * freq) * amp;
      char.leftLeg.rotation.x = swing;
      char.rightLeg.rotation.x = -swing;
      char.torso.rotation.x = isSprinting ? 0.14 : 0.03;
      char.torso.position.y =
        1.05 + (isSprinting ? Math.abs(Math.sin(time * freq)) * 0.045 : Math.abs(Math.sin(time * freq)) * 0.018);
    } else {
      const breath = Math.sin(time * 2.2) * 0.015;
      char.torso.rotation.x = 0;
      char.torso.position.y = 1.05 + breath;
      char.leftLeg.rotation.x = 0;
      char.rightLeg.rotation.x = 0;
    }

    // 4. ARMS & WEAPON POSTURE (SPRINT vs AIM/FIRE vs READY)
    const armSwing = isMoving ? Math.sin(time * (isSprinting ? 18 : 11.5)) * (isSprinting ? 0.55 : 0.18) : 0;
    if (options.isShooting || options.isAiming) {
      const aimX = -1.46 - pitch * 0.65 - recoilKick;
      char.rightArm.rotation.x = aimX;
      char.leftArm.rotation.x = -1.32 - pitch * 0.55;
      char.leftArm.rotation.z = 0.42;
      char.weaponMount.rotation.x = -aimX - pitch * 0.5;
    } else if (isSprinting && isMoving) {
      char.leftArm.rotation.x = -armSwing;
      char.rightArm.rotation.x = -0.58 + armSwing * 0.4;
      char.weaponMount.rotation.x = -char.rightArm.rotation.x - 0.15;
    } else {
      char.rightArm.rotation.x = -0.78 + armSwing * 0.35;
      char.leftArm.rotation.x = -1.05 - armSwing * 0.25;
      char.leftArm.rotation.z = 0.38;
      char.weaponMount.rotation.x = -char.rightArm.rotation.x - 0.08;
    }
  }
}
