import * as THREE from 'three';
import type { CosmeticItemDef } from '../../shared/cosmetics.ts';
import { ProceduralTextures } from './ProceduralTextures.ts';
import {
  createDuffelBackpackInstance,
  createFuturisticWingsBackpackInstance,
  createMilitaryBackpackInstance,
  createPicnicBasketInstance,
  createSmallBackpackInstance,
  isDuffelBackpackItem,
  isFuturisticWingsBackpackItem,
  isMilitaryBackpackArchetype,
  isPicnicBasketBackpackItem,
  isSmallBackpackItem,
} from './CosmeticModelLoader.ts';

function getMaterialParams(item: CosmeticItemDef): {
  roughness: number;
  metalness: number;
  envMapIntensity: number;
} {
  switch (item.materialFinish) {
    case 'brushed_metal':
      return { roughness: 0.24, metalness: 0.86, envMapIntensity: 1.1 };
    case 'gloss_plastic':
      return { roughness: 0.18, metalness: 0.12, envMapIntensity: 0.9 };
    case 'sequin':
      return { roughness: 0.22, metalness: 0.72, envMapIntensity: 1.15 };
    case 'leather':
      return { roughness: 0.56, metalness: 0.08, envMapIntensity: 0.55 };
    case 'neoprene':
      return { roughness: 0.48, metalness: 0.06, envMapIntensity: 0.5 };
    case 'hi_vis':
      return { roughness: 0.42, metalness: 0.05, envMapIntensity: 0.65 };
    case 'knit':
      return { roughness: 0.94, metalness: 0.02, envMapIntensity: 0.3 };
    case 'denim':
      return { roughness: 0.88, metalness: 0.03, envMapIntensity: 0.35 };
    case 'ghillie':
      return { roughness: 0.96, metalness: 0.0, envMapIntensity: 0.25 };
    case 'camo_cloth':
    case 'matte_cloth':
    default:
      return { roughness: 0.84, metalness: 0.05, envMapIntensity: 0.42 };
  }
}

export function createCosmeticPaletteMaterials(item: CosmeticItemDef) {
  const pbr = getMaterialParams(item);
  const needsPattern = item.pattern !== 'solid' || item.materialFinish === 'knit' || item.materialFinish === 'denim' || item.materialFinish === 'sequin' || item.materialFinish === 'ghillie';
  const patternTex = needsPattern
    ? ProceduralTextures.getCosmeticPatternTexture(
        item.pattern,
        item.colors.primary,
        item.colors.secondary,
        item.colors.accent,
        item.materialFinish
      )
    : null;

  const primaryMat = new THREE.MeshStandardMaterial({
    color: patternTex ? 0xffffff : new THREE.Color(item.colors.primary),
    map: patternTex,
    roughness: pbr.roughness,
    metalness: pbr.metalness,
    envMapIntensity: pbr.envMapIntensity,
  });
  primaryMat.userData.__cosmeticSharedTexture = true;

  const secondaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(item.colors.secondary),
    roughness: Math.min(0.95, pbr.roughness + 0.08),
    metalness: Math.max(0.02, pbr.metalness * 0.75),
    envMapIntensity: pbr.envMapIntensity * 0.9,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(item.colors.accent),
    roughness: item.colors.emissive ? 0.25 : Math.max(0.2, pbr.roughness - 0.15),
    metalness: item.colors.emissive ? 0.4 : Math.min(0.9, pbr.metalness + 0.2),
    emissive: item.colors.emissive ? new THREE.Color(item.colors.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: item.colors.emissive ? 1.45 : 0,
    envMapIntensity: 0.95,
  });

  const metalTrimMat = new THREE.MeshStandardMaterial({
    color: 0x8b95a5,
    roughness: 0.26,
    metalness: 0.88,
    envMapIntensity: 1.0,
  });

  const darkRubberMat = new THREE.MeshStandardMaterial({
    color: 0x16191e,
    roughness: 0.72,
    metalness: 0.08,
    envMapIntensity: 0.35,
  });

  const lensMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(item.colors.lens || '#1e293b'),
    roughness: 0.08,
    metalness: 0.78,
    transparent: true,
    opacity: item.archetype === 'glasses_3d' || item.archetype === 'face_shield' || item.archetype === 'scuba_mask' || item.archetype === 'snorkel_mask' ? 0.58 : 0.84,
    emissive: item.colors.emissive ? new THREE.Color(item.colors.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: item.colors.emissive ? 0.95 : 0,
    envMapIntensity: 1.2,
    depthWrite: false,
  });

  return {
    primaryMat,
    secondaryMat,
    accentMat,
    metalTrimMat,
    darkRubberMat,
    lensMat,
  };
}

function tagShadow(group: THREE.Object3D, castShadow = true) {
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = castShadow;
      m.receiveShadow = true;
    }
  });
}

export function disposeCosmeticObject(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !m.geometry.userData?.__sharedGltfResource) {
      m.geometry.dispose();
    }
    if (m.material) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (!mat || mat.userData?.__sharedGltfResource || mat.userData?.__clonedGltfMaterial) continue;
        // Note: Do not dispose ProceduralTextures cached maps, only material wrapper itself
        mat.dispose();
      }
    }
  });
}

/**
 * Builds 3D upper-body collar/armor/cape/apron/hood/vest accents mounted at spineUpper (chest/shoulders)
 */
