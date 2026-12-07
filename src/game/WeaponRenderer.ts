import * as THREE from 'three';
import { CamoPattern, WeaponData } from '../../shared/types.ts';
import { ProceduralTextures } from './ProceduralTextures.ts';
import { createGlbWeaponInstance } from './WeaponModelLoader.ts';

/**
 * High-Detail Procedural 3D Weapon Models & Viewmodel Renderer
 * - Procedural PBR gunmetal shaders (albedo, CNC normal, edge-wear roughness)
 * - Stippled tactical polymer grips & Picatinny 1913 rails
 * - EOTech-style holographic sight with glowing 65-MOA reticle window
 * - Detailed M4A1, G17, sniper, DMR, LMG, shotgun, RPG & melee geometries
 * - First-person gloved tactical hands & camo sleeves on FPP viewmodels
 * - Exact `muzzle_point` & `ejection_port` anchors for AA combat VFX
 */

const _railDummy = new THREE.Object3D();

export class WeaponRenderer {
  private static addPicatinnyRail(
    group: THREE.Group,
    x: number,
    y: number,
    zStart: number,
    zEnd: number,
    width: number,
    mat: THREE.Material
  ) {
    const length = Math.abs(zEnd - zStart);
    const zCenter = (zStart + zEnd) * 0.5;
    const base = new THREE.Mesh(new THREE.BoxGeometry(width * 0.85, 0.008, length), mat);
    base.position.set(x, y, zCenter);
    group.add(base);

    const lugSpacing = 0.022;
    const count = Math.max(2, Math.floor(length / lugSpacing));
    const lugGeo = new THREE.BoxGeometry(width, 0.007, 0.011);
    const lugs = new THREE.InstancedMesh(lugGeo, mat, count);
    const dir = zEnd > zStart ? 1 : -1;
    for (let i = 0; i < count; i++) {
      const z = zStart + dir * ((i + 0.5) * (length / count));
      _railDummy.position.set(x, y + 0.0065, z);
      _railDummy.rotation.set(0, 0, 0);
      _railDummy.scale.set(1, 1, 1);
      _railDummy.updateMatrix();
      lugs.setMatrixAt(i, _railDummy.matrix);
    }
    lugs.instanceMatrix.needsUpdate = true;
    lugs.computeBoundingSphere();
    group.add(lugs);
  }

