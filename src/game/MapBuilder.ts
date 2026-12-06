import * as THREE from 'three';
import { MapId, LootItemNetwork, DestructibleObjectState, BunkerDoorState, BunkerChestState } from '../../shared/types.ts';
import { MAPS_CATALOG } from '../../shared/maps.ts';
import {
  getMapLayout,
  getSpiralConfig,
  isFoliageClearOnLayout,
  MapLayoutSpec,
} from '../../shared/mapLayouts.ts';
import { FOOD_CATALOG } from '../../shared/weapons.ts';
import { ProceduralTextures } from './ProceduralTextures.ts';
import {
  createAmmoBoxInstance,
  createAmmoBoxLargeInstance,
  createAmmoDropBoxInstance,
  createCoverCrateInstance,
  createDeathCrateInstance,
  createHealthBoxInstance,
  createKeycardInstance,
  createMedicinePouchInstance,
  createMilitaryTruckInstance,
  createMreRationInstance,
  createOilDrumInstance,
  createShipContainerInstance,
  createSupplyCrateInstance,
  createTireStackInstance,
  createWeaponDropCaseInstance,
  createWoodenMilitaryCrateInstance,
  createWoodenPalletStackInstance,
  isAmmoBoxLargeReady,
  isMilitaryTruckReady,
  isShipContainerReady,
  isTireStackReady,
  isWoodenMilitaryCrateReady,
  isWoodenPalletReady,
} from './PropModelLoader.ts';

/**
 * Realistic Map Builder for All 10 Distinct Environments
 * Modeled directly after the military bunker, urban ruins, and environmental asset reference boards:
 * - Weathered PBR concrete with formwork tie-holes & seam lines
 * - Burlap weave sandbag barricades & defensive obstacles
 * - Stenciled military supply crates & explosive hazard barrels
 * - Heavy blast doors with hydraulic pistons & caution warning stripes
 * - Tactical jersey barriers, catwalks, ladders & searchlight fixtures
 * - Distinct layouts, landmarks, sightlines, and cover density for all 10 maps
 */

export class MapBuilder {
  private static ensureAoUv2<T extends THREE.BufferGeometry>(geo: T): T {
    if (geo.attributes.uv && !geo.attributes.uv2) {
      geo.setAttribute('uv2', geo.attributes.uv);
    }
    return geo;
  }

  public static buildMap(
    mapId: MapId,
    scene: THREE.Scene,
    loot: LootItemNetwork[],
    destructibles: DestructibleObjectState[],
    bunkerState?: BunkerDoorState
  ): {
    colliders: THREE.Box3[];
    interactables: THREE.Object3D[];
    destructibleMeshes: Map<string, THREE.Object3D>;
    lootMeshes: Map<string, THREE.Object3D>;
    bunkerMesh?: THREE.Group;
  } {
    const colliders: THREE.Box3[] = [];
    const interactables: THREE.Object3D[] = [];
    const destructibleMeshes = new Map<string, THREE.Object3D>();
    const lootMeshes = new Map<string, THREE.Object3D>();

    const meta = MAPS_CATALOG[mapId] || MAPS_CATALOG['military_base'];
    const layout = getMapLayout(mapId, !!bunkerState?.isOpen);
    const isMobile =
      typeof navigator !== 'undefined' &&
      (/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches));
    const halfExtent = meta.halfExtent || 70;
    const wallHeight = meta.wallHeight || 8;
    const groundSize = Math.max(180, halfExtent * 2 + 44);
    const groundRepeat = Math.round(groundSize / 8);