export function buildUpperCosmeticGroup(item: CosmeticItemDef): THREE.Group {
  const g = new THREE.Group();
  g.name = `cosmetic_upper_${item.id}`;
  const { primaryMat, secondaryMat, accentMat, metalTrimMat, darkRubberMat } = createCosmeticPaletteMaterials(item);
  const arch = item.archetype;

  if (arch === 'hoodie') {
    const hoodFold = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.042, 8, 16, Math.PI * 1.35), primaryMat);
    hoodFold.rotation.set(Math.PI * 0.45, 0, Math.PI * 0.82);
    hoodFold.position.set(0, 0.145, -0.055);
    g.add(hoodFold);

    const hoodBack = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), secondaryMat);
    hoodBack.scale.set(1.15, 0.65, 0.78);
    hoodBack.position.set(0, 0.11, -0.14);
    g.add(hoodBack);

    for (const s of [-1, 1]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 6), accentMat);
      cord.position.set(s * 0.045, 0.06, 0.13);
      g.add(cord);
    }
  } else if (arch === 'puffer_jacket') {
    for (let i = 0; i < 3; i++) {
      const puffBand = new THREE.Mesh(new THREE.CylinderGeometry(0.185 - i * 0.008, 0.182 - i * 0.008, 0.075, 14), primaryMat);
      puffBand.scale.set(1.05, 1, 0.78);
      puffBand.position.set(0, 0.07 - i * 0.085, 0);
      g.add(puffBand);
    }
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.075, 14, 1, true), secondaryMat);
    collar.position.set(0, 0.165, -0.01);
    g.add(collar);
  } else if (arch === 'bomber_jacket' || arch === 'flight_jacket') {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.032, 8, 16, Math.PI * 1.45), accentMat);
    collar.rotation.set(Math.PI * 0.48, 0, Math.PI * 0.78);
    collar.position.set(0, 0.155, -0.01);
    g.add(collar);
    const zipLine = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.28, 0.015), metalTrimMat);
    zipLine.position.set(0, 0.01, 0.135);
    g.add(zipLine);
    const shoulderPatch = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.014), accentMat);
    shoulderPatch.position.set(0.175, 0.09, 0.02);
    shoulderPatch.rotation.y = Math.PI / 2;
    g.add(shoulderPatch);
  } else if (arch === 'biker_jacket' || arch === 'denim_jacket' || arch === 'letterman_jacket') {
    const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.085, 0.025), secondaryMat);
    collarL.position.set(-0.06, 0.13, 0.115);
    collarL.rotation.set(-0.2, 0.25, 0.32);
    g.add(collarL);
    const collarR = collarL.clone();
    collarR.position.x = 0.06;
    collarR.rotation.set(-0.2, -0.25, -0.32);
    g.add(collarR);

    if (arch === 'biker_jacket') {
      const diagZip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.26, 0.014), metalTrimMat);
      diagZip.position.set(0.035, 0.02, 0.135);
      diagZip.rotation.z = -0.22;
      g.add(diagZip);
    } else if (arch === 'letterman_jacket') {
      const chestLetter = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.012), accentMat);
      chestLetter.position.set(0.075, 0.065, 0.135);
      g.add(chestLetter);
    }
  } else if (arch === 'tuxedo_jacket' || arch === 'suit_jacket') {
    const shirtBib = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.2, 0.02), secondaryMat);
    shirtBib.position.set(0, 0.045, 0.125);
    g.add(shirtBib);
    for (const s of [-1, 1]) {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.19, 0.024), primaryMat);
      lapel.position.set(s * 0.065, 0.05, 0.132);
      lapel.rotation.z = s * -0.18;
      g.add(lapel);
    }
    if (arch === 'tuxedo_jacket') {
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.024, 0.016), accentMat);
        wing.position.set(s * 0.02, 0.13, 0.14);
        wing.rotation.z = s * 0.2;
        g.add(wing);
      }
    } else {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.16, 0.016), accentMat);
      tie.position.set(0, 0.055, 0.139);
      g.add(tie);
    }
  } else if (arch === 'poncho') {
    const cape = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.34, 14, 1, true), primaryMat);
    cape.scale.set(1.05, 1, 0.85);
    cape.position.set(0, 0.04, -0.01);
    g.add(cape);
    const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.015, 6, 18), accentMat);
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.scale.set(1.05, 0.85, 1);
    hemTrim.position.set(0, -0.12, -0.01);
    g.add(hemTrim);
  } else if (arch === 'lab_coat' || arch === 'utility_coat' || arch === 'raincoat' || arch === 'firefighter_jacket') {
    const tailSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.215, 0.32, 14, 1, true, Math.PI * 0.18, Math.PI * 1.64), primaryMat);
    tailSkirt.scale.set(1.05, 1, 0.78);
    tailSkirt.position.set(0, -0.18, -0.01);
    g.add(tailSkirt);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.108, 0.055, 12, 1, true), secondaryMat);
    collar.position.set(0, 0.155, -0.005);
    g.add(collar);
    if (arch === 'firefighter_jacket') {
      const reflectBand = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.042, 0.25), secondaryMat);
      reflectBand.position.set(0, -0.04, 0);
      g.add(reflectBand);
    } else if (arch === 'lab_coat') {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, 0.015), secondaryMat);
      pocket.position.set(0.08, 0.04, 0.13);
      g.add(pocket);
      const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.05, 6), accentMat);
      pen.position.set(0.075, 0.075, 0.135);
      g.add(pen);
    }
  } else if (arch === 'safety_vest') {
    const vestBody = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.34, 14), primaryMat);
    vestBody.scale.set(1.06, 1, 0.78);
    vestBody.position.set(0, -0.01, 0);
    g.add(vestBody);
    for (const yOff of [-0.08, 0.05]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.036, 0.27), accentMat);
      band.position.set(0, yOff, 0);
      g.add(band);
    }
  } else if (arch === 'apron') {
    const bib = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.38, 0.025), primaryMat);
    bib.position.set(0, -0.04, 0.135);
    g.add(bib);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.018), secondaryMat);
    pocket.position.set(0, -0.14, 0.15);
    g.add(pocket);
    const neckLoop = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.009, 6, 14, Math.PI), accentMat);
    neckLoop.position.set(0, 0.15, 0.05);
    neckLoop.rotation.x = 0.7;
    g.add(neckLoop);
  } else if (arch === 'chef_jacket') {
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.022), primaryMat);
    placket.position.set(0, 0.01, 0.13);
    g.add(placket);
    for (let r = 0; r < 3; r++) {
      for (const s of [-0.038, 0.038]) {
        const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 8), accentMat);
        btn.rotation.x = Math.PI / 2;
        btn.position.set(s, 0.08 - r * 0.065, 0.144);
        g.add(btn);
      }
    }
  } else if (arch === 'sailor_shirt') {
    const bibFlap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.024), secondaryMat);
    bibFlap.position.set(0, 0.1, -0.135);
    bibFlap.rotation.x = 0.18;
    g.add(bibFlap);
    const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11, 0.02), accentMat);
    scarf.position.set(0, 0.09, 0.13);
    g.add(scarf);
  } else if (arch === 'ghillie_wrap') {
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.11, 5), i % 2 === 0 ? primaryMat : secondaryMat);
      tuft.position.set(Math.cos(ang) * 0.19, 0.1 + ((i % 3) - 1) * 0.04, Math.sin(ang) * 0.14);
      tuft.rotation.set(Math.sin(ang) * 0.9, 0, -Math.cos(ang) * 0.9);
      g.add(tuft);
    }
  } else if (arch === 'police_shirt') {
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.01, 6), accentMat);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(-0.075, 0.075, 0.138);
    g.add(badge);
    for (const s of [-1, 1]) {
      const epaulette = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.045), secondaryMat);
      epaulette.position.set(s * 0.125, 0.16, 0);
      g.add(epaulette);
    }
  } else if (arch === 'wetsuit_top') {
    const neckSeal = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.016, 8, 16), secondaryMat);
    neckSeal.rotation.x = Math.PI / 2;
    neckSeal.position.set(0, 0.165, 0.01);
    g.add(neckSeal);
    const chestValve = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.022, 10), accentMat);
    chestValve.rotation.x = Math.PI / 2;
    chestValve.position.set(0.075, 0.04, 0.138);
    g.add(chestValve);
  } else if (arch === 'heavy_armor' || arch === 'breacher_jacket' || arch === 'chest_rig') {
    for (const s of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.13), secondaryMat);
      pauldron.position.set(s * 0.21, 0.11, 0);
      pauldron.rotation.z = s * -0.25;
      g.add(pauldron);
    }
    const gorget = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.055, 12, 1, true, -Math.PI * 0.7, Math.PI * 1.4), accentMat);
    gorget.position.set(0, 0.155, 0);
    g.add(gorget);
    if (arch === 'chest_rig') {
      for (let p = -1; p <= 1; p++) {
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.09, 0.036), primaryMat);
        mag.position.set(p * 0.06, -0.02, 0.155);
        g.add(mag);
      }
    }
  } else if (arch === 'festival_vest') {
    for (let s of [-1, 1]) {
      const vestPanel = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.28, 0.02), primaryMat);
      vestPanel.position.set(s * 0.07, 0, 0.135);
      g.add(vestPanel);
    }
    for (let i = -3; i <= 3; i++) {
      const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.003, 0.09, 5), accentMat);
      tassel.position.set(i * 0.042, -0.17, 0.135);
      g.add(tassel);
    }
  } else if (arch === 'lifeguard_shirt' || arch === 'sports_jersey' || arch === 'graphic_tee') {
    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.012), accentMat);
    emblem.position.set(0, 0.05, 0.132);
    g.add(emblem);
  } else if (arch === 'racing_top' || arch === 'tracksuit_top') {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.1, 0.045, 12, 1, true), secondaryMat);
    collar.position.set(0, 0.16, 0);
    g.add(collar);
    const chestBand = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.24), accentMat);
    chestBand.position.set(0, 0.04, 0);
    g.add(chestBand);
  } else if (arch === 'hawaiian_shirt') {
    for (const s of [-1, 1]) {
      const openCollar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.018), primaryMat);
      openCollar.position.set(s * 0.055, 0.135, 0.125);
      openCollar.rotation.set(-0.25, s * -0.25, s * -0.35);
      g.add(openCollar);
    }
  } else {
    // Subtle collar/pocket trim for combat_shirt / field_jacket / sleeveless / plate_carrier
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.036, 0.01), accentMat);
    patch.position.set(0, 0.08, 0.14);
    g.add(patch);
  }

  void darkRubberMat;
  tagShadow(g, true);
  return g;
}

/**
 * Builds 3D hip/leg attachments (kilts, cargo belts, armor shins, ghillie leg wraps)
 */
export function buildLowerCosmeticGroups(item: CosmeticItemDef): {
  hips?: THREE.Group;
  leftCalf?: THREE.Group;
  rightCalf?: THREE.Group;
} {
  const { primaryMat, secondaryMat, accentMat, metalTrimMat, darkRubberMat } = createCosmeticPaletteMaterials(item);
  const arch = item.archetype;
  const out: { hips?: THREE.Group; leftCalf?: THREE.Group; rightCalf?: THREE.Group } = {};

  if (arch === 'utility_kilt') {
    const hips = new THREE.Group();
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.25, 0.36, 16, 1, true), primaryMat);
    skirt.scale.set(1.08, 1, 0.85);
    skirt.position.set(0, -0.14, 0);
    hips.add(skirt);

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.192, 0.055, 16), darkRubberMat);
    belt.scale.set(1.08, 1, 0.85);
    belt.position.set(0, 0.02, 0);
    hips.add(belt);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 0.024), metalTrimMat);
    buckle.position.set(0, 0.02, 0.165);
    hips.add(buckle);

    const sporran = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.04), accentMat);
    sporran.position.set(0, -0.11, 0.18);
    hips.add(sporran);

    tagShadow(hips, true);
    out.hips = hips;
  } else if (arch === 'work_pants' || arch === 'cargo_pants' || arch === 'harem_pants' || arch === 'clown_trousers') {
    const hips = new THREE.Group();
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.042, 14), secondaryMat);
    belt.scale.set(1.06, 1, 0.82);
    belt.position.set(0, 0.015, 0);
    hips.add(belt);
    const sideLoop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.055), accentMat);
    sideLoop.position.set(0.18, -0.04, 0);
    hips.add(sideLoop);
    tagShadow(hips, true);
    out.hips = hips;
  }

  if (arch === 'kneepad_pants' || arch === 'reinforced_pants' || arch === 'racing_bottoms') {
    for (const side of ['left', 'right'] as const) {
      const calf = new THREE.Group();
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.085, 0.045), secondaryMat);
      pad.position.set(0, 0.14, 0.072);
      calf.add(pad);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), accentMat);
      cap.scale.set(1.2, 1, 0.55);
      cap.position.set(0, 0.14, 0.09);
      calf.add(cap);
      tagShadow(calf, true);
      if (side === 'left') out.leftCalf = calf;
      else out.rightCalf = calf;
    }
  } else if (arch === 'ghillie_pants' || arch === 'ghillie_leg_wraps') {
    for (const side of ['left', 'right'] as const) {
      const calf = new THREE.Group();
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.095, 5), i % 2 === 0 ? primaryMat : secondaryMat);
        tuft.position.set(Math.cos(ang) * 0.082, 0.02 + (i % 3) * 0.06, Math.sin(ang) * 0.082);
        tuft.rotation.set(Math.sin(ang) * 0.8, 0, -Math.cos(ang) * 0.8);
        calf.add(tuft);
      }
      tagShadow(calf, true);
      if (side === 'left') out.leftCalf = calf;
      else out.rightCalf = calf;
    }
  }

  return out;
}

/**
 * Builds 3D backpack mounted flush at cosmeticMounts.backpack (back of torso, extending along -Z)
 */
