import * as THREE from 'three';
import { CamoPattern, CosmeticLoadout } from '../../shared/types.ts';
import {
  COSMETIC_CATALOG,
  CosmeticItemDef,
  sanitizeCosmeticLoadout,
  serializeCosmeticLoadout,
} from '../../shared/cosmetics.ts';
import { ProceduralTextures } from './ProceduralTextures.ts';
import {
  instantiateGltfSoldier,
  getJumpAnimationData,
  BoneAxisBinding,
  SoldierRigBindings,
  SoldierMeshGroups,
  SoldierCosmeticMounts,
} from './SoldierModelLoader.ts';
import {
  buildBackpackCosmeticGroup,
  buildBootCosmeticPair,
  buildGloveCosmeticPair,
  buildGogglesCosmeticGroup,
  buildHeadwearCosmeticGroup,
  buildLowerCosmeticGroups,
  buildMaskCosmeticGroup,
  buildUpperCosmeticGroup,
  disposeCosmeticObject,
} from './CosmeticMeshFactory.ts';
import {
  isDuffelBackpackItem,
  isDuffelBackpackModelReady,
  isFuturisticWingsBackpackItem,
  isFuturisticWingsBackpackModelReady,
  isMilitaryBackpackArchetype,
  isMilitaryBackpackModelReady,
  isPicnicBasketBackpackItem,
  isPicnicBasketModelReady,
  isSmallBackpackItem,
  isSmallBackpackModelReady,
} from './CosmeticModelLoader.ts';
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
  jumpAction?: THREE.AnimationAction | null;
  animState?: SoldierAnimState;
  crouchBlend?: number;
  jumpBlend?: number;
  wasJumping?: boolean;
  standingWeaponPos?: THREE.Vector3;
  standingWeaponQuat?: THREE.Quaternion;
  rig?: SoldierRigBindings;
  lastAnimTime?: number;
  lodAccumulator?: number;
  meshGroups?: SoldierMeshGroups;
  cosmeticMounts?: SoldierCosmeticMounts;
  cosmeticAttachments?: THREE.Object3D[];
  appliedCosmeticHash?: string;
}