    // Atmospheric Sky Dome (0 external URLs)
    const skyTex = ProceduralTextures.getSkyDomeTexture(meta.skyColor, meta.fogColor);
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(260, halfExtent * 2.8), 32, 20),
      new THREE.MeshBasicMaterial({
        map: skyTex,
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      })
    );
    skyDome.name = 'sky_dome';
    scene.add(skyDome);

    // Cached PBR Textures (Albedo + Sobel Normal + Roughness + Metalness + AO)
    const groundTex = ProceduralTextures.getGroundTexture();
    groundTex.repeat.set(groundRepeat, groundRepeat);
    const groundNormal = ProceduralTextures.getGroundNormalMap();
    groundNormal.repeat.set(groundRepeat, groundRepeat);
    const groundRoughness = ProceduralTextures.getGroundRoughnessMap();
    groundRoughness.repeat.set(groundRepeat, groundRepeat);
    const groundAo = ProceduralTextures.getGroundAoMap();
    groundAo.repeat.set(groundRepeat, groundRepeat);

    const dirtTrackTex = ProceduralTextures.getDirtTrackTexture();
    dirtTrackTex.repeat.set(1, 14);
    const dirtTrackNormal = ProceduralTextures.getDirtTrackNormalMap();
    dirtTrackNormal.repeat.set(1, 14);
    const dirtTrackRoughness = ProceduralTextures.getDirtTrackRoughnessMap();
    dirtTrackRoughness.repeat.set(1, 14);
    const dirtTrackAo = ProceduralTextures.getDirtTrackAoMap();
    dirtTrackAo.repeat.set(1, 14);

    const asphaltTex = ProceduralTextures.getAsphaltTexture();
    asphaltTex.repeat.set(1, 16);
    const asphaltNormal = ProceduralTextures.getAsphaltNormalMap();
    asphaltNormal.repeat.set(1, 16);
    const asphaltRoughness = ProceduralTextures.getAsphaltRoughnessMap();
    asphaltRoughness.repeat.set(1, 16);
    const asphaltAo = ProceduralTextures.getAsphaltAoMap();
    asphaltAo.repeat.set(1, 16);

    const concreteTex = ProceduralTextures.getConcreteTexture();
    concreteTex.repeat.set(4, 4);
    const concreteNormal = ProceduralTextures.getConcreteNormalMap();
    concreteNormal.repeat.set(4, 4);
    const concreteRoughness = ProceduralTextures.getConcreteRoughnessMap();
    concreteRoughness.repeat.set(4, 4);
    const concreteAo = ProceduralTextures.getConcreteAoMap();
    concreteAo.repeat.set(4, 4);

    const sandbagTex = ProceduralTextures.getSandbagTexture();
    sandbagTex.repeat.set(2, 2);
    const sandbagNormal = ProceduralTextures.getSandbagNormalMap();
    sandbagNormal.repeat.set(2, 2);
    const sandbagRoughness = ProceduralTextures.getSandbagRoughnessMap();
    sandbagRoughness.repeat.set(2, 2);
    const sandbagAo = ProceduralTextures.getSandbagAoMap();
    sandbagAo.repeat.set(2, 2);

    const woodTex = ProceduralTextures.getWoodTexture();
    const woodNormal = ProceduralTextures.getWoodNormalMap();
    const crateTex = ProceduralTextures.getCrateTexture();
    const crateNormal = ProceduralTextures.getCrateNormalMap();
    const crateRoughness = ProceduralTextures.getCrateRoughnessMap();
    const crateMetalness = ProceduralTextures.getCrateMetalnessMap();
    const crateAo = ProceduralTextures.getCrateAoMap();

    const hazardTex = ProceduralTextures.getHazardTexture();
    const hazardRoughness = ProceduralTextures.getHazardRoughnessMap();

    const metalTex = ProceduralTextures.getRustedMetalTexture();
    metalTex.repeat.set(2, 2);
    const metalNormal = ProceduralTextures.getRustedMetalNormalMap();
    metalNormal.repeat.set(2, 2);
    const metalRoughness = ProceduralTextures.getRustedMetalRoughnessMap();
    metalRoughness.repeat.set(2, 2);
    const metalMetalness = ProceduralTextures.getRustedMetalMetalnessMap();
    metalMetalness.repeat.set(2, 2);
    const metalAo = ProceduralTextures.getRustedMetalAoMap();
    metalAo.repeat.set(2, 2);

    const brickTex = ProceduralTextures.getBrickTexture();
    brickTex.repeat.set(3, 2);
    const brickNormal = ProceduralTextures.getBrickNormalMap();
    brickNormal.repeat.set(3, 2);
    const brickAo = ProceduralTextures.getBrickAoMap();
    brickAo.repeat.set(3, 2);

    // Realistic PBR Materials
    const isSnowMap = mapId === 'snow_base';
    const groundColorHex = parseInt(meta.groundColor.replace('#', '0x'));
    const groundMat = new THREE.MeshStandardMaterial({
      color: groundColorHex,
      map: groundTex,
      normalMap: groundNormal,
      normalScale: new THREE.Vector2(isSnowMap ? 1.1 : 0.9, isSnowMap ? 1.1 : 0.9),
      roughnessMap: groundRoughness,
      roughness: isSnowMap ? 0.98 : 0.92,
      metalness: isSnowMap ? 0.0 : 0.04,
      aoMap: groundAo,
      aoMapIntensity: isSnowMap ? 0.85 : 0.65,
      envMapIntensity: isSnowMap ? 0.22 : 0.65,
    });

    const concreteMat = new THREE.MeshStandardMaterial({
      map: concreteTex,
      normalMap: concreteNormal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: concreteRoughness,
      roughness: 0.9,
      metalness: 0.06,
      aoMap: concreteAo,
      aoMapIntensity: 0.78,
      envMapIntensity: isSnowMap ? 0.32 : 0.68,
    });

    const sandbagMat = new THREE.MeshStandardMaterial({
      map: sandbagTex,
      normalMap: sandbagNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: sandbagRoughness,
      roughness: 0.92,
      metalness: 0.03,
      aoMap: sandbagAo,
      aoMapIntensity: 0.78,
    });

    const crateMat = new THREE.MeshStandardMaterial({
      map: crateTex,
      normalMap: crateNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: crateRoughness,
      metalnessMap: crateMetalness,
      roughness: 0.82,
      metalness: 0.85,
      aoMap: crateAo,
      aoMapIntensity: 0.75,
    });

    const woodBarricadeMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      normalMap: woodNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.82,
      metalness: 0.05,
      aoMap: crateAo,
      aoMapIntensity: 0.55,
    });

    const hazardMat = new THREE.MeshStandardMaterial({
      map: hazardTex,
      roughnessMap: hazardRoughness,
      roughness: 0.52,
      metalness: 0.38,
      aoMap: concreteAo,
      aoMapIntensity: 0.45,
    });

    const darkMetalMat = new THREE.MeshStandardMaterial({
      map: metalTex,
      normalMap: metalNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: metalRoughness,
      metalnessMap: metalMetalness,
      roughness: 0.78,
      metalness: 0.92,
      aoMap: metalAo,
      aoMapIntensity: 0.72,
      envMapIntensity: 1.15,
    });

    const steelGrateMat = new THREE.MeshStandardMaterial({
      color: 0x3a3e42,
      normalMap: metalNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: metalRoughness,
      metalnessMap: metalMetalness,
      roughness: 0.48,
      metalness: 0.94,
      aoMap: metalAo,
      aoMapIntensity: 0.65,
      envMapIntensity: 1.25,
    });

    const brickMat = new THREE.MeshStandardMaterial({
      map: brickTex,
      normalMap: brickNormal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughness: 0.88,
      metalness: 0.04,
      aoMap: brickAo,
      aoMapIntensity: 0.78,
    });

    // 1. Terrain Ground Plane (keep interior compound flat at y=0 across all 10 large maps so all floors, ramps, trucks & chests sit flush)
    const groundSegments = isMobile ? 28 : 52;
    const groundGeo = this.ensureAoUv2(new THREE.PlaneGeometry(groundSize, groundSize, groundSegments, groundSegments));
    const posAttr = groundGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      if (Math.abs(vx) > halfExtent + 2 || Math.abs(vy) > halfExtent + 2) {
        const berm = Math.sin(vx * 0.08) * Math.cos(vy * 0.08) * 0.75 + 0.35;
        posAttr.setZ(i, berm);
      }
    }
    groundGeo.computeVertexNormals();
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Dynamic Roads & Tracks from MapLayoutSpec (unique roadway network per map)
    for (const seg of layout.roads) {
      const surface = seg.surface || 'asphalt';
      const baseMat =
        surface === 'dirt'
          ? new THREE.MeshStandardMaterial({
              color: mapId === 'snow_base' ? 0x9aa9b8 : 0xffffff,
              map: dirtTrackTex,
              normalMap: dirtTrackNormal,
              normalScale: new THREE.Vector2(1.0, 1.0),
              roughnessMap: dirtTrackRoughness,
              roughness: 0.88,
              metalness: 0.03,
              aoMap: dirtTrackAo,
              aoMapIntensity: 0.75,
              polygonOffset: true,
              polygonOffsetFactor: -1,
              polygonOffsetUnits: -1,
            })
          : surface === 'grate'
          ? steelGrateMat
          : surface === 'concrete'
          ? concreteMat
          : new THREE.MeshStandardMaterial({
              map: asphaltTex,
              normalMap: asphaltNormal,
              normalScale: new THREE.Vector2(1.0, 1.0),
              roughnessMap: asphaltRoughness,
              roughness: 0.84,
              metalness: 0.08,
              aoMap: asphaltAo,
              aoMapIntensity: 0.72,
              polygonOffset: true,
              polygonOffsetFactor: -1,
              polygonOffsetUnits: -1,
            });
      const segGeo = this.ensureAoUv2(new THREE.PlaneGeometry(seg.w, seg.d));
      const segMesh = new THREE.Mesh(segGeo, baseMat);
      segMesh.rotation.x = -Math.PI / 2;
      if (seg.rotY) segMesh.rotation.z = seg.rotY;
      segMesh.position.set(seg.x, surface === 'dirt' ? 0.028 : 0.036, seg.z);
      segMesh.receiveShadow = true;
      scene.add(segMesh);
    }

    // 2. Perimeter Concrete Security Walls
    const perimeterGroup = new THREE.Group();
    const boundaryDist = halfExtent;
    const wallSpan = halfExtent * 2 + 4;

    const wallGeoX = this.ensureAoUv2(new THREE.BoxGeometry(wallSpan, wallHeight, 4));
    const wallGeoZ = this.ensureAoUv2(new THREE.BoxGeometry(4, wallHeight, wallSpan));

    const northWall = new THREE.Mesh(wallGeoX, concreteMat);
    northWall.position.set(0, wallHeight / 2, -boundaryDist);
    northWall.receiveShadow = true;
    perimeterGroup.add(northWall);
    colliders.push(new THREE.Box3().setFromObject(northWall));

    const southWall = new THREE.Mesh(wallGeoX, concreteMat);
    southWall.position.set(0, wallHeight / 2, boundaryDist);
    southWall.receiveShadow = true;
    perimeterGroup.add(southWall);
    colliders.push(new THREE.Box3().setFromObject(southWall));

    const eastWall = new THREE.Mesh(wallGeoZ, concreteMat);
    eastWall.position.set(boundaryDist, wallHeight / 2, 0);
    eastWall.receiveShadow = true;
    perimeterGroup.add(eastWall);
    colliders.push(new THREE.Box3().setFromObject(eastWall));

    const westWall = new THREE.Mesh(wallGeoZ, concreteMat);
    westWall.position.set(-boundaryDist, wallHeight / 2, 0);
    westWall.receiveShadow = true;
    perimeterGroup.add(westWall);
    colliders.push(new THREE.Box3().setFromObject(westWall));

    scene.add(perimeterGroup);

    // 3. Central Fortified Walkable Bunker Complex driven dynamically from layout.bunkerBounds
    const bb = layout.bunkerBounds;
    const bCenterX = (bb.minX + bb.maxX) / 2;
    const bCenterZ = (bb.minZ + bb.maxZ) / 2;
    const bFrontZ = bb.maxZ - 0.6;
    const bBackZ = bb.minZ + 0.6;
    const bWidth = 22;
    const bDepth = 22;
    const bHalfW = 11;
    const bWingW = 8.6;
    const bWingX = 6.7;
    const doorClosedY = 2.2;
    const doorOpenY = 6.4;

    const bunkerGroup = new THREE.Group();
    bunkerGroup.name = 'bunker_complex';

    // Walkable Interior Bunker Floor Plate (top at Y = 0.2)
    const bunkerFloor = new THREE.Mesh(
      this.ensureAoUv2(new THREE.BoxGeometry(bWidth - 0.8, 0.2, bDepth - 0.8)),
      steelGrateMat
    );
    bunkerFloor.position.set(bCenterX, 0.1, bCenterZ);
    bunkerFloor.receiveShadow = true;
    bunkerGroup.add(bunkerFloor);

    // Concrete Ceiling Slab Overhead
    const bunkerRoof = new THREE.Mesh(
      this.ensureAoUv2(new THREE.BoxGeometry(bWidth + 1.2, 0.8, bDepth + 1.2)),
      concreteMat
    );
    bunkerRoof.position.set(bCenterX, 5.7, bCenterZ);
    bunkerRoof.castShadow = true;
    bunkerRoof.receiveShadow = true;
    bunkerGroup.add(bunkerRoof);
    colliders.push(new THREE.Box3().setFromObject(bunkerRoof));

    // North (Back) Fortified Concrete Wall
    const backWall = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(bWidth, 5.8, 1.2)), concreteMat);
    backWall.position.set(bCenterX, 2.9, bBackZ);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    bunkerGroup.add(backWall);
    colliders.push(new THREE.Box3().setFromObject(backWall));

    // West (Left) Reinforced Wall
    const leftWall = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(1.2, 5.8, bDepth)), concreteMat);
    leftWall.position.set(bCenterX - bHalfW + 0.6, 2.9, bCenterZ);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    bunkerGroup.add(leftWall);
    colliders.push(new THREE.Box3().setFromObject(leftWall));

    // East (Right) Reinforced Wall
    const rightWall = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(1.2, 5.8, bDepth)), concreteMat);
    rightWall.position.set(bCenterX + bHalfW - 0.6, 2.9, bCenterZ);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    bunkerGroup.add(rightWall);
    colliders.push(new THREE.Box3().setFromObject(rightWall));

    // South (Front) Entrance Wall - Left & Right Wings
    const frontWallLeft = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(bWingW, 5.8, 1.2)), concreteMat);
    frontWallLeft.position.set(bCenterX - bWingX, 2.9, bFrontZ);
    frontWallLeft.castShadow = true;
    frontWallLeft.receiveShadow = true;
    bunkerGroup.add(frontWallLeft);
    colliders.push(new THREE.Box3().setFromObject(frontWallLeft));

    const frontWallRight = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(bWingW, 5.8, 1.2)), concreteMat);
    frontWallRight.position.set(bCenterX + bWingX, 2.9, bFrontZ);
    frontWallRight.castShadow = true;
    frontWallRight.receiveShadow = true;
    bunkerGroup.add(frontWallRight);
    colliders.push(new THREE.Box3().setFromObject(frontWallRight));

    // Entrance Overhead Lintel Arch with worn hazard caution stripes
    const doorWidth = 5.2;
    const doorArch = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(doorWidth, 1.5, 1.35)), hazardMat);
    doorArch.position.set(bCenterX, 5.05, bFrontZ);
    doorArch.castShadow = true;
    bunkerGroup.add(doorArch);
    colliders.push(new THREE.Box3().setFromObject(doorArch));

    // Exterior "B-3" Stencil Sign Plaque on Left Entrance Wall
    const signPlaque = new THREE.Mesh(
      this.ensureAoUv2(new THREE.PlaneGeometry(2.2, 2.2)),
      new THREE.MeshStandardMaterial({
        map: ProceduralTextures.getBunkerSignTexture(),
        roughness: 0.78,
        metalness: 0.18,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    signPlaque.position.set(bCenterX - 4.8, 3.2, bFrontZ + 0.65);
    bunkerGroup.add(signPlaque);

    // Heavy Armored Blast Door (Slides vertically into ceiling recess)
    const blastDoor = new THREE.Mesh(
      this.ensureAoUv2(new THREE.BoxGeometry(4.8, 4.4, 0.5)),
      darkMetalMat
    );
    blastDoor.position.set(bCenterX, bunkerState?.isOpen ? doorOpenY : doorClosedY, bFrontZ);
    blastDoor.name = 'bunker_door';
    blastDoor.userData.closedY = doorClosedY;
    blastDoor.userData.openY = doorOpenY;
    blastDoor.castShadow = true;
    bunkerGroup.add(blastDoor);

    const doorColliderBox = new THREE.Box3();
    if (!bunkerState?.isOpen) {
      doorColliderBox.setFromObject(blastDoor);
      colliders.push(doorColliderBox);
    }
    (blastDoor as any).colliderBox = doorColliderBox;

    // Hydraulic Pistons & Guide Rail Columns
    const pistonX = 2.45;
    const pistonL = new THREE.Mesh(this.ensureAoUv2(new THREE.CylinderGeometry(0.1, 0.1, 4.4)), darkMetalMat);
    pistonL.position.set(bCenterX - pistonX, 2.2, bFrontZ + 0.35);
    bunkerGroup.add(pistonL);
    const pistonR = pistonL.clone();
    pistonR.position.x = bCenterX + pistonX;
    bunkerGroup.add(pistonR);

    // Keypad Access Terminal next to blast door
    const keypad = new THREE.Group();
    keypad.name = 'bunker_keypad';
    (keypad as any).interactiveType = 'bunker_code';

    const keypadHousing = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(0.55, 0.85, 0.22)), darkMetalMat);
    keypadHousing.castShadow = true;
    keypad.add(keypadHousing);

    const keypadScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.28, 0.05),
      new THREE.MeshStandardMaterial({
        color: bunkerState?.locked ? 0xcc2222 : 0x22cc44,
        emissive: bunkerState?.locked ? 0xff2222 : 0x22ff55,
        emissiveIntensity: 1.85,
        roughness: 0.2,
        toneMapped: false,
      })
    );
    keypadScreen.name = 'keypad_screen';
    keypadScreen.position.set(0, 0.22, 0.1);
    keypad.add(keypadScreen);

    const keypadButtons = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.38, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 })
    );
    keypadButtons.position.set(0, -0.15, 0.1);
    keypad.add(keypadButtons);

    keypad.position.set(bCenterX + 3.2, 1.65, bFrontZ + 0.72);
    bunkerGroup.add(keypad);
    interactables.push(keypad);

    // Atmospheric Interior Bunker Props & Multi-Source Practical Lighting
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 12),
      new THREE.MeshStandardMaterial({
        color: 0xffaa44,
        emissive: 0xff6600,
        emissiveIntensity: 2.6,
        toneMapped: false,
      })
    );
    bulb.position.set(bCenterX, 5.05, bCenterZ);
    bunkerGroup.add(bulb);

    const cage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.6, 8, 1, true),
      steelGrateMat
    );
    cage.position.set(bCenterX, 5.0, bCenterZ);
    bunkerGroup.add(cage);

    // Overhead Cool Fluorescent Hallway Strip Fixtures
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0xdff4ff,
      emissive: 0x99dcff,
      emissiveIntensity: 1.9,
      toneMapped: false,
    });
    for (const zOff of [-5.2, 5.2]) {
      const zStrip = bCenterZ + zOff;
      const stripHousing = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(3.4, 0.12, 0.28)), darkMetalMat);
      stripHousing.position.set(bCenterX, 5.2, zStrip);
      bunkerGroup.add(stripHousing);

      const stripTube = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.06, 0.18), stripMat);
      stripTube.position.set(bCenterX, 5.13, zStrip);
      bunkerGroup.add(stripTube);
    }

    const interiorLight = new THREE.PointLight(0xff842b, 3.0, 34, 1.4);
    interiorLight.position.set(bCenterX, 4.7, bCenterZ);
    bunkerGroup.add(interiorLight);

    if (!isMobile) {
      const consoleLight = new THREE.PointLight(0x32ecc2, 1.6, 20, 1.6);
      consoleLight.position.set(bCenterX, 3.0, bBackZ + 3.0);
      bunkerGroup.add(consoleLight);

      const doorFloodLight = new THREE.PointLight(0xffd79e, 1.4, 18, 1.5);
      doorFloodLight.position.set(bCenterX, 4.2, bFrontZ + 1.8);
      bunkerGroup.add(doorFloodLight);
    }

    // Server Racks on Back Wall
    const rackX = 7.5;
    const rackZ = bCenterZ - 6.5;
    const serverRack1 = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(2.0, 3.2, 1.0)), darkMetalMat);
    serverRack1.position.set(bCenterX - rackX, 1.6, rackZ);
    bunkerGroup.add(serverRack1);
    colliders.push(new THREE.Box3().setFromObject(serverRack1));

    const serverRack2 = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(2.0, 3.2, 1.0)), darkMetalMat);
    serverRack2.position.set(bCenterX + rackX, 1.6, rackZ);
    bunkerGroup.add(serverRack2);
    colliders.push(new THREE.Box3().setFromObject(serverRack2));

    // Central Holographic Tactical Planning Table
    const holoTable = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(3.0, 1.05, 1.8)), darkMetalMat);
    holoTable.position.set(bCenterX, 0.525, bCenterZ + 1.0);
    holoTable.castShadow = true;
    holoTable.receiveShadow = true;
    bunkerGroup.add(holoTable);
    colliders.push(new THREE.Box3().setFromObject(holoTable));

    const holoScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 1.4),
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.55,
        roughness: 0.2,
        toneMapped: false,
      })
    );
    holoScreen.rotation.x = -Math.PI / 2;
    holoScreen.position.set(bCenterX, 1.06, bCenterZ + 1.0);
    bunkerGroup.add(holoScreen);

    // Tactical Situation Map on Back Wall
    const mapScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 2.0),
      new THREE.MeshStandardMaterial({
        color: 0x11442c,
        emissive: 0x149958,
        emissiveIntensity: 1.5,
        roughness: 0.2,
        toneMapped: false,
      })
    );
    mapScreen.position.set(bCenterX, 2.85, bBackZ + 0.68);
    bunkerGroup.add(mapScreen);

    // 3b. Spawn World & Bunker Supply Chests (matching authoritative shared layout + live bunkerState)
    const chestEntries: Array<{ chest: BunkerChestState; isVault: boolean }> = [];
    if (bunkerState?.chests && Object.keys(bunkerState.chests).length > 0) {
      for (const chest of Object.values(bunkerState.chests)) {
        const isVault = chest.id.startsWith('chest_armory_');
        chestEntries.push({ chest, isVault });
      }
    } else {
      for (const wc of layout.worldChests) {
        chestEntries.push({
          isVault: false,
          chest: {
            id: wc.id,
            containerType: wc.containerType,
            zone: wc.zone,
            name: wc.containerType.replace('_', ' ').toUpperCase(),
            rarity: 'uncommon',
            isOpen: false,
            x: wc.x,
            y: wc.y,
            z: wc.z,
            rotY: wc.rotY,
          },
        });
      }
      for (const bc of layout.bunkerChests) {
        chestEntries.push({
          isVault: true,
          chest: {
            id: bc.id,
            containerType: bc.containerType,
            zone: bc.zone,
            name: 'Armory Vault Stash',
            rarity: 'legendary',
            isOpen: false,
            x: bc.x,
            y: bc.y,
            z: bc.z,
            rotY: bc.rotY,
          },
        });
      }
    }

    for (const { chest, isVault } of chestEntries) {
      const { chestGroup, collider } = MapBuilder.buildSupplyChest(
        chest,
        crateMat,
        darkMetalMat,
        hazardMat,
        chest.rotY || 0
      );
      if (isVault) {
        bunkerGroup.add(chestGroup);
      } else {
        scene.add(chestGroup);
      }
      interactables.push(chestGroup);
      colliders.push(collider);
    }

    scene.add(bunkerGroup);

    // 4. Batched Concrete Jersey Barriers (InstancedMesh for mobile 60 FPS)
    const jerseyPositions = layout.jerseys;

    const barrierBaseGeo = this.ensureAoUv2(new THREE.BoxGeometry(3.2, 0.9, 0.7));
    const barrierStripeGeo = this.ensureAoUv2(new THREE.BoxGeometry(3.22, 0.25, 0.72));
    const barrierBaseInst = new THREE.InstancedMesh(barrierBaseGeo, concreteMat, jerseyPositions.length);
    barrierBaseInst.castShadow = true;
    barrierBaseInst.receiveShadow = true;
    const barrierStripeInst = new THREE.InstancedMesh(barrierStripeGeo, hazardMat, jerseyPositions.length);

    const dummy = new THREE.Object3D();
    jerseyPositions.forEach(([x, y, z, rot], idx) => {
      dummy.position.set(x, y + 0.45, z);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      barrierBaseInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(x, y + 0.55, z);
      dummy.updateMatrix();
      barrierStripeInst.setMatrixAt(idx, dummy.matrix);

      const cos = Math.abs(Math.cos(rot));
      const sin = Math.abs(Math.sin(rot));
      const halfX = 1.6 * cos + 0.35 * sin;
      const halfZ = 1.6 * sin + 0.35 * cos;
      colliders.push(
        new THREE.Box3(
          new THREE.Vector3(x - halfX, y, z - halfZ),
          new THREE.Vector3(x + halfX, y + 0.92, z + halfZ)
        )
      );
    });
    barrierBaseInst.instanceMatrix.needsUpdate = true;
    barrierStripeInst.instanceMatrix.needsUpdate = true;
    barrierBaseInst.computeBoundingSphere();
    barrierStripeInst.computeBoundingSphere();
    scene.add(barrierBaseInst);
    scene.add(barrierStripeInst);

    // 5. Batched Stacked Sandbag Revetments
    const sandbagClusters = layout.sandbags;

    const bagGeo = this.ensureAoUv2(new THREE.BoxGeometry(1.1, 0.28, 0.55));
    const bagInst = new THREE.InstancedMesh(bagGeo, sandbagMat, sandbagClusters.length * 9);
    bagInst.castShadow = true;
    bagInst.receiveShadow = true;

    const clusterCenter = new THREE.Vector3();
    const localOffset = new THREE.Vector3();
    let bagIdx = 0;

    sandbagClusters.forEach(([cx, cy, cz, rot]) => {
      clusterCenter.set(cx, cy, cz);
      for (let layer = 0; layer < 3; layer++) {
        for (let col = -1; col <= 1; col++) {
          localOffset.set(col * 1.05 + (layer % 2 === 1 ? 0.2 : 0), 0.14 + layer * 0.26, 0);
          localOffset.applyAxisAngle(THREE.Object3D.DEFAULT_UP, rot);
          dummy.position.copy(clusterCenter).add(localOffset);
          dummy.rotation.set(0, rot + ((bagIdx % 3) - 1) * 0.03, 0);
          dummy.scale.set(1, 0.96 + (bagIdx % 3) * 0.04, 1);
          dummy.updateMatrix();
          bagInst.setMatrixAt(bagIdx++, dummy.matrix);
        }
      }
      const cos = Math.abs(Math.cos(rot));
      const sin = Math.abs(Math.sin(rot));
      const halfX = 1.65 * cos + 0.35 * sin;
      const halfZ = 1.65 * sin + 0.35 * cos;
      colliders.push(
        new THREE.Box3(
          new THREE.Vector3(cx - halfX, cy, cz - halfZ),
          new THREE.Vector3(cx + halfX, cy + 0.85, cz + halfZ)
        )
      );
    });
    bagInst.instanceMatrix.needsUpdate = true;
    bagInst.computeBoundingSphere();
    scene.add(bagInst);

    // 6. Unified Full-Scale 7-Zone Compound & Theme Landmarks for All 10 Maps
    this.buildLargeCompoundFromLayout(
      mapId,
      layout,
      scene,
      colliders,
      concreteMat,
      darkMetalMat,
      crateMat,
      steelGrateMat,
      brickMat,
      woodBarricadeMat,
      hazardMat,
      sandbagMat
    );

    // 7. Destructibles (Barricades, Explosive Fuel Barrels, Interactive Tactical Doors & Breakable Glass Panes)
    const breakableGlassMat = new THREE.MeshStandardMaterial({
      color: 0xa5d8ff,
      roughness: 0.14,
      metalness: 0.2,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });

    for (const d of destructibles) {
      if (d.type === 'door') {
        const doorGroup = new THREE.Group();
        doorGroup.name = d.id;
        doorGroup.userData.type = 'door';
        (doorGroup as any).interactiveType = 'door';
        (doorGroup as any).targetId = d.id;

        const dw = d.w || 2.6;
        const dh = d.h || 2.6;
        const dd = d.d || 0.2;

        const hingePivot = new THREE.Group();
        hingePivot.name = 'door_hinge_pivot';
        hingePivot.position.set(-dw / 2, 0, 0);

        const doorPanelMat = darkMetalMat.clone();
        const leaf = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(dw, dh, dd)), doorPanelMat);
        leaf.position.set(dw / 2, dh / 2, 0);
        leaf.castShadow = true;
        leaf.receiveShadow = true;
        hingePivot.add(leaf);

        const stripe = new THREE.Mesh(new THREE.BoxGeometry(dw * 0.85, 0.22, dd + 0.03), hazardMat);
        stripe.position.set(dw / 2, dh * 0.48, 0);
        hingePivot.add(stripe);

        const handleMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.85 });
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, dd + 0.12), handleMat);
        handle.position.set(dw - 0.28, 1.05, 0);
        hingePivot.add(handle);

        hingePivot.rotation.y = d.isOpen ? -1.45 : 0;
        doorGroup.add(hingePivot);
        doorGroup.userData.hingePivot = hingePivot;
        doorGroup.userData.intactGroup = hingePivot;
        doorGroup.userData.primaryMat = doorPanelMat;
        doorGroup.userData.baseColorHex = 0xffffff;
        doorGroup.visible = !d.destroyed;

        doorGroup.position.set(d.x, d.y, d.z);
        doorGroup.rotation.y = d.rotY || 0;
        scene.add(doorGroup);
        destructibleMeshes.set(d.id, doorGroup);
        interactables.push(doorGroup);
      } else if (d.type === 'glass') {
        const glassGroup = new THREE.Group();
        glassGroup.name = d.id;
        glassGroup.userData.type = 'glass';

        const gw = d.w || 3.4;
        const gh = d.h || 1.4;
        const gd = d.d || 0.08;

        const intactGroup = new THREE.Group();
        const pane = new THREE.Mesh(new THREE.BoxGeometry(gw, gh, gd), breakableGlassMat);
        pane.position.y = gh / 2;
        intactGroup.add(pane);

        const frameTop = new THREE.Mesh(new THREE.BoxGeometry(gw + 0.1, 0.08, gd + 0.06), darkMetalMat);
        frameTop.position.y = gh - 0.04;
        intactGroup.add(frameTop);
        const frameBot = frameTop.clone();
        frameBot.position.y = 0.04;
        intactGroup.add(frameBot);

        intactGroup.visible = !d.destroyed;
        glassGroup.add(intactGroup);

        const rubbleGroup = new THREE.Group();
        for (let k = 0; k < 5; k++) {
          const shard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.16), breakableGlassMat);
          shard.position.set((k - 2) * (gw * 0.18), -Math.max(0, d.y) + 0.03, ((k % 2) - 0.5) * 0.25);
          shard.rotation.y = k * 0.9;
          rubbleGroup.add(shard);
        }
        rubbleGroup.visible = !!d.destroyed;
        glassGroup.add(rubbleGroup);

        glassGroup.userData.intactGroup = intactGroup;
        glassGroup.userData.rubbleGroup = rubbleGroup;
        glassGroup.position.set(d.x, d.y, d.z);
        glassGroup.rotation.y = d.rotY || 0;
        scene.add(glassGroup);
        destructibleMeshes.set(d.id, glassGroup);
      } else if (d.type === 'barrel') {
        const barrel = new THREE.Group();
        barrel.name = d.id;
        barrel.userData.type = 'barrel';

        const intactGroup = new THREE.Group();
        const glbDrum = createOilDrumInstance();
        if (glbDrum) {
          intactGroup.add(glbDrum.modelGroup);
          barrel.userData.primaryMat = glbDrum.primaryMat;
          barrel.userData.baseColorHex = 0xffffff;
        } else {
          const shellGroup = new THREE.Group();
          shellGroup.name = 'procedural_barrel_shell';
          const drumMat = new THREE.MeshStandardMaterial({
            color: 0xc42020,
            normalMap: metalNormal,
            normalScale: new THREE.Vector2(0.5, 0.5),
            roughnessMap: metalRoughness,
            roughness: 0.42,
            metalness: 0.62,
            aoMap: metalAo,
            aoMapIntensity: 0.5,
          });
          const drum = new THREE.Mesh(
            this.ensureAoUv2(new THREE.CylinderGeometry(0.55, 0.55, 1.35, 16)),
            drumMat
          );
          drum.castShadow = true;
          drum.position.y = 0.68;
          shellGroup.add(drum);

          const hazardRing = new THREE.Mesh(
            this.ensureAoUv2(new THREE.CylinderGeometry(0.56, 0.56, 0.28, 16)),
            hazardMat
          );
          hazardRing.position.y = 0.68;
          shellGroup.add(hazardRing);
          intactGroup.add(shellGroup);

          barrel.userData.primaryMat = drumMat;
          barrel.userData.baseColorHex = 0xc42020;
          barrel.userData.needsGltfBarrel = true;
        }
        intactGroup.visible = !d.destroyed;
        barrel.add(intactGroup);

        // Post-explosion charred crater & bent scrap rubble footprint
        const rubbleGroup = new THREE.Group();
        const scorch = new THREE.Mesh(
          new THREE.CylinderGeometry(0.95, 1.05, 0.04, 12),
          new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.96, metalness: 0.1 })
        );
        scorch.position.y = 0.025;
        rubbleGroup.add(scorch);
        for (let k = 0; k < 3; k++) {
          const shard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.18), darkMetalMat);
          shard.position.set((k - 1) * 0.3, 0.06, (k % 2 === 0 ? 1 : -1) * 0.22);
          shard.rotation.set(0.2 * k, k * 1.1, 0.15);
          rubbleGroup.add(shard);
        }
        rubbleGroup.visible = !!d.destroyed;
        barrel.add(rubbleGroup);

        barrel.userData.intactGroup = intactGroup;
        barrel.userData.rubbleGroup = rubbleGroup;

        barrel.position.set(d.x, d.y, d.z);
        scene.add(barrel);
        destructibleMeshes.set(d.id, barrel);
        if (!d.destroyed) {
          colliders.push(new THREE.Box3().setFromObject(barrel));
        }
      } else {
        const barricade = new THREE.Group();
        barricade.name = d.id;
        barricade.userData.type = 'barricade';

        const intactGroup = new THREE.Group();
        const plankMat = woodBarricadeMat.clone();
        const plank1 = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(2.6, 0.32, 0.16)), plankMat);
        plank1.position.y = 0.42;
        plank1.castShadow = true;
        intactGroup.add(plank1);

        const plank2 = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(2.6, 0.32, 0.16)), plankMat);
        plank2.position.y = 0.92;
        plank2.castShadow = true;
        intactGroup.add(plank2);

        const postL = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(0.22, 1.4, 0.22)), darkMetalMat);
        postL.position.set(-1.15, 0.7, 0);
        postL.castShadow = true;
        intactGroup.add(postL);

        const postR = postL.clone();
        postR.position.x = 1.15;
        intactGroup.add(postR);

        intactGroup.visible = !d.destroyed;
        barricade.add(intactGroup);

        // Broken splintered wood & bent steel posts rubble state
        const rubbleGroup = new THREE.Group();
        for (let k = 0; k < 4; k++) {
          const splinter = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.16), woodBarricadeMat);
          splinter.position.set((k - 1.5) * 0.48, 0.05, ((k % 2) - 0.5) * 0.3);
          splinter.rotation.set(0.08, k * 0.85, 0.06);
          rubbleGroup.add(splinter);
        }
        rubbleGroup.visible = !!d.destroyed;
        barricade.add(rubbleGroup);

        barricade.userData.intactGroup = intactGroup;
        barricade.userData.rubbleGroup = rubbleGroup;
        barricade.userData.plank1 = plank1;
        barricade.userData.plank2 = plank2;
        barricade.userData.primaryMat = plankMat;
        barricade.userData.baseColorHex = 0xffffff;

        barricade.position.set(d.x, d.y, d.z);
        if (d.rotY) barricade.rotation.y = d.rotY;
        scene.add(barricade);
        destructibleMeshes.set(d.id, barricade);
        if (!d.destroyed) {
          colliders.push(new THREE.Box3().setFromObject(barricade));
        }
      }
    }

    // 8. Ground Loot Crates & Distinct Food/Drink Rations
    for (const item of loot) {
      if (item.taken) continue;
      const lootGroup = this.createLootMesh(item, crateTex);
      scene.add(lootGroup);
      interactables.push(lootGroup);
      lootMeshes.set(item.id, lootGroup);
    }

    return {
      colliders,
      interactables,
      destructibleMeshes,
      lootMeshes,
      bunkerMesh: bunkerGroup,
    };
  }

  public static createLootMesh(item: LootItemNetwork, customCrateTex?: THREE.CanvasTexture): THREE.Group {
    const lootGroup = new THREE.Group();
    lootGroup.name = item.id;
    lootGroup.position.set(item.x, item.y, item.z);

    const rarityColor =
      item.rarity === 'legendary'
        ? 0xffaa00
        : item.rarity === 'epic'
        ? 0xaa22ff
        : item.rarity === 'rare'
        ? 0x2288ff
        : item.rarity === 'uncommon'
        ? 0x22cc44
        : 0xcccccc;

    if (item.type === 'food') {
      const foodDef = FOOD_CATALOG[item.itemId] || FOOD_CATALOG['mre_ration'];
      const accentHex = parseInt(foodDef.accentColor.replace('#', '0x'), 16) || 0x9c7c52;
      const style = foodDef.modelStyle;
      const isGlbBackedFood = item.itemId === 'mre_ration';
      const glbFood =
        item.itemId === 'mre_ration' ? createMreRationInstance() : null;

      if (glbFood) {
        lootGroup.add(glbFood.modelGroup);
      } else {
        const shellGroup = new THREE.Group();
        shellGroup.name = 'procedural_loot_shell';

        if (style === 'tall_can') {
          // Volt Energy Drink Aluminum Tall Can
          const can = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.12, 0.36, 12),
            new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.28, metalness: 0.85 })
          );
          can.position.y = 0.22;
          can.castShadow = true;
          shellGroup.add(can);
          const stripe = new THREE.Mesh(
            new THREE.CylinderGeometry(0.124, 0.124, 0.14, 12),
            new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.7, roughness: 0.3 })
          );
          stripe.position.y = 0.23;
          shellGroup.add(stripe);
        } else if (style === 'bottle') {
          // Purified Water Canteen Bottle
          const body = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.13, 0.34, 12),
            new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.18, metalness: 0.12, transparent: true, opacity: 0.85 })
          );
          body.position.y = 0.2;
          body.castShadow = true;
          shellGroup.add(body);
          const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(0.055, 0.055, 0.08, 10),
            new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45 })
          );
          cap.position.y = 0.41;
          shellGroup.add(cap);
        } else if (style === 'tin_can' || style === 'thermos' || style === 'cup') {
          const radius = style === 'cup' ? 0.14 : style === 'thermos' ? 0.11 : 0.135;
          const height = style === 'thermos' ? 0.42 : style === 'cup' ? 0.26 : 0.24;
          const can = new THREE.Mesh(
            new THREE.CylinderGeometry(radius, style === 'cup' ? radius * 0.78 : radius, height, 12),
            new THREE.MeshStandardMaterial({
              color: accentHex,
              roughness: style === 'thermos' ? 0.32 : 0.48,
              metalness: style === 'cup' ? 0.08 : 0.72,
            })
          );
          can.position.y = height / 2 + 0.04;
          can.castShadow = true;
          shellGroup.add(can);
          const lid = new THREE.Mesh(
            new THREE.CylinderGeometry(radius * 0.96, radius * 0.96, 0.04, 12),
            new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.35, metalness: 0.8 })
          );
          lid.position.y = height + 0.05;
          shellGroup.add(lid);
        } else if (style === 'bar') {
          // Chocolate Bar Foil Wrapper
          const bar = new THREE.Mesh(
            new THREE.BoxGeometry(0.36, 0.07, 0.18),
            new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.55, metalness: 0.15 })
          );
          bar.position.y = 0.09;
          bar.rotation.y = 0.35;
          bar.castShadow = true;
          shellGroup.add(bar);
          const label = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.076, 0.185),
            new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 })
          );
          label.position.y = 0.09;
          label.rotation.y = 0.35;
          shellGroup.add(label);
        } else {
          // MRE Field Ration / Emergency Ration Pack Pouch
          const pouch = new THREE.Mesh(
            new THREE.BoxGeometry(0.42, 0.12, 0.3),
            new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.75, metalness: 0.08 })
          );
          pouch.position.y = 0.11;
          pouch.castShadow = true;
          shellGroup.add(pouch);
          const seal = new THREE.Mesh(
            new THREE.BoxGeometry(0.34, 0.13, 0.08),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
          );
          seal.position.y = 0.11;
          shellGroup.add(seal);
        }

        lootGroup.add(shellGroup);
        if (isGlbBackedFood) {
          lootGroup.userData.needsGltfLoot = true;
        }
      }

      // Ground Rarity Base Ring + Subtle Beacon
      const baseRing = new THREE.Mesh(
        new THREE.RingGeometry(0.28, 0.36, 16),
        new THREE.MeshBasicMaterial({
          color: rarityColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
          toneMapped: false,
        })
      );
      baseRing.rotation.x = -Math.PI / 2;
      baseRing.position.y = 0.03;
      lootGroup.add(baseRing);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.024, 1.5, 8),
        new THREE.MeshBasicMaterial({
          color: rarityColor,
          transparent: true,
          opacity: 0.34,
        })
      );
      beam.position.y = 0.75;
      lootGroup.add(beam);

      (lootGroup as any).lootData = item;
      return lootGroup;
    }

    const isGlbBackedLoot =
      item.type === 'medkit' ||
      item.type === 'ammo' ||
      item.type === 'weapon' ||
      item.type === 'keycard' ||
      item.type === 'death_crate';
    const glbLoot =
      item.type === 'medkit'
        ? createMedicinePouchInstance()
        : item.type === 'ammo'
        ? createAmmoDropBoxInstance()
        : item.type === 'weapon'
        ? createWeaponDropCaseInstance()
        : item.type === 'keycard'
        ? createKeycardInstance()
        : item.type === 'death_crate'
        ? createDeathCrateInstance()
        : null;

    if (glbLoot) {
      lootGroup.add(glbLoot.modelGroup);

      const rimW = Math.max(glbLoot.size.x + 0.06, 0.36);
      const rimD = Math.max(glbLoot.size.z + 0.06, 0.36);
      const frameGeo = new THREE.BoxGeometry(rimW, 0.03, rimD);
      const frameMat = new THREE.MeshStandardMaterial({
        color: item.type === 'medkit' ? 0xef4444 : rarityColor,
        emissive: rarityColor,
        emissiveIntensity: 1.55,
        roughness: 0.25,
        toneMapped: false,
      });
      const frame = new THREE.Mesh(frameGeo, frameMat);
      frame.name = 'rarity_rim';
      frame.position.y = 0.02;
      lootGroup.add(frame);
    } else {
      const shellGroup = new THREE.Group();
      shellGroup.name = 'procedural_loot_shell';

      const crateTex = customCrateTex || ProceduralTextures.getCrateTexture();
      const baseColor =
        item.type === 'medkit'
          ? 0xdce7de
          : item.type === 'ammo'
          ? 0x5c5338
          : item.type === 'grenade'
          ? 0x3b4d36
          : item.type === 'death_crate'
          ? 0x4a523c
          : 0x7a6544;

      const boxMat = new THREE.MeshStandardMaterial({
        map: item.type === 'weapon' || item.type === 'death_crate' ? crateTex : null,
        color: baseColor,
        roughness: 0.72,
        metalness: item.type === 'ammo' || item.type === 'death_crate' ? 0.35 : 0.15,
      });

      const dims: [number, number, number] =
        item.type === 'death_crate'
          ? [1.14, 0.38, 0.54]
          : item.type === 'weapon'
          ? [0.85, 0.42, 0.52]
          : item.type === 'ammo'
          ? [0.62, 0.34, 0.38]
          : [0.5, 0.3, 0.4];

      const box = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(dims[0], dims[1], dims[2])), boxMat);
      box.position.y = dims[1] / 2;
      box.castShadow = true;
      shellGroup.add(box);
      lootGroup.add(shellGroup);

      // Medkit cross emblem or Glowing Rarity Accent Frame (HDR boost for selective bloom)
      const frameGeo = new THREE.BoxGeometry(dims[0] + 0.03, 0.05, dims[2] + 0.03);
      const frameMat = new THREE.MeshStandardMaterial({
        color: item.type === 'medkit' ? 0xef4444 : rarityColor,
        emissive: rarityColor,
        emissiveIntensity: 1.55,
        roughness: 0.25,
        toneMapped: false,
      });
      const frame = new THREE.Mesh(frameGeo, frameMat);
      frame.name = 'rarity_rim';
      frame.position.y = dims[1];
      lootGroup.add(frame);

      if (isGlbBackedLoot) {
        lootGroup.userData.needsGltfLoot = true;
      }
    }

    // Vertical Light Beacon
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 2.2, 8),
      new THREE.MeshBasicMaterial({
        color: rarityColor,
        transparent: true,
        opacity: 0.42,
      })
    );
    beam.position.y = 1.1;
    lootGroup.add(beam);

    (lootGroup as any).lootData = item;
    return lootGroup;
  }

  public static upgradeLootMesh(lootGroup: THREE.Group): boolean {
    if (!lootGroup.userData?.needsGltfLoot) return false;
    const item = (lootGroup as any).lootData as LootItemNetwork | undefined;
    if (!item) return false;

    const glbLoot =
      item.type === 'medkit'
        ? createMedicinePouchInstance()
        : item.type === 'ammo'
        ? createAmmoDropBoxInstance()
        : item.type === 'weapon'
        ? createWeaponDropCaseInstance()
        : item.type === 'keycard'
        ? createKeycardInstance()
        : item.type === 'death_crate'
        ? createDeathCrateInstance()
        : item.type === 'food' && item.itemId === 'mre_ration'
        ? createMreRationInstance()
        : null;
    if (!glbLoot) return false;

    const oldShell = lootGroup.getObjectByName('procedural_loot_shell');
    if (oldShell) {
      lootGroup.remove(oldShell);
      oldShell.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) mat.dispose();
        }
      });
    }

    lootGroup.add(glbLoot.modelGroup);

    const frame = lootGroup.getObjectByName('rarity_rim') as THREE.Mesh | undefined;
    if (frame) {
      if (frame.geometry) frame.geometry.dispose();
      const rimW = Math.max(glbLoot.size.x + 0.06, 0.36);
      const rimD = Math.max(glbLoot.size.z + 0.06, 0.36);
      frame.geometry = new THREE.BoxGeometry(rimW, 0.03, rimD);
      frame.position.y = 0.02;
    }

    lootGroup.userData.needsGltfLoot = false;
    return true;
  }

  private static buildLargeCompoundFromLayout(
    mapId: MapId,
    layout: MapLayoutSpec,
    scene: THREE.Scene,
    colliders: THREE.Box3[],
    concreteMat: THREE.Material,
    metalMat: THREE.Material,
    crateMat: THREE.Material,
    grateMat: THREE.Material,
    brickMat: THREE.Material,
    woodMat: THREE.Material,
    hazardMat: THREE.Material,
    sandbagMat: THREE.Material
  ) {
    const isMobile =
      typeof navigator !== 'undefined' &&
      (/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches));
    const matMap: Record<string, THREE.Material> = {
      concrete: concreteMat,
      metal: metalMat,
      brick: brickMat,
      wood: woodMat,
      hazard: hazardMat,
      grate: grateMat,
      sandbag: sandbagMat,
    };

    // 1. Authored Compound Buildings, Doors, Windows, Roofs, Containers, Shoot-House & Tower Rails
    const containersRoot = new THREE.Group();
    containersRoot.name = 'shipping_containers_root';

    for (const part of layout.structures) {
      const mat = matMap[part.material] || concreteMat;

      if (part.kind === 'shipping_container') {
        const containerGroup = new THREE.Group();
        containerGroup.position.set(part.x, part.y - part.h / 2, part.z);

        const glb = isShipContainerReady() ? createShipContainerInstance(part.w, part.h, part.d) : null;
        if (glb) {
          containerGroup.add(glb.modelGroup);
        } else {
          const shellGroup = new THREE.Group();
          shellGroup.name = 'procedural_container_shell';
          const fallbackMesh = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(part.w, part.h, part.d)), mat);
          fallbackMesh.position.y = part.h / 2;
          fallbackMesh.castShadow = part.castShadow !== false;
          fallbackMesh.receiveShadow = true;
          shellGroup.add(fallbackMesh);
          containerGroup.add(shellGroup);

          containerGroup.userData.needsGltfContainer = true;
          containerGroup.userData.dims = { w: part.w, h: part.h, d: part.d };
        }

        containersRoot.add(containerGroup);
        if (part.collides !== false) {
          colliders.push(
            new THREE.Box3(
              new THREE.Vector3(part.x - part.w / 2, part.y - part.h / 2, part.z - part.d / 2),
              new THREE.Vector3(part.x + part.w / 2, part.y + part.h / 2, part.z + part.d / 2)
            )
          );
        }
        continue;
      }

      const mesh = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(part.w, part.h, part.d)), mat);
      mesh.position.set(part.x, part.y, part.z);
      mesh.castShadow = part.castShadow !== false && part.h < 6;
      mesh.receiveShadow = true;
      scene.add(mesh);
      if (part.collides !== false) {
        colliders.push(new THREE.Box3().setFromObject(mesh));
      }
    }

    if (containersRoot.children.length > 0) {
      scene.add(containersRoot);
    }

    // Interior & Yard Floor Slabs driven by layout.floorSlabs
    if (layout.floorSlabs) {
      for (const slab of layout.floorSlabs) {
        const sMat = matMap[slab.material] || concreteMat;
        const sMesh = new THREE.Mesh(this.ensureAoUv2(new THREE.PlaneGeometry(slab.w, slab.d)), sMat);
        sMesh.rotation.x = -Math.PI / 2;
        sMesh.position.set(slab.x, 0.022, slab.z);
        sMesh.receiveShadow = true;
        scene.add(sMesh);
      }
    }

    // Climbable Ladders driven by layout.ladders
    for (const lad of layout.ladders) {
      const ladGroup = new THREE.Group();
      ladGroup.name = lad.id;
      const height = Math.max(2.0, lad.maxY - lad.minY);
      const railGeo = this.ensureAoUv2(new THREE.CylinderGeometry(0.045, 0.045, height, 6));
      const railL = new THREE.Mesh(railGeo, hazardMat);
      railL.position.set(-0.34, lad.minY + height / 2, 0);
      ladGroup.add(railL);
      const railR = railL.clone();
      railR.position.x = 0.34;
      ladGroup.add(railR);

      const rungCount = Math.floor(height / 0.36);
      const rungGeo = this.ensureAoUv2(new THREE.CylinderGeometry(0.025, 0.025, 0.68, 6));
      for (let r = 0; r < rungCount; r++) {
        const rung = new THREE.Mesh(rungGeo, metalMat);
        rung.rotation.z = Math.PI / 2;
        rung.position.set(0, lad.minY + 0.25 + r * 0.36, 0);
        ladGroup.add(rung);
      }
      ladGroup.position.set(lad.x, 0, lad.z);
      ladGroup.rotation.y = lad.facingYaw;
      scene.add(ladGroup);
    }

    // Interior 270° Spiral Staircases inside 1-of-2 twin bunkers (driven by layout.spiralStairs)
    for (const st of layout.spiralStairs || []) {
      const cfg = getSpiralConfig(st);
      const stairGroup = new THREE.Group();
      stairGroup.name = st.id;

      const treadMat = matMap[st.material] || concreteMat;
      const supportMat = st.material === 'wood' ? woodMat : concreteMat;
      const railMat = metalMat;

      // 1. Central Structural Column (floor to rooftop handrail height)
      const poleH = st.yTop + 1.08;
      const pole = new THREE.Mesh(
        this.ensureAoUv2(new THREE.CylinderGeometry(st.innerR * 0.9, st.innerR, poleH, 16)),
        railMat
      );
      pole.position.set(st.cx, poleH / 2, st.cz);
      pole.castShadow = true;
      pole.receiveShadow = true;
      stairGroup.add(pole);
      colliders.push(new THREE.Box3().setFromObject(pole));

      const baseCollar = new THREE.Mesh(
        this.ensureAoUv2(new THREE.CylinderGeometry(st.innerR * 1.18, st.innerR * 1.24, 0.18, 16)),
        supportMat
      );
      baseCollar.position.set(st.cx, 0.09, st.cz);
      stairGroup.add(baseCollar);

      const topCap = new THREE.Mesh(
        this.ensureAoUv2(new THREE.CylinderGeometry(st.innerR * 1.04, st.innerR * 1.04, 0.1, 16)),
        hazardMat
      );
      topCap.position.set(st.cx, st.yTop + 1.08, st.cz);
      stairGroup.add(topCap);

      // 2. Fan-Shaped Radial Step Treads Sweeping 270° around Central Column
      const steps = Math.max(16, st.stepCount);
      const sweepAbs = Math.abs(cfg.sweep);
      const stepArc = sweepAbs / steps;
      const halfArc = stepArc * 0.56;
      const rIn = Math.max(0.24, st.innerR * 0.85);
      const rOut = st.outerR - 0.04;
      const treadThick = 0.24;

      const wedgeShape = new THREE.Shape();
      wedgeShape.moveTo(Math.cos(-halfArc) * rIn, Math.sin(-halfArc) * rIn);
      wedgeShape.lineTo(Math.cos(-halfArc) * rOut, Math.sin(-halfArc) * rOut);
      wedgeShape.absarc(0, 0, rOut, -halfArc, halfArc, false);
      wedgeShape.lineTo(Math.cos(halfArc) * rIn, Math.sin(halfArc) * rIn);
      wedgeShape.absarc(0, 0, rIn, halfArc, -halfArc, true);

      const treadGeo = new THREE.ExtrudeGeometry(wedgeShape, {
        depth: treadThick,
        bevelEnabled: false,
        curveSegments: 5,
      });
      // Rotate so shape X->+X, Y->+Z, and extrusion +Z maps downward to -Y (top surface at y=0)
      treadGeo.rotateX(Math.PI / 2);
      this.ensureAoUv2(treadGeo);

      const supportPostGeo = this.ensureAoUv2(new THREE.CylinderGeometry(0.08, 0.09, 1, 8));
      for (let i = 0; i < steps; i++) {
        const tMid = (i + 0.5) / steps;
        const theta = cfg.aStart + cfg.sweep * tMid;
        const stepTopY = Math.max(0.18, st.yBottom + (st.yTop - st.yBottom) * tMid);

        const tread = new THREE.Mesh(treadGeo, treadMat);
        tread.position.set(st.cx, stepTopY, st.cz);
        tread.rotation.y = -theta;
        tread.castShadow = true;
        tread.receiveShadow = true;
        stairGroup.add(tread);

        // Underside structural support stanchions under elevated flights
        if (stepTopY > 0.85 && i % 3 === 1) {
          const postH = Math.max(0.2, stepTopY - treadThick);
          const supportPost = new THREE.Mesh(supportPostGeo, supportMat);
          supportPost.scale.set(1, postH, 1);
          supportPost.position.set(
            st.cx + Math.cos(theta) * (st.outerR - 0.24),
            postH / 2,
            st.cz + Math.sin(theta) * (st.outerR - 0.24)
          );
          supportPost.castShadow = true;
          supportPost.receiveShadow = true;
          stairGroup.add(supportPost);
        }
      }

      // Solid radial under-stair partition wall along aEnd separating the open Landing Quadrant floor from underside
      const aEnd = cfg.aStart + cfg.sweep;
      const wallSpan = Math.max(0.5, st.outerR - st.innerR - 0.08);
      const wallMidR = (st.innerR + st.outerR - 0.08) / 2;
      const divH = Math.max(0.5, st.yTop - 0.26);
      const divWall = new THREE.Mesh(
        this.ensureAoUv2(new THREE.BoxGeometry(wallSpan, divH, 0.16)),
        supportMat
      );
      divWall.position.set(
        st.cx + Math.cos(aEnd) * wallMidR,
        divH / 2,
        st.cz + Math.sin(aEnd) * wallMidR
      );
      divWall.rotation.y = -aEnd;
      divWall.castShadow = true;
      divWall.receiveShadow = true;
      stairGroup.add(divWall);

      // 3. Outer Helical Handrail & Baluster Posts
      const railRadius = st.outerR - 0.08;
      const curvePts: THREE.Vector3[] = [];
      const railSamples = 28;
      for (let s = 0; s <= railSamples; s++) {
        const u = 0.06 + 0.94 * (s / railSamples);
        const theta = cfg.aStart + cfg.sweep * u;
        const surfY = st.yBottom + (st.yTop - st.yBottom) * u;
        curvePts.push(
          new THREE.Vector3(
            st.cx + Math.cos(theta) * railRadius,
            surfY + 0.94,
            st.cz + Math.sin(theta) * railRadius
          )
        );
      }
      const railCurve = new THREE.CatmullRomCurve3(curvePts);
      const helicalRail = new THREE.Mesh(
        this.ensureAoUv2(new THREE.TubeGeometry(railCurve, 32, 0.048, 8, false)),
        hazardMat
      );
      helicalRail.castShadow = true;
      stairGroup.add(helicalRail);

      const balusterGeo = this.ensureAoUv2(new THREE.CylinderGeometry(0.036, 0.036, 0.96, 6));
      for (let b = 0; b < 8; b++) {
        const u = 0.08 + 0.9 * (b / 7);
        const theta = cfg.aStart + cfg.sweep * u;
        const surfY = st.yBottom + (st.yTop - st.yBottom) * u;
        const post = new THREE.Mesh(balusterGeo, railMat);
        post.position.set(
          st.cx + Math.cos(theta) * railRadius,
          surfY + 0.47,
          st.cz + Math.sin(theta) * railRadius
        );
        stairGroup.add(post);
      }

      // 4. Top Landing Quadrant Deck flush with Bunker Rooftop
      const landW = cfg.landMaxX - cfg.landMinX;
      const landD = cfg.landMaxZ - cfg.landMinZ;
      const landCX = (cfg.landMinX + cfg.landMaxX) / 2;
      const landCZ = (cfg.landMinZ + cfg.landMaxZ) / 2;
      const deckThick = 0.28;
      const landDeck = new THREE.Mesh(
        this.ensureAoUv2(new THREE.BoxGeometry(landW, deckThick, landD)),
        treadMat
      );
      landDeck.position.set(landCX, st.yTop - deckThick / 2, landCZ);
      landDeck.castShadow = true;
      landDeck.receiveShadow = true;
      stairGroup.add(landDeck);

      // 5. Rooftop Stairwell Opening Safety Guardrails & Landing Drop Rail (matching shared/mapLayouts colliders)
      const railPostGeo = this.ensureAoUv2(new THREE.CylinderGeometry(0.038, 0.038, 0.96, 6));
      const addRoofRail = (rx: number, rz: number, rw: number, rd: number) => {
        const topBar = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(rw, 0.08, rd)), hazardMat);
        topBar.position.set(rx, st.yTop + 0.96, rz);
        stairGroup.add(topBar);
        const midBar = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(rw, 0.06, rd)), railMat);
        midBar.position.set(rx, st.yTop + 0.5, rz);
        stairGroup.add(midBar);
        for (const sign of [-1, 0, 1]) {
          const post = new THREE.Mesh(railPostGeo, railMat);
          post.position.set(
            rw > rd ? rx + sign * (rw / 2 - 0.08) : rx,
            st.yTop + 0.48,
            rd > rw ? rz + sign * (rd / 2 - 0.08) : rz
          );
          stairGroup.add(post);
        }
      };

      const R = st.outerR;
      const rOff = 0.09;
      if (st.landingQuadrant === 'nw') {
        addRoofRail(st.cx + R + rOff, st.cz, 0.08, R * 2);
        addRoofRail(st.cx, st.cz + R + rOff, R * 2, 0.08);
        addRoofRail(st.cx + R / 2, st.cz - R - rOff, R, 0.08);
        addRoofRail(st.cx - R - rOff, st.cz + R / 2, 0.08, R);
        addRoofRail(st.cx - (st.innerR + R) / 2, st.cz - rOff, R - st.innerR, 0.08);
      } else if (st.landingQuadrant === 'ne') {
        addRoofRail(st.cx - R - rOff, st.cz, 0.08, R * 2);
        addRoofRail(st.cx, st.cz + R + rOff, R * 2, 0.08);
        addRoofRail(st.cx - R / 2, st.cz - R - rOff, R, 0.08);
        addRoofRail(st.cx + R + rOff, st.cz + R / 2, 0.08, R);
        addRoofRail(st.cx + (st.innerR + R) / 2, st.cz - rOff, R - st.innerR, 0.08);
      } else if (st.landingQuadrant === 'sw') {
        addRoofRail(st.cx + R + rOff, st.cz, 0.08, R * 2);
        addRoofRail(st.cx, st.cz - R - rOff, R * 2, 0.08);
        addRoofRail(st.cx + R / 2, st.cz + R + rOff, R, 0.08);
        addRoofRail(st.cx - R - rOff, st.cz - R / 2, 0.08, R);
        addRoofRail(st.cx - (st.innerR + R) / 2, st.cz + rOff, R - st.innerR, 0.08);
      } else {
        addRoofRail(st.cx - R - rOff, st.cz, 0.08, R * 2);
        addRoofRail(st.cx, st.cz - R - rOff, R * 2, 0.08);
        addRoofRail(st.cx - R / 2, st.cz + R + rOff, R, 0.08);
        addRoofRail(st.cx + R + rOff, st.cz - R / 2, 0.08, R);
        addRoofRail(st.cx + (st.innerR + R) / 2, st.cz + rOff, R - st.innerR, 0.08);
      }

      scene.add(stairGroup);
    }

    // 2. Central Helipad / Courtyard Focal Pad (when map defines helipadCenter)
    if (layout.helipadCenter) {
      const hpX = layout.helipadCenter.x;
      const hpZ = layout.helipadCenter.z;
      const helipadGroup = new THREE.Group();
      const padBase = new THREE.Mesh(this.ensureAoUv2(new THREE.CylinderGeometry(8.8, 9.2, 0.1, 24)), concreteMat);
      padBase.position.set(hpX, 0.05, hpZ);
      padBase.receiveShadow = true;
      helipadGroup.add(padBase);

      const helipadCanvas = document.createElement('canvas');
      helipadCanvas.width = 256;
      helipadCanvas.height = 256;
      const hctx = helipadCanvas.getContext('2d');
      if (hctx) {
        hctx.clearRect(0, 0, 256, 256);
        hctx.strokeStyle = mapId === 'snow_base' ? '#0284c7' : mapId === 'underground_bunker' ? '#f59e0b' : '#eab308';
        hctx.lineWidth = 14;
        hctx.beginPath();
        hctx.arc(128, 128, 108, 0, Math.PI * 2);
        hctx.stroke();
        hctx.fillStyle = mapId === 'snow_base' ? '#38bdf8' : '#facc15';
        hctx.fillRect(72, 62, 24, 132);
        hctx.fillRect(160, 62, 24, 132);
        hctx.fillRect(72, 116, 112, 24);
      }
      const helipadTex = new THREE.CanvasTexture(helipadCanvas);
      helipadTex.colorSpace = THREE.SRGBColorSpace;
      const helipadDecal = new THREE.Mesh(
        new THREE.PlaneGeometry(13.5, 13.5),
        new THREE.MeshBasicMaterial({
          map: helipadTex,
          transparent: true,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      helipadDecal.rotation.x = -Math.PI / 2;
      helipadDecal.position.set(hpX, 0.11, hpZ);
      helipadGroup.add(helipadDecal);
      scene.add(helipadGroup);
    }

    // 3. Three Walkable Elevated Watchtowers with Exact Walkable Ramps
    for (const tw of layout.watchtowers) {
      const tower = new THREE.Group();
      tower.name = tw.id;

      for (const dx of [-2.6, 2.6]) {
        for (const dz of [-2.6, 2.6]) {
          const leg = new THREE.Mesh(this.ensureAoUv2(new THREE.CylinderGeometry(0.2, 0.24, tw.deckY, 8)), metalMat);
          leg.position.set(tw.deckX + dx, tw.deckY / 2, tw.deckZ + dz);
          leg.castShadow = true;
          tower.add(leg);
          colliders.push(new THREE.Box3().setFromObject(leg));
        }
      }

      const deck = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(tw.deckSize, 0.24, tw.deckSize)), grateMat);
      deck.position.set(tw.deckX, tw.deckY - 0.12, tw.deckZ);
      deck.castShadow = true;
      deck.receiveShadow = true;
      tower.add(deck);

      const rampCenterX = (tw.rampMinX + tw.rampMaxX) / 2;
      const rampCenterZ = (tw.rampMinZ + tw.rampMaxZ) / 2;
      const rampWidth = tw.rampAxis === 'z' ? tw.rampMaxX - tw.rampMinX : tw.rampMaxZ - tw.rampMinZ;
      const run = tw.rampAxis === 'z' ? tw.rampMaxZ - tw.rampMinZ : tw.rampMaxX - tw.rampMinX;
      const rise = tw.rampYEnd - tw.rampYStart;
      const slopeLen = Math.hypot(run, rise);
      const midY = (tw.rampYStart + tw.rampYEnd) / 2;

      const rampMesh = new THREE.Mesh(
        this.ensureAoUv2(
          new THREE.BoxGeometry(
            tw.rampAxis === 'z' ? rampWidth : slopeLen,
            0.18,
            tw.rampAxis === 'z' ? slopeLen : rampWidth
          )
        ),
        grateMat
      );
      rampMesh.position.set(rampCenterX, midY - 0.09, rampCenterZ);
      if (tw.rampAxis === 'z') {
        rampMesh.rotation.x = -Math.atan2(rise, run);
      } else {
        rampMesh.rotation.z = Math.atan2(rise, run);
      }
      rampMesh.castShadow = true;
      rampMesh.receiveShadow = true;
      tower.add(rampMesh);

      const roof = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(5.6, 0.2, 5.6)), metalMat);
      roof.position.set(tw.deckX, tw.deckY + 3.1, tw.deckZ);
      tower.add(roof);
      for (const dx of [-2.55, 2.55]) {
        for (const dz of [-2.55, 2.55]) {
          const post = new THREE.Mesh(this.ensureAoUv2(new THREE.CylinderGeometry(0.08, 0.08, 3.1, 6)), metalMat);
          post.position.set(tw.deckX + dx, tw.deckY + 1.55, tw.deckZ + dz);
          tower.add(post);
        }
      }
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 8, 8),
        new THREE.MeshStandardMaterial({
          color: 0xffb347,
          emissive: 0xff8800,
          emissiveIntensity: 2.2,
          toneMapped: false,
        })
      );
      beacon.position.set(tw.deckX, tw.deckY + 2.95, tw.deckZ);
      tower.add(beacon);

      scene.add(tower);
    }

    // 4. Fuel / Coolant Silos & Armored Tactical Trucks

    for (const silo of layout.silos) {
      const tank = new THREE.Mesh(
        this.ensureAoUv2(new THREE.CylinderGeometry(silo.radius, silo.radius, silo.height, 18)),
        mapId === 'snow_base' || mapId === 'underground_bunker' ? metalMat : crateMat
      );
      tank.position.set(silo.x, silo.height / 2, silo.z);
      tank.castShadow = true;
      tank.receiveShadow = true;
      scene.add(tank);
      colliders.push(new THREE.Box3().setFromObject(tank));

      const band = new THREE.Mesh(
        this.ensureAoUv2(new THREE.CylinderGeometry(silo.radius + 0.04, silo.radius + 0.04, 0.45, 18)),
        hazardMat
      );
      band.position.set(silo.x, silo.height * 0.72, silo.z);
      scene.add(band);
    }

    const tireMat = new THREE.MeshStandardMaterial({ color: 0x181a1c, roughness: 0.9, metalness: 0.1 });
    const tarpColor =
      mapId === 'desert_outpost'
        ? 0x9c8256
        : mapId === 'snow_base'
        ? 0x7a8fa3
        : mapId === 'abandoned_city' || mapId === 'destroyed_city'
        ? 0x4b5563
        : 0x4b5338;
    const tarpMat = new THREE.MeshStandardMaterial({ color: tarpColor, roughness: 0.92, metalness: 0.05 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.65 });

    const trucksRoot = new THREE.Group();
    trucksRoot.name = 'trucks_root';

    for (const tr of layout.trucks) {
      const truck = new THREE.Group();
      truck.position.set(tr.x, 0, tr.z);
      truck.rotation.y = tr.rotY;

      const glbTruck = isMilitaryTruckReady() ? createMilitaryTruckInstance() : null;
      if (glbTruck) {
        truck.add(glbTruck.modelGroup);
        if (isAmmoBoxLargeReady()) {
          const cargo = this.buildTruckCargoGroup();
          if (cargo) truck.add(cargo);
        } else {
          truck.userData.needsTruckCargo = true;
        }
      } else {
        const shellGroup = new THREE.Group();
        shellGroup.name = 'procedural_truck_shell';

        const chassis = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(2.3, 0.4, 5.8)), metalMat);
        chassis.position.set(0, 0.68, 0);
        chassis.castShadow = true;
        shellGroup.add(chassis);

        const cab = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(2.25, 1.35, 1.85)), crateMat);
        cab.position.set(0, 1.55, 1.85);
        cab.castShadow = true;
        shellGroup.add(cab);

        const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.48, 0.1), glassMat);
        windshield.position.set(0, 1.78, 2.78);
        shellGroup.add(windshield);

        const bed = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(2.35, 0.65, 3.6)), metalMat);
        bed.position.set(0, 1.2, -1.0);
        bed.castShadow = true;
        shellGroup.add(bed);

        const canopy = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(2.3, 1.15, 3.5)), tarpMat);
        canopy.position.set(0, 2.05, -1.0);
        canopy.castShadow = true;
        shellGroup.add(canopy);

        const wheelGeo = this.ensureAoUv2(new THREE.CylinderGeometry(0.5, 0.5, 0.34, 14));
        for (const wx of [-1.12, 1.12]) {
          for (const wz of [-2.0, -0.45, 1.95]) {
            const wheel = new THREE.Mesh(wheelGeo, tireMat);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(wx, 0.5, wz);
            wheel.castShadow = true;
            shellGroup.add(wheel);
          }
        }

        truck.add(shellGroup);
        truck.userData.needsGltfTruck = true;
        truck.userData.needsTruckCargo = true;
      }

      trucksRoot.add(truck);
      colliders.push(new THREE.Box3().setFromObject(truck));
    }

    scene.add(trucksRoot);

    // 5. SE Training Range Targets (When enabled for Military / Training / Arctic ranges)
    if (layout.hasTargetRange) {
      for (const tz of [36, 40, 44]) {
        const targetPost = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(0.14, 1.6, 0.14)), metalMat);
        targetPost.position.set(66, 0.8, tz);
        scene.add(targetPost);

        const targetPlate = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(0.12, 1.05, 0.72)), hazardMat);
        targetPlate.position.set(66, 1.35, tz);
        targetPlate.castShadow = true;
        scene.add(targetPlate);
      }
    }

    // 6. Signature Theme Landmarks, Boulders, Trees & Scatter Props Matching Authoritative Colliders 1-to-1
    const dummy = new THREE.Object3D();
    const colorTmp = new THREE.Color();

    const boulderPalette =
      layout.biomeFoliage.boulderStyle === 'sandstone'
        ? [0xb59062, 0xa37e52]
        : layout.biomeFoliage.boulderStyle === 'arctic'
        ? [0x4c5866, 0x627180]
        : layout.biomeFoliage.boulderStyle === 'mossy'
        ? [0x5d6456, 0x4b5743]
        : [0x6b6f75, 0x56595e];

    const rocks = layout.landmarks.filter((l) => l.type === 'rock');
    if (rocks.length > 0) {
      const rockGeo = this.ensureAoUv2(new THREE.DodecahedronGeometry(3.8, 0));
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        normalMap: ProceduralTextures.getGroundNormalMap(),
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughness: 0.96,
        metalness: 0.02,
        aoMap: ProceduralTextures.getGroundAoMap(),
        aoMapIntensity: 0.72,
        envMapIntensity: mapId === 'snow_base' ? 0.28 : 0.6,
      });
      const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rocks.length * 2);
      rockInst.castShadow = true;
      rockInst.receiveShadow = true;
      let rIdx = 0;
      rocks.forEach((rk, i) => {
        // Primary boulder monolith
        dummy.position.set(rk.x, 1.9 * rk.sy, rk.z);
        dummy.rotation.set(0.1 * (i % 3), rk.rotY, 0.06);
        dummy.scale.set(rk.sx, rk.sy, rk.sz);
        dummy.updateMatrix();
        rockInst.setMatrixAt(rIdx, dummy.matrix);
        colorTmp.setHex(boulderPalette[i % 2]).offsetHSL(0, 0, ((i % 3) - 1) * 0.03);
        rockInst.setColorAt(rIdx, colorTmp);
        rIdx++;

        // Secondary shoulder boulder
        dummy.position.set(rk.x + Math.cos(rk.rotY) * 1.9 * rk.sx, 1.15 * rk.sy, rk.z + Math.sin(rk.rotY) * 1.9 * rk.sz);
        dummy.rotation.set(0.35, rk.rotY + 1.1, 0.25);
        dummy.scale.set(rk.sx * 0.62, rk.sy * 0.58, rk.sz * 0.62);
        dummy.updateMatrix();
        rockInst.setMatrixAt(rIdx, dummy.matrix);
        colorTmp.setHex(boulderPalette[(i + 1) % 2]);
        rockInst.setColorAt(rIdx, colorTmp);
        rIdx++;
      });
      rockInst.instanceMatrix.needsUpdate = true;
      if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
      rockInst.computeBoundingSphere();
      scene.add(rockInst);
    }

    // Medium/Small Tactical Boulders (Solid Cover Across Outdoor & Cavern Maps)
    const smallBoulders = layout.landmarks.filter((l) => l.type === 'boulder_sm');
    if (smallBoulders.length > 0) {
      const bGeo = this.ensureAoUv2(new THREE.DodecahedronGeometry(1.55, 0));
      const bMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        normalMap: ProceduralTextures.getGroundNormalMap(),
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughness: 0.92,
        metalness: 0.03,
        aoMap: ProceduralTextures.getGroundAoMap(),
        aoMapIntensity: 0.62,
        envMapIntensity: mapId === 'snow_base' ? 0.28 : 0.6,
      });
      const bInst = new THREE.InstancedMesh(bGeo, bMat, smallBoulders.length * 2);
      bInst.castShadow = true;
      bInst.receiveShadow = true;
      let bIdx = 0;
      smallBoulders.forEach((bk, i) => {
        dummy.position.set(bk.x, 0.92 * bk.sy, bk.z);
        dummy.rotation.set(0.25 * (i % 4), bk.rotY, 0.18 * (i % 3));
        dummy.scale.set(bk.sx, bk.sy * 0.78, bk.sz * 0.92);
        dummy.updateMatrix();
        bInst.setMatrixAt(bIdx, dummy.matrix);
        colorTmp.setHex(boulderPalette[i % 2]).offsetHSL(0, 0, ((i % 3) - 1) * 0.035);
        bInst.setColorAt(bIdx, colorTmp);
        bIdx++;

        // Cluster flank stone
        dummy.position.set(bk.x + Math.cos(bk.rotY) * 0.88 * bk.sx, 0.45 * bk.sy, bk.z + Math.sin(bk.rotY) * 0.88 * bk.sz);
        dummy.rotation.set(0.5, bk.rotY + 0.9, 0.4);
        dummy.scale.set(bk.sx * 0.55, bk.sy * 0.45, bk.sz * 0.55);
        dummy.updateMatrix();
        bInst.setMatrixAt(bIdx, dummy.matrix);
        colorTmp.setHex(boulderPalette[(i + 1) % 2]);
        bInst.setColorAt(bIdx, colorTmp);
        bIdx++;
      });
      bInst.instanceMatrix.needsUpdate = true;
      if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
      bInst.computeBoundingSphere();
      scene.add(bInst);
    }

    // Conifer Pine Trees
    const trees = layout.landmarks.filter((l) => l.type === 'tree');
    if (trees.length > 0) {
      const trunkGeo = this.ensureAoUv2(new THREE.CylinderGeometry(0.42, 0.54, 5.2, 10));
      const trunkMat = new THREE.MeshStandardMaterial({
        map: ProceduralTextures.getWoodTexture(),
        normalMap: ProceduralTextures.getWoodNormalMap(),
        normalScale: new THREE.Vector2(1.0, 1.0),
        roughness: 0.92,
        metalness: 0.02,
      });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
      trunkInst.castShadow = true;
      trunkInst.receiveShadow = true;

      const leafGeo = this.ensureAoUv2(new THREE.ConeGeometry(2.6, 2.5, 8));
      const leafMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.92,
        metalness: 0.02,
        envMapIntensity: mapId === 'snow_base' ? 0.24 : 0.55,
      });
      const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, trees.length * 4);
      leafInst.castShadow = true;
      leafInst.receiveShadow = true;

      const isSnow = mapId === 'snow_base';
      let leafIdx = 0;
      trees.forEach((tr, i) => {
        dummy.position.set(tr.x, 2.6 * tr.sy, tr.z);
        dummy.rotation.set(0, tr.rotY, 0);
        dummy.scale.set(tr.sx, tr.sy, tr.sz);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        for (let tier = 0; tier < 4; tier++) {
          const tierRadius = (1 - tier * 0.17) * tr.sx;
          dummy.position.set(tr.x, (4.3 + tier * 1.4) * tr.sy, tr.z);
          dummy.rotation.set(0, tr.rotY + tier * 0.5, 0);
          dummy.scale.set(tierRadius, tr.sy, tierRadius);
          dummy.updateMatrix();
          leafInst.setMatrixAt(leafIdx, dummy.matrix);
          if (isSnow && tier >= 2) {
            colorTmp.setHex(0x8294a6);
          } else {
            colorTmp.setHex(isSnow ? 0x264437 : 0x1e3f20).offsetHSL(((i % 3) - 1) * 0.02, 0.04, (tier - 1.5) * 0.025);
          }
          leafInst.setColorAt(leafIdx, colorTmp);
          leafIdx++;
        }
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      leafInst.instanceMatrix.needsUpdate = true;
      if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
      trunkInst.computeBoundingSphere();
      leafInst.computeBoundingSphere();
      scene.add(trunkInst);
      scene.add(leafInst);
    }

    // Broadleaf Oak / Urban Canopy Trees
    const oakTrees = layout.landmarks.filter((l) => l.type === 'oak_tree');
    if (oakTrees.length > 0) {
      const trunkGeo = this.ensureAoUv2(new THREE.CylinderGeometry(0.36, 0.52, 4.4, 9));
      const trunkMat = new THREE.MeshStandardMaterial({
        map: ProceduralTextures.getWoodTexture(),
        normalMap: ProceduralTextures.getWoodNormalMap(),
        roughness: 0.92,
      });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, oakTrees.length);
      trunkInst.castShadow = true;

      const canopyGeo = new THREE.IcosahedronGeometry(1.85, 1);
      const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.02 });
      const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, oakTrees.length * 3);
      canopyInst.castShadow = true;
      canopyInst.receiveShadow = true;

      let cIdx = 0;
      oakTrees.forEach((ok, i) => {
        dummy.position.set(ok.x, 2.2 * ok.sy, ok.z);
        dummy.rotation.set(0, ok.rotY, 0);
        dummy.scale.set(ok.sx, ok.sy, ok.sz);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        const offsets: Array<[number, number, number, number]> = [
          [0, 5.2, 0, 1.05],
          [-1.05, 4.4, 0.75, 0.78],
          [1.0, 4.5, -0.7, 0.82],
        ];
        offsets.forEach(([ox, oy, oz, r], j) => {
          dummy.position.set(ok.x + ox * ok.sx, oy * ok.sy, ok.z + oz * ok.sz);
          dummy.rotation.set(0.2 * j, ok.rotY + j, 0);
          dummy.scale.set(r * ok.sx, r * ok.sy * 0.82, r * ok.sz);
          dummy.updateMatrix();
          canopyInst.setMatrixAt(cIdx, dummy.matrix);
          colorTmp.setHex(mapId === 'abandoned_city' || mapId === 'destroyed_city' ? 0x4b5c34 : 0x2f5e28).offsetHSL(0, 0, (j - 1) * 0.03);
          canopyInst.setColorAt(cIdx, colorTmp);
          cIdx++;
        });
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      canopyInst.instanceMatrix.needsUpdate = true;
      if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
      trunkInst.computeBoundingSphere();
      canopyInst.computeBoundingSphere();
      scene.add(trunkInst);
      scene.add(canopyInst);
    }

    // Desert Palm Trees
    const palmTrees = layout.landmarks.filter((l) => l.type === 'palm_tree');
    if (palmTrees.length > 0) {
      const trunkGeo = this.ensureAoUv2(new THREE.CylinderGeometry(0.26, 0.4, 5.8, 8));
      const trunkMat = new THREE.MeshStandardMaterial({ map: ProceduralTextures.getWoodTexture(), color: 0xb08d68, roughness: 0.9 });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmTrees.length);
      trunkInst.castShadow = true;

      const frondGeo = new THREE.ConeGeometry(0.6, 2.8, 4);
      const frondMat = new THREE.MeshStandardMaterial({ color: 0x4b6e32, roughness: 0.85 });
      const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, palmTrees.length * 6);
      frondInst.castShadow = true;

      let fIdx = 0;
      palmTrees.forEach((pt, i) => {
        dummy.position.set(pt.x, 2.9 * pt.sy, pt.z);
        dummy.rotation.set(0.06, pt.rotY, 0.04);
        dummy.scale.set(pt.sx, pt.sy, pt.sz);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2 + pt.rotY;
          dummy.position.set(pt.x + Math.cos(ang) * 1.1 * pt.sx, 5.55 * pt.sy, pt.z + Math.sin(ang) * 1.1 * pt.sz);
          dummy.rotation.set(Math.sin(ang) * 1.15, -ang, -Math.cos(ang) * 1.15);
          dummy.scale.set(pt.sx, pt.sy, pt.sz * 0.45);
          dummy.updateMatrix();
          frondInst.setMatrixAt(fIdx++, dummy.matrix);
        }
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      frondInst.instanceMatrix.needsUpdate = true;
      trunkInst.computeBoundingSphere();
      frondInst.computeBoundingSphere();
      scene.add(trunkInst);
      scene.add(frondInst);
    }

    const rubble = layout.landmarks.filter((l) => l.type === 'rubble');
    if (rubble.length > 0) {
      const rubbleGeo = this.ensureAoUv2(new THREE.DodecahedronGeometry(0.92, 0));
      const rubbleInst = new THREE.InstancedMesh(rubbleGeo, concreteMat, rubble.length);
      rubbleInst.castShadow = !isMobile;
      rubbleInst.receiveShadow = true;
      rubble.forEach((rb, i) => {
        dummy.position.set(rb.x, 0.65 * rb.sy, rb.z);
        dummy.rotation.set(i * 0.35, rb.rotY, i * 0.25);
        dummy.scale.set(rb.sx, rb.sy, rb.sz);
        dummy.updateMatrix();
        rubbleInst.setMatrixAt(i, dummy.matrix);
      });
      rubbleInst.instanceMatrix.needsUpdate = true;
      rubbleInst.computeBoundingSphere();
      scene.add(rubbleInst);
    }

    const crates = layout.landmarks.filter((l) => l.type === 'crate');
    if (crates.length > 0) {
      const coverCratesRoot = new THREE.Group();
      coverCratesRoot.name = 'cover_crates_root';

      if (!isMobile && isWoodenMilitaryCrateReady()) {
        for (const cr of crates) {
          const glbCover = createCoverCrateInstance(2.0 * cr.sx, 1.6 * cr.sy, 2.0 * cr.sz);
          if (glbCover) {
            glbCover.modelGroup.position.set(cr.x, 0, cr.z);
            glbCover.modelGroup.rotation.y = cr.rotY;
            coverCratesRoot.add(glbCover.modelGroup);
          }
        }
      } else {
        const crateGeo = this.ensureAoUv2(new THREE.BoxGeometry(2.0, 1.6, 2.0));
        const crateInst = new THREE.InstancedMesh(crateGeo, crateMat, crates.length);
        crateInst.name = 'procedural_cover_crates';
        crateInst.castShadow = true;
        crateInst.receiveShadow = true;
        crates.forEach((cr, i) => {
          dummy.position.set(cr.x, 0.8 * cr.sy, cr.z);
          dummy.rotation.set(0, cr.rotY, 0);
          dummy.scale.set(cr.sx, cr.sy, cr.sz);
          dummy.updateMatrix();
          crateInst.setMatrixAt(i, dummy.matrix);
        });
        crateInst.instanceMatrix.needsUpdate = true;
        crateInst.computeBoundingSphere();
        coverCratesRoot.add(crateInst);
        coverCratesRoot.userData.needsGltfCoverCrates = !isMobile;
        coverCratesRoot.userData.coverCrates = crates;
      }

      scene.add(coverCratesRoot);
    }

    const pillars = layout.landmarks.filter((l) => l.type === 'pillar');
    if (pillars.length > 0) {
      const pGeo = this.ensureAoUv2(new THREE.BoxGeometry(1.6, 10.5, 1.6));
      const pInst = new THREE.InstancedMesh(pGeo, concreteMat, pillars.length);
      pInst.castShadow = true;
      pInst.receiveShadow = true;
      pillars.forEach((pl, i) => {
        dummy.position.set(pl.x, 5.25, pl.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pInst.setMatrixAt(i, dummy.matrix);
      });
      pInst.instanceMatrix.needsUpdate = true;
      pInst.computeBoundingSphere();
      scene.add(pInst);
    }

    const radars = layout.landmarks.filter((l) => l.type === 'radar');
    for (const rd of radars) {
      const radarPole = new THREE.Mesh(this.ensureAoUv2(new THREE.CylinderGeometry(0.32, 0.52, 14, 12)), metalMat);
      radarPole.position.set(rd.x, 7, rd.z);
      radarPole.castShadow = true;
      scene.add(radarPole);
      colliders.push(new THREE.Box3().setFromObject(radarPole));

      const dish = new THREE.Mesh(this.ensureAoUv2(new THREE.CylinderGeometry(2.6, 0.2, 0.65, 16)), metalMat);
      dish.rotation.x = 0.5;
      dish.position.set(rd.x, 13.5, rd.z);
      scene.add(dish);
    }

    // Czech Steel Anti-Tank Hedgehogs
    const hedgehogs = layout.landmarks.filter((l) => l.type === 'hedgehog');
    if (hedgehogs.length > 0) {
      const barGeo = this.ensureAoUv2(new THREE.BoxGeometry(0.18, 2.0, 0.18));
      const hhInst = new THREE.InstancedMesh(barGeo, metalMat, hedgehogs.length * 3);
      hhInst.castShadow = true;
      hhInst.receiveShadow = true;
      let hhIdx = 0;
      hedgehogs.forEach((hh) => {
        const rots: Array<[number, number, number]> = [
          [0.78, hh.rotY, 0.68],
          [-0.78, hh.rotY + 1.05, -0.68],
          [0.72, hh.rotY + 2.1, -0.72],
        ];
        rots.forEach(([rx, ry, rz]) => {
          dummy.position.set(hh.x, 0.72 * hh.sy, hh.z);
          dummy.rotation.set(rx, ry, rz);
          dummy.scale.set(hh.sx, hh.sy, hh.sz);
          dummy.updateMatrix();
          hhInst.setMatrixAt(hhIdx++, dummy.matrix);
        });
      });
      hhInst.instanceMatrix.needsUpdate = true;
      hhInst.computeBoundingSphere();
      scene.add(hhInst);
    }

    // Wooden Pallet Stacks
    const pallets = layout.landmarks.filter((l) => l.type === 'pallet_stack');
    if (pallets.length > 0) {
      const palletsRoot = new THREE.Group();
      palletsRoot.name = 'pallet_stacks_root';

      if (!isMobile && isWoodenPalletReady()) {
        for (const pl of pallets) {
          const stack = createWoodenPalletStackInstance(5);
          if (stack) {
            stack.modelGroup.position.set(pl.x, 0, pl.z);
            stack.modelGroup.rotation.y = pl.rotY;
            stack.modelGroup.scale.set(pl.sx, pl.sy, pl.sz);
            palletsRoot.add(stack.modelGroup);
          }
        }
      } else {
        const palGeo = this.ensureAoUv2(new THREE.BoxGeometry(1.9, 0.22, 1.7));
        const palInst = new THREE.InstancedMesh(palGeo, woodMat, pallets.length * 4);
        palInst.name = 'procedural_pallet_stacks';
        palInst.castShadow = !isMobile;
        palInst.receiveShadow = true;
        let pIdx = 0;
        pallets.forEach((pl) => {
          for (let tier = 0; tier < 4; tier++) {
            dummy.position.set(pl.x, 0.14 + tier * 0.28, pl.z);
            dummy.rotation.set(0, pl.rotY + (tier % 2) * 0.08, 0);
            dummy.scale.set(pl.sx, pl.sy, pl.sz);
            dummy.updateMatrix();
            palInst.setMatrixAt(pIdx++, dummy.matrix);
          }
        });
        palInst.instanceMatrix.needsUpdate = true;
        palInst.computeBoundingSphere();
        palletsRoot.add(palInst);
        palletsRoot.userData.needsGltfPallets = !isMobile;
        palletsRoot.userData.palletStacks = pallets;
      }

      scene.add(palletsRoot);
    }

    // Stacked Rubber Combat Tires
    const tireStacks = layout.landmarks.filter((l) => l.type === 'tire_stack');
    if (tireStacks.length > 0) {
      const tireStacksRoot = new THREE.Group();
      tireStacksRoot.name = 'tire_stacks_root';

      if (!isMobile && isTireStackReady()) {
        for (const ts of tireStacks) {
          const glbTires = createTireStackInstance();
          if (glbTires) {
            glbTires.modelGroup.position.set(ts.x, 0, ts.z);
            glbTires.modelGroup.rotation.y = ts.rotY;
            glbTires.modelGroup.scale.set(ts.sx, ts.sy, ts.sz);
            tireStacksRoot.add(glbTires.modelGroup);
          }
        }
      } else {
        const tireGeo = new THREE.TorusGeometry(0.55, 0.22, 8, 16);
        const tMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.9, metalness: 0.08 });
        const tInst = new THREE.InstancedMesh(tireGeo, tMat, tireStacks.length * 3);
        tInst.name = 'procedural_tire_stacks';
        tInst.castShadow = true;
        tInst.receiveShadow = true;
        let tIdx = 0;
        tireStacks.forEach((ts, i) => {
          for (let k = 0; k < 3; k++) {
            dummy.position.set(ts.x + ((k === 2 ? 1 : 0) * 0.1), 0.22 + k * 0.4, ts.z);
            dummy.rotation.set(Math.PI / 2, 0, i * 0.3);
            dummy.scale.set(ts.sx, ts.sy, ts.sz);
            dummy.updateMatrix();
            tInst.setMatrixAt(tIdx++, dummy.matrix);
          }
        });
        tInst.instanceMatrix.needsUpdate = true;
        tInst.computeBoundingSphere();
        tireStacksRoot.add(tInst);
        tireStacksRoot.userData.needsGltfTireStacks = !isMobile;
        tireStacksRoot.userData.tireStacks = tireStacks;
      }

      scene.add(tireStacksRoot);
    }

    // Industrial Cable Drums
    const cableDrums = layout.landmarks.filter((l) => l.type === 'cable_drum');
    for (const cd of cableDrums) {
      const drumGroup = new THREE.Group();
      drumGroup.position.set(cd.x, 0, cd.z);
      drumGroup.rotation.y = cd.rotY;
      const flangeL = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.08, 14), woodMat);
      flangeL.rotation.z = Math.PI / 2;
      flangeL.position.set(-0.42, 0.65, 0);
      flangeL.castShadow = true;
      drumGroup.add(flangeL);
      const flangeR = flangeL.clone();
      flangeR.position.x = 0.42;
      drumGroup.add(flangeR);
      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.46, 0.78, 14),
        new THREE.MeshStandardMaterial({ color: 0x1f2429, roughness: 0.75 })
      );
      core.rotation.z = Math.PI / 2;
      core.position.y = 0.65;
      drumGroup.add(core);
      scene.add(drumGroup);
    }

    // Military Canvas Command Tents
    const tents = layout.landmarks.filter((l) => l.type === 'tent');
    for (const tn of tents) {
      const tentGroup = new THREE.Group();
      tentGroup.position.set(tn.x, 0, tn.z);
      tentGroup.rotation.y = tn.rotY;
      const wall = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(5.2, 2.0, 3.8)), tarpMat);
      wall.position.y = 1.0;
      wall.castShadow = true;
      wall.receiveShadow = true;
      tentGroup.add(wall);
      const ridge = new THREE.Mesh(
        this.ensureAoUv2(new THREE.CylinderGeometry(0.1, 2.85, 5.4, 4)),
        tarpMat
      );
      ridge.rotation.y = Math.PI / 4;
      ridge.rotation.z = Math.PI / 2;
      ridge.scale.set(0.5, 1, 0.92);
      ridge.position.y = 2.45;
      ridge.castShadow = true;
      tentGroup.add(ridge);
      scene.add(tentGroup);
    }

    // Field Power Generators
    const generators = layout.landmarks.filter((l) => l.type === 'generator');
    for (const gn of generators) {
      const genGroup = new THREE.Group();
      genGroup.position.set(gn.x, 0, gn.z);
      genGroup.rotation.y = gn.rotY;
      const body = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(2.3, 1.35, 1.3)), hazardMat);
      body.position.y = 0.72;
      body.castShadow = true;
      genGroup.add(body);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.55, 8), metalMat);
      stack.position.set(0.75, 1.6, 0);
      genGroup.add(stack);
      scene.add(genGroup);
    }

    // 7. Instanced Botanical Grass Tufts, Bushes & Ferns (Batched 1-3 Draw Calls)
    const foliage = layout.biomeFoliage;
    if (foliage.grassDensity > 0) {
      // Build crossed-plane grass tuft BufferGeometry (2 intersecting quads per instance)
      const q1 = new THREE.PlaneGeometry(0.68, foliage.grassHeight);
      q1.translate(0, foliage.grassHeight * 0.5, 0);
      const q2 = q1.clone();
      q2.rotateY(Math.PI * 0.5);

      const pos1 = q1.attributes.position.array as Float32Array;
      const pos2 = q2.attributes.position.array as Float32Array;
      const uv1 = q1.attributes.uv.array as Float32Array;
      const uv2 = q2.attributes.uv.array as Float32Array;
      const idx1 = q1.index!.array;
      const idx2 = q2.index!.array;

      const mergedGeo = new THREE.BufferGeometry();
      const positions = new Float32Array(pos1.length + pos2.length);
      positions.set(pos1, 0);
      positions.set(pos2, pos1.length);
      const uvs = new Float32Array(uv1.length + uv2.length);
      uvs.set(uv1, 0);
      uvs.set(uv2, uv1.length);
      const vOffset = pos1.length / 3;
      const indices = new Uint16Array(idx1.length + idx2.length);
      indices.set(idx1, 0);
      for (let i = 0; i < idx2.length; i++) indices[idx1.length + i] = idx2[i] + vOffset;

      mergedGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      mergedGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      mergedGeo.setIndex(new THREE.BufferAttribute(indices, 1));
      mergedGeo.computeVertexNormals();
      q1.dispose();
      q2.dispose();

      const grassMat = new THREE.MeshStandardMaterial({
        map: ProceduralTextures.getGrassTuftTexture(),
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        roughness: 0.88,
        metalness: 0.0,
      });

      const grassPoints: Array<[number, number, number, number]> = [];
      let seed = 1337 + mapId.length * 97;
      const nextRand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };

      const maxRange = layout.halfExtent - 3.2;
      const grassTarget = isMobile ? Math.ceil(foliage.grassDensity * 0.35) : foliage.grassDensity;
      let tries = 0;
      while (grassPoints.length < grassTarget && tries < grassTarget * 5) {
        tries++;
        const gx = (nextRand() * 2 - 1) * maxRange;
        const gz = (nextRand() * 2 - 1) * maxRange;
        if (!isFoliageClearOnLayout(layout, gx, gz, 0.35)) continue;
        grassPoints.push([gx, gz, 0.72 + nextRand() * 0.75, nextRand() * Math.PI]);
      }

      if (grassPoints.length > 0) {
        const grassInst = new THREE.InstancedMesh(mergedGeo, grassMat, grassPoints.length);
        grassInst.name = 'foliage_non_solid';
        grassInst.receiveShadow = true;
        grassPoints.forEach(([gx, gz, gs, gRot], idx) => {
          dummy.position.set(gx, 0, gz);
          dummy.rotation.set(0, gRot, 0);
          dummy.scale.set(gs, gs * (0.85 + (idx % 3) * 0.14), gs);
          dummy.updateMatrix();
          grassInst.setMatrixAt(idx, dummy.matrix);
          colorTmp.setHex(idx % 4 === 0 ? foliage.dryGrassColorHex : foliage.grassColorHex);
          colorTmp.offsetHSL(((idx % 5) - 2) * 0.01, 0, ((idx % 3) - 1) * 0.03);
          grassInst.setColorAt(idx, colorTmp);
        });
        grassInst.instanceMatrix.needsUpdate = true;
        if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
        grassInst.computeBoundingSphere();
        scene.add(grassInst);
      }

      // Bushes (Clustered organic shrubs along compound margins & terrain)
      const bushTarget = isMobile ? Math.ceil(foliage.bushCount * 0.4) : foliage.bushCount;
      if (bushTarget > 0) {
        const bushGeo = new THREE.IcosahedronGeometry(0.68, 1);
        const bushMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.9,
          metalness: 0.02,
        });
        const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushTarget * 3);
        bushInst.name = 'foliage_non_solid';
        bushInst.castShadow = !isMobile;
        bushInst.receiveShadow = true;
        let bIdx = 0;
        let bCount = 0;
        let bTries = 0;
        while (bCount < bushTarget && bTries < bushTarget * 6) {
          bTries++;
          const bx = (nextRand() * 2 - 1) * (maxRange - 1.5);
          const bz = (nextRand() * 2 - 1) * (maxRange - 1.5);
          if (!isFoliageClearOnLayout(layout, bx, bz, 1.1)) continue;
          const bScale = 0.8 + nextRand() * 0.65;
          const bRot = nextRand() * Math.PI * 2;
          for (let lobe = 0; lobe < 3; lobe++) {
            const ang = bRot + lobe * 2.1;
            const ox = lobe === 0 ? 0 : Math.cos(ang) * 0.42 * bScale;
            const oz = lobe === 0 ? 0 : Math.sin(ang) * 0.42 * bScale;
            dummy.position.set(bx + ox, (lobe === 0 ? 0.52 : 0.36) * bScale, bz + oz);
            dummy.rotation.set(0.2 * lobe, ang, 0);
            dummy.scale.set(bScale * (lobe === 0 ? 1.05 : 0.78), bScale * 0.78, bScale * (lobe === 0 ? 1.05 : 0.78));
            dummy.updateMatrix();
            bushInst.setMatrixAt(bIdx, dummy.matrix);
            colorTmp.setHex(foliage.bushColorHex).offsetHSL(0, 0.02, (lobe - 1) * 0.035);
            bushInst.setColorAt(bIdx, colorTmp);
            bIdx++;
          }
          bCount++;
        }
        bushInst.count = bIdx;
        bushInst.instanceMatrix.needsUpdate = true;
        if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
        bushInst.computeBoundingSphere();
        scene.add(bushInst);
      }

      // Broad Ferns (For Forest / Military / Overgrown Biomes)
      const fernTarget = isMobile ? Math.ceil(foliage.fernCount * 0.4) : foliage.fernCount;
      if (fernTarget > 0) {
        const fernGeo = new THREE.ConeGeometry(0.75, 0.38, 6, 1, true);
        const fernMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.85,
          side: THREE.DoubleSide,
        });
        const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, fernTarget);
        fernInst.name = 'foliage_non_solid';
        let fIdx = 0;
        let fTries = 0;
        while (fIdx < fernTarget && fTries < fernTarget * 6) {
          fTries++;
          const fx = (nextRand() * 2 - 1) * (maxRange - 1);
          const fz = (nextRand() * 2 - 1) * (maxRange - 1);
          if (!isFoliageClearOnLayout(layout, fx, fz, 0.8)) continue;
          const fs = 0.75 + nextRand() * 0.55;
          dummy.position.set(fx, 0.24 * fs, fz);
          dummy.rotation.set(Math.PI, nextRand() * Math.PI, 0);
          dummy.scale.set(fs, fs, fs);
          dummy.updateMatrix();
          fernInst.setMatrixAt(fIdx, dummy.matrix);
          colorTmp.setHex(foliage.grassColorHex).offsetHSL(0.02, 0.05, 0.02);
          fernInst.setColorAt(fIdx, colorTmp);
          fIdx++;
        }
        fernInst.count = fIdx;
        fernInst.instanceMatrix.needsUpdate = true;
        if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
        fernInst.computeBoundingSphere();
        scene.add(fernInst);
      }
    }

    // Overhead Industrial Subterranean Truss, Enclosure Ceiling & Lighting Strip for Vault-07
    if (layout.hasSubterraneanTruss) {
      const beamMat = metalMat;
      const roofSpan = layout.halfExtent * 2 + 4;
      const ceiling = new THREE.Mesh(this.ensureAoUv2(new THREE.PlaneGeometry(roofSpan, roofSpan)), concreteMat);
      ceiling.rotation.x = Math.PI / 2;
      ceiling.position.set(0, layout.wallHeight + 0.15, 0);
      scene.add(ceiling);

      const stripGlowMat = new THREE.MeshStandardMaterial({
        color: 0xdff4ff,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.5,
        toneMapped: false,
      });
      for (const bz of [-60, -36, -12, 12, 36, 60]) {
        const beam = new THREE.Mesh(this.ensureAoUv2(new THREE.BoxGeometry(layout.halfExtent * 1.9, 0.85, 1.2)), beamMat);
        beam.position.set(0, layout.wallHeight - 0.5, bz);
        scene.add(beam);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(36, 0.14, 0.45), stripGlowMat);
        strip.position.set(0, layout.wallHeight - 0.96, bz);
        scene.add(strip);
      }
    }
  }

  public static buildSupplyChest(
    chest: BunkerChestState,
    crateMat: THREE.Material,
    metalMat: THREE.Material,
    hazardMat: THREE.Material,
    rotY: number = 0
  ): { chestGroup: THREE.Group; collider: THREE.Box3 } {
    const chestGroup = new THREE.Group();
    chestGroup.name = chest.id;
    (chestGroup as any).interactiveType = 'open_chest';
    (chestGroup as any).targetId = chest.id;
    (chestGroup as any).chestData = chest;

    const rarityColor =
      chest.rarity === 'legendary'
        ? 0xffaa00
        : chest.rarity === 'epic'
        ? 0xaa22ff
        : chest.rarity === 'rare'
        ? 0x2288ff
        : chest.rarity === 'uncommon'
        ? 0x22cc44
        : 0xcbd5e1;

    const cType = chest.containerType || 'military_crate';
    const [baseWidth, baseHeight, baseDepth] =
      cType === 'armory_stash'
        ? [1.72, 0.72, 1.0]
        : cType === 'weapon_case'
        ? [1.48, 0.38, 0.62]
        : cType === 'medical_crate'
        ? [1.08, 0.56, 0.74]
        : cType === 'ammo_box'
        ? [0.92, 0.44, 0.54]
        : cType === 'supply_box'
        ? [1.26, 0.58, 0.8]
        : [1.46, 0.62, 0.86];

    const bodyMat =
      cType === 'medical_crate'
        ? new THREE.MeshStandardMaterial({ color: 0xe6efe8, roughness: 0.55, metalness: 0.12 })
        : cType === 'weapon_case'
        ? new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.48, metalness: 0.55 })
        : cType === 'ammo_box'
        ? new THREE.MeshStandardMaterial({ color: 0x4b5336, roughness: 0.65, metalness: 0.48 })
        : crateMat;

    // Use custom GLB models for all bunker/world chest types (reusing tactical supply/weapon crates for armory_stash & weapon_case)
    const isGlbBackedChest =
      cType === 'military_crate' ||
      cType === 'supply_box' ||
      cType === 'medical_crate' ||
      cType === 'ammo_box' ||
      cType === 'weapon_case' ||
      cType === 'armory_stash';
    const glbCrate =
      cType === 'military_crate'
        ? createWoodenMilitaryCrateInstance(!!chest.isOpen)
        : cType === 'supply_box'
        ? createSupplyCrateInstance(!!chest.isOpen)
        : cType === 'armory_stash'
        ? createSupplyCrateInstance(!!chest.isOpen, 1.64)
        : cType === 'weapon_case'
        ? createWeaponDropCaseInstance(1.38)
        : cType === 'medical_crate'
        ? createHealthBoxInstance('chest')
        : cType === 'ammo_box'
        ? createAmmoBoxInstance('chest')
        : null;

    if (glbCrate) {
      chestGroup.add(glbCrate.modelGroup);
      const glbRim = new THREE.Mesh(
        new THREE.BoxGeometry(glbCrate.size.x + 0.08, 0.035, glbCrate.size.z + 0.08),
        new THREE.MeshStandardMaterial({
          color: rarityColor,
          emissive: rarityColor,
          emissiveIntensity: chest.isOpen ? 0.25 : 1.7,
          roughness: 0.2,
          toneMapped: false,
        })
      );
      glbRim.name = 'rarity_rim';
      glbRim.position.y = 0.02;
      chestGroup.add(glbRim);
    } else {
      const shellGroup = new THREE.Group();
      shellGroup.name = 'procedural_crate_shell';

      // 1. Container Base
      const baseMesh = new THREE.Mesh(
        this.ensureAoUv2(new THREE.BoxGeometry(baseWidth, baseHeight, baseDepth)),
        bodyMat
      );
      baseMesh.position.y = baseHeight / 2;
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      shellGroup.add(baseMesh);

      // Corner brackets on base
      const bracketGeo = this.ensureAoUv2(new THREE.BoxGeometry(0.09, baseHeight + 0.02, 0.09));
      [
        [-baseWidth / 2, baseDepth / 2],
        [baseWidth / 2, baseDepth / 2],
        [-baseWidth / 2, -baseDepth / 2],
        [baseWidth / 2, -baseDepth / 2],
      ].forEach(([cx, cz]) => {
        const bracket = new THREE.Mesh(bracketGeo, metalMat);
        bracket.position.set(cx, baseHeight / 2, cz);
        shellGroup.add(bracket);
      });

      // Medical Cross Emblem on front of Medical Crate
      if (cType === 'medical_crate') {
        const medRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 });
        const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.04), medRedMat);
        crossH.position.set(0, baseHeight * 0.52, baseDepth / 2 + 0.015);
        shellGroup.add(crossH);
        const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, 0.04), medRedMat);
        crossV.position.set(0, baseHeight * 0.52, baseDepth / 2 + 0.015);
        shellGroup.add(crossV);
      } else if (cType === 'supply_box') {
        // Recon Comms Antenna Whip
        const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.7, 6), metalMat);
        antenna.position.set(baseWidth * 0.4, baseHeight + 0.32, -baseDepth * 0.36);
        shellGroup.add(antenna);
      }

      // Glowing Rarity Rim around the upper lip (HDR Selective Bloom)
      const rim = new THREE.Mesh(
        new THREE.BoxGeometry(baseWidth + 0.04, 0.05, baseDepth + 0.04),
        new THREE.MeshStandardMaterial({
          color: rarityColor,
          emissive: rarityColor,
          emissiveIntensity: 1.7,
          roughness: 0.2,
          toneMapped: false,
        })
      );
      rim.name = 'rarity_rim';
      rim.position.y = baseHeight;
      chestGroup.add(rim);

      // 2. Hinged Lid Pivot Group
      const lidPivot = new THREE.Group();
      lidPivot.name = 'lid_pivot';
      lidPivot.position.set(0, baseHeight, -baseDepth / 2);

      const lidDepth = baseDepth + 0.04;
      const lidHeight = cType === 'weapon_case' ? 0.12 : 0.17;
      const lidWidth = baseWidth + 0.06;

      const lidMesh = new THREE.Mesh(
        this.ensureAoUv2(new THREE.BoxGeometry(lidWidth, lidHeight, lidDepth)),
        bodyMat
      );
      lidMesh.position.set(0, lidHeight / 2, lidDepth / 2);
      lidMesh.castShadow = true;
      lidPivot.add(lidMesh);

      // Hazard stripe on lid for armory & military crates
      if (cType === 'armory_stash' || cType === 'military_crate') {
        const lidStripe = new THREE.Mesh(
          this.ensureAoUv2(new THREE.BoxGeometry(lidWidth - 0.2, 0.02, 0.2)),
          hazardMat
        );
        lidStripe.position.set(0, lidHeight + 0.01, lidDepth / 2);
        lidPivot.add(lidStripe);
      }

      // Locking clasps on front
      const latch = new THREE.Mesh(
        this.ensureAoUv2(new THREE.BoxGeometry(0.18, 0.2, 0.07)),
        metalMat
      );
      latch.position.set(0, 0, lidDepth);
      lidPivot.add(latch);

      lidPivot.rotation.x = chest.isOpen ? -1.35 : 0;
      (lidPivot as any).closedRotX = 0;
      (lidPivot as any).openRotX = -1.35;
      (lidPivot as any).targetRotX = chest.isOpen ? -1.35 : 0;
      shellGroup.add(lidPivot);
      chestGroup.add(shellGroup);

      if (isGlbBackedChest) {
        chestGroup.userData.needsGltfCrate = true;
      }
    }

    // 3. Vertical Tactical Light Pillar
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 2.8, 8),
      new THREE.MeshBasicMaterial({
        color: rarityColor,
        transparent: true,
        opacity: chest.isOpen ? 0.12 : 0.42,
      })
    );
    beam.position.y = 1.4;
    beam.name = 'rarity_beam';
    chestGroup.add(beam);

    chestGroup.position.set(chest.x, chest.y, chest.z);
    chestGroup.rotation.y = rotY;

    const collider = new THREE.Box3(
      new THREE.Vector3(chest.x - baseWidth / 2, chest.y, chest.z - baseDepth / 2),
      new THREE.Vector3(chest.x + baseWidth / 2, chest.y + baseHeight + 0.17, chest.z + baseDepth / 2)
    );

    return { chestGroup, collider };
  }

  public static upgradeSupplyChest(chestGroup: THREE.Group): boolean {
    if (!chestGroup.userData?.needsGltfCrate) return false;
    const chestData = (chestGroup as any).chestData as BunkerChestState | undefined;
    const cType = chestData?.containerType || 'military_crate';
    const isOpen = !!chestData?.isOpen;
    const glbCrate =
      cType === 'military_crate'
        ? createWoodenMilitaryCrateInstance(isOpen)
        : cType === 'supply_box'
        ? createSupplyCrateInstance(isOpen)
        : cType === 'armory_stash'
        ? createSupplyCrateInstance(isOpen, 1.64)
        : cType === 'weapon_case'
        ? createWeaponDropCaseInstance(1.38)
        : cType === 'medical_crate'
        ? createHealthBoxInstance('chest')
        : cType === 'ammo_box'
        ? createAmmoBoxInstance('chest')
        : null;
    if (!glbCrate) return false;

    const oldShell = chestGroup.getObjectByName('procedural_crate_shell');
    if (oldShell) {
      chestGroup.remove(oldShell);
      oldShell.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
    }

    chestGroup.add(glbCrate.modelGroup);

    const rim = chestGroup.getObjectByName('rarity_rim') as THREE.Mesh | undefined;
    if (rim) {
      if (rim.geometry) rim.geometry.dispose();
      rim.geometry = new THREE.BoxGeometry(glbCrate.size.x + 0.08, 0.035, glbCrate.size.z + 0.08);
      rim.position.y = 0.02;
    }

    chestGroup.userData.needsGltfCrate = false;
    return true;
  }

  public static upgradeBarrelDestructible(barrelGroup: THREE.Group): boolean {
    if (!barrelGroup.userData?.needsGltfBarrel) return false;
    const glbDrum = createOilDrumInstance();
    if (!glbDrum) return false;

    const intactGroup = barrelGroup.userData.intactGroup as THREE.Group | undefined;
    if (!intactGroup) return false;

    const oldShell = intactGroup.getObjectByName('procedural_barrel_shell');
    if (oldShell) {
      intactGroup.remove(oldShell);
      oldShell.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
    }

    const oldDrumMat = barrelGroup.userData.primaryMat as THREE.Material | undefined;
    if (oldDrumMat) {
      oldDrumMat.dispose();
    }

    intactGroup.add(glbDrum.modelGroup);
    barrelGroup.userData.primaryMat = glbDrum.primaryMat;
    barrelGroup.userData.baseColorHex = 0xffffff;
    barrelGroup.userData.needsGltfBarrel = false;
    return true;
  }

  public static upgradeTireStacks(scene: THREE.Scene): boolean {
    const root = scene.getObjectByName('tire_stacks_root') as THREE.Group | undefined;
    if (!root || !root.userData?.needsGltfTireStacks || !isTireStackReady()) return false;

    const tireStacks = root.userData.tireStacks as Array<{
      x: number;
      z: number;
      sx: number;
      sy: number;
      sz: number;
      rotY: number;
    }> | undefined;
    if (!tireStacks || tireStacks.length === 0) return false;

    const oldInst = root.getObjectByName('procedural_tire_stacks') as THREE.InstancedMesh | undefined;
    if (oldInst) {
      root.remove(oldInst);
      if (oldInst.geometry) oldInst.geometry.dispose();
      if (oldInst.material) {
        const mats = Array.isArray(oldInst.material) ? oldInst.material : [oldInst.material];
        for (const m of mats) m.dispose();
      }
    }

    for (const ts of tireStacks) {
      const glbTires = createTireStackInstance();
      if (glbTires) {
        glbTires.modelGroup.position.set(ts.x, 0, ts.z);
        glbTires.modelGroup.rotation.y = ts.rotY;
        glbTires.modelGroup.scale.set(ts.sx, ts.sy, ts.sz);
        root.add(glbTires.modelGroup);
      }
    }

    root.userData.needsGltfTireStacks = false;
    return true;
  }

  private static buildTruckCargoGroup(): THREE.Group | null {
    const first = createAmmoBoxLargeInstance();
    if (!first) return null;

    const cargoGroup = new THREE.Group();
    cargoGroup.name = 'truck_cargo_glb';
    const boxH = first.size.y || 0.254;
    const deckY = 1.215;

    const stacks: Array<{ x: number; z: number; rotY: number; tiers: number }> = [
      { x: -0.46, z: -0.22, rotY: Math.PI / 2 + 0.04, tiers: 3 },
      { x: 0.44, z: -0.28, rotY: Math.PI / 2 - 0.05, tiers: 2 },
      { x: -0.05, z: -1.42, rotY: 0.08, tiers: 2 },
      { x: 0.42, z: -2.24, rotY: Math.PI / 2 - 0.12, tiers: 1 },
    ];

    let usedFirst = false;
    for (const st of stacks) {
      for (let tier = 0; tier < st.tiers; tier++) {
        const crate = !usedFirst ? first : createAmmoBoxLargeInstance();
        usedFirst = true;
        if (!crate) continue;
        crate.modelGroup.position.set(st.x, deckY + tier * boxH, st.z);
        crate.modelGroup.rotation.y = st.rotY + (tier % 2 === 0 ? 0.02 : -0.03);
        cargoGroup.add(crate.modelGroup);
      }
    }

    return cargoGroup;
  }

  public static upgradeTrucks(scene: THREE.Scene): boolean {
    const root = scene.getObjectByName('trucks_root') as THREE.Group | undefined;
    if (!root) return false;

    let anyUpgraded = false;
    for (const child of root.children) {
      if (!(child instanceof THREE.Group)) continue;

      if (child.userData?.needsGltfTruck && isMilitaryTruckReady()) {
        const glbTruck = createMilitaryTruckInstance();
        if (glbTruck) {
          const oldShell = child.getObjectByName('procedural_truck_shell');
          if (oldShell) {
            child.remove(oldShell);
            oldShell.traverse((obj) => {
              const m = obj as THREE.Mesh;
              if (m.geometry) m.geometry.dispose();
            });
          }

          child.add(glbTruck.modelGroup);
          child.userData.needsGltfTruck = false;
          anyUpgraded = true;
        }
      }

      if (!child.userData?.needsGltfTruck && child.userData?.needsTruckCargo && isAmmoBoxLargeReady()) {
        const cargo = this.buildTruckCargoGroup();
        if (cargo) {
          child.add(cargo);
          child.userData.needsTruckCargo = false;
          anyUpgraded = true;
        }
      }
    }

    return anyUpgraded;
  }

  public static upgradeShipContainers(scene: THREE.Scene): boolean {
    const root = scene.getObjectByName('shipping_containers_root') as THREE.Group | undefined;
    if (!root || !isShipContainerReady()) return false;

    let anyUpgraded = false;
    for (const child of root.children) {
      if (!(child instanceof THREE.Group) || !child.userData?.needsGltfContainer) continue;
      const dims = child.userData.dims as { w: number; h: number; d: number } | undefined;
      if (!dims) continue;

      const glb = createShipContainerInstance(dims.w, dims.h, dims.d);
      if (!glb) continue;

      const oldShell = child.getObjectByName('procedural_container_shell');
      if (oldShell) {
        child.remove(oldShell);
        oldShell.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
        });
      }

      child.add(glb.modelGroup);
      child.userData.needsGltfContainer = false;
      anyUpgraded = true;
    }

    return anyUpgraded;
  }

  public static upgradePalletStacks(scene: THREE.Scene): boolean {
    const root = scene.getObjectByName('pallet_stacks_root') as THREE.Group | undefined;
    if (!root || !root.userData?.needsGltfPallets || !isWoodenPalletReady()) return false;

    const palletStacks = root.userData.palletStacks as Array<{
      x: number;
      z: number;
      sx: number;
      sy: number;
      sz: number;
      rotY: number;
    }> | undefined;
    if (!palletStacks || palletStacks.length === 0) return false;

    const oldInst = root.getObjectByName('procedural_pallet_stacks') as THREE.InstancedMesh | undefined;
    if (oldInst) {
      root.remove(oldInst);
      if (oldInst.geometry) oldInst.geometry.dispose();
    }

    for (const pl of palletStacks) {
      const stack = createWoodenPalletStackInstance(5);
      if (stack) {
        stack.modelGroup.position.set(pl.x, 0, pl.z);
        stack.modelGroup.rotation.y = pl.rotY;
        stack.modelGroup.scale.set(pl.sx, pl.sy, pl.sz);
        root.add(stack.modelGroup);
      }
    }

    root.userData.needsGltfPallets = false;
    return true;
  }

  public static upgradeCoverCrates(scene: THREE.Scene): boolean {
    const root = scene.getObjectByName('cover_crates_root') as THREE.Group | undefined;
    if (!root || !root.userData?.needsGltfCoverCrates || !isWoodenMilitaryCrateReady()) return false;

    const coverCrates = root.userData.coverCrates as Array<{
      x: number;
      z: number;
      sx: number;
      sy: number;
      sz: number;
      rotY: number;
    }> | undefined;
    if (!coverCrates || coverCrates.length === 0) return false;

    const oldInst = root.getObjectByName('procedural_cover_crates') as THREE.InstancedMesh | undefined;
    if (oldInst) {
      root.remove(oldInst);
      if (oldInst.geometry) oldInst.geometry.dispose();
    }

    for (const cr of coverCrates) {
      const glbCover = createCoverCrateInstance(2.0 * cr.sx, 1.6 * cr.sy, 2.0 * cr.sz);
      if (glbCover) {
        glbCover.modelGroup.position.set(cr.x, 0, cr.z);
        glbCover.modelGroup.rotation.y = cr.rotY;
        root.add(glbCover.modelGroup);
      }
    }

    root.userData.needsGltfCoverCrates = false;
    return true;
  }
}