export function buildBackpackCosmeticGroup(item: CosmeticItemDef): THREE.Group {
  const g = new THREE.Group();
  g.name = `cosmetic_backpack_${item.id}`;
  const { primaryMat, secondaryMat, accentMat, metalTrimMat, darkRubberMat, lensMat } = createCosmeticPaletteMaterials(item);
  const arch = item.archetype;

  // Use the real 3D Italian Army tactical backpack GLB for military & tactical packs when loaded
  if (isMilitaryBackpackArchetype(arch)) {
    const glbPack = createMilitaryBackpackInstance(item);
    if (glbPack) {
      g.add(glbPack);

      if (arch === 'radio_pack') {
        const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.008, 0.36, 6), metalTrimMat);
        antenna.position.set(-0.095, 0.35, -0.095);
        g.add(antenna);
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), accentMat);
        led.position.set(0.08, 0.19, -0.17);
        g.add(led);
      } else if (arch === 'medic_pack') {
        const patchBg = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.105, 0.014), secondaryMat);
        patchBg.position.set(0, 0.04, -0.236);
        g.add(patchBg);
        const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.024, 0.016), accentMat);
        crossH.position.set(0, 0.04, -0.239);
        g.add(crossH);
        const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.074, 0.016), accentMat);
        crossV.position.set(0, 0.04, -0.239);
        g.add(crossV);
      } else if (arch === 'bedroll_pack') {
        const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.3, 12), accentMat);
        bedroll.rotation.z = Math.PI / 2;
        bedroll.position.set(0, -0.26, -0.125);
        g.add(bedroll);
      } else if (arch === 'fishing_pack') {
        const rodTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.46, 8), accentMat);
        rodTube.position.set(0.155, 0.16, -0.12);
        rodTube.rotation.z = -0.14;
        g.add(rodTube);
      }

      tagShadow(g, true);
      return g;
    }
  }

  // Use the real 3D compact backpack GLB for small/thin packs, Beach Cooler, Chef's Pack, and Toolbox
  if (isSmallBackpackItem(item)) {
    const smallGlbPack = createSmallBackpackInstance(item);
    if (smallGlbPack) {
      g.add(smallGlbPack);

      if (arch === 'roller_pack') {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.016), metalTrimMat);
        handle.position.set(0, 0.24, -0.05);
        g.add(handle);
      }

      tagShadow(g, true);
      return g;
    }
  }

  // Use the real 3D sports duffel bag GLB for duffel_bag items
  if (isDuffelBackpackItem(item)) {
    const duffelGlb = createDuffelBackpackInstance(item);
    if (duffelGlb) {
      g.add(duffelGlb);
      tagShadow(g, true);
      return g;
    }
  }

  // Use the real 3D futuristic flying backpack with digital wings GLB for LED & futuristic packs
  if (isFuturisticWingsBackpackItem(item)) {
    const futuristicGlb = createFuturisticWingsBackpackInstance(item);
    if (futuristicGlb) {
      g.add(futuristicGlb);
      tagShadow(g, true);
      return g;
    }
  }

  // Use the real 3D woven picnic basket GLB for Picnic Basket Backpack
  if (isPicnicBasketBackpackItem(item)) {
    const picnicGlb = createPicnicBasketInstance(item);
    if (picnicGlb) {
      g.add(picnicGlb);
      tagShadow(g, true);
      return g;
    }
  }

  // Common padded shoulder straps reaching subtly forward (+Z) around upper chest
  for (const s of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.22, 0.06), darkRubberMat);
    strap.position.set(s * 0.115, 0.05, 0.04);
    g.add(strap);
  }

  if (arch === 'scuba_tank' || arch === 'twin_scuba_tank') {
    const xs = arch === 'twin_scuba_tank' ? [-0.072, 0.072] : [0];
    const r = arch === 'twin_scuba_tank' ? 0.062 : 0.078;
    for (const x of xs) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.38, 14), primaryMat);
      tank.position.set(x, 0.0, -0.095);
      g.add(tank);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), primaryMat);
      dome.position.set(x, 0.19, -0.095);
      g.add(dome);
      const boot = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.04, r * 1.04, 0.05, 12), secondaryMat);
      boot.position.set(x, -0.18, -0.095);
      g.add(boot);
      const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.06, 8), metalTrimMat);
      valve.position.set(x, 0.27, -0.095);
      g.add(valve);
    }
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.03), secondaryMat);
    cradle.position.set(0, 0.01, -0.025);
    g.add(cradle);
  } else if (arch === 'jetpack' || arch === 'rocket_pack') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.07), secondaryMat);
    frame.position.set(0, 0.02, -0.055);
    g.add(frame);
    for (const s of [-1, 1]) {
      const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.05, 0.26, 12), primaryMat);
      thruster.position.set(s * 0.1, 0.02, -0.11);
      g.add(thruster);
      const noseCone = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.09, 12), accentMat);
      noseCone.position.set(s * 0.1, 0.19, -0.11);
      g.add(noseCone);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.062, 0.075, 10), metalTrimMat);
      nozzle.position.set(s * 0.1, -0.14, -0.11);
      g.add(nozzle);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.065, 8), accentMat);
      flame.rotation.x = Math.PI;
      flame.position.set(s * 0.1, -0.19, -0.11);
      g.add(flame);
    }
    if (arch === 'jetpack') {
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.016), accentMat);
        wing.position.set(s * 0.19, 0.07, -0.1);
        wing.rotation.z = s * 0.28;
        g.add(wing);
      }
    }
  } else if (arch === 'pizza_box' || arch === 'delivery_pack') {
    const h = arch === 'pizza_box' ? 0.34 : 0.4;
    const w = arch === 'pizza_box' ? 0.36 : 0.34;
    const d = arch === 'pizza_box' ? 0.24 : 0.24;
    const bag = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), primaryMat);
    bag.position.set(0, 0.04, -0.135);
    g.add(bag);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.045, d + 0.02), secondaryMat);
    lid.position.set(0, 0.04 + h / 2, -0.135);
    g.add(lid);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.014), accentMat);
    badge.position.set(0, 0.04, -0.135 - d / 2 - 0.008);
    g.add(badge);
  } else if (arch === 'treasure_chest') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.2), primaryMat);
    base.position.set(0, -0.02, -0.12);
    g.add(base);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.32, 12, 1, false, 0, Math.PI), primaryMat);
    lid.rotation.z = Math.PI / 2;
    lid.position.set(0, 0.08, -0.12);
    g.add(lid);
    for (const sx of [-0.12, 0.12]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.24, 0.21), secondaryMat);
      band.position.set(sx, 0.01, -0.12);
      g.add(band);
    }
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.02), accentMat);
    lock.position.set(0, 0.05, -0.228);
    g.add(lock);
  } else if (arch === 'guitar_bag') {
    const lowerBout = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.09, 14), primaryMat);
    lowerBout.rotation.x = Math.PI / 2;
    lowerBout.position.set(0, -0.06, -0.075);
    g.add(lowerBout);
    const upperBout = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.09, 14), primaryMat);
    upperBout.rotation.x = Math.PI / 2;
    upperBout.position.set(0, 0.1, -0.075);
    g.add(upperBout);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.36, 0.055), secondaryMat);
    neck.position.set(0.04, 0.31, -0.075);
    neck.rotation.z = -0.16;
    g.add(neck);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.025), accentMat);
    pocket.position.set(0, -0.06, -0.125);
    g.add(pocket);
  } else if (arch === 'skateboard_pack') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.1), primaryMat);
    pack.position.set(0, 0.02, -0.07);
    g.add(pack);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.62, 0.018), secondaryMat);
    deck.position.set(0, 0.04, -0.135);
    deck.rotation.z = 0.14;
    g.add(deck);
    for (const wy of [-0.18, 0.18]) {
      const truck = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.022, 0.03), metalTrimMat);
      truck.position.set(-Math.sin(0.14) * wy, 0.04 + wy, -0.16);
      truck.rotation.z = 0.14;
      g.add(truck);
      for (const wx of [-0.075, 0.075]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.026, 10), accentMat);
        wheel.rotation.z = Math.PI / 2 + 0.14;
        wheel.position.set(wx - Math.sin(0.14) * wy, 0.04 + wy, -0.172);
        g.add(wheel);
      }
    }
  } else if (arch === 'plush_pack') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), primaryMat);
    body.scale.set(1, 1.15, 0.85);
    body.position.set(0, -0.02, -0.1);
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), primaryMat);
    head.position.set(0, 0.16, -0.1);
    g.add(head);
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), secondaryMat);
    snout.position.set(0, 0.15, -0.2);
    g.add(snout);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), secondaryMat);
      ear.position.set(s * 0.085, 0.24, -0.09);
      g.add(ear);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), primaryMat);
      paw.position.set(s * 0.11, 0.02, -0.03);
      g.add(paw);
    }
  } else if (arch === 'pet_carrier') {
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.18), primaryMat);
    shell.position.set(0, 0.03, -0.11);
    g.add(shell);
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), lensMat);
    bubble.position.set(0, 0.07, -0.2);
    g.add(bubble);
    const petHead = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), accentMat);
    petHead.position.set(0, 0.06, -0.165);
    g.add(petHead);
  } else if (arch === 'radio_pack') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.32, 0.14), primaryMat);
    box.position.set(0, 0.01, -0.09);
    g.add(box);
    const radioTop = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.08, 0.12), secondaryMat);
    radioTop.position.set(0, 0.2, -0.09);
    g.add(radioTop);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.008, 0.42, 6), metalTrimMat);
    antenna.position.set(-0.085, 0.43, -0.09);
    g.add(antenna);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), accentMat);
    led.position.set(0.07, 0.21, -0.155);
    g.add(led);
  } else if (arch === 'medic_pack') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.34, 0.15), primaryMat);
    body.position.set(0, 0.01, -0.095);
    g.add(body);
    const patchBg = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.014), secondaryMat);
    patchBg.position.set(0, 0.04, -0.172);
    g.add(patchBg);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.028, 0.016), accentMat);
    crossH.position.set(0, 0.04, -0.175);
    g.add(crossH);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.09, 0.016), accentMat);
    crossV.position.set(0, 0.04, -0.175);
    g.add(crossV);
  } else if (arch === 'led_pack' || arch === 'hardshell_tech') {
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.36, 0.14), primaryMat);
    shell.position.set(0, 0.02, -0.09);
    g.add(shell);
    const visorRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 16), accentMat);
    visorRing.position.set(0, 0.04, -0.165);
    g.add(visorRing);
    const trimBar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.014), accentMat);
    trimBar.position.set(0, -0.09, -0.165);
    g.add(trimBar);
  } else if (arch === 'toolbox_pack' || arch === 'cooler_pack' || arch === 'picnic_basket') {
    const w = 0.28;
    const h = 0.28;
    const d = 0.18;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), primaryMat);
    body.position.set(0, 0.0, -0.11);
    g.add(body);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w + 0.015, 0.05, d + 0.015), secondaryMat);
    lid.position.set(0, h / 2, -0.11);
    g.add(lid);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.03), accentMat);
    handle.position.set(0, h / 2 + 0.04, -0.11);
    g.add(handle);
  } else if (arch === 'large_rucksack' || arch === 'bedroll_pack' || arch === 'frame_pack' || arch === 'fishing_pack') {
    const main = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.17), primaryMat);
    main.position.set(0, 0.02, -0.105);
    g.add(main);
    const topFlap = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.09, 0.175), secondaryMat);
    topFlap.position.set(0, 0.21, -0.105);
    g.add(topFlap);
    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 12), accentMat);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, -0.21, -0.11);
    g.add(bedroll);
    if (arch === 'fishing_pack') {
      const rodTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.48, 8), accentMat);
      rodTube.position.set(0.15, 0.18, -0.11);
      rodTube.rotation.z = -0.15;
      g.add(rodTube);
    }
  } else if (arch === 'hydration_pack' || arch === 'drawstring_bag' || arch === 'parachute_pack' || arch === 'jump_pack') {
    const slim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.095), primaryMat);
    slim.position.set(0, 0.02, -0.068);
    g.add(slim);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.018), accentMat);
    stripe.position.set(0, 0.02, -0.12);
    g.add(stripe);
  } else {
    // Standard tactical / assault / molle / ammo / roll_top / school / camera / roller packs
    const w = arch === 'compact_daypack' ? 0.24 : 0.28;
    const h = arch === 'compact_daypack' ? 0.31 : 0.36;
    const d = arch === 'compact_daypack' ? 0.12 : 0.15;
    const main = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), primaryMat);
    main.position.set(0, 0.01, -0.095);
    g.add(main);
    const lowerPocket = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, h * 0.42, 0.05), secondaryMat);
    lowerPocket.position.set(0, -h * 0.18, -0.095 - d / 2 - 0.018);
    g.add(lowerPocket);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(w * 0.65, 0.024, 0.02), accentMat);
    buckle.position.set(0, 0.08, -0.095 - d / 2 - 0.01);
    g.add(buckle);
    if (arch === 'roller_pack') {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.016), metalTrimMat);
      handle.position.set(0, h / 2 + 0.08, -0.05);
      g.add(handle);
    }
  }

  tagShadow(g, true);
  return g;
}