  private static addHolographicSight(
    group: THREE.Group,
    yCenter: number,
    zCenter: number,
    metalDarkMat: THREE.Material,
    metalGreyMat: THREE.Material,
    glassMat: THREE.Material
  ) {
    const holo = new THREE.Group();
    holo.position.set(0, yCenter, zCenter);

    // Quick-detach rail base
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.014, 0.095), metalGreyMat);
    base.position.set(0, -0.024, 0);
    holo.add(base);

    // Battery housing forward block
    const batt = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.026, 0.042), metalDarkMat);
    batt.position.set(0, -0.01, -0.026);
    holo.add(batt);

    // Armored U-hood walls + top bridge (open window down center!)
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.036, 0.056), metalDarkMat);
      wall.position.set(side * 0.02, 0.002, 0.01);
      holo.add(wall);
    }
    const hoodTop = new THREE.Mesh(new THREE.BoxGeometry(0.047, 0.007, 0.056), metalDarkMat);
    hoodTop.position.set(0, 0.022, 0.01);
    holo.add(hoodTop);

    // Tinted holographic glass lens
    const windowGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.034, 0.03), glassMat);
    windowGlass.position.set(0, 0.002, 0.01);
    holo.add(windowGlass);

    // Glowing EOTech 65-MOA ring + center dot reticle
    const reticleTex = ProceduralTextures.getHolographicReticleTexture();
    const reticleMat = new THREE.MeshBasicMaterial({
      map: reticleTex,
      color: new THREE.Color(0xff2a38).multiplyScalar(2.4),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const reticlePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.028, 0.028), reticleMat);
    reticlePlane.position.set(0, 0.002, 0.011);
    holo.add(reticlePlane);

    group.add(holo);
  }

  private static addViewModelArms(
    group: THREE.Group,
    category: WeaponData['category'],
    camo: CamoPattern
  ) {
    const camoTex = ProceduralTextures.getCamoTexture(camo);
    camoTex.repeat.set(2, 2);
    const fabricNormal = ProceduralTextures.getFabricNormalMap();
    fabricNormal.repeat.set(3, 3);

    const sleeveMat = new THREE.MeshStandardMaterial({
      map: camoTex,
      normalMap: fabricNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.85,
      metalness: 0.05,
    });

    const gloveMat = new THREE.MeshStandardMaterial({
      color: 0x1a1d21,
      normalMap: ProceduralTextures.getPolymerGripNormalMap(),
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.65,
      metalness: 0.16,
    });

    const knuckleMat = new THREE.MeshStandardMaterial({
      color: 0x2c3138,
      roughness: 0.42,
      metalness: 0.35,
    });

    const watchMat = new THREE.MeshStandardMaterial({
      color: 0x3b424a,
      roughness: 0.25,
      metalness: 0.85,
    });

    const arms = new THREE.Group();
    arms.name = 'fpp_tactical_arms';

    if (category === 'pistol') {
      // Two-handed tactical Weaver/Isosceles pistol grip
      const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.088, 0.078), gloveMat);
      rightHand.position.set(0.004, -0.082, 0.036);
      arms.add(rightHand);

      const rightForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 0.36, 10), sleeveMat);
      rightForearm.rotation.x = Math.PI / 2 - 0.18;
      rightForearm.rotation.z = -0.22;
      rightForearm.position.set(0.08, -0.15, 0.21);
      arms.add(rightForearm);

      const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.075, 0.082), gloveMat);
      leftHand.position.set(-0.015, -0.09, 0.02);
      arms.add(leftHand);

      const leftForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 0.38, 10), sleeveMat);
      leftForearm.rotation.x = Math.PI / 2 - 0.2;
      leftForearm.rotation.z = 0.44;
      leftForearm.position.set(-0.14, -0.16, 0.19);
      arms.add(leftForearm);

      const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.02, 12), watchMat);
      watch.rotation.x = Math.PI / 2;
      watch.position.set(-0.08, -0.125, 0.11);
      arms.add(watch);
    } else if (category === 'melee') {
      const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.085), gloveMat);
      rightHand.position.set(0, -0.01, 0.09);
      arms.add(rightHand);

      const rightForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.36, 10), sleeveMat);
      rightForearm.rotation.x = Math.PI / 2 - 0.16;
      rightForearm.rotation.z = -0.18;
      rightForearm.position.set(0.07, -0.08, 0.25);
      arms.add(rightForearm);
    } else {
      // Rifle / SMG / Sniper / Shotgun / LMG grip & support hand
      const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.086, 0.078), gloveMat);
      rightHand.position.set(0, -0.105, 0.08);
      arms.add(rightHand);

      const rightKnuckles = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.04), knuckleMat);
      rightKnuckles.position.set(0.015, -0.08, 0.05);
      arms.add(rightKnuckles);

      const rightForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.36, 10), sleeveMat);
      rightForearm.rotation.x = Math.PI / 2 - 0.22;
      rightForearm.rotation.z = -0.25;
      rightForearm.position.set(0.11, -0.18, 0.24);
      arms.add(rightForearm);

      // Left support hand gripping foregrip/handguard
      const supportZ = category === 'smg' ? -0.24 : category === 'grenade_launcher' ? -0.26 : -0.38;
      const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.068, 0.085), gloveMat);
      leftHand.position.set(-0.015, -0.048, supportZ);
      arms.add(leftHand);

      const leftKnuckles = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.048, 0.055), knuckleMat);
      leftKnuckles.position.set(-0.042, -0.045, supportZ);
      arms.add(leftKnuckles);

      const leftForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.48, 10), sleeveMat);
      leftForearm.rotation.x = Math.PI / 2 - 0.24;
      leftForearm.rotation.z = 0.56;
      leftForearm.position.set(-0.18, -0.16, supportZ + 0.2);
      arms.add(leftForearm);

      const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.039, 0.02, 12), watchMat);
      watch.rotation.x = Math.PI / 2 - 0.24;
      watch.rotation.z = 0.56;
      watch.position.set(-0.095, -0.105, supportZ + 0.11);
      arms.add(watch);
    }

    group.add(arms);
  }

  public static createWeaponMesh(
    weapon: WeaponData,
    isViewModel: boolean = false,
    camo: CamoPattern = 'woodland'
  ): THREE.Group {
    const group = new THREE.Group();
    group.name = `weapon_${weapon.id}`;

    const gunmetalTex = ProceduralTextures.getGunmetalTexture();
    const gunmetalNormal = ProceduralTextures.getGunmetalNormalMap();
    const gunmetalRough = ProceduralTextures.getGunmetalRoughnessMap();
    const gripNormal = ProceduralTextures.getPolymerGripNormalMap();

    const metalDarkMat = new THREE.MeshStandardMaterial({
      color: 0x7b828c,
      map: gunmetalTex,
      normalMap: gunmetalNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: gunmetalRough,
      roughness: 0.42,
      metalness: 0.9,
      envMapIntensity: 1.25,
    });

    const metalGreyMat = new THREE.MeshStandardMaterial({
      color: 0xa4acb6,
      map: gunmetalTex,
      normalMap: gunmetalNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: gunmetalRough,
      roughness: 0.46,
      metalness: 0.85,
      envMapIntensity: 1.2,
    });

    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x9aa2aa,
      normalMap: gunmetalNormal,
      normalScale: new THREE.Vector2(0.4, 0.4),
      metalness: 0.94,
      roughness: 0.2,
    });

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc99c38,
      metalness: 0.92,
      roughness: 0.24,
    });

    const isWoodWeapon =
      weapon.id.includes('ak') ||
      weapon.id === 'svd' ||
      weapon.id === 'remington870' ||
      weapon.id === 'kar98k' ||
      weapon.id === 'mosin_nagant' ||
      weapon.id === 'sks' ||
      weapon.id === 'rpk' ||
      weapon.id === 'dp28' ||
      weapon.id === 'm79';
    const isTanWeapon = weapon.id.includes('scar');
    const woodTex = isWoodWeapon ? ProceduralTextures.getWoodTexture() : null;
    const woodNormal = isWoodWeapon ? ProceduralTextures.getWoodNormalMap() : null;

    const polymerMat = new THREE.MeshStandardMaterial({
      color: isTanWeapon ? 0x9b8868 : 0x181a1e,
      normalMap: gripNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.72,
      metalness: 0.1,
    });

    const furnitureMat = isWoodWeapon
      ? new THREE.MeshStandardMaterial({
          map: woodTex,
          normalMap: woodNormal,
          normalScale: new THREE.Vector2(0.8, 0.8),
          roughness: 0.62,
          metalness: 0.06,
        })
      : polymerMat;

    const holoGlassMat = new THREE.MeshStandardMaterial({
      color: 0x1a5e4d,
      roughness: 0.06,
      metalness: 0.25,
      envMapIntensity: 1.35,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });

    const opticLensMat = new THREE.MeshStandardMaterial({
      color: 0x124e40,
      roughness: 0.05,
      metalness: 0.22,
      envMapIntensity: 1.35,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const hollowOpticTubeMat = new THREE.MeshStandardMaterial({
      color: 0x3b424c,
      map: gunmetalTex,
      normalMap: gunmetalNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: gunmetalRough,
      roughness: 0.44,
      metalness: 0.88,
      envMapIntensity: 1.25,
      side: THREE.DoubleSide,
    });

    const scale = isViewModel ? 1.0 : 0.82;
    let muzzlePos: [number, number, number] = [0, 0.015, -0.92];
    let ejectPos: [number, number, number] | null = [0.032, 0.025, -0.05];
    let sightPos: [number, number, number] = [0, 0.088, -0.069];
    let opticRearZ = -0.042;
    let adsEyeRelief = 0.32;

    const customGlb = createGlbWeaponInstance(weapon.id, isViewModel);
    if (customGlb) {
      group.add(customGlb.modelGroup);
      muzzlePos = customGlb.muzzlePos;
      ejectPos = customGlb.ejectPos;
      sightPos = customGlb.opticPos;
      opticRearZ = customGlb.opticRearZ;
      adsEyeRelief = customGlb.adsEyeRelief;

      if (isViewModel && customGlb.sightType !== 'iron') {
        const reticleSize = THREE.MathUtils.clamp(customGlb.apertureHeight * 0.52, 0.012, 0.024);
        const reticleTex = ProceduralTextures.getHolographicReticleTexture();
        const reticleMat = new THREE.MeshBasicMaterial({
          map: reticleTex,
          color: new THREE.Color(0xff2a38).multiplyScalar(2.4),
          transparent: true,
          opacity: 0.94,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        });
        const reticlePlane = new THREE.Mesh(new THREE.PlaneGeometry(reticleSize, reticleSize), reticleMat);
        reticlePlane.renderOrder = 3;
        reticlePlane.position.set(
          customGlb.opticPos[0],
          customGlb.opticPos[1],
          customGlb.opticPos[2] + 0.002
        );
        group.add(reticlePlane);
      }
    } else switch (weapon.category) {
      case 'sniper': {
        // Fluted heavy barrel + multi-baffle muzzle brake
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 1.12, 14), metalDarkMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0.01, -0.64);
        group.add(barrel);

        const muzzleBrake = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.042, 0.095), metalGreyMat);
        muzzleBrake.position.set(0, 0.01, -1.2);
        group.add(muzzleBrake);

        // Precision chassis & ejection port + bolt handle
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.085, 0.52), polymerMat);
        chassis.position.set(0, -0.01, -0.14);
        group.add(chassis);

        this.addPicatinnyRail(group, 0, 0.052, -0.34, 0.05, 0.034, metalGreyMat);

        const receiver = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.36, 12), metalDarkMat);
        receiver.rotation.x = Math.PI / 2;
        receiver.position.set(0, 0.025, -0.1);
        group.add(receiver);

        const boltHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 8), accentMat);
        boltHandle.rotation.z = Math.PI / 2;
        boltHandle.position.set(0.042, 0.025, -0.02);
        group.add(boltHandle);

        // Box Magnum Magazine
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.095), metalGreyMat);
        mag.position.set(0, -0.1, -0.16);
        group.add(mag);

        // Variable Zoom Optical Scope + Sunshade + Windage/Elevation Turrets
        const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.28, 14), metalDarkMat);
        scopeTube.rotation.x = Math.PI / 2;
        scopeTube.position.set(0, 0.088, -0.14);
        group.add(scopeTube);

        const objectiveBell = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.11, 14), metalDarkMat);
        objectiveBell.rotation.x = Math.PI / 2;
        objectiveBell.position.set(0, 0.088, -0.32);
        group.add(objectiveBell);

        const turretTop = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 10), accentMat);
        turretTop.position.set(0, 0.118, -0.14);
        group.add(turretTop);

        for (const zPos of [-0.21, -0.07]) {
          const ring = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.036, 0.022), accentMat);
          ring.position.set(0, 0.062, zPos);
          group.add(ring);
        }

        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.024, 14), opticLensMat);
        lens.position.set(0, 0.088, 0.002);
        group.add(lens);

        // Precision Cheek-Riser Stock & Ergonomic Grip
        const stock = new THREE.Mesh(
          new THREE.BoxGeometry(0.054, 0.105, weapon.id === 'kar98k' || weapon.id === 'mosin_nagant' ? 0.42 : 0.36),
          weapon.id === 'kar98k' || weapon.id === 'mosin_nagant' ? furnitureMat : polymerMat
        );
        stock.position.set(0, -0.03, 0.25);
        group.add(stock);

        if (weapon.id === 'barrett_m82') {
          const carryHandle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.025, 0.14), metalGreyMat);
          carryHandle.position.set(0.025, 0.055, -0.34);
          group.add(carryHandle);
          const monopod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 8), accentMat);
          monopod.position.set(0, -0.1, 0.32);
          group.add(monopod);
        }

        const cheekRiser = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.035, 0.16), furnitureMat);
        cheekRiser.position.set(0, 0.035, 0.24);
        group.add(cheekRiser);

        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.13, 0.058), polymerMat);
        grip.rotation.x = -0.28;
        grip.position.set(0, -0.11, 0.07);
        group.add(grip);

        // Dual Folding Bipod
        for (const side of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 8), metalGreyMat);
          leg.rotation.z = -side * 0.38;
          leg.position.set(side * 0.065, -0.09, -0.76);
          group.add(leg);
        }
        muzzlePos = [0, 0.01, -1.25];
        ejectPos = [0.035, 0.03, -0.04];
        sightPos = [0, 0.088, 0.002];
        opticRearZ = 0.002;
        adsEyeRelief = 0.28;
        break;
      }

      case 'dmr': {
        // Dedicated Marksman Rifle (Mk14 EBR, SR-25, SVD)
        const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.085, 0.44), metalDarkMat);
        receiver.position.set(0, 0, -0.08);
        group.add(receiver);

        const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.064, 0.4), metalGreyMat);
        handguard.position.set(0, 0.01, -0.46);
        group.add(handguard);

        this.addPicatinnyRail(group, 0, 0.045, -0.62, 0.1, 0.034, metalGreyMat);

        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.54, 12), metalDarkMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0.015, -0.84);
        group.add(barrel);

        const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 12), accentMat);
        suppressor.rotation.x = Math.PI / 2;
        suppressor.position.set(0, 0.015, -1.1);
        group.add(suppressor);

        // Straight 20-rd DMR Magazine
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.17, 0.085), metalGreyMat);
        mag.position.set(0, -0.11, -0.16);
        group.add(mag);

        // Open-ended ACOG / Medium-Range Scope Tube (crystal clear interior sightline)
        const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.021, 0.22, 16, 1, true), hollowOpticTubeMat);
        scope.rotation.x = Math.PI / 2;
        scope.position.set(0, 0.082, -0.1);
        group.add(scope);

        const ocularRing = new THREE.Mesh(new THREE.TorusGeometry(0.023, 0.0032, 8, 16), metalDarkMat);
        ocularRing.position.set(0, 0.082, 0.01);
        group.add(ocularRing);

        const dmrLens = new THREE.Mesh(new THREE.CircleGeometry(0.021, 16), opticLensMat);
        dmrLens.renderOrder = 2;
        dmrLens.position.set(0, 0.082, 0.006);
        group.add(dmrLens);

        if (isViewModel) {
          const dmrReticle = new THREE.Mesh(
            new THREE.PlaneGeometry(0.024, 0.024),
            new THREE.MeshBasicMaterial({
              map: ProceduralTextures.getHolographicReticleTexture(),
              color: new THREE.Color(0xff3b30).multiplyScalar(2.4),
              transparent: true,
              opacity: 0.94,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              side: THREE.DoubleSide,
              toneMapped: false,
            })
          );
          dmrReticle.renderOrder = 3;
          dmrReticle.position.set(0, 0.082, 0.008);
          group.add(dmrReticle);
        }

        // Marksman Stock
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.11, 0.34), furnitureMat);
        stock.position.set(0, -0.02, 0.25);
        group.add(stock);

        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.13, 0.056), furnitureMat);
        grip.rotation.x = -0.32;
        grip.position.set(0, -0.1, 0.08);
        group.add(grip);

        muzzlePos = [0, 0.015, -1.18];
        ejectPos = [0.032, 0.022, -0.06];
        sightPos = [0, 0.082, 0.008];
        opticRearZ = 0.012;
        adsEyeRelief = 0.30;
        break;
      }

      case 'lmg': {
        // Dedicated Belt-Fed Light Machine Gun (M249 SAW, PKM, M60)
        const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.11, 0.46), metalDarkMat);
        receiver.position.set(0, 0, -0.08);
        group.add(receiver);

        const feedCover = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.032, 0.28), metalGreyMat);
        feedCover.position.set(0, 0.072, -0.1);
        group.add(feedCover);

        this.addPicatinnyRail(group, 0, 0.09, -0.22, 0.02, 0.036, accentMat);

        // Vented Heatshield Barrel Assembly + Carry Handle
        const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.42, 12), metalGreyMat);
        shroud.rotation.x = Math.PI / 2;
        shroud.position.set(0, 0.018, -0.48);
        group.add(shroud);

        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.45, 12), metalDarkMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0.018, -0.78);
        group.add(barrel);

        const gasBlock = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.045, 0.08), accentMat);
        gasBlock.position.set(0, 0.048, -0.68);
        group.add(gasBlock);

        if (weapon.id === 'dp28') {
          // Iconic top-mounted 47-round flat pan drum magazine
          const panDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.036, 18), metalGreyMat);
          panDrum.position.set(0, 0.1, -0.14);
          group.add(panDrum);
          const panHub = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.044, 12), accentMat);
          panHub.position.set(0, 0.105, -0.14);
          group.add(panHub);
        } else {
          // 100-Round Drum / Ammo Box + Linked Brass Ammo Belt
          const boxMag = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.14), polymerMat);
          boxMag.position.set(0, -0.13, -0.14);
          group.add(boxMag);

          for (let b = 0; b < 5; b++) {
            const round = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.055, 6), brassMat);
            round.rotation.x = Math.PI / 2;
            round.position.set(-0.055, -0.03 + b * 0.018, -0.14);
            group.add(round);
          }
        }

        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.125, 0.34), polymerMat);
        stock.position.set(0, -0.02, 0.27);
        group.add(stock);

        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.06), polymerMat);
        grip.rotation.x = -0.3;
        grip.position.set(0, -0.11, 0.09);
        group.add(grip);

        for (const side of [-1, 1]) {
          const bipod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.25, 8), accentMat);
          bipod.rotation.z = -side * 0.28;
          bipod.position.set(side * 0.06, -0.11, -0.64);
          group.add(bipod);
        }
        // Mounted Holographic Sight cleanly above feed cover Picatinny rail
        this.addHolographicSight(group, 0.128, -0.08, metalDarkMat, metalGreyMat, holoGlassMat);

        muzzlePos = [0, 0.018, -1.01];
        ejectPos = [0.048, 0.02, -0.1];
        sightPos = [0, 0.13, -0.069];
        opticRearZ = -0.042;
        adsEyeRelief = 0.32;
        break;
      }

      case 'shotgun': {
        const mainBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.78, 14), metalDarkMat);
        mainBarrel.rotation.x = Math.PI / 2;
        mainBarrel.position.set(0, 0.024, -0.4);
        group.add(mainBarrel);

        const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.68, 14), metalGreyMat);
        magTube.rotation.x = Math.PI / 2;
        magTube.position.set(0, -0.02, -0.35);
        group.add(magTube);

        const pumpSlide = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.22, 12), furnitureMat);
        pumpSlide.rotation.x = Math.PI / 2;
        pumpSlide.position.set(0, -0.02, -0.36);
        group.add(pumpSlide);

        const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.095, 0.34), metalDarkMat);
        receiver.position.set(0, 0, 0);
        group.add(receiver);

        if (weapon.id === 'saiga12') {
          const boxMag = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.18, 0.088), polymerMat);
          boxMag.rotation.x = 0.2;
          boxMag.position.set(0, -0.12, -0.08);
          group.add(boxMag);
        } else if (weapon.id === 'keltec_ksg') {
          const secondTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.64, 12), metalGreyMat);
          secondTube.rotation.x = Math.PI / 2;
          secondTube.position.set(0.028, -0.02, -0.34);
          group.add(secondTube);
        } else if (weapon.id === 'spas12') {
          const heatshield = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.022, 0.56), metalGreyMat);
          heatshield.position.set(0, 0.046, -0.4);
          group.add(heatshield);
        }

        this.addPicatinnyRail(group, 0, 0.05, -0.14, 0.12, 0.034, metalGreyMat);

        // Side Saddle 12ga Red Shells
        const shellRedMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45, metalness: 0.15 });
        for (let s = 0; s < 4; s++) {
          const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.055, 8), shellRedMat);
          shell.position.set(-0.036, 0.01, -0.08 + s * 0.028);
          group.add(shell);
        }

        const rearSight = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.003, 6, 12), accentMat);
        rearSight.position.set(0, 0.065, 0.08);
        group.add(rearSight);

        // Co-witnessed Front Sight Post + Glowing Fiber Bead aligned with Ghost Ring
        const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.016), metalDarkMat);
        frontPost.position.set(0, 0.054, -0.75);
        group.add(frontPost);
        const frontFiber = new THREE.Mesh(
          new THREE.SphereGeometry(0.0035, 6, 6),
          new THREE.MeshStandardMaterial({
            color: 0x22ff66,
            emissive: 0x22ff66,
            emissiveIntensity: 2.2,
            toneMapped: false,
          })
        );
        frontFiber.position.set(0, 0.065, -0.742);
        group.add(frontFiber);

        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.115, 0.38), furnitureMat);
        stock.rotation.x = 0.08;
        stock.position.set(0, -0.045, 0.28);
        group.add(stock);

        muzzlePos = [0, 0.024, -0.8];
        ejectPos = [0.034, 0.02, -0.02];
        sightPos = [0, 0.065, 0.08];
        opticRearZ = 0.17;
        adsEyeRelief = 0.38;
        break;
      }

      case 'smg': {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.095, 0.36), polymerMat);
        body.position.set(0, 0, -0.05);
        group.add(body);

        const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.068, 0.16), metalGreyMat);
        shroud.position.set(0, 0.012, -0.26);
        group.add(shroud);

        this.addPicatinnyRail(group, 0, 0.05, -0.24, 0.08, 0.032, metalGreyMat);

        const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 14), metalDarkMat);
        suppressor.rotation.x = Math.PI / 2;
        suppressor.position.set(0, 0.016, -0.4);
        group.add(suppressor);

        // Glowing EOTech Holographic Reflex Sight
        this.addHolographicSight(group, 0.084, -0.08, metalDarkMat, metalGreyMat, holoGlassMat);

        if (weapon.id === 'pp19_bizon') {
          // Under-barrel cylindrical 64-round helical magazine
          const helicalMag = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.28, 14), metalDarkMat);
          helicalMag.rotation.x = Math.PI / 2;
          helicalMag.position.set(0, -0.052, -0.22);
          group.add(helicalMag);
        } else if (weapon.id === 'p90') {
          // Iconic top-mounted translucent 50-round horizontal magazine + thumbhole bridge
          const topMag = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.028, 0.26), polymerMat);
          topMag.position.set(0, 0.054, -0.18);
          group.add(topMag);
          const thumbBridge = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.08, 0.08), polymerMat);
          thumbBridge.position.set(0, -0.06, 0.14);
          group.add(thumbBridge);
        } else if (weapon.id === 'kriss_vector') {
          // Distinctive Super-V forward angled magwell
          const vHousing = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.1), polymerMat);
          vHousing.rotation.x = 0.22;
          vHousing.position.set(0, -0.08, -0.14);
          group.add(vHousing);
          const extMag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.045), metalGreyMat);
          extMag.rotation.x = 0.22;
          extMag.position.set(0, -0.18, -0.16);
          group.add(extMag);
        } else {
          const mag = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.23, 0.046), metalGreyMat);
          mag.rotation.x = 0.22;
          const magZ = weapon.id === 'uzi' || weapon.id === 'mac10' ? 0.08 : -0.08;
          mag.position.set(0, -0.14, magZ);
          group.add(mag);

          if (weapon.id !== 'uzi' && weapon.id !== 'mac10') {
            const foregrip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.1, 10), polymerMat);
            foregrip.position.set(0, -0.07, -0.25);
            group.add(foregrip);
          }
        }

        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.085, 0.24), metalGreyMat);
        stock.position.set(0, -0.015, 0.22);
        group.add(stock);

        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.125, 0.052), polymerMat);
        grip.rotation.x = -0.28;
        grip.position.set(0, -0.1, 0.08);
        group.add(grip);

        muzzlePos = [0, 0.016, -0.52];
        ejectPos = [0.03, 0.02, -0.05];
        sightPos = [0, 0.086, -0.069];
        opticRearZ = -0.042;
        adsEyeRelief = 0.32;
        break;
      }

      case 'pistol': {
        // Glock 17 / Tactical Sidearm: CNC slide + rear serrations + crowned barrel + underbarrel tac-light + tritium 3-dot sights
        const slide = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.048, 0.25), metalDarkMat);
        slide.position.set(0, 0.024, -0.045);
        group.add(slide);

        // Rear CNC slide serrations
        for (let s = 0; s < 5; s++) {
          const serration = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.032, 0.005), metalGreyMat);
          serration.position.set(0, 0.024, 0.03 + s * 0.01);
          group.add(serration);
        }

        const ejectionPort = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.016, 0.058), accentMat);
        ejectionPort.position.set(0.011, 0.038, -0.045);
        group.add(ejectionPort);

        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.22), polymerMat);
        frame.position.set(0, -0.014, -0.035);
        group.add(frame);

        // Trigger Guard & Curved Trigger
        const tGuard = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.008, 0.068), polymerMat);
        tGuard.position.set(0, -0.052, -0.02);
        group.add(tGuard);
        const tFront = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.036, 0.008), polymerMat);
        tFront.position.set(0, -0.034, -0.052);
        group.add(tFront);
        const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.026, 0.01), accentMat);
        trigger.rotation.x = 0.28;
        trigger.position.set(0, -0.036, -0.015);
        group.add(trigger);

        // Underbarrel Picatinny rail + Tactical Weapon Flashlight with Glowing Glass Lens
        this.addPicatinnyRail(group, 0, -0.028, -0.145, -0.065, 0.028, metalGreyMat);

        const tacLight = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.078, 12), metalDarkMat);
        tacLight.rotation.x = Math.PI / 2;
        tacLight.position.set(0, -0.044, -0.115);
        group.add(tacLight);

        const lightLens = new THREE.Mesh(
          new THREE.CircleGeometry(0.012, 10),
          new THREE.MeshStandardMaterial({
            color: 0xdcf4ff,
            emissive: 0x99ddff,
            emissiveIntensity: 1.4,
            toneMapped: false,
          })
        );
        lightLens.rotation.y = Math.PI;
        lightLens.position.set(0, -0.044, -0.155);
        group.add(lightLens);

        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 12), accentMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0.02, -0.185);
        group.add(barrel);

        const pistolGripMat =
          weapon.id === 'm1911' || weapon.id === 'tt33'
            ? new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.72, metalness: 0.06 })
            : polymerMat;
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.135, 0.058), pistolGripMat);
        grip.rotation.x = -0.32;
        grip.position.set(0, -0.088, 0.042);
        group.add(grip);

        if (weapon.id === 'desert_eagle') {
          const longRib = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.038, 0.12), accentMat);
          longRib.position.set(0, 0.022, -0.17);
          group.add(longRib);
        }

        const magBase = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.018, 0.062), metalGreyMat);
        magBase.rotation.x = -0.32;
        magBase.position.set(0, -0.155, 0.066);
        group.add(magBase);

        // 3-Dot Glowing Green Tritium Sights (Dual Rear Notch + Front Post)
        const tritiumMat = new THREE.MeshStandardMaterial({
          color: 0x22ff66,
          emissive: 0x22ff66,
          emissiveIntensity: 2.4,
          toneMapped: false,
        });

        for (const side of [-1, 1]) {
          const rearPost = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.012), metalDarkMat);
          rearPost.position.set(side * 0.01, 0.054, 0.068);
          group.add(rearPost);

          const rearDot = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 6, 6), tritiumMat);
          rearDot.position.set(side * 0.01, 0.055, 0.075);
          group.add(rearDot);
        }

        const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.012, 0.012), metalDarkMat);
        frontPost.position.set(0, 0.054, -0.155);
        group.add(frontPost);

        const frontDot = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 6, 6), tritiumMat);
        frontDot.position.set(0, 0.056, -0.148);
        group.add(frontDot);

        muzzlePos = [0, 0.02, -0.22];
        ejectPos = [0.024, 0.038, -0.045];
        sightPos = [0, 0.0555, 0.075];
        opticRearZ = 0.08;
        adsEyeRelief = 0.34;
        break;
      }

      case 'rocket_launcher': {
        const oliveTubeMat = new THREE.MeshStandardMaterial({ color: 0x3f4c35, roughness: 0.68, metalness: 0.25 });
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 1.12, 16), oliveTubeMat);
        tube.rotation.x = Math.PI / 2;
        tube.position.set(0, 0.04, -0.3);
        group.add(tube);

        const heatShield = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.34, 16), furnitureMat);
        heatShield.rotation.x = Math.PI / 2;
        heatShield.position.set(0, 0.04, -0.2);
        group.add(heatShield);

        if (weapon.id === 'javelin') {
          const cluPod = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.22), polymerMat);
          cluPod.position.set(-0.08, 0.04, -0.22);
          group.add(cluPod);
          const frontCap = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.12, 16), polymerMat);
          frontCap.rotation.x = Math.PI / 2;
          frontCap.position.set(0, 0.04, -0.84);
          group.add(frontCap);
        } else {
          const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.24, 16), metalGreyMat);
          warhead.rotation.x = -Math.PI / 2;
          warhead.position.set(0, 0.04, -0.96);
          group.add(warhead);
        }

        const exhaust = new THREE.Mesh(
          new THREE.ConeGeometry(weapon.id === 'at4' || weapon.id === 'carl_gustaf' ? 0.105 : 0.09, 0.18, 16),
          metalDarkMat
        );
        exhaust.rotation.x = Math.PI / 2;
        exhaust.position.set(0, 0.04, 0.35);
        group.add(exhaust);

        const frontGrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.05), metalDarkMat);
        frontGrip.position.set(0, -0.09, -0.22);
        group.add(frontGrip);

        const rearGrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.05), metalDarkMat);
        rearGrip.position.set(0, -0.09, 0.1);
        group.add(rearGrip);

        const sight = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.095, 14, 1, true), hollowOpticTubeMat);
        sight.rotation.x = Math.PI / 2;
        sight.position.set(-0.072, 0.08, -0.25);
        group.add(sight);

        const pgoRing = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0028, 8, 14), accentMat);
        pgoRing.position.set(-0.072, 0.08, -0.202);
        group.add(pgoRing);

        const pgoLens = new THREE.Mesh(new THREE.CircleGeometry(0.016, 14), opticLensMat);
        pgoLens.renderOrder = 2;
        pgoLens.position.set(-0.072, 0.08, -0.205);
        group.add(pgoLens);

        if (isViewModel) {
          const pgoReticle = new THREE.Mesh(
            new THREE.PlaneGeometry(0.02, 0.02),
            new THREE.MeshBasicMaterial({
              map: ProceduralTextures.getHolographicReticleTexture(),
              color: new THREE.Color(0xff9f1a).multiplyScalar(2.2),
              transparent: true,
              opacity: 0.92,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              side: THREE.DoubleSide,
              toneMapped: false,
            })
          );
          pgoReticle.renderOrder = 3;
          pgoReticle.position.set(-0.072, 0.08, -0.203);
          group.add(pgoReticle);
        }

        muzzlePos = [0, 0.04, -1.08];
        ejectPos = null;
        sightPos = [-0.072, 0.08, -0.203];
        opticRearZ = -0.20;
        adsEyeRelief = 0.30;
        break;
      }

      case 'grenade_launcher': {
        ejectPos = null;
        if (weapon.id === 'milkor_mgl') {
          // Milkor MGL 6-shot revolving 40mm launcher
          const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.09, 0.34), metalDarkMat);
          receiver.position.set(0, -0.005, -0.06);
          group.add(receiver);

          // 6-Round Revolving Drum Cylinder
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.16, 18), metalGreyMat);
          drum.rotation.x = Math.PI / 2;
          drum.position.set(0, 0.01, -0.12);
          group.add(drum);

          for (let c = 0; c < 6; c++) {
            const ang = (c / 6) * Math.PI * 2;
            const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.164, 10), brassMat);
            chamber.rotation.x = Math.PI / 2;
            chamber.position.set(Math.cos(ang) * 0.044, 0.01 + Math.sin(ang) * 0.044, -0.12);
            group.add(chamber);
          }

          // Heavy 40mm barrel + vented shroud + quad rail
          const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.34, 16), metalDarkMat);
          barrel.rotation.x = Math.PI / 2;
          barrel.position.set(0, 0.02, -0.42);
          group.add(barrel);

          const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.064, 0.24), polymerMat);
          shroud.position.set(0, 0.018, -0.35);
          group.add(shroud);

          this.addPicatinnyRail(group, 0, 0.092, -0.26, 0.02, 0.036, accentMat);
          this.addHolographicSight(group, 0.122, -0.08, metalDarkMat, metalGreyMat, holoGlassMat);

          const foregrip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.11, 10), polymerMat);
          foregrip.position.set(0, -0.072, -0.35);
          group.add(foregrip);

          const grip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.13, 0.058), polymerMat);
          grip.rotation.x = -0.3;
          grip.position.set(0, -0.105, 0.08);
          group.add(grip);

          const stock = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.11, 0.24), metalGreyMat);
          stock.position.set(0, -0.015, 0.25);
          group.add(stock);

          muzzlePos = [0, 0.02, -0.60];
          sightPos = [0, 0.124, -0.069];
          opticRearZ = -0.042;
          adsEyeRelief = 0.34;
        } else {
          // M79 Break-Action 40mm "Thumper"
          const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.072, 0.24), metalDarkMat);
          receiver.position.set(0, 0.005, -0.04);
          group.add(receiver);

          const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.42, 16), metalGreyMat);
          barrel.rotation.x = Math.PI / 2;
          barrel.position.set(0, 0.02, -0.38);
          group.add(barrel);

          const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.03, 14), metalDarkMat);
          bore.rotation.x = Math.PI / 2;
          bore.position.set(0, 0.02, -0.585);
          group.add(bore);

          const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.048, 0.24), furnitureMat);
          handguard.position.set(0, -0.018, -0.28);
          group.add(handguard);

          const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.115, 0.34), furnitureMat);
          stock.rotation.x = 0.1;
          stock.position.set(0, -0.045, 0.2);
          group.add(stock);

          // Ladder leaf rear sight + front post
          const ladderBase = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.048, 0.014), metalDarkMat);
          ladderBase.position.set(0, 0.074, -0.14);
          group.add(ladderBase);

          const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.026, 0.014), accentMat);
          frontPost.position.set(0, 0.058, -0.55);
          group.add(frontPost);

          muzzlePos = [0, 0.02, -0.61];
          sightPos = [0, 0.088, -0.14];
          opticRearZ = -0.13;
          adsEyeRelief = 0.38;
        }
        break;
      }

      case 'melee': {
        ejectPos = null;
        if (weapon.id === 'tactical_hatchet') {
          const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.42, 10), polymerMat);
          haft.rotation.x = Math.PI / 2;
          haft.position.set(0, 0, -0.06);
          group.add(haft);

          const gripWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.14, 10), metalGreyMat);
          gripWrap.rotation.x = Math.PI / 2;
          gripWrap.position.set(0, 0, 0.08);
          group.add(gripWrap);

          const axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.14, 0.15), metalDarkMat);
          axeHead.position.set(0, 0.04, -0.24);
          group.add(axeHead);

          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.075, 6), metalDarkMat);
          spike.rotation.x = Math.PI / 2;
          spike.position.set(0, -0.03, -0.24);
          group.add(spike);

          const edge = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.16, 0.04), accentMat);
          edge.position.set(0, 0.08, -0.29);
          group.add(edge);
        } else if (weapon.id === 'folding_shovel') {
          const dGrip = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.01, 8, 12), polymerMat);
          dGrip.position.set(0, 0, 0.19);
          group.add(dGrip);

          const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.42, 10), metalDarkMat);
          handle.rotation.x = Math.PI / 2;
          handle.position.set(0, 0, -0.03);
          group.add(handle);

          const lockCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.055, 12), metalGreyMat);
          lockCollar.rotation.x = Math.PI / 2;
          lockCollar.position.set(0, 0, -0.23);
          group.add(lockCollar);

          const spade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.015, 0.18), metalDarkMat);
          spade.position.set(0, 0.01, -0.34);
          group.add(spade);

          const spadeTip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.075, 4), accentMat);
          spadeTip.rotation.x = -Math.PI / 2;
          spadeTip.rotation.z = Math.PI / 4;
          spadeTip.scale.set(1, 1, 0.22);
          spadeTip.position.set(0, 0.01, -0.45);
          group.add(spadeTip);
        } else if (weapon.id === 'crowbar') {
          const crowbarMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, metalness: 0.72, roughness: 0.38 });
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.54, 8), crowbarMat);
          bar.rotation.x = Math.PI / 2;
          bar.position.set(0, 0, -0.1);
          group.add(bar);

          const gripBand = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8), polymerMat);
          gripBand.rotation.x = Math.PI / 2;
          gripBand.position.set(0, 0, 0.08);
          group.add(gripBand);

          const hook = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.09, 0.09), accentMat);
          hook.position.set(0, 0.03, -0.38);
          group.add(hook);

          const chiselTail = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, 0.06), accentMat);
          chiselTail.rotation.x = 0.25;
          chiselTail.position.set(0, -0.01, 0.19);
          group.add(chiselTail);
        } else if (weapon.id === 'katana' || weapon.id === 'wakizashi' || weapon.id === 'tanto') {
          const isKatana = weapon.id === 'katana';
          const isWakizashi = weapon.id === 'wakizashi';
          const bladeLen = isKatana ? 0.78 : isWakizashi ? 0.52 : 0.30;
          const hiltLen = isKatana ? 0.24 : isWakizashi ? 0.18 : 0.13;

          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.032, bladeLen), accentMat);
          blade.position.set(0, 0.02, -bladeLen * 0.5 - 0.02);
          group.add(blade);

          const mune = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, bladeLen * 0.96), metalDarkMat);
          mune.position.set(0, 0.034, -bladeLen * 0.5 - 0.02);
          group.add(mune);

          const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.01, 16), brassMat);
          tsuba.rotation.x = Math.PI / 2;
          tsuba.position.set(0, 0.018, -0.01);
          group.add(tsuba);

          const tsuka = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.034, hiltLen), polymerMat);
          tsuka.position.set(0, 0.012, hiltLen * 0.5);
          group.add(tsuka);

          const kashira = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.036, 0.018), brassMat);
          kashira.position.set(0, 0.012, hiltLen + 0.008);
          group.add(kashira);
        } else if (weapon.id === 'kukri' || weapon.id === 'kora') {
          const isKora = weapon.id === 'kora';
          const baseBlade = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.048, isKora ? 0.36 : 0.24), accentMat);
          baseBlade.position.set(0, 0.02, isKora ? -0.19 : -0.13);
          group.add(baseBlade);

          const bellyBlade = new THREE.Mesh(
            new THREE.BoxGeometry(0.011, isKora ? 0.105 : 0.072, isKora ? 0.24 : 0.18),
            accentMat
          );
          bellyBlade.rotation.x = -0.18;
          bellyBlade.position.set(0, 0.004, isKora ? -0.44 : -0.30);
          group.add(bellyBlade);

          const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.056, 0.024), brassMat);
          bolster.position.set(0, 0.018, -0.005);
          group.add(bolster);

          const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.15, 10), furnitureMat);
          grip.rotation.x = Math.PI / 2;
          grip.position.set(0, 0.006, 0.08);
          group.add(grip);

          const discPommel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.016, 12), brassMat);
          discPommel.rotation.x = Math.PI / 2;
          discPommel.position.set(0, 0.006, 0.16);
          group.add(discPommel);
        } else if (weapon.id === 'khunda' || weapon.id === 'khadga' || weapon.id === 'dao') {
          const isDao = weapon.id === 'dao';
          const bladeLen = isDao ? 0.56 : 0.62;
          const bladeWidth = weapon.id === 'khunda' ? 0.075 : isDao ? 0.068 : 0.058;

          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.011, bladeWidth, bladeLen), accentMat);
          blade.position.set(0, 0.02, -bladeLen * 0.5 - 0.02);
          group.add(blade);

          const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, bladeLen * 0.72), metalDarkMat);
          fuller.position.set(0, 0.02, -bladeLen * 0.45 - 0.02);
          group.add(fuller);

          const guard = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.11, 0.024), brassMat);
          guard.position.set(0, 0.018, -0.01);
          group.add(guard);

          const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.19, 10), polymerMat);
          hilt.rotation.x = Math.PI / 2;
          hilt.position.set(0, 0.01, 0.095);
          group.add(hilt);

          const pommel = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.007, 8, 12), brassMat);
          pommel.position.set(0, 0.01, 0.2);
          group.add(pommel);
        } else if (weapon.id === 'machete' || weapon.id === 'bolo') {
          const isBolo = weapon.id === 'bolo';
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.009, isBolo ? 0.072 : 0.058, 0.44), metalGreyMat);
          blade.position.set(0, 0.02, -0.24);
          group.add(blade);

          const spine = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.014, 0.44), metalDarkMat);
          spine.position.set(0, 0.046, -0.24);
          group.add(spine);

          const handle = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.04, 0.15), polymerMat);
          handle.position.set(0, 0.01, 0.06);
          group.add(handle);
        } else {
          // Combat Knife / M9 Bayonet
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.056, 0.34), accentMat);
          blade.position.set(0, 0.02, -0.17);
          group.add(blade);

          const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.016, 0.22), metalDarkMat);
          fuller.position.set(0, 0.02, -0.14);
          group.add(fuller);

          const guard = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.088, 0.022), metalDarkMat);
          guard.position.set(0, 0.02, 0.01);
          group.add(guard);

          const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.021, 0.16, 12), polymerMat);
          hilt.rotation.x = Math.PI / 2;
          hilt.position.set(0, 0, 0.1);
          group.add(hilt);

          const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.022, 12), accentMat);
          pommel.rotation.x = Math.PI / 2;
          pommel.position.set(0, 0, 0.19);
          group.add(pommel);
        }
        break;
      }

      // Assault Rifles (M4A1, AK-103, HK416, SCAR-L, FAMAS)
      default: {
        const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.092, 0.44), metalDarkMat);
        receiver.position.set(0, 0, -0.06);
        group.add(receiver);

        // Ejection port, dust cover, brass deflector, charging handle & forward assist
        const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.082), accentMat);
        bolt.position.set(0.022, 0.018, -0.06);
        group.add(bolt);

        const brassDeflector = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.028, 0.028), metalGreyMat);
        brassDeflector.position.set(0.032, 0.02, 0.0);
        group.add(brassDeflector);

        const chargingHandle = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.014, 0.026), accentMat);
        chargingHandle.position.set(0, 0.038, 0.148);
        group.add(chargingHandle);

        // Quad-rail handguard + Top full-length Picatinny 1913 rail
        const handguard = new THREE.Mesh(
          new THREE.BoxGeometry(0.052, 0.062, 0.34),
          isWoodWeapon ? furnitureMat : metalGreyMat
        );
        handguard.position.set(0, 0.01, -0.42);
        group.add(handguard);

        this.addPicatinnyRail(group, 0, 0.048, -0.58, 0.13, 0.034, metalGreyMat);

        // Tactical Vertical Foregrip + Side PEQ-15 Laser Module with glowing red IR emitter dot
        const foregrip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.1, 10), polymerMat);
        foregrip.position.set(0, -0.068, -0.42);
        group.add(foregrip);

        const peqLaser = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.08), polymerMat);
        peqLaser.position.set(0.038, 0.015, -0.48);
        group.add(peqLaser);

        const peqLens = new THREE.Mesh(
          new THREE.SphereGeometry(0.004, 6, 6),
          new THREE.MeshStandardMaterial({
            color: 0xff2222,
            emissive: 0xff1111,
            emissiveIntensity: 2.0,
            toneMapped: false,
          })
        );
        peqLens.position.set(0.042, 0.018, -0.52);
        group.add(peqLens);

        // Gas Block + Front Sight Post + Free-Float Barrel + Slotted Birdcage Flash Hider
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.38, 14), metalDarkMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0.015, -0.73);
        group.add(barrel);

        const gasBlock = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.048, 0.036), metalGreyMat);
        gasBlock.position.set(0, 0.025, -0.62);
        group.add(gasBlock);

        const flashHider = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.017, 0.068, 12), accentMat);
        flashHider.rotation.x = Math.PI / 2;
        flashHider.position.set(0, 0.015, -0.94);
        group.add(flashHider);

        // Ribbed 30-Round Magazine (Bullpups place mag behind grip!) + Pistol Grip + Buffer Tube + Adjustable Stock
        const isBullpupAr = weapon.id === 'famas' || weapon.id === 'aug_a3' || weapon.id === 'qbz95';
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.075), isWoodWeapon ? furnitureMat : metalGreyMat);
        mag.rotation.x = isBullpupAr ? -0.14 : 0.24;
        mag.position.set(0, -0.13, isBullpupAr ? 0.22 : -0.14);
        group.add(mag);

        if (isBullpupAr) {
          const carryRail = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.028, 0.28), metalDarkMat);
          carryRail.position.set(0, 0.056, -0.12);
          group.add(carryRail);
        }

        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.14, 0.06), furnitureMat);
        grip.rotation.x = -0.3;
        grip.position.set(0, -0.11, 0.08);
        group.add(grip);

        const buffer = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 12), metalDarkMat);
        buffer.rotation.x = Math.PI / 2;
        buffer.position.set(0, 0.02, 0.24);
        group.add(buffer);

        const buttstock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.12, 0.2), furnitureMat);
        buttstock.position.set(0, -0.02, 0.32);
        group.add(buttstock);

        // Glowing EOTech Holographic Sight centered cleanly on top Picatinny rail
        this.addHolographicSight(group, 0.086, -0.08, metalDarkMat, metalGreyMat, holoGlassMat);

        muzzlePos = [0, 0.015, -0.98];
        ejectPos = [0.034, 0.022, -0.06];
        sightPos = [0, 0.088, -0.069];
        opticRearZ = -0.042;
        adsEyeRelief = 0.32;
        break;
      }
    }

    // Attach exact VFX & ADS Sight anchors for muzzle flash, shell ejection, and scope alignment
    const muzzleAnchor = new THREE.Object3D();
    muzzleAnchor.name = 'muzzle_point';
    muzzleAnchor.position.set(muzzlePos[0], muzzlePos[1], muzzlePos[2]);
    group.add(muzzleAnchor);

    const sightAnchor = new THREE.Object3D();
    sightAnchor.name = 'sight_point';
    sightAnchor.position.set(sightPos[0], sightPos[1], sightPos[2]);
    group.add(sightAnchor);
    group.userData.adsEyeRelief = adsEyeRelief;
    group.userData.opticRearZ = opticRearZ;

    if (ejectPos) {
      const ejectAnchor = new THREE.Object3D();
      ejectAnchor.name = 'ejection_port';
      ejectAnchor.position.set(ejectPos[0], ejectPos[1], ejectPos[2]);
      group.add(ejectAnchor);
    }

    if (isViewModel) {
      this.addViewModelArms(group, weapon.category, camo);
    }

    group.scale.set(scale, scale, scale);
    return group;
  }
}