const _qDelta = new THREE.Quaternion();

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
  public static createCharacter(
    camo: CamoPattern = 'woodland',
    cosmeticLoadout?: CosmeticLoadout | null
  ): OperatorCharacter {
    const root = new THREE.Group();
    root.name = 'operator_root';

    const gltfSoldier = instantiateGltfSoldier(root, camo);
    if (gltfSoldier) {
      const dummyTorso = new THREE.Mesh();
      const dummyGroup = new THREE.Group();
      const char: OperatorCharacter = {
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
        jumpAction: gltfSoldier.jumpAction,
        animState: 'idle',
        crouchBlend: 0,
        jumpBlend: 0,
        wasJumping: false,
        standingWeaponPos: gltfSoldier.standingWeaponPos,
        standingWeaponQuat: gltfSoldier.standingWeaponQuat,
        rig: gltfSoldier.rig,
        lastAnimTime: 0,
        lodAccumulator: 0,
        meshGroups: gltfSoldier.meshGroups,
        cosmeticMounts: gltfSoldier.cosmeticMounts,
        cosmeticAttachments: [],
      };
      CharacterRenderer.applyCosmetics(char, camo, cosmeticLoadout);
      return char;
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

    const fallbackChar: OperatorCharacter = {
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
      cosmeticAttachments: [],
    };
    CharacterRenderer.applyCosmetics(fallbackChar, camo, cosmeticLoadout);
    return fallbackChar;
  }

  private static setMeshesVisible(meshes: THREE.Mesh[], visible: boolean) {
    for (const m of meshes) {
      m.visible = visible;
    }
  }

  private static applyCosmeticStyleToMeshes(
    meshes: THREE.Mesh[],
    item: CosmeticItemDef | undefined,
    overrideColorHex?: string
  ) {
    for (const mesh of meshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (!std || !std.isMeshStandardMaterial) continue;

        if (!item && !overrideColorHex) {
          if (std.userData.__origMap !== undefined) {
            std.map = std.userData.__origMap;
          }
          if (std.userData.__baseCamoColor) {
            std.color.copy(std.userData.__baseCamoColor);
          }
          if (typeof std.userData.__baseCamoRoughness === 'number') {
            std.roughness = std.userData.__baseCamoRoughness;
          }
          if (typeof std.userData.__baseCamoMetalness === 'number') {
            std.metalness = std.userData.__baseCamoMetalness;
          }
          if (typeof std.userData.__baseCamoEnvMapIntensity === 'number') {
            std.envMapIntensity = std.userData.__baseCamoEnvMapIntensity;
          }
          std.needsUpdate = true;
          continue;
        }

        if (overrideColorHex) {
          std.map = null;
          std.color.set(overrideColorHex);
          std.roughness = 0.78;
          std.metalness = 0.04;
          std.envMapIntensity = 0.35;
          std.needsUpdate = true;
          continue;
        }

        if (!item) continue;

        const usePattern =
          item.pattern !== 'solid' ||
          item.materialFinish === 'knit' ||
          item.materialFinish === 'denim' ||
          item.materialFinish === 'sequin' ||
          item.materialFinish === 'ghillie';

        if (usePattern) {
          const tex = ProceduralTextures.getCosmeticPatternTexture(
            item.pattern,
            item.colors.primary,
            item.colors.secondary,
            item.colors.accent,
            item.materialFinish
          );
          tex.repeat.set(3, 3);
          std.map = tex;
          std.color.setHex(0xffffff);
        } else {
          // Preserve subtle fabric normal/bump while applying clean primary hue
          std.map = null;
          std.color.set(item.colors.primary);
        }

        switch (item.materialFinish) {
          case 'brushed_metal':
            std.roughness = 0.32;
            std.metalness = 0.78;
            std.envMapIntensity = 0.9;
            break;
          case 'gloss_plastic':
            std.roughness = 0.24;
            std.metalness = 0.14;
            std.envMapIntensity = 0.75;
            break;
          case 'sequin':
            std.roughness = 0.28;
            std.metalness = 0.65;
            std.envMapIntensity = 0.95;
            break;
          case 'leather':
            std.roughness = 0.58;
            std.metalness = 0.08;
            std.envMapIntensity = 0.48;
            break;
          default:
            std.roughness = 0.84;
            std.metalness = 0.05;
            std.envMapIntensity = 0.42;
            break;
        }
        std.needsUpdate = true;
      }
    }
  }

  public static applyCosmetics(
    char: OperatorCharacter,
    camo: CamoPattern,
    cosmeticLoadout?: CosmeticLoadout | null
  ) {
    const clean = sanitizeCosmeticLoadout(cosmeticLoadout ?? null, !cosmeticLoadout);
    const activePack = clean.backpack ? COSMETIC_CATALOG[clean.backpack] : undefined;
    const usesMilPack = activePack ? isMilitaryBackpackArchetype(activePack.archetype) : false;
    const usesSmallPack = activePack ? isSmallBackpackItem(activePack) : false;
    const usesDuffelPack = activePack ? isDuffelBackpackItem(activePack) : false;
    const usesFuturisticPack = activePack ? isFuturisticWingsBackpackItem(activePack) : false;
    const usesPicnicPack = activePack ? isPicnicBasketBackpackItem(activePack) : false;
    const packReadySuffix = usesMilPack
      ? `|bp:${isMilitaryBackpackModelReady() ? 1 : 0}`
      : usesSmallPack
        ? `|sbp:${isSmallBackpackModelReady() ? 1 : 0}`
        : usesDuffelPack
          ? `|dbp:${isDuffelBackpackModelReady() ? 1 : 0}`
          : usesFuturisticPack
            ? `|fbp:${isFuturisticWingsBackpackModelReady() ? 1 : 0}`
            : usesPicnicPack
              ? `|pbp:${isPicnicBasketModelReady() ? 1 : 0}`
              : '';
    const nextHash = `${camo}|${serializeCosmeticLoadout(clean)}${packReadySuffix}`;
    if (char.appliedCosmeticHash === nextHash) return;
    char.appliedCosmeticHash = nextHash;

    // Remove & dispose previous cosmetic 3D attachments
    if (char.cosmeticAttachments && char.cosmeticAttachments.length > 0) {
      for (const att of char.cosmeticAttachments) {
        if (att.parent) att.parent.remove(att);
        disposeCosmeticObject(att);
      }
      char.cosmeticAttachments.length = 0;
    } else {
      char.cosmeticAttachments = [];
    }

    const getItem = (cat: keyof CosmeticLoadout): CosmeticItemDef | undefined => {
      const id = clean[cat];
      return id ? COSMETIC_CATALOG[id] : undefined;
    };

    const upperItem = getItem('upper');
    const lowerItem = getItem('lower');
    const backpackItem = getItem('backpack');
    const glovesItem = getItem('gloves');
    const bootsItem = getItem('boots');
    const headwearItem = getItem('headwear');
    const gogglesItem = getItem('goggles');
    const maskItem = getItem('mask');

    const trackMount = (parent: THREE.Object3D, child: THREE.Object3D) => {
      parent.add(child);
      char.cosmeticAttachments!.push(child);
    };

    if (char.isGltf && char.meshGroups && char.cosmeticMounts) {
      const { meshGroups, cosmeticMounts } = char;

      // 1. UPPER SECTION (null = Base Camo default uniform + plate + pouches)
      CharacterRenderer.setMeshesVisible(meshGroups.kitel, true);
      if (upperItem) {
        CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.kitel, upperItem);
        const showPlate = !upperItem.hideDefaultPlate;
        const showFrontPouches = !upperItem.hideDefaultPouches && !upperItem.hideDefaultPlate;
        CharacterRenderer.setMeshesVisible(meshGroups.plate, showPlate);
        CharacterRenderer.setMeshesVisible(meshGroups.frontPouches, showFrontPouches);
        if (showPlate) {
          CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.plate, undefined, upperItem.colors.secondary);
        }
        if (showFrontPouches) {
          CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.frontPouches, undefined, upperItem.colors.primary);
        }
        const upperGroup = buildUpperCosmeticGroup(upperItem);
        trackMount(cosmeticMounts.spineUpper, upperGroup);
      } else {
        CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.kitel, undefined);
        CharacterRenderer.setMeshesVisible(meshGroups.plate, true);
        CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.plate, undefined);
        CharacterRenderer.setMeshesVisible(meshGroups.frontPouches, true);
        CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.frontPouches, undefined);
      }

      // 2. LOWER SECTION (null = Base Camo pants + leg pouch)
      CharacterRenderer.setMeshesVisible(meshGroups.pants, true);
      if (lowerItem) {
        CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.pants, lowerItem);
        CharacterRenderer.setMeshesVisible(meshGroups.legPouch, !lowerItem.hideDefaultPouches);
        const lowerExtra = buildLowerCosmeticGroups(lowerItem);
        if (lowerExtra.hips) trackMount(cosmeticMounts.hips, lowerExtra.hips);
        if (lowerExtra.leftCalf) trackMount(cosmeticMounts.leftCalf, lowerExtra.leftCalf);
        if (lowerExtra.rightCalf) trackMount(cosmeticMounts.rightCalf, lowerExtra.rightCalf);
      } else {
        CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.pants, undefined);
        CharacterRenderer.setMeshesVisible(meshGroups.legPouch, true);
        CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.legPouch, undefined);
      }

      // 3. BACKPACK
      if (backpackItem) {
        CharacterRenderer.setMeshesVisible(meshGroups.backPouches, false);
        const packGroup = buildBackpackCosmeticGroup(backpackItem);
        trackMount(cosmeticMounts.backpack, packGroup);
      } else {
        const showBackPouches = !upperItem || (!upperItem.hideDefaultPouches && !upperItem.hideDefaultPlate);
        CharacterRenderer.setMeshesVisible(meshGroups.backPouches, showBackPouches);
        if (showBackPouches) {
          CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.backPouches, undefined);
        }
      }

      // 4. GLOVES (null = Base Camo tactical gloves)
      CharacterRenderer.setMeshesVisible(meshGroups.gloves, true);
      if (glovesItem) {
        const gloveColor = glovesItem.archetype === 'fingerless_gloves' ? glovesItem.colors.accent : undefined;
        CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.gloves, glovesItem, gloveColor);
        const glovePair = buildGloveCosmeticPair(glovesItem);
        trackMount(cosmeticMounts.leftHand, glovePair.left);
        trackMount(cosmeticMounts.rightHand, glovePair.right);
      } else {
        CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.gloves, undefined);
      }

      // 5. BOOTS & FOOTWEAR (null = Base Camo combat boots)
      CharacterRenderer.setMeshesVisible(meshGroups.boots, true);
      if (bootsItem) {
        const isOpenToe = bootsItem.archetype === 'sandals' || bootsItem.archetype === 'flip_flops';
        CharacterRenderer.applyCosmeticStyleToMeshes(
          meshGroups.boots,
          isOpenToe ? undefined : bootsItem,
          isOpenToe ? '#c99774' : undefined
        );
        const bootPair = buildBootCosmeticPair(bootsItem);
        trackMount(cosmeticMounts.leftFoot, bootPair.left);
        trackMount(cosmeticMounts.rightFoot, bootPair.right);
      } else {
        CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.boots, undefined);
      }

      // 6. CAPS & HATS (null = Base Camo combat helmet)
      const tacticalHelmetArchetypes = new Set([
        'mich_helmet',
        'fast_helmet',
        'pasgt_helmet',
        'high_cut_helmet',
        'rail_helmet',
        'swat_helmet',
      ]);
      if (!headwearItem) {
        CharacterRenderer.setMeshesVisible(meshGroups.helmet, true);
        CharacterRenderer.setMeshesVisible(meshGroups.helmetStrap, true);
        CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.helmet, undefined);
      } else if (tacticalHelmetArchetypes.has(headwearItem.archetype)) {
        CharacterRenderer.setMeshesVisible(meshGroups.helmet, true);
        CharacterRenderer.setMeshesVisible(meshGroups.helmetStrap, true);
        CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.helmet, headwearItem);
        const helmetExtras = buildHeadwearCosmeticGroup(headwearItem);
        if (helmetExtras.children.length > 0) {
          trackMount(cosmeticMounts.head, helmetExtras);
        }
      } else {
        CharacterRenderer.setMeshesVisible(meshGroups.helmet, false);
        CharacterRenderer.setMeshesVisible(meshGroups.helmetStrap, false);
        const hatGroup = buildHeadwearCosmeticGroup(headwearItem);
        trackMount(cosmeticMounts.head, hatGroup);
      }

      // 7. GOGGLES & EYEWEAR (null = Base Camo tactical sunglasses)
      if (!gogglesItem || gogglesItem.id === 'goggles_black_tactical_sunglasses') {
        CharacterRenderer.setMeshesVisible(meshGroups.sunglasses, true);
      } else {
        CharacterRenderer.setMeshesVisible(meshGroups.sunglasses, false);
        const eyewearGroup = buildGogglesCosmeticGroup(gogglesItem);
        trackMount(cosmeticMounts.eyes, eyewearGroup);
      }

      // 8. MASKS (replaces the soldier's default monkey cap on meshGroups.headMasked)
      CharacterRenderer.setMeshesVisible(meshGroups.headMasked, true);
      if (maskItem) {
        const isHoodOrWrap =
          maskItem.archetype === 'skull_balaclava' ||
          maskItem.archetype === 'camo_balaclava' ||
          maskItem.archetype === 'tactical_balaclava' ||
          maskItem.archetype === 'shemagh_mask' ||
          maskItem.archetype === 'ninja_mask';
        if (isHoodOrWrap) {
          CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.headMasked, maskItem);
        } else {
          // Strip original olive monkey cap texture and apply clean dark/secondary liner under the 3D mask shell
          CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.headMasked, undefined, maskItem.colors.secondary);
        }
        const maskGroup = buildMaskCosmeticGroup(maskItem);
        trackMount(cosmeticMounts.eyes, maskGroup);
      } else {
        CharacterRenderer.applyCosmeticStyleToMeshes(meshGroups.headMasked, undefined);
      }
      return;
    }

    // PROCEDURAL FALLBACK CHARACTER COSMETICS (while GLB downloads or on low-mem fallback)
    if (upperItem) {
      const upperMesh = buildUpperCosmeticGroup(upperItem);
      upperMesh.position.set(0, 0.14, 0);
      trackMount(char.torso, upperMesh);
    }
    if (lowerItem) {
      const lowerExtra = buildLowerCosmeticGroups(lowerItem);
      if (lowerExtra.hips) {
        lowerExtra.hips.position.set(0, -0.34, 0);
        trackMount(char.torso, lowerExtra.hips);
      }
    }
    if (backpackItem) {
      const pack = buildBackpackCosmeticGroup(backpackItem);
      pack.position.set(0, 0.08, -0.2);
      trackMount(char.torso, pack);
    }
    if (headwearItem) {
      const hat = buildHeadwearCosmeticGroup(headwearItem);
      hat.position.set(0, 0.2, 0);
      trackMount(char.head, hat);
    }
    if (gogglesItem) {
      const gog = buildGogglesCosmeticGroup(gogglesItem);
      gog.position.set(0, 0.1, 0.14);
      trackMount(char.head, gog);
    }
    if (maskItem) {
      const maskMesh = buildMaskCosmeticGroup(maskItem);
      maskMesh.position.set(0, 0.1, 0.14);
      trackMount(char.head, maskMesh);
    }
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

      // Lazily attach the retargeted Jump_Up clip once background download finishes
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

      // Partition normalized mixer weights cleanly across (jump, idle) so sum === 1.0
      const jumpWeight = hasJumpClip ? jumpBlend : 0;
      const idleWeight = Math.max(0, 1 - jumpWeight);

      if (char.idleAction) {
        char.idleAction.setEffectiveWeight(idleWeight);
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

      // Reset bodyPivot and weapon mount to calibrated resting base before stance offsets
      bodyPivot.position.copy(basePivotPos);
      bodyPivot.rotation.set(0, 0, 0);
      if (char.standingWeaponPos && char.standingWeaponQuat) {
        char.weaponMount.quaternion.copy(char.standingWeaponQuat);
        char.weaponMount.position.copy(char.standingWeaponPos);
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

      const crouchPoseWeight = crouchBlend * (1 - jumpWeight);
      const standingFactor = Math.max(0, 1 - crouchPoseWeight - jumpWeight);

      // 3. CROUCHING vs WALKING / SPRINTING vs IDLE (procedural crouch on existing soldier rig)
      if (crouchPoseWeight > 0.01) {
        const freq = 9.0;
        const swing = isMoving ? Math.sin(time * freq) * 0.34 * crouchPoseWeight : 0;
        const stepBob = isMoving ? Math.abs(Math.sin(time * freq)) * 0.024 * crouchPoseWeight : 0;
        bodyPivot.position.y = basePivotPos.y - 0.38 * crouchPoseWeight + stepBob;
        applyBoneAdditive(rig.spine, (0.14 - pitch * 0.15) * crouchPoseWeight);
        applyBoneAdditive(rig.spineUpper, (0.08 - pitch * 0.18 - recoilKick * 0.15) * crouchPoseWeight);
        applyBoneAdditive(rig.leftThigh, (-0.72 + swing) * crouchPoseWeight);
        applyBoneAdditive(rig.leftCalf, (1.08 - swing * 0.42) * crouchPoseWeight);
        applyBoneAdditive(rig.rightThigh, (-0.54 - swing) * crouchPoseWeight);
        applyBoneAdditive(rig.rightCalf, (0.90 + swing * 0.42) * crouchPoseWeight);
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

      // 4. ARMS & WEAPON POSTURE (applies cleanly across standing and crouched stances)
      const upperArmFactor = Math.max(0, 1 - jumpWeight);
      if (upperArmFactor > 0.02) {
        const armSwing = isMoving
          ? Math.sin(time * (isSprinting ? 16.5 : 10.5)) * (isSprinting ? 0.48 : 0.18)
          : 0;
        if (options.isShooting || options.isAiming) {
          applyBoneAdditive(
            rig.rightUpperArm,
            (-0.88 - pitch * 0.6 - recoilKick) * upperArmFactor,
            0.14 * upperArmFactor
          );
          applyBoneAdditive(rig.rightForearm, -0.32 * upperArmFactor);
          applyBoneAdditive(
            rig.leftUpperArm,
            (-0.78 - pitch * 0.5) * upperArmFactor,
            -0.32 * upperArmFactor
          );
          applyBoneAdditive(rig.leftForearm, -0.45 * upperArmFactor);
        } else if (crouchPoseWeight > 0.01) {
          applyBoneAdditive(
            rig.rightUpperArm,
            (-0.46 - pitch * 0.35 + armSwing * 0.25) * crouchPoseWeight,
            0.1 * crouchPoseWeight
          );
          applyBoneAdditive(rig.rightForearm, -0.24 * crouchPoseWeight);
          applyBoneAdditive(
            rig.leftUpperArm,
            (-0.42 - pitch * 0.3 - armSwing * 0.3) * crouchPoseWeight,
            -0.2 * crouchPoseWeight
          );
          applyBoneAdditive(rig.leftForearm, -0.3 * crouchPoseWeight);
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