/**
 * Builds left/right 3D glove overlays at cosmeticMounts.leftHand / rightHand
 */
export function buildGloveCosmeticPair(item: CosmeticItemDef): { left: THREE.Group; right: THREE.Group } {
  const { primaryMat, secondaryMat, accentMat, metalTrimMat } = createCosmeticPaletteMaterials(item);
  const arch = item.archetype;

  const makeSide = (sideSign: number) => {
    const g = new THREE.Group();
    g.name = `cosmetic_glove_${item.id}`;

    if (arch === 'boxing_gloves' || arch === 'cartoon_gloves' || arch === 'oven_mitts' || arch === 'winter_mittens') {
      const scaleW = arch === 'boxing_gloves' ? 0.082 : arch === 'cartoon_gloves' ? 0.078 : 0.068;
      const mitt = new THREE.Mesh(new THREE.SphereGeometry(scaleW, 10, 8), primaryMat);
      mitt.scale.set(0.95, 1.15, 1.05);
      mitt.position.set(0, -0.02, 0.025);
      g.add(mitt);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.052, 0.065, 10), secondaryMat);
      cuff.position.set(0, 0.045, 0);
      g.add(cuff);
      const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), accentMat);
      thumb.position.set(-sideSign * 0.055, -0.01, 0.04);
      g.add(thumb);
    } else if (arch === 'robot_gloves' || arch === 'heavy_gauntlet' || arch === 'led_gloves') {
      const gauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.11, 8), primaryMat);
      gauntlet.position.set(0, 0.04, 0);
      g.add(gauntlet);
      const knuckleGuard = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.035, 0.065), arch === 'robot_gloves' ? metalTrimMat : secondaryMat);
      knuckleGuard.position.set(0, -0.015, 0.028);
      g.add(knuckleGuard);
      const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.015, 0.015), accentMat);
      ledStrip.position.set(0, 0.04, 0.048);
      g.add(ledStrip);
    } else if (arch === 'knuckle_gloves' || arch === 'mma_gloves' || arch === 'racing_gloves') {
      const knucklePlate = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.03, 0.052), accentMat);
      knucklePlate.position.set(0, -0.015, 0.028);
      g.add(knucklePlate);
      const wristStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 8), secondaryMat);
      wristStrap.position.set(0, 0.045, 0);
      g.add(wristStrap);
    } else if (arch === 'wrist_support' || arch === 'goalkeeper_gloves' || arch === 'rubber_gloves') {
      const longCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.04, 0.095, 10), primaryMat);
      longCuff.position.set(0, 0.055, 0);
      g.add(longCuff);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 12), secondaryMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, 0.1, 0);
      g.add(rim);
    } else {
      // Tactical / fingerless / knit / chef / sequin / clown gloves: clean cuff band
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.04, 0.042, 10), secondaryMat);
      cuff.position.set(0, 0.042, 0);
      g.add(cuff);
      const knucklePad = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.022, 0.042), primaryMat);
      knucklePad.position.set(0, -0.01, 0.024);
      g.add(knucklePad);
    }

    tagShadow(g, true);
    return g;
  };

  return { left: makeSide(-1), right: makeSide(1) };
}

/**
 * Builds left/right 3D footwear mounted on cosmeticMounts.leftFoot / rightFoot (ground-level anchor)
 */
export function buildBootCosmeticPair(item: CosmeticItemDef): { left: THREE.Group; right: THREE.Group } {
  const { primaryMat, secondaryMat, accentMat, metalTrimMat } = createCosmeticPaletteMaterials(item);
  const arch = item.archetype;

  const makeFoot = () => {
    const g = new THREE.Group();
    g.name = `cosmetic_boot_${item.id}`;

    if (arch === 'scuba_fins') {
      const footPocket = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.075, 0.24), secondaryMat);
      footPocket.position.set(0, 0.038, 0.02);
      g.add(footPocket);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.34), primaryMat);
      blade.position.set(0, 0.012, 0.25);
      g.add(blade);
      for (const s of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.028, 0.34), accentMat);
        rail.position.set(s * 0.088, 0.016, 0.25);
        g.add(rail);
      }
    } else if (arch === 'roller_skates') {
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.14, 0.22), primaryMat);
      boot.position.set(0, 0.13, 0.01);
      g.add(boot);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.02, 0.22), metalTrimMat);
      plate.position.set(0, 0.055, 0.01);
      g.add(plate);
      for (const wz of [-0.07, 0.08]) {
        for (const wx of [-0.058, 0.058]) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.026, 12), accentMat);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(wx, 0.028, wz);
          g.add(wheel);
        }
      }
      const toeStop = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.024, 8), secondaryMat);
      toeStop.position.set(0, 0.025, 0.135);
      g.add(toeStop);
    } else if (arch === 'ice_skates') {
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.15, 0.22), primaryMat);
      boot.position.set(0, 0.125, 0.01);
      g.add(boot);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.042, 0.26), metalTrimMat);
      blade.position.set(0, 0.021, 0.015);
      g.add(blade);
      const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.032, 10), secondaryMat);
      trim.position.set(0, 0.19, -0.02);
      g.add(trim);
    } else if (arch === 'clown_shoes' || arch === 'cartoon_shoes') {
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.032, 0.34), secondaryMat);
      sole.position.set(0, 0.016, 0.065);
      g.add(sole);
      const bulbousToe = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), primaryMat);
      bulbousToe.scale.set(0.85, 0.65, 1.35);
      bulbousToe.position.set(0, 0.068, 0.135);
      g.add(bulbousToe);
      const heel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.14), accentMat);
      heel.position.set(0, 0.06, -0.02);
      g.add(heel);
    } else if (arch === 'wooden_clogs') {
      const clog = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.085, 0.26), primaryMat);
      clog.position.set(0, 0.045, 0.025);
      g.add(clog);
      const curlToe = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.085, 8), primaryMat);
      curlToe.rotation.x = Math.PI * 0.35;
      curlToe.position.set(0, 0.075, 0.155);
      g.add(curlToe);
    } else if (arch === 'cowboy_boots') {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.058, 0.24, 10), primaryMat);
      shaft.position.set(0, 0.17, -0.02);
      g.add(shaft);
      const pointedFoot = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.22, 8), secondaryMat);
      pointedFoot.rotation.x = Math.PI / 2;
      pointedFoot.scale.set(0.95, 1, 0.65);
      pointedFoot.position.set(0, 0.045, 0.065);
      g.add(pointedFoot);
      const spur = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.005, 6, 8), accentMat);
      spur.rotation.y = Math.PI / 2;
      spur.position.set(0, 0.045, -0.09);
      g.add(spur);
    } else if (arch === 'led_sneakers' || arch === 'sneakers' || arch === 'high_tops' || arch === 'running_shoes') {
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.03, 0.255), arch === 'led_sneakers' ? accentMat : secondaryMat);
      sole.position.set(0, 0.018, 0.02);
      g.add(sole);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.11, arch === 'high_tops' ? 0.14 : 0.085, 0.23), primaryMat);
      upper.position.set(0, arch === 'high_tops' ? 0.095 : 0.065, 0.015);
      g.add(upper);
      const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), secondaryMat);
      toeCap.scale.set(1, 0.6, 1.1);
      toeCap.position.set(0, 0.052, 0.115);
      g.add(toeCap);
    } else if (arch === 'sandals' || arch === 'flip_flops') {
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.02, 0.25), primaryMat);
      sole.position.set(0, 0.012, 0.02);
      g.add(sole);
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.01, 6, 10, Math.PI), accentMat);
      strap.position.set(0, 0.025, 0.04);
      g.add(strap);
    } else if (arch === 'high_paratrooper' || arch === 'rain_boots' || arch === 'snow_boots') {
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.064, 0.24, 10), primaryMat);
      cuff.position.set(0, 0.18, -0.02);
      g.add(cuff);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.26), secondaryMat);
      sole.position.set(0, 0.015, 0.02);
      g.add(sole);
    } else if (arch === 'armored_toe') {
      const steelToe = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), accentMat);
      steelToe.scale.set(1, 0.72, 1.1);
      steelToe.position.set(0, 0.055, 0.11);
      g.add(steelToe);
    } else {
      // Tactical / combat / trekking / dress boots trim collar
      const ankleBand = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.062, 0.06, 10), accentMat);
      ankleBand.position.set(0, 0.145, -0.02);
      g.add(ankleBand);
    }

    tagShadow(g, true);
    return g;
  };

  return { left: makeFoot(), right: makeFoot() };
}

/**
 * Builds 3D headwear mounted on cosmeticMounts.head (centered at skull crown)
 */
export function buildHeadwearCosmeticGroup(item: CosmeticItemDef): THREE.Group {
  const g = new THREE.Group();
  g.name = `cosmetic_headwear_${item.id}`;
  const { primaryMat, secondaryMat, accentMat, metalTrimMat, darkRubberMat, lensMat } = createCosmeticPaletteMaterials(item);
  const arch = item.archetype;

  if (arch === 'mich_helmet' || arch === 'fast_helmet' || arch === 'pasgt_helmet' || arch === 'high_cut_helmet' || arch === 'rail_helmet' || arch === 'swat_helmet') {
    if (arch === 'rail_helmet' || arch === 'fast_helmet' || arch === 'high_cut_helmet') {
      for (const s of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.032, 0.15), secondaryMat);
        rail.position.set(s * 0.158, -0.01, 0.01);
        g.add(rail);
      }
      const strobe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.018, 0.05), accentMat);
      strobe.position.set(0, 0.118, -0.02);
      g.add(strobe);
    }
    if (arch === 'swat_helmet') {
      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.166, 0.166, 0.088, 14, 1, true, -0.85, 1.7), lensMat);
      visor.position.set(0, -0.028, 0.025);
      g.add(visor);
    }
  } else if (arch === 'baseball_cap' || arch === 'patrol_cap' || arch === 'flat_cap') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.122, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), primaryMat);
    dome.scale.set(0.96, 0.98, 1.08);
    dome.position.set(0, -0.005, -0.005);
    g.add(dome);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.125, 0.012, 14, 1, false, -0.82, 1.64), secondaryMat);
    brim.position.set(0, -0.006, 0.088);
    brim.rotation.x = 0.08;
    g.add(brim);
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.012), accentMat);
    patch.position.set(0, 0.05, 0.124);
    g.add(patch);
  } else if (arch === 'boonie_hat' || arch === 'wide_brim' || arch === 'cowboy_hat' || arch === 'straw_sun_hat' || arch === 'bucket_hat' || arch === 'rain_hat' || arch === 'pith_helmet') {
    const brimScale = arch === 'straw_sun_hat' ? 1.35 : arch === 'bucket_hat' ? 0.88 : 1.08;
    const crownH = arch === 'cowboy_hat' ? 0.11 : arch === 'pith_helmet' ? 0.105 : 0.088;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.122, crownH, 14), primaryMat);
    crown.position.set(0, 0.042, 0);
    g.add(crown);
    const crownTop = new THREE.Mesh(new THREE.SphereGeometry(0.108, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), primaryMat);
    crownTop.scale.y = arch === 'cowboy_hat' ? 0.45 : 0.72;
    crownTop.position.set(0, 0.042 + crownH / 2, 0);
    g.add(crownTop);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.195 * brimScale, 0.21 * brimScale, 0.012, 18), primaryMat);
    brim.scale.set(arch === 'cowboy_hat' ? 0.92 : 1, 1, 1.08);
    brim.position.set(0, -0.005, 0);
    g.add(brim);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.124, 0.124, 0.022, 14), accentMat);
    band.position.set(0, 0.008, 0);
    g.add(band);
  } else if (arch === 'beanie' || arch === 'pom_beanie') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.121, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), primaryMat);
    cap.scale.set(0.95, 1.05, 1.04);
    cap.position.set(0, -0.01, -0.005);
    g.add(cap);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.024, 8, 16), secondaryMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.scale.set(0.96, 1.05, 1);
    cuff.position.set(0, -0.01, -0.005);
    g.add(cuff);
    if (arch === 'pom_beanie') {
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), accentMat);
      pom.position.set(0, 0.125, -0.015);
      g.add(pom);
    }
  } else if (arch === 'beret') {
    const liner = new THREE.Mesh(new THREE.SphereGeometry(0.114, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.54), primaryMat);
    liner.scale.set(0.95, 0.92, 1.04);
    liner.position.set(0, -0.002, 0);
    g.add(liner);
    const beretDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.12, 0.068, 16), primaryMat);
    beretDisc.position.set(0.024, 0.064, -0.005);
    beretDisc.rotation.z = -0.22;
    g.add(beretDisc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.012, 6, 16), darkRubberMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.005, 0);
    g.add(rim);
    const flash = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.04, 0.012), accentMat);
    flash.position.set(-0.045, 0.042, 0.115);
    g.add(flash);
  } else if (arch === 'crown' || arch === 'tiara') {
    const h = arch === 'tiara' ? 0.035 : 0.055;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.114, h, 14, 1, true), primaryMat);
    band.position.set(0, 0.035, 0);
    g.add(band);
    const spikes = arch === 'tiara' ? 5 : 8;
    for (let i = 0; i < spikes; i++) {
      const a = arch === 'tiara' ? ((i / 4) - 0.5) * Math.PI * 0.75 : (i / spikes) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.065, 4), primaryMat);
      spike.position.set(Math.sin(a) * 0.112, 0.085, Math.cos(a) * 0.112);
      g.add(spike);
      const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), i % 2 === 0 ? accentMat : secondaryMat);
      jewel.position.set(Math.sin(a) * 0.116, 0.04, Math.cos(a) * 0.116);
      g.add(jewel);
    }
  } else if (arch === 'wizard_hat' || arch === 'party_cone' || arch === 'elf_hat' || arch === 'santa_hat') {
    if (arch === 'wizard_hat' || arch === 'party_cone') {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.118, 0.29, 14), primaryMat);
      cone.position.set(0, 0.13, -0.015);
      cone.rotation.x = -0.14;
      g.add(cone);
      if (arch === 'wizard_hat') {
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.215, 0.012, 16), primaryMat);
        brim.position.set(0, -0.004, 0);
        g.add(brim);
        const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.122, 0.026, 14), accentMat);
        sash.position.set(0, 0.012, -0.005);
        g.add(sash);
      } else {
        const pom = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), accentMat);
        pom.position.set(0, 0.275, -0.035);
        g.add(pom);
      }
    } else {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.118, 0.24, 14), primaryMat);
      cap.position.set(0.02, 0.1, -0.02);
      cap.rotation.set(-0.22, 0, -0.25);
      g.add(cap);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.026, 8, 16), secondaryMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, -0.005, 0);
      g.add(cuff);
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), secondaryMat);
      pom.position.set(0.08, 0.21, -0.06);
      g.add(pom);
    }
  } else if (arch === 'top_hat' || arch === 'fedora' || arch === 'bowler_hat' || arch === 'graduation_cap') {
    if (arch === 'graduation_cap') {
      const skull = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.12, 0.092, 14), primaryMat);
      skull.position.set(0, 0.046, 0);
      g.add(skull);
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.014, 0.28), primaryMat);
      board.position.set(0, 0.098, 0);
      board.rotation.y = Math.PI / 4;
      g.add(board);
      const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.11, 6), accentMat);
      tassel.position.set(0.13, 0.04, 0.05);
      g.add(tassel);
    } else {
      const h = arch === 'top_hat' ? 0.18 : arch === 'bowler_hat' ? 0.095 : 0.105;
      const topR = arch === 'top_hat' ? 0.122 : 0.095;
      const crown = new THREE.Mesh(
        arch === 'bowler_hat'
          ? new THREE.SphereGeometry(0.118, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)
          : new THREE.CylinderGeometry(topR, 0.114, h, 14),
        primaryMat
      );
      crown.position.set(0, arch === 'bowler_hat' ? 0.0 : h / 2 + 0.005, 0);
      g.add(crown);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.18, 0.012, 16), primaryMat);
      brim.position.set(0, 0.0, 0);
      g.add(brim);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.117, 0.117, 0.025, 14), secondaryMat);
      band.position.set(0, 0.02, 0);
      g.add(band);
    }
  } else if (arch === 'chef_toque') {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.08, 14), primaryMat);
    band.position.set(0, 0.03, 0);
    g.add(band);
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 10), primaryMat);
    puff.scale.set(1.02, 0.92, 1.02);
    puff.position.set(0, 0.14, 0);
    g.add(puff);
  } else if (arch === 'pirate_tricorn') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.118, 0.09, 12), primaryMat);
    crown.position.set(0, 0.035, 0);
    g.add(crown);
    const triBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.065, 3, 1, true), primaryMat);
    triBrim.position.set(0, 0.035, 0);
    g.add(triBrim);
    const skullBadge = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), accentMat);
    skullBadge.position.set(0, 0.05, 0.155);
    g.add(skullBadge);
  } else if (arch === 'viking_helmet' || arch === 'dragon_helmet' || arch === 'samurai_kabuto' || arch === 'knight_helmet' || arch === 'gladiator_helmet' || arch === 'centurion_helmet') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.132, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), primaryMat);
    dome.scale.set(0.96, 1.04, 1.06);
    dome.position.set(0, -0.01, 0);
    g.add(dome);
    if (arch === 'viking_helmet' || arch === 'dragon_helmet') {
      for (const s of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.16, 8), secondaryMat);
        horn.position.set(s * 0.15, 0.06, 0.01);
        horn.rotation.z = s * -0.75;
        g.add(horn);
      }
    } else if (arch === 'samurai_kabuto') {
      for (const s of [-1, 1]) {
        const crest = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.12, 0.018), accentMat);
        crest.position.set(s * 0.045, 0.12, 0.115);
        crest.rotation.z = s * -0.45;
        g.add(crest);
      }
      const neckGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.175, 0.11, 12, 1, true, Math.PI * 0.45, Math.PI * 1.1), secondaryMat);
      neckGuard.position.set(0, -0.055, -0.02);
      g.add(neckGuard);
    } else if (arch === 'centurion_helmet' || arch === 'gladiator_helmet') {
      const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.042, 14, 1, false, -0.4, Math.PI + 0.8), secondaryMat);
      crest.rotation.z = Math.PI / 2;
      crest.position.set(0, 0.11, -0.01);
      g.add(crest);
    } else if (arch === 'knight_helmet') {
      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.128, 0.11, 12, 1, true, -0.8, 1.6), secondaryMat);
      visor.position.set(0, -0.055, 0.015);
      g.add(visor);
    }
  } else if (arch === 'astronaut_helmet' || arch === 'moto_full' || arch === 'cyberpunk_helmet' || arch === 'flight_helmet' || arch === 'football_helmet') {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.148, 16, 12), primaryMat);
    shell.scale.set(0.98, 1.04, 1.06);
    shell.position.set(0, -0.025, 0.005);
    g.add(shell);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.136, 14, 10, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.25, Math.PI * 0.46), lensMat);
    visor.position.set(0, -0.028, 0.026);
    g.add(visor);
    if (arch === 'football_helmet') {
      for (const y of [-0.04, -0.075]) {
        const cage = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.008, 6, 12, Math.PI * 0.7), metalTrimMat);
        cage.rotation.x = Math.PI / 2;
        cage.rotation.z = -Math.PI * 0.35;
        cage.position.set(0, y, 0.05);
        g.add(cage);
      }
    } else if (arch === 'cyberpunk_helmet') {
      for (const s of [-1, 1]) {
        const earFin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.07), accentMat);
        earFin.position.set(s * 0.155, 0.02, -0.02);
        g.add(earFin);
      }
    }
  } else if (arch === 'hard_hat' || arch === 'mining_lamp_hat' || arch === 'firefighter_helmet') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54), primaryMat);
    dome.position.set(0, 0.0, 0);
    g.add(dome);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.155, 0.014, 16), primaryMat);
    brim.scale.set(0.98, 1, 1.15);
    brim.position.set(0, -0.004, -0.01);
    g.add(brim);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.032, 0.22), secondaryMat);
    crest.position.set(0, 0.115, 0);
    g.add(crest);
    if (arch === 'mining_lamp_hat') {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.04, 10), accentMat);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(0, 0.055, 0.135);
      g.add(lamp);
    }
  } else if (arch === 'captain_cap' || arch === 'sailor_hat') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.134, 0.116, 0.095, 14), primaryMat);
    crown.position.set(0, 0.048, 0);
    g.add(crown);
    if (arch === 'captain_cap') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.125, 0.012, 12, 1, false, -0.8, 1.6), secondaryMat);
      brim.position.set(0, -0.004, 0.085);
      g.add(brim);
      const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 8), accentMat);
      badge.rotation.x = Math.PI / 2;
      badge.position.set(0, 0.052, 0.132);
      g.add(badge);
    }
  } else if (arch === 'gaming_headset') {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.016, 8, 18, Math.PI), primaryMat);
    arc.position.set(0, 0.015, 0);
    g.add(arc);
    for (const s of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.04, 12), secondaryMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(s * 0.135, -0.05, 0.01);
      g.add(cup);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.006, 6, 12), accentMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(s * 0.156, -0.05, 0.01);
      g.add(ring);
    }
  } else if (arch === 'reindeer_antlers') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 6, 16, Math.PI), secondaryMat);
    band.position.set(0, 0.01, 0);
    g.add(band);
    for (const s of [-1, 1]) {
      const mainStem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.17, 6), primaryMat);
      mainStem.position.set(s * 0.09, 0.13, 0);
      mainStem.rotation.z = s * -0.3;
      g.add(mainStem);
      const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.08, 6), primaryMat);
      tine.position.set(s * 0.13, 0.16, 0.02);
      tine.rotation.z = s * 0.55;
      g.add(tine);
    }
  } else if (arch === 'cat_ear_hood' || arch === 'bunny_ears' || arch === 'bear_hat' || arch === 'frog_hat' || arch === 'panda_hat' || arch === 'duck_hat' || arch === 'shark_hood' || arch === 'dino_hood' || arch === 'croc_hat' || arch === 'unicorn_hood') {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), primaryMat);
    hood.scale.set(0.98, 1.02, 1.05);
    hood.position.set(0, -0.005, 0);
    g.add(hood);
    if (arch === 'bunny_ears') {
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.13, 4, 8), primaryMat);
        ear.position.set(s * 0.055, 0.16, 0);
        ear.rotation.z = s * -0.15;
        g.add(ear);
      }
    } else if (arch === 'unicorn_hood') {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.15, 10), accentMat);
      horn.position.set(0, 0.145, 0.085);
      horn.rotation.x = 0.5;
      g.add(horn);
    } else if (arch === 'shark_hood' || arch === 'dino_hood' || arch === 'croc_hat') {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.13, 4), primaryMat);
      fin.position.set(0, 0.145, -0.02);
      fin.rotation.x = -0.35;
      g.add(fin);
    } else if (arch === 'frog_hat') {
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), secondaryMat);
        eye.position.set(s * 0.068, 0.115, 0.05);
        g.add(eye);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), accentMat);
        pupil.position.set(s * 0.068, 0.115, 0.082);
        g.add(pupil);
      }
    } else if (arch === 'duck_hat') {
      const bill = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.09), secondaryMat);
      bill.position.set(0, 0.005, 0.135);
      g.add(bill);
    } else {
      // Cat/bear/panda ears
      for (const s of [-1, 1]) {
        const ear = arch === 'cat_ear_hood'
          ? new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.075, 4), secondaryMat)
          : new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), secondaryMat);
        ear.position.set(s * 0.085, 0.105, 0.01);
        g.add(ear);
      }
    }
  } else if (arch === 'jester_hat' || arch === 'clown_wig_hat') {
    if (arch === 'jester_hat') {
      for (const s of [-1, 0, 1]) {
        const prong = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.18, 8), s === 0 ? secondaryMat : primaryMat);
        prong.position.set(s * 0.095, 0.095, -0.01);
        prong.rotation.z = s * -0.55;
        g.add(prong);
        const bell = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), accentMat);
        bell.position.set(s * 0.145, 0.165, -0.01);
        g.add(bell);
      }
    } else {
      for (const s of [-1, 1]) {
        const curl = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), primaryMat);
        curl.position.set(s * 0.125, 0.0, 0.0);
        g.add(curl);
      }
      const miniHat = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.075, 10), secondaryMat);
      miniHat.position.set(0, 0.11, 0.02);
      miniHat.rotation.z = -0.18;
      g.add(miniHat);
    }
  } else if (arch === 'flower_crown') {
    const vine = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.012, 6, 16), primaryMat);
    vine.rotation.x = Math.PI / 2;
    vine.position.set(0, 0.015, 0);
    g.add(vine);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), i % 2 === 0 ? secondaryMat : accentMat);
      bloom.position.set(Math.sin(a) * 0.122, 0.02, Math.cos(a) * 0.122);
      g.add(bloom);
    }
  } else if (arch === 'ushanka' || arch === 'trapper_hat') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), primaryMat);
    cap.position.set(0, -0.005, 0);
    g.add(cap);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.075, 0.032), secondaryMat);
    visor.position.set(0, 0.035, 0.122);
    g.add(visor);
    for (const s of [-1, 1]) {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.13, 0.085), secondaryMat);
      flap.position.set(s * 0.125, -0.05, 0);
      g.add(flap);
    }
  } else if (arch === 'turban' || arch === 'shemagh_wrap' || arch === 'bandana' || arch === 'egyptian_headdress' || arch === 'aviator_cap' || arch === 'diving_hood' || arch === 'diving_hood_mask' || arch === 'moto_open') {
    const wrap = new THREE.Mesh(new THREE.SphereGeometry(0.124, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), primaryMat);
    wrap.position.set(0, -0.005, 0);
    g.add(wrap);
    if (arch === 'turban') {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.032, 8, 16), primaryMat);
      coil.rotation.x = Math.PI / 2;
      coil.position.set(0, 0.03, 0);
      g.add(coil);
      const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), accentMat);
      jewel.position.set(0, 0.045, 0.135);
      g.add(jewel);
    } else if (arch === 'egyptian_headdress') {
      for (const s of [-1, 1]) {
        const lappet = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.07), primaryMat);
        lappet.position.set(s * 0.125, -0.08, 0.02);
        g.add(lappet);
      }
      const cobra = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.06, 0.022), accentMat);
      cobra.position.set(0, 0.06, 0.128);
      g.add(cobra);
    }
  }

  tagShadow(g, true);
  return g;
}

/**
 * Builds 3D eyewear & face cosmetics mounted on cosmeticMounts.eyes (centered at eye bridge)
 */
export function buildGogglesCosmeticGroup(item: CosmeticItemDef): THREE.Group {
  const g = new THREE.Group();
  g.name = `cosmetic_goggles_${item.id}`;
  const { primaryMat, secondaryMat, accentMat, metalTrimMat, lensMat } = createCosmeticPaletteMaterials(item);
  const arch = item.archetype;

  if (arch === 'dual_nvg' || arch === 'flip_nvg') {
    const mountPlate = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.022), metalTrimMat);
    mountPlate.position.set(0, 0.055, 0.015);
    g.add(mountPlate);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.035), primaryMat);
    bridge.position.set(0, 0.022, 0.035);
    g.add(bridge);
    for (const s of [-1, 1]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.085, 10), primaryMat);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(s * 0.038, 0.008, 0.058);
      g.add(tube);
      const phosphor = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.01, 10), accentMat);
      phosphor.rotation.x = Math.PI / 2;
      phosphor.position.set(s * 0.038, 0.008, 0.102);
      g.add(phosphor);
    }
  } else if (arch === 'gas_mask' || arch === 'respirator_mask') {
    const facePiece = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.05), primaryMat);
    facePiece.position.set(0, -0.025, 0.005);
    g.add(facePiece);
    for (const s of [-1, 1]) {
      const eyeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.02, 10), lensMat);
      eyeLens.rotation.x = Math.PI / 2;
      eyeLens.position.set(s * 0.034, 0.005, 0.03);
      g.add(eyeLens);
    }
    const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.045, 12), secondaryMat);
    filter.rotation.x = Math.PI / 2;
    filter.position.set(0, -0.058, 0.042);
    g.add(filter);
  } else if (arch === 'dust_mask' || arch === 'half_face_mask' || arch === 'bandana_mask' || arch === 'medical_mask' || arch === 'skull_mask' || arch === 'neck_gaiter' || arch === 'ski_mask') {
    const h = arch === 'neck_gaiter' ? 0.11 : arch === 'ski_mask' ? 0.16 : 0.075;
    const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.082, h, 12, 1, false, -Math.PI * 0.45, Math.PI * 0.9), primaryMat);
    mask.position.set(0, arch === 'neck_gaiter' ? -0.075 : -0.048, -0.055);
    g.add(mask);
    if (arch === 'skull_mask') {
      for (let t = -2; t <= 2; t++) {
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.024, 0.01), secondaryMat);
        tooth.position.set(t * 0.016, -0.052, 0.034);
        g.add(tooth);
      }
    }
  } else if (arch === 'clown_nose') {
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), primaryMat);
    nose.position.set(0, -0.024, 0.038);
    g.add(nose);
  } else if (arch === 'fake_mustache') {
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.045, 4, 6), primaryMat);
      wing.rotation.z = Math.PI * 0.44 + s * 0.25;
      wing.position.set(s * 0.028, -0.044, 0.026);
      g.add(wing);
    }
  } else if (arch === 'monocle') {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.004, 6, 14), primaryMat);
    rim.position.set(0.035, 0, 0.015);
    g.add(rim);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.005, 12), lensMat);
    glass.rotation.x = Math.PI / 2;
    glass.position.set(0.035, 0, 0.015);
    g.add(glass);
  } else if (arch === 'round_glasses' || arch === 'welding_goggles' || arch === 'steampunk_goggles') {
    const r = arch === 'round_glasses' ? 0.023 : 0.026;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.012), primaryMat);
    bridge.position.set(0, 0.004, 0.018);
    g.add(bridge);
    for (const s of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(r, r, arch === 'round_glasses' ? 0.008 : 0.028, 14), primaryMat);
      cup.rotation.x = Math.PI / 2;
      cup.position.set(s * 0.034, 0, 0.018);
      g.add(cup);
      const gls = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.8, 0.008, 12), lensMat);
      gls.rotation.x = Math.PI / 2;
      gls.position.set(s * 0.034, 0, 0.028);
      g.add(gls);
    }
  } else if (arch === 'heart_glasses' || arch === 'star_glasses' || arch === 'party_glasses' || arch === 'pixel_glasses') {
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.01, 0.012), primaryMat);
    bridge.position.set(0, 0.006, 0.018);
    g.add(bridge);
    for (const s of [-1, 1]) {
      const frame = arch === 'star_glasses'
        ? new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 5), primaryMat)
        : arch === 'pixel_glasses'
        ? new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.036, 0.014), primaryMat)
        : new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.042, 0.012), primaryMat);
      if (arch !== 'pixel_glasses' && arch !== 'party_glasses') frame.rotation.x = Math.PI / 2;
      frame.position.set(s * 0.038, 0, 0.018);
      g.add(frame);
      const gls = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.03, 0.008), lensMat);
      gls.position.set(s * 0.038, 0, 0.021);
      g.add(gls);
    }
  } else if (arch === 'glasses_3d') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.042, 0.012), primaryMat);
    frame.position.set(0, 0, 0.018);
    g.add(frame);
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, transparent: true, opacity: 0.72, roughness: 0.1 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.72, roughness: 0.1 });
    const lLens = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.028, 0.014), redMat);
    lLens.position.set(-0.035, 0, 0.021);
    const rLens = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.028, 0.014), blueMat);
    rLens.position.set(0.035, 0, 0.021);
    g.add(lLens, rLens);
  } else if (arch === 'hud_visor' || arch === 'cyber_visor' || arch === 'face_shield' || arch === 'moto_visor' || arch === 'scuba_mask' || arch === 'full_diving_mask' || arch === 'snorkel_mask') {
    const h = arch === 'face_shield' || arch === 'full_diving_mask' || arch === 'moto_visor' ? 0.11 : 0.052;
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, h, 14, 1, false, -0.78, 1.56), lensMat);
    shield.position.set(0, arch === 'face_shield' ? -0.025 : 0, -0.088);
    g.add(shield);
    const frameTop = new THREE.Mesh(new THREE.CylinderGeometry(0.119, 0.119, 0.018, 14, 1, false, -0.8, 1.6), primaryMat);
    frameTop.position.set(0, h / 2 - (arch === 'face_shield' ? 0.025 : 0), -0.088);
    g.add(frameTop);
    if (arch === 'snorkel_mask') {
      const snorkel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.22, 8), secondaryMat);
      snorkel.position.set(0.095, 0.03, -0.01);
      g.add(snorkel);
    }
  } else {
    // Tactical goggles, shooting glasses, aviator shades, sunglasses, wraparound eyewear, swim goggles
    const frameH = arch === 'tactical_goggles' || arch === 'swim_goggles' ? 0.048 : 0.036;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.145, frameH, 0.028), primaryMat);
    frame.position.set(0, 0, 0.008);
    g.add(frame);
    const lensPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, frameH * 0.78, 12, 1, false, -0.68, 1.36), lensMat);
    lensPlate.position.set(0, 0, -0.086);
    g.add(lensPlate);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.11), secondaryMat);
      arm.position.set(s * 0.072, 0.005, -0.045);
      g.add(arm);
    }
  }

  tagShadow(g, false);
  return g;
}

/**
 * Builds 3D masks mounted on cosmeticMounts.eyes (replaces default monkey cap look & adds sculpted face geometry)
 */
export function buildMaskCosmeticGroup(item: CosmeticItemDef): THREE.Group {
  const g = new THREE.Group();
  g.name = `cosmetic_mask_${item.id}`;
  const { primaryMat, secondaryMat, accentMat, metalTrimMat, darkRubberMat, lensMat } = createCosmeticPaletteMaterials(item);
  const arch = item.archetype;

  if (arch === 'skull_balaclava') {
    const faceMask = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.084, 0.09, 14, 1, false, -Math.PI * 0.44, Math.PI * 0.88),
      primaryMat
    );
    faceMask.position.set(0, -0.052, -0.055);
    g.add(faceMask);

    // Sculpted bone skull nose bridge + cheekbones + teeth
    const nasal = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.032, 4), accentMat);
    nasal.position.set(0, -0.028, 0.032);
    g.add(nasal);
    for (const s of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.018, 0.014), accentMat);
      cheek.position.set(s * 0.042, -0.032, 0.025);
      cheek.rotation.z = s * 0.25;
      g.add(cheek);
    }
    for (let t = -2; t <= 2; t++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.026, 0.011), accentMat);
      tooth.position.set(t * 0.015, -0.06, 0.035);
      g.add(tooth);
    }
  } else if (arch === 'camo_balaclava' || arch === 'tactical_balaclava') {
    const noseBridge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.016), secondaryMat);
    noseBridge.position.set(0, -0.02, 0.028);
    g.add(noseBridge);
    const breathGrille = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.044, 0.016), accentMat);
    breathGrille.position.set(0, -0.058, 0.031);
    g.add(breathGrille);
    for (const s of [-1, 1]) {
      const earPad = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 10), secondaryMat);
      earPad.rotation.z = Math.PI / 2;
      earPad.position.set(s * 0.088, -0.005, -0.065);
      g.add(earPad);
    }
  } else if (arch === 'shemagh_mask') {
    const lowerWrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.094, 0.098, 0.125, 14, 1, false, -Math.PI * 0.68, Math.PI * 1.36),
      primaryMat
    );
    lowerWrap.position.set(0, -0.068, -0.055);
    g.add(lowerWrap);
    const collarFold = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.024, 8, 16), secondaryMat);
    collarFold.rotation.x = Math.PI / 2 + 0.12;
    collarFold.position.set(0, -0.105, -0.062);
    g.add(collarFold);
  } else if (arch === 'ninja_mask') {
    const faceWrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.086, 0.1, 14, 1, false, -Math.PI * 0.48, Math.PI * 0.96),
      primaryMat
    );
    faceWrap.position.set(0, -0.052, -0.055);
    g.add(faceWrap);
    const headband = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.114, 0.032, 16), secondaryMat);
    headband.position.set(0, 0.048, -0.086);
    g.add(headband);
    const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.024, 0.014), accentMat);
    frontPlate.position.set(0, 0.048, 0.029);
    g.add(frontPlate);
  } else if (arch === 'ballistic_faceplate') {
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.098, 0.086, 0.175, 14, 1, false, -Math.PI * 0.48, Math.PI * 0.96),
      primaryMat
    );
    shell.position.set(0, -0.02, -0.062);
    g.add(shell);
    const browPlate = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.034, 0.024), secondaryMat);
    browPlate.position.set(0, 0.048, 0.024);
    g.add(browPlate);
    const chinGuard = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.046, 0.03), secondaryMat);
    chinGuard.position.set(0, -0.08, 0.028);
    g.add(chinGuard);
    for (const s of [-1, 1]) {
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.018, 8), accentMat);
      vent.rotation.x = Math.PI / 2;
      vent.position.set(s * 0.046, -0.056, 0.035);
      g.add(vent);
    }
  } else if (arch === 'cbrn_gas_mask' || arch === 'bio_mask') {
    const faceShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.096, 0.088, 0.16, 14, 1, false, -Math.PI * 0.46, Math.PI * 0.92),
      primaryMat
    );
    faceShell.position.set(0, -0.025, -0.058);
    g.add(faceShell);
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.042, 0.048, 12), secondaryMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.056, 0.042);
    g.add(snout);
    const voiceCore = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.014, 10), accentMat);
    voiceCore.rotation.x = Math.PI / 2;
    voiceCore.position.set(0, -0.056, 0.068);
    g.add(voiceCore);
    for (const s of [-1, 1]) {
      const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.032, 0.052, 12), secondaryMat);
      canister.rotation.set(Math.PI * 0.38, 0, s * -0.45);
      canister.position.set(s * 0.068, -0.065, 0.026);
      g.add(canister);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.005, 6, 12), accentMat);
      ring.rotation.set(Math.PI * 0.38, 0, s * -0.45);
      ring.position.set(s * 0.074, -0.069, 0.036);
      g.add(ring);
      if (arch === 'cbrn_gas_mask') {
        const port = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.018, 12), lensMat);
        port.rotation.x = Math.PI / 2;
        port.position.set(s * 0.036, 0.004, 0.032);
        g.add(port);
      }
    }
  } else if (arch === 'oni_mask') {
    const face = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.086, 0.145, 14, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
      primaryMat
    );
    face.position.set(0, -0.028, -0.056);
    g.add(face);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.075, 8), accentMat);
      horn.position.set(s * 0.05, 0.065, 0.018);
      horn.rotation.set(0.32, 0, s * -0.25);
      g.add(horn);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.032, 6), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.35 }));
      fang.position.set(s * 0.026, -0.048, 0.045);
      g.add(fang);
    }
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.032, 0.025), secondaryMat);
    snout.position.set(0, -0.06, 0.036);
    g.add(snout);
  } else if (arch === 'samurai_mempo') {
    const lowerMask = new THREE.Mesh(
      new THREE.CylinderGeometry(0.094, 0.088, 0.095, 14, 1, false, -Math.PI * 0.46, Math.PI * 0.92),
      primaryMat
    );
    lowerMask.position.set(0, -0.052, -0.056);
    g.add(lowerMask);
    const throatGuard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.112, 0.055, 12, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      secondaryMat
    );
    throatGuard.position.set(0, -0.115, -0.056);
    g.add(throatGuard);
    for (const s of [-1, 1]) {
      const tusk = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.014, 0.014), accentMat);
      tusk.position.set(s * 0.024, -0.046, 0.042);
      tusk.rotation.z = s * -0.28;
      g.add(tusk);
    }
  } else if (arch === 'cyber_mask') {
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.096, 0.086, 0.145, 14, 1, false, -Math.PI * 0.46, Math.PI * 0.92),
      primaryMat
    );
    shell.position.set(0, -0.032, -0.056);
    g.add(shell);
    const neonStrip = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.012, 0.02), accentMat);
    neonStrip.position.set(0, -0.032, 0.036);
    g.add(neonStrip);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10), accentMat);
    core.rotation.x = Math.PI / 2;
    core.position.set(0, -0.068, 0.036);
    g.add(core);
  } else if (arch === 'oxygen_mask') {
    const noseCup = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.072, 12), primaryMat);
    noseCup.rotation.x = Math.PI * 0.55;
    noseCup.position.set(0, -0.044, 0.028);
    g.add(noseCup);
    const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.16, 10), darkRubberMat);
    hose.position.set(0, -0.115, 0.045);
    hose.rotation.x = -0.25;
    g.add(hose);
    const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.018, 10), metalTrimMat);
    clamp.position.set(0, -0.07, 0.055);
    g.add(clamp);
  } else if (arch === 'hockey_mask') {
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.098, 0.09, 0.18, 16, 1, false, -Math.PI * 0.46, Math.PI * 0.92),
      primaryMat
    );
    plate.position.set(0, -0.015, -0.058);
    g.add(plate);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.065, 0.016), accentMat);
    stripe.position.set(0, 0.045, 0.032);
    g.add(stripe);
    for (const s of [-1, 1]) {
      const eyeCut = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.014, 10), secondaryMat);
      eyeCut.rotation.x = Math.PI / 2;
      eyeCut.position.set(s * 0.034, 0.005, 0.034);
      g.add(eyeCut);
    }
  }

  tagShadow(g, true);
  return g;
}

/**
 * Builds standalone 3D preview object for offscreen ItemThumbnailRenderer snapshots
 */
export function buildCosmeticThumbnailMesh(item: CosmeticItemDef): THREE.Object3D {
  if (item.category === 'backpack') {
    const g = buildBackpackCosmeticGroup(item);
    g.rotation.set(0.24, Math.PI - 0.55, 0.06);
    return g;
  }
  if (item.category === 'headwear') {
    const g = buildHeadwearCosmeticGroup(item);
    if (g.children.length === 0) {
      // Tactical helmet item where GLB helmet is kept — build helmet preview shell
      const { primaryMat, secondaryMat, accentMat } = createCosmeticPaletteMaterials(item);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), primaryMat);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 0.15), secondaryMat);
      rail.position.set(0.12, -0.01, 0);
      const nvg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.028), accentMat);
      nvg.position.set(0, 0.035, 0.122);
      g.add(dome, rail, nvg);
    }
    g.rotation.set(0.22, -0.48, 0.06);
    return g;
  }
  if (item.category === 'goggles') {
    const g = buildGogglesCosmeticGroup(item);
    g.rotation.set(0.18, -0.46, 0.04);
    return g;
  }
  if (item.category === 'mask') {
    const root = new THREE.Group();
    const { primaryMat, secondaryMat } = createCosmeticPaletteMaterials(item);
    const isHoodMask =
      item.archetype === 'skull_balaclava' ||
      item.archetype === 'camo_balaclava' ||
      item.archetype === 'tactical_balaclava' ||
      item.archetype === 'shemagh_mask' ||
      item.archetype === 'ninja_mask';
    const bust = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), isHoodMask ? primaryMat : secondaryMat);
    bust.scale.set(0.95, 1.15, 0.98);
    bust.position.set(0, -0.02, -0.06);
    root.add(bust);
    const maskGroup = buildMaskCosmeticGroup(item);
    root.add(maskGroup);
    root.rotation.set(0.16, -0.42, 0.04);
    return root;
  }
  if (item.category === 'gloves') {
    const pair = buildGloveCosmeticPair(item);
    pair.right.rotation.set(0.35, -0.5, -0.2);
    return pair.right;
  }
  if (item.category === 'boots') {
    const pair = buildBootCosmeticPair(item);
    // Add boot body silhouette for collar-only tactical boots
    if (pair.right.children.length <= 1) {
      const { primaryMat, secondaryMat } = createCosmeticPaletteMaterials(item);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.23), primaryMat);
      body.position.set(0, 0.075, 0.015);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.028, 0.25), secondaryMat);
      sole.position.set(0, 0.014, 0.02);
      pair.right.add(body, sole);
    }
    pair.right.rotation.set(0.2, -0.68, 0.08);
    return pair.right;
  }
  if (item.category === 'upper') {
    const root = new THREE.Group();
    const { primaryMat, secondaryMat } = createCosmeticPaletteMaterials(item);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.145, 0.34, 14), primaryMat);
    torso.scale.set(1.06, 1, 0.76);
    root.add(torso);
    for (const s of [-1, 1]) {
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.18, 10), secondaryMat);
      sleeve.position.set(s * 0.2, 0.07, 0);
      sleeve.rotation.z = s * 0.48;
      root.add(sleeve);
    }
    const accents = buildUpperCosmeticGroup(item);
    root.add(accents);
    root.rotation.set(0.16, -0.4, 0.04);
    return root;
  }
  // lower
  const root = new THREE.Group();
  const { primaryMat, secondaryMat } = createCosmeticPaletteMaterials(item);
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.12, 12), primaryMat);
  waist.scale.set(1.05, 1, 0.78);
  waist.position.y = 0.14;
  root.add(waist);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.34, 10), primaryMat);
    leg.position.set(s * 0.078, -0.07, 0);
    root.add(leg);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.09, 0.06), secondaryMat);
    pocket.position.set(s * 0.14, 0.0, 0);
    root.add(pocket);
  }
  const extra = buildLowerCosmeticGroups(item);
  if (extra.hips) {
    extra.hips.position.y = 0.14;
    root.add(extra.hips);
  }
  root.rotation.set(0.16, -0.4, 0.04);
  return root;
}
