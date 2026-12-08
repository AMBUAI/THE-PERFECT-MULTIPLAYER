import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {
  PlayerNetworkState,
  LootItemNetwork,
  DestructibleObjectState,
  BunkerDoorState,
  BunkerChestState,
  MapId,
  PlayerInput,
  CamoPattern,
  CosmeticLoadout,
  ThrowableType,
  ActiveTacticalZone,
  WeaponAttachmentId,
} from '../../shared/types.ts';
import { WEAPON_CATALOG, FOOD_CATALOG, STARTER_WEAPON_ID } from '../../shared/weapons.ts';
import { DEFAULT_COSMETIC_LOADOUT, sanitizeCosmeticLoadout, serializeCosmeticLoadout } from '../../shared/cosmetics.ts';
import { MAPS_CATALOG } from '../../shared/maps.ts';
import { computeHorizontalMoveVector, getForwardVectorFromYaw } from '../../shared/movement.ts';
import {
  getMapLayout,
  buildDynamicColliders,
  resolveHorizontalCollision,
  resolveSweptCollision,
  getWalkableSupportY,
  raycastLayoutDistance,
  MapLayoutSpec,
  SolidBoxCollider,
} from '../../shared/mapLayouts.ts';
import { MapBuilder } from './MapBuilder.ts';
import { ProceduralTextures } from './ProceduralTextures.ts';
import { WeaponRenderer } from './WeaponRenderer.ts';
import { CharacterRenderer, OperatorCharacter } from './CharacterRenderer.ts';
import { loadSoldierModelTemplate, setSoldierTextureAnisotropy } from './SoldierModelLoader.ts';
import {
  loadDuffelBackpackTemplate,
  loadFuturisticWingsBackpackTemplate,
  loadMilitaryBackpackTemplate,
  loadPicnicBasketTemplate,
  loadSmallBackpackTemplate,
  setCosmeticModelAnisotropy,
} from './CosmeticModelLoader.ts';
import {
  loadAmmoBoxLargeTemplate,
  loadAmmoDropBoxTemplate,
  loadAmmoHealthBoxTemplate,
  loadDeathCrateTemplate,
  loadKeycardTemplate,
  loadMedicinePouchTemplate,
  loadMilitaryTruckTemplate,
  loadMreRationTemplate,
  loadOilDrumTemplate,
  loadSciFiCrateTemplate,
  loadShipContainerTemplate,
  loadSupplyCrateTemplate,
  loadTireStackTemplate,
  loadWoodenMilitaryCrateTemplate,
  loadWoodenPalletTemplate,
  preloadAllPropModels,
  setPropTextureAnisotropy,
} from './PropModelLoader.ts';
import {
  GLB_WEAPON_CONFIGS,
  loadGlbWeaponTemplate,
  setWeaponTextureAnisotropy,
} from './WeaponModelLoader.ts';
import { safeRequestPointerLock } from './pointerLock.ts';
import { soundEngine, FootstepSurface } from '../audio/SoundSystem.ts';
import {
  getWebGLCapabilities,
  isRendererContextHealthy,
  safeDisposeRenderer,
} from './webglCapabilities.ts';

// Lightweight AA Tactical Vignette Post-Process Shader (Zero grey wash)
const TacticalVignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    darkness: { value: 0.12 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float darkness;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      float dist = length(vUv - vec2(0.5)) * 1.4142;
      float vig = mix(1.0, 1.0 - darkness, smoothstep(0.42, 0.98, dist));
      gl_FragColor = vec4(texel.rgb * vig, texel.a);
    }
  `,
};

// Pre-allocated math helpers for zero GC in render loop
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _v5 = new THREE.Vector3();
const _v6 = new THREE.Vector3();
const _v7 = new THREE.Vector3();
const _c1 = new THREE.Color();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

let activePreloadPromise: Promise<void> | null = null;

/**
 * Warms core character, weapon, and prop 3D GLB assets in the background
 * (used during the 5-second lobby countdown and practice entry so deployment is instant).
 */
export function preloadMatchAssets(): Promise<void> {
  if (activePreloadPromise) return activePreloadPromise;
  activePreloadPromise = Promise.allSettled([
    loadSoldierModelTemplate(),
    loadMilitaryBackpackTemplate(),
    loadSmallBackpackTemplate(),
    loadDuffelBackpackTemplate(),
    loadFuturisticWingsBackpackTemplate(),
    loadPicnicBasketTemplate(),
    ...Object.keys(GLB_WEAPON_CONFIGS).map((id) => loadGlbWeaponTemplate(id)),
    preloadAllPropModels(),
  ])
    .then(() => undefined)
    .finally(() => {
      activePreloadPromise = null;
    });
  return activePreloadPromise;
}

export interface EngineCallbacks {
  onSendInput: (input: PlayerInput) => void;
  onFireShot: (origin: [number, number, number], direction: [number, number, number], weaponId: string) => void;
  onInteract: (
    targetId: string,
    type: 'pickup' | 'bunker_code' | 'door' | 'open_chest' | 'claim_chest_weapon' | 'toggle_attachment',
    codeInput?: string,
    targetSlot?: number
  ) => void;
  onOpenKeypad?: () => void;
  onHitMarker?: (isHeadshot: boolean) => void;
  onAimChange?: (isAiming: boolean) => void;
  onCameraModeChange?: (isThirdPerson: boolean) => void;
  onWeaponChange?: (weaponId: string, slot: number) => void;
  onToggleScoreboard?: () => void;
  onToggleBackpack?: () => void;
  onThrowableTypeChange?: (throwableType: ThrowableType) => void;
  onFlashEffect?: (intensity: number, durationMs: number) => void;
}

export class GameEngine {
  private container: HTMLDivElement;
  private renderer!: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private composerTarget: THREE.WebGLRenderTarget | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean = false;
  private isMobile: boolean = false;
  private frameId: number = 0;
  private isDisposed: boolean = false;
  private isOverlayOpen: boolean = false;
  private resizeObserver: ResizeObserver | null = null;
  private skyDomeMesh: THREE.Object3D | null = null;
  private loopErrorLogged: boolean = false;
  private clock = new THREE.Clock();
  private callbacks: EngineCallbacks;

  // View settings (FPP / TPP)
  public isThirdPerson: boolean = false;
  public localOutfit: CamoPattern = 'woodland';
  public localCosmeticLoadout: CosmeticLoadout = { ...DEFAULT_COSMETIC_LOADOUT };
  private localCosmeticKey: string = serializeCosmeticLoadout(DEFAULT_COSMETIC_LOADOUT);
  private currentTppRight: number = 0.62;
  private currentTppUp: number = 0.18;
  private currentTppDist: number = 2.65;

  // Player state
  public localPlayerId: string = '';
  public localState: PlayerNetworkState | null = null;
  private yaw: number = 0;
  private pitch: number = 0;
  private currentWeaponId: string = STARTER_WEAPON_ID;
  private lastSlotSwitchTime: number = 0;
  private collisionRebuildTimer: number | null = null;
  private isContextLost: boolean = false;
  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.isContextLost = true;
  };
  private onContextRestored = () => {
    this.isContextLost = false;
    if (this.scene && isRendererContextHealthy(this.renderer)) {
      const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envRenderTarget?.dispose();
      this.envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRenderTarget.texture;
      roomEnv.dispose();
      pmremGenerator.dispose();
    }
  };

  // Input
  public inputState: PlayerInput = {
    seq: 0,
    forward: 0,
    strafe: 0,
    yaw: 0,
    pitch: 0,
    isSprinting: false,
    isCrouching: false,
    isProne: false,
    isJumping: false,
    isShooting: false,
    isAiming: false,
    isReloading: false,
    isMelee: false,
    throwGrenade: false,
    useMedkit: false,
    useFood: false,
    weaponSlot: 0,
    interact: false,
  };
  private heldMoveKeys = new Set<string>();

  // Viewmodel & TPP Local Full-Body Character
  private viewModelGroup = new THREE.Group();
  private currentViewModelWeapon: THREE.Group | null = null;
  private currentAdsTarget = new THREE.Vector3(0, -0.086, -0.28);
  private localCharacter: ReturnType<typeof CharacterRenderer.createCharacter> | null = null;
  private localCharWeapon: THREE.Group | null = null;
  private shootAnimUntil: number = 0;
  private meleeSwingUntil: number = 0;
  private lastMeleeAttackTime: number = 0;
  private lastAutoFireTime: number = 0;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private muzzleFlashLight!: THREE.PointLight;
  private muzzleFlashMesh!: THREE.Group;
  private muzzleFlashMat!: THREE.MeshBasicMaterial;
  private muzzleFlashTimer: number = 0;
  private muzzleFlashDuration: number = 0.055;
  private muzzleFlashPeakIntensity: number = 7.0;

  private reloadTimerId: number | null = null;
  private targetFps: number = 60;
  private lastRenderTime: number = 0;

  // Player runtime gameplay preferences
  private sniperSensMultiplier: number = 0.65;
  private invertY: boolean = false;
  private aimAssistEnabled: boolean = true;
  private reducedShake: boolean = false;

  // Tactical movement & combat state
  public selectedThrowableType: ThrowableType = 'frag';
  private isSliding: boolean = false;
  private slideUntil: number = 0;
  private slideCooldownUntil: number = 0;
  private onLadder: boolean = false;
  private lastLadderStepY: number = 0;
  private fallPeakY: number = 0;
  private cameraShakeTrauma: number = 0;
  private inspectUntil: number = 0;
  private burstTimers: number[] = [];

  // Shared VFX Geometries & Pooled Active VFX Lists (Zero GC per shot)
  private sparkGeo = new THREE.BoxGeometry(0.032, 0.032, 0.11);
  private shellGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.026, 6);
  private shotgunHullGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.038, 8);
  private tracerBoltGeo = new THREE.CylinderGeometry(0.012, 0.006, 1.0, 6);
  private grenadeGeo = new THREE.SphereGeometry(0.095, 10, 8);
  private brassShellMat = new THREE.MeshStandardMaterial({ color: 0xd4a438, metalness: 0.92, roughness: 0.22 });
  private shotgunHullMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.25, roughness: 0.45 });
  private grenadeMat = new THREE.MeshStandardMaterial({ color: 0x3b4d32, metalness: 0.55, roughness: 0.48 });

  private activeGrenades: Array<{
    mesh: THREE.Mesh;
    grenadeType: ThrowableType;
    origin: THREE.Vector3;
    target: THREE.Vector3;
    startTime: number;
    detonateAt: number;
  }> = [];
  private activeZones: ActiveTacticalZone[] = [];
  private zoneVisuals = new Map<string, { group: THREE.Group; kind: 'smoke' | 'fire'; radius: number; lastEmitAt: number }>();

  private activeSparks: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    life: number;
    maxLife: number;
  }> = [];
  private activeTracers: Array<{
    line: THREE.Line;
    mat: THREE.LineBasicMaterial;
    life: number;
    maxLife: number;
  }> = [];
  private activeTracerBolts: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    start: THREE.Vector3;
    dir: THREE.Vector3;
    totalDist: number;
    traveled: number;
    speed: number;
  }> = [];
  private activeDustPuffs: Array<{
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    vel: THREE.Vector3;
    life: number;
    maxLife: number;
    startScale: number;
    endScale: number;
    peakOpacity: number;
  }> = [];
  private activeShells: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    angVel: THREE.Vector3;
    life: number;
    bounced: boolean;
  }> = [];

  private recoilPitch: number = 0;
  private recoilZ: number = 0;
  private camRecoilPitch: number = 0;
  private camRecoilYaw: number = 0;
  private camRecoilRoll: number = 0;
  private adsBlend: number = 0;
  private lastFootstepTime: number = 0;

  // Local physics prediction & fluid momentum
  public predictedPos = new THREE.Vector3(0, 0, 0);
  public velocity = new THREE.Vector3(0, 0, 0);
  private verticalVelocity: number = 0;
  private isGrounded: boolean = true;
  private currentEyeHeight: number = 1.7;
  private walkCycle: number = 0;
  private hasInitializedPos: boolean = false;

  // Camera dynamics, head bob & weapon sway
  private lastYaw: number = 0;
  private lastPitch: number = 0;
  private swayX: number = 0;
  private swayY: number = 0;
  private swayRoll: number = 0;
  private sprintCantY: number = 0;
  private sprintCantZ: number = 0;

  // Auto-Sprint state tracking (Desktop W hold / Shift & Mobile >85% forward joystick)
  private manualShiftSprint: boolean = false;
  private forwardHoldStartTime: number | null = null;
  private isMobileMoveActive: boolean = false;
  private sprintCancelledUntil: number = 0;

  // World objects
  private colliders: THREE.Box3[] = [];
  private interactables: THREE.Object3D[] = [];
  private worldCollisionMeshes: THREE.Object3D[] = [];
  private cameraRaycaster = new THREE.Raycaster();
  private otherPlayers = new Map<
    string,
    {
      group: THREE.Group;
      char: OperatorCharacter;
      outfit: CamoPattern;
      cosmeticLoadout?: CosmeticLoadout;
      cosmeticKey: string;
      targetPos: THREE.Vector3;
      targetYaw: number;
      weaponId: string;
      activeAttachments?: WeaponAttachmentId[];
      isSprinting: boolean;
      isCrouching: boolean;
      isProne: boolean;
      isJumping: boolean;
      isShooting: boolean;
      isAiming: boolean;
      pitch: number;
      flashMesh: THREE.Mesh;
      flashLight: THREE.PointLight | null;
      flashTimer: number;
      lastFlashTrigger: number;
      lastStepAt: number;
    }
  >();
  private currentMapId: MapId = 'military_base';
  private currentDestructibles: DestructibleObjectState[] = [];
  private currentChests: Record<string, BunkerChestState> = {};
  private cachedDynColliders: SolidBoxCollider[] = [];
  private dynCollidersDirty: boolean = true;
  private destructibleMeshes = new Map<string, THREE.Object3D>();
  private lootMeshes = new Map<string, THREE.Object3D>();
  private chestMeshes = new Map<string, THREE.Object3D>();
  private bunkerMesh?: THREE.Group;
  private bunkerTargetDoorY: number = 2.2;
  private lastBunkerOpen: boolean = false;

  private getDynColliders(): SolidBoxCollider[] {
    if (this.dynCollidersDirty) {
      this.cachedDynColliders = buildDynamicColliders(this.currentDestructibles, this.currentChests);
      this.dynCollidersDirty = false;
    }
    return this.cachedDynColliders;
  }

  // Raycasting for interactions
  private raycaster = new THREE.Raycaster();
  public nearbyInteraction: {
    prompt: string;
    targetId: string;
    type: 'pickup' | 'bunker_code' | 'door' | 'open_chest' | 'claim_chest_weapon';
  } | null = null;

  constructor(container: HTMLDivElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.initThree();
    this.setupInputs();
  }

  private initThree() {
    const caps = getWebGLCapabilities();
    this.isSoftwareGl = !caps.webglSupported || caps.isSoftwareGl;

    this.isMobile =
      /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      window.matchMedia('(pointer: coarse)').matches;

    const graphicsPreset = (localStorage.getItem('tpm_graphics_preset') || 'high').toLowerCase();
    const isLowPreset = graphicsPreset === 'low';
    const deviceMem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
    const isLowMemMobile = typeof deviceMem === 'number' && deviceMem <= 4;
    const dprCap = this.isSoftwareGl
      ? 1
      : isLowPreset
      ? 1
      : this.isMobile
      ? isLowMemMobile
        ? 1
        : 1.15
      : graphicsPreset === 'medium'
      ? 1.5
      : 2;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobile,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !isLowPreset;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Sharpen grazing-angle floor, asphalt, and dirt track textures
    const rawMaxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const maxAniso = this.isMobile ? Math.min(2, rawMaxAniso) : rawMaxAniso;
    ProceduralTextures.applyAnisotropy(maxAniso);
    setSoldierTextureAnisotropy(maxAniso);
    setCosmeticModelAnisotropy(maxAniso);
    setPropTextureAnisotropy(maxAniso);
    setWeaponTextureAnisotropy(maxAniso);
    this.ensureCustomSoldierLoaded();
    this.ensureWeaponModelsLoaded();
    this.ensurePropModelsLoaded();

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.setSize(width, height);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored, false);
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    // Keep camera.far >= 420 on mobile so sky_dome (radius >= 260) never gets far-plane clipped
    this.camera = new THREE.PerspectiveCamera(75, width / height, 0.05, this.isMobile ? 420 : 560);
    this.scene.add(this.camera);

    // Studio IBL Environment Reflection (for crisp metalness & lenses)
    if (isRendererContextHealthy(this.renderer)) {
      const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRenderTarget.texture;
      this.scene.environmentIntensity = 0.88;
      roomEnv.dispose();
      pmremGenerator.dispose();
    }

    // Atmospheric Hemisphere + Crisp Soft-Shadow Directional Sunlight
    this.hemiLight = new THREE.HemisphereLight(0xddeeff, 0x334422, 0.88);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff2d8, 1.85);
    this.sunLight.position.set(45, 85, 35);
    this.sunLight.castShadow = !this.isSoftwareGl && !isLowPreset;
    const shadowSize = this.isMobile ? 512 : graphicsPreset === 'medium' ? 1024 : 2048;
    this.sunLight.shadow.mapSize.width = shadowSize;
    this.sunLight.shadow.mapSize.height = shadowSize;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.sunLight.shadow.radius = this.isMobile ? 1.5 : 2.4;
    const d = 62;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    // Lightweight Post-Processing (HDR Selective Bloom + ACESFilmic Output + Subtle Vignette)
    if (!this.isSoftwareGl && !isLowPreset && !this.isMobile) {
      const pr = this.renderer.getPixelRatio();
      this.composerTarget = new THREE.WebGLRenderTarget(
        Math.max(1, Math.floor(width * pr)),
        Math.max(1, Math.floor(height * pr)),
        {
          type: THREE.HalfFloatType,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
        }
      );
      this.composer = new EffectComposer(this.renderer, this.composerTarget);
      this.composer.setPixelRatio(pr);
      this.composer.setSize(width, height);

      this.composer.addPass(new RenderPass(this.scene, this.camera));

      // Half-res Selective Bloom triggers strictly on bright HDR emissives (> 1.38) so sunlit surfaces/snow/clothes never bloom
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
        0.26,
        0.26,
        1.38
      );
      this.composer.addPass(this.bloomPass);

      this.composer.addPass(new OutputPass());
      this.composer.addPass(new ShaderPass(TacticalVignetteShader));
    }

    // Viewmodel setup in camera space + close-range fill & rim lights so weapons stay crisp indoors and on mobile
    const viewmodelKeyFill = new THREE.PointLight(0xeef5ff, this.isMobile ? 1.12 : 0.92, 3.6, 1.3);
    viewmodelKeyFill.position.set(0.45, 0.42, 0.2);
    this.camera.add(viewmodelKeyFill);

    const viewmodelRimFill = new THREE.PointLight(0xffe9c7, this.isMobile ? 0.45 : 0.3, 2.8, 1.5);
    viewmodelRimFill.position.set(-0.35, 0.2, -0.55);
    this.camera.add(viewmodelRimFill);

    this.camera.add(this.viewModelGroup);
    this.viewModelGroup.position.set(0.24, -0.22, -0.45);

    // Multi-plane Starburst Muzzle Flash (HDR boosted) + Dynamic Point Light
    this.muzzleFlashLight = new THREE.PointLight(0xffaa33, 0, 14);
    this.muzzleFlashLight.position.set(0, 0.04, -0.88);
    this.viewModelGroup.add(this.muzzleFlashLight);

    this.muzzleFlashMesh = new THREE.Group();
    this.muzzleFlashMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xffe47a).multiplyScalar(1.9),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    for (let r = 0; r < 3; r++) {
      const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.085), this.muzzleFlashMat);
      fin.rotation.z = (r * Math.PI) / 3;
      this.muzzleFlashMesh.add(fin);
    }
    const flashCore = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), this.muzzleFlashMat);
    this.muzzleFlashMesh.add(flashCore);
    this.muzzleFlashMesh.position.set(0, 0.02, -0.9);
    this.viewModelGroup.add(this.muzzleFlashMesh);

    this.applyRuntimeSettings();
    window.addEventListener('resize', this.onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.container);
    }
    this.updateViewModelWeapon(this.currentWeaponId);
    this.startLoop();
  }

  public applyRuntimeSettings() {
    const fps = parseInt(localStorage.getItem('tpm_target_fps') || '60', 10);
    this.targetFps = Number.isNaN(fps) ? 60 : fps;

    const sniperSens = parseInt(localStorage.getItem('tpm_sniper_sens') || '65', 10);
    this.sniperSensMultiplier = Number.isNaN(sniperSens) ? 0.65 : Math.max(0.15, Math.min(2.0, sniperSens / 100));
    this.invertY = localStorage.getItem('tpm_invert_y') === 'true';
    this.aimAssistEnabled = localStorage.getItem('tpm_aim_assist') !== 'false';
    this.reducedShake = localStorage.getItem('tpm_reduced_shake') === 'true';

    const musicVol = parseInt(localStorage.getItem('tpm_music_vol') || '35', 10);
    if (!Number.isNaN(musicVol)) {
      soundEngine.setMusicVolume(Math.max(0, Math.min(1, musicVol / 100)));
    }

    const graphicsPreset = (localStorage.getItem('tpm_graphics_preset') || 'high').toLowerCase();
    const isLowPreset = graphicsPreset === 'low';
    if (this.renderer && this.sunLight) {
      const shadowsOn = !this.isSoftwareGl && !isLowPreset;
      this.renderer.shadowMap.enabled = shadowsOn;
      this.sunLight.castShadow = shadowsOn;
    }
  }

  public loadMap(mapId: MapId, loot: LootItemNetwork[], destructibles: DestructibleObjectState[], bunker?: BunkerDoorState) {
    // Clear old map elements (keep camera, viewModelGroup, lights)
    const toRemove: THREE.Object3D[] = [];
    this.scene.children.forEach((obj) => {
      if (obj !== this.camera && obj !== this.viewModelGroup && !(obj instanceof THREE.Light)) {
        toRemove.push(obj);
      }
    });
    for (const obj of toRemove) {
      this.scene.remove(obj);
    }
    this.currentMapId = mapId;
    this.colliders = [];
    this.interactables = [];
    this.worldCollisionMeshes = [];
    this.destructibleMeshes.clear();
    this.lootMeshes.clear();
    this.chestMeshes.clear();
    this.otherPlayers.clear();
    this.activeSparks = [];
    this.activeTracers = [];
    this.activeTracerBolts = [];
    this.activeDustPuffs = [];
    this.activeShells = [];
    this.activeGrenades = [];
    this.activeZones = [];
    this.zoneVisuals.clear();
    this.isSliding = false;
    this.onLadder = false;
    this.cameraShakeTrauma = 0;
    this.localCharacter = null;
    this.localCharWeapon = null;
    this.localState = null;
    this.hasInitializedPos = false;
    this.nearbyInteraction = null;

    const meta = MAPS_CATALOG[mapId] || MAPS_CATALOG['military_base'];
    const isSnowBase = mapId === 'snow_base';
    const isDesert = mapId === 'desert_outpost';
    const isDarkMap = mapId === 'underground_bunker' || mapId === 'dense_forest';

    const baseFogDensity = isSnowBase
      ? 0.0036
      : meta.size === 'large'
      ? 0.0032
      : meta.size === 'medium'
      ? 0.0044
      : 0.0056;
    const fogDensity = !this.composer ? baseFogDensity * (isSnowBase ? 0.9 : 0.76) : baseFogDensity;
    this.scene.fog = new THREE.FogExp2(parseInt(meta.fogColor.replace('#', '0x')), fogDensity);
    this.scene.background = new THREE.Color(meta.skyColor);

    // Keep Arctic glare strictly controlled while brightening dull non-snow mobile direct renders
    const mobileExposureOffset = !this.composer ? (isSnowBase ? 0.03 : isDarkMap ? 0.14 : 0.11) : 0;
    this.renderer.toneMappingExposure =
      (isSnowBase ? 0.94 : isDesert ? 1.0 : isDarkMap ? 1.12 : 1.06) + mobileExposureOffset;
    this.scene.environmentIntensity = isSnowBase ? 0.56 : isDesert ? 0.78 : !this.composer ? 0.96 : 0.88;

    this.sunLight.color.setHex(isSnowBase ? 0xeef5fc : isDesert ? 0xfff0d4 : 0xfff3dc);
    this.sunLight.intensity = isSnowBase
      ? 1.24
      : isDesert
      ? (meta.lightIntensity || 1.0) * 1.44
      : (meta.lightIntensity || 1.0) * (!this.composer ? 1.68 : 1.54);

    const shadowHalf = meta.size === 'large' ? 92 : 64;
    this.sunLight.shadow.camera.left = -shadowHalf;
    this.sunLight.shadow.camera.right = shadowHalf;
    this.sunLight.shadow.camera.top = shadowHalf;
    this.sunLight.shadow.camera.bottom = -shadowHalf;
    this.sunLight.shadow.camera.updateProjectionMatrix();

    this.hemiLight.intensity = isSnowBase
      ? 0.66
      : isDesert
      ? 0.68 + (meta.lightIntensity || 1.0) * 0.16
      : (0.74 + (meta.lightIntensity || 1.0) * 0.2) * (!this.composer ? 1.08 : 1.0);
    this.hemiLight.color.set(meta.skyColor).lerp(new THREE.Color(isSnowBase ? 0x9bb3c9 : 0xd6ebff), 0.36);
    this.hemiLight.groundColor.set(meta.groundColor);

    if (this.bloomPass) {
      this.bloomPass.threshold = isSnowBase ? 1.65 : isDesert ? 1.48 : 1.38;
      this.bloomPass.strength = isSnowBase ? 0.18 : isDesert ? 0.24 : 0.26;
      this.bloomPass.radius = isSnowBase ? 0.22 : 0.26;
    }

    const built = MapBuilder.buildMap(mapId, this.scene, loot, destructibles, bunker);
    this.skyDomeMesh = this.scene.getObjectByName('sky_dome') || null;
    this.colliders = built.colliders;
    this.interactables = built.interactables;
    for (const obj of this.interactables) {
      if ((obj as any).interactiveType === 'open_chest') {
        this.chestMeshes.set(obj.name, obj);
      }
    }
    this.destructibleMeshes = built.destructibleMeshes;
    this.lootMeshes = built.lootMeshes;
    this.currentDestructibles = destructibles;
    this.currentChests = bunker?.chests ? { ...bunker.chests } : {};
    this.dynCollidersDirty = true;
    this.bunkerMesh = built.bunkerMesh;
    this.bunkerTargetDoorY = bunker?.isOpen ? 6.4 : 2.2;
    this.lastBunkerOpen = !!bunker?.isOpen;
    this.hasInitializedPos = false;
    this.velocity.set(0, 0, 0);

    // Collect solid world meshes for TPP camera wall collision & crosshair convergence
    this.rebuildWorldCollisionMeshes();

    // Build full-body tactical character for Third-Person view
    this.buildLocalCharacter();

    // Ensure custom GLB prop models (military crate, etc.) upgrade chests once loaded
    this.ensurePropModelsLoaded();

    // Sync canvas size & projection aspect immediately after map load
    this.onResize();
  }

  private rebuildWorldCollisionMeshes() {
    this.worldCollisionMeshes = [];
    const lootRootSet = new Set<THREE.Object3D>(this.lootMeshes.values());
    const playerRootSet = new Set<THREE.Object3D>();
    if (this.localCharacter?.root) playerRootSet.add(this.localCharacter.root);
    for (const peer of this.otherPlayers.values()) {
      playerRootSet.add(peer.group);
    }

    for (const child of this.scene.children) {
      if (
        child === this.camera ||
        child === this.viewModelGroup ||
        child instanceof THREE.Light ||
        child.name === 'sky_dome' ||
        lootRootSet.has(child) ||
        playerRootSet.has(child)
      ) {
        continue;
      }
      child.traverse((node) => {
        if (
          node instanceof THREE.Mesh &&
          node.name !== 'rarity_beam' &&
          node.name !== 'sky_dome' &&
          node.name !== 'foliage_non_solid' &&
          !(node.material instanceof THREE.MeshBasicMaterial && node.material.transparent) &&
          !(node.material instanceof THREE.MeshStandardMaterial && node.material.alphaTest > 0)
        ) {
          this.worldCollisionMeshes.push(node);
        }
      });
    }
  }

  private disposeCharacterTree(root: THREE.Object3D) {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !mesh.geometry.userData?.__sharedGltfResource) {
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (!m.userData?.__sharedGltfResource) {
            m.dispose();
          }
        }
      }
    });
  }

  private ensureCustomSoldierLoaded() {
    loadSoldierModelTemplate().then((tpl) => {
      if (!tpl || this.isDisposed || !this.scene) return;

      if (this.localCharacter && !this.localCharacter.isGltf) {
        const wasVisible = this.localCharacter.root.visible;
        this.buildLocalCharacter();
        if (this.localCharacter) {
          this.localCharacter.root.visible = wasVisible;
        }
      }

      for (const [, peer] of this.otherPlayers.entries()) {
        if (!peer.char.isGltf) {
          const oldGroup = peer.group;
          const char = CharacterRenderer.createCharacter(peer.outfit, peer.cosmeticLoadout);
          char.root.name = oldGroup.name;
          char.root.position.copy(oldGroup.position);
          char.root.rotation.copy(oldGroup.rotation);
          char.root.visible = oldGroup.visible;

          const wep = WeaponRenderer.createWeaponMesh(
            WEAPON_CATALOG[peer.weaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID],
            false
          );
          char.weaponMount.add(wep);

          const peerMuzzle = wep.getObjectByName('muzzle_point');
          if (peerMuzzle) {
            peer.flashMesh.position.copy(peerMuzzle.position);
          } else {
            peer.flashMesh.position.set(0, 0.02, -0.82);
          }
          char.weaponMount.add(peer.flashMesh);
          if (peer.flashLight) {
            peer.flashLight.position.copy(peer.flashMesh.position);
            char.weaponMount.add(peer.flashLight);
          }

          this.scene.remove(oldGroup);
          this.disposeCharacterTree(oldGroup);
          this.scene.add(char.root);

          peer.group = char.root;
          peer.char = char;
        }
      }
    });

    const refreshBackpackCosmetics = (tpl: unknown) => {
      if (!tpl || this.isDisposed || !this.scene) return;
      if (this.localCharacter) {
        CharacterRenderer.applyCosmetics(this.localCharacter, this.localOutfit, this.localCosmeticLoadout);
      }
      for (const [, peer] of this.otherPlayers.entries()) {
        CharacterRenderer.applyCosmetics(peer.char, peer.outfit, peer.cosmeticLoadout);
      }
    };
    loadMilitaryBackpackTemplate().then(refreshBackpackCosmetics);
    loadSmallBackpackTemplate().then(refreshBackpackCosmetics);
    loadDuffelBackpackTemplate().then(refreshBackpackCosmetics);
    loadFuturisticWingsBackpackTemplate().then(refreshBackpackCosmetics);
    loadPicnicBasketTemplate().then(refreshBackpackCosmetics);
  }

  private upgradeLoadedWeaponInstances(weaponId: string) {
    if (this.isDisposed || !this.scene) return;

    if (this.currentWeaponId === weaponId) {
      this.updateViewModelWeapon(weaponId);
    }

    for (const [, peer] of this.otherPlayers.entries()) {
      if (peer.weaponId === weaponId) {
        while (peer.char.weaponMount.children.length > 0) {
          const child = peer.char.weaponMount.children[0];
          peer.char.weaponMount.remove(child);
          if (child !== peer.flashMesh && child !== peer.flashLight) {
            this.disposeCharacterTree(child);
          }
        }
        const wep = WeaponRenderer.createWeaponMesh(
          WEAPON_CATALOG[weaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID],
          false
        );
        peer.char.weaponMount.add(wep);
        const peerMuzzle = wep.getObjectByName('muzzle_point');
        if (peerMuzzle) {
          peer.flashMesh.position.copy(peerMuzzle.position);
          if (peer.flashLight) peer.flashLight.position.copy(peerMuzzle.position);
        }
        peer.char.weaponMount.add(peer.flashMesh);
        if (peer.flashLight) peer.char.weaponMount.add(peer.flashLight);
      }
    }
  }

  private ensureWeaponModelsLoaded() {
    for (const weaponId of Object.keys(GLB_WEAPON_CONFIGS)) {
      loadGlbWeaponTemplate(weaponId).then((tpl) => {
        if (tpl) this.upgradeLoadedWeaponInstances(weaponId);
      });
    }
  }

  private scheduleCollisionRebuild() {
    if (this.isDisposed || !this.scene) return;
    if (this.collisionRebuildTimer !== null) return;
    this.collisionRebuildTimer = window.setTimeout(() => {
      this.collisionRebuildTimer = null;
      if (!this.isDisposed && this.scene) {
        this.rebuildWorldCollisionMeshes();
      }
    }, 80);
  }

  private upgradeLoadedChestsAndLoot(upgradeChests: boolean, upgradeLoot: boolean) {
    if (this.isDisposed || !this.scene) return;
    let upgraded = false;
    if (upgradeChests) {
      for (const chestObj of this.chestMeshes.values()) {
        if (chestObj instanceof THREE.Group && MapBuilder.upgradeSupplyChest(chestObj)) {
          upgraded = true;
        }
      }
    }
    if (upgradeLoot) {
      for (const lootObj of this.lootMeshes.values()) {
        if (lootObj instanceof THREE.Group) {
          MapBuilder.upgradeLootMesh(lootObj);
        }
      }
    }
    if (upgraded) {
      this.scheduleCollisionRebuild();
    }
  }

  private ensurePropModelsLoaded() {
    void preloadAllPropModels();

    loadShipContainerTemplate().then((tpl) => {
      if (!tpl || this.isDisposed || !this.scene) return;
      if (MapBuilder.upgradeShipContainers(this.scene)) {
        this.scheduleCollisionRebuild();
      }
    });

    loadWoodenMilitaryCrateTemplate().then((tpl) => {
      if (!tpl || this.isDisposed || !this.scene) return;
      this.upgradeLoadedChestsAndLoot(true, false);
      if (!this.isMobile && MapBuilder.upgradeCoverCrates(this.scene)) {
        this.scheduleCollisionRebuild();
      }
    });

    loadSupplyCrateTemplate().then((tpl) => {
      if (!tpl || this.isDisposed || !this.scene) return;
      this.upgradeLoadedChestsAndLoot(true, false);
    });

    loadAmmoHealthBoxTemplate().then((tpl) => {
      if (!tpl || this.isDisposed || !this.scene) return;
      this.upgradeLoadedChestsAndLoot(true, false);
    });

    loadSciFiCrateTemplate().then((tpl) => {
      if (!tpl || this.isDisposed || !this.scene) return;
      this.upgradeLoadedChestsAndLoot(true, true);
    });

    loadOilDrumTemplate().then((tpl) => {
      if (!tpl || this.isDisposed || !this.scene) return;
      let upgraded = false;
      for (const dObj of this.destructibleMeshes.values()) {
        if (dObj instanceof THREE.Group && MapBuilder.upgradeBarrelDestructible(dObj)) {
          upgraded = true;
        }
      }
      if (upgraded) {
        this.scheduleCollisionRebuild();
      }
    });

    loadMilitaryTruckTemplate().then((tpl) => {
      if (!tpl || this.isDisposed || !this.scene) return;
      if (MapBuilder.upgradeTrucks(this.scene)) {
        this.scheduleCollisionRebuild();
      }
    });

    loadAmmoBoxLargeTemplate().then((tpl) => {
      if (!tpl || this.isDisposed || !this.scene) return;
      if (MapBuilder.upgradeTrucks(this.scene)) {
        this.scheduleCollisionRebuild();
      }
    });

    loadWoodenPalletTemplate().then((tpl) => {
      if (!tpl || this.isDisposed || !this.scene) return;
      if (!this.isMobile && MapBuilder.upgradePalletStacks(this.scene)) {
        this.scheduleCollisionRebuild();
      }
    });

    loadTireStackTemplate().then((tpl) => {
      if (!tpl || this.isDisposed || !this.scene) return;
      if (!this.isMobile && MapBuilder.upgradeTireStacks(this.scene)) {
        this.scheduleCollisionRebuild();
      }
    });

    loadKeycardTemplate().then((tpl) => {
      if (!tpl) return;
      this.upgradeLoadedChestsAndLoot(false, true);
    });

    loadDeathCrateTemplate().then((tpl) => {
      if (!tpl) return;
      this.upgradeLoadedChestsAndLoot(false, true);
    });

    loadMedicinePouchTemplate().then((tpl) => {
      if (!tpl) return;
      this.upgradeLoadedChestsAndLoot(false, true);
    });

    loadAmmoDropBoxTemplate().then((tpl) => {
      if (!tpl) return;
      this.upgradeLoadedChestsAndLoot(false, true);
    });

    loadMreRationTemplate().then((tpl) => {
      if (!tpl) return;
      this.upgradeLoadedChestsAndLoot(false, true);
    });
  }

  private buildLocalCharacter() {
    if (this.localCharacter?.root) {
      if (this.localCharacter.root.parent) {
        this.localCharacter.root.parent.remove(this.localCharacter.root);
      }
      this.disposeCharacterTree(this.localCharacter.root);
    }
    const char = CharacterRenderer.createCharacter(this.localOutfit, this.localCosmeticLoadout);
    char.root.name = 'local_player_tpp';
    char.root.visible = false;
    this.localCharacter = char;
    this.localCharWeapon = null;
    this.scene.add(char.root);
    this.updateLocalCharacterWeapon(this.currentWeaponId);
  }

  private updateLocalCharacterWeapon(weaponId: string) {
    if (!this.localCharacter) return;
    if (this.localCharWeapon) {
      this.localCharacter.weaponMount.remove(this.localCharWeapon);
      this.disposeCharacterTree(this.localCharWeapon);
    }
    const weaponData = WEAPON_CATALOG[weaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
    this.localCharWeapon = WeaponRenderer.createWeaponMesh(weaponData, false);
    this.localCharacter.weaponMount.add(this.localCharWeapon);
  }

  public setLocalOutfit(outfit: CamoPattern, cosmeticLoadout?: CosmeticLoadout | null) {
    const cleanCosmetics = cosmeticLoadout !== undefined
      ? sanitizeCosmeticLoadout(cosmeticLoadout, !cosmeticLoadout)
      : this.localCosmeticLoadout;
    const nextKey = serializeCosmeticLoadout(cleanCosmetics);
    const outfitChanged = this.localOutfit !== outfit;
    const cosmeticsChanged = nextKey !== this.localCosmeticKey;
    if (!outfitChanged && !cosmeticsChanged && this.localCharacter) return;

    this.localOutfit = outfit;
    this.localCosmeticLoadout = cleanCosmetics;
    this.localCosmeticKey = nextKey;

    if (this.scene) {
      if (outfitChanged || !this.localCharacter) {
        this.buildLocalCharacter();
        this.updateViewModelWeapon(this.currentWeaponId);
      } else {
        CharacterRenderer.applyCosmetics(this.localCharacter, this.localOutfit, this.localCosmeticLoadout);
      }
    }
  }

  public setThirdPerson(enabled: boolean) {
    if (this.isThirdPerson === enabled) return;
    this.isThirdPerson = enabled;
    this.callbacks.onCameraModeChange?.(enabled);
  }

  public toggleThirdPerson() {
    this.setThirdPerson(!this.isThirdPerson);
  }

  public updateViewModelWeapon(weaponId: string) {
    this.currentWeaponId = weaponId;
    if (this.currentViewModelWeapon) {
      this.viewModelGroup.remove(this.currentViewModelWeapon);
      this.disposeCharacterTree(this.currentViewModelWeapon);
    }
    const weaponData = WEAPON_CATALOG[weaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
    this.currentViewModelWeapon = WeaponRenderer.createWeaponMesh(weaponData, true, this.localOutfit);
    this.viewModelGroup.add(this.currentViewModelWeapon);

    // Mathematically align this weapon's sight_point (sx, sy, sz) to camera center (0, 0, -eyeRelief)
    // AND guarantee rearmost optic/receiver edge (opticRearZ) stays safely outside camera.near
    const sightAnchor = this.currentViewModelWeapon.getObjectByName('sight_point');
    const eyeRelief =
      typeof this.currentViewModelWeapon.userData?.adsEyeRelief === 'number'
        ? this.currentViewModelWeapon.userData.adsEyeRelief
        : weaponData.category === 'pistol'
        ? 0.34
        : weaponData.category === 'sniper'
        ? 0.28
        : 0.32;
    if (sightAnchor) {
      const rearZ =
        typeof this.currentViewModelWeapon.userData?.opticRearZ === 'number'
          ? this.currentViewModelWeapon.userData.opticRearZ
          : sightAnchor.position.z + 0.04;
      const safeAdsZ = Math.min(
        -eyeRelief - sightAnchor.position.z,
        -0.20 - rearZ
      );
      this.currentAdsTarget.set(
        -sightAnchor.position.x,
        -sightAnchor.position.y,
        safeAdsZ
      );
    } else {
      this.currentAdsTarget.set(0, weaponData.category === 'pistol' ? -0.055 : -0.086, -0.34);
    }

    // Align muzzle flash mesh & point light cleanly to this weapon's barrel tip
    const muzzleAnchor = this.currentViewModelWeapon.getObjectByName('muzzle_point');
    if (muzzleAnchor) {
      this.muzzleFlashMesh.position.copy(muzzleAnchor.position);
      this.muzzleFlashLight.position.copy(muzzleAnchor.position).add(new THREE.Vector3(0, 0.04, 0.06));
    } else {
      this.muzzleFlashMesh.position.set(0, 0.02, -0.9);
      this.muzzleFlashLight.position.set(0, 0.04, -0.85);
    }

    this.updateLocalCharacterWeapon(weaponId);
  }

  public seedInitialPlayerState(player: PlayerNetworkState) {
    this.localState = player;
    this.applyLocalRespawnReset(player);
    this.inputState.weaponSlot = player.weaponSlot;
    if (player.weaponId && player.weaponId !== this.currentWeaponId) {
      this.updateViewModelWeapon(player.weaponId);
    }
    this.callbacks.onWeaponChange?.(player.weaponId, player.weaponSlot);
  }

  private applyLocalRespawnReset(p: PlayerNetworkState) {
    this.predictedPos.set(p.x, p.y, p.z);
    this.velocity.set(0, 0, 0);
    this.verticalVelocity = 0;
    this.isGrounded = true;
    this.hasInitializedPos = true;
    this.yaw = p.yaw;
    this.pitch = 0;
    this.adsBlend = 0;
    this.recoilPitch = 0;
    this.recoilZ = 0;
    this.camRecoilPitch = 0;
    this.camRecoilYaw = 0;
    this.camRecoilRoll = 0;
    this.cameraShakeTrauma = 0;
    this.isSliding = false;
    this.onLadder = false;
    this.fallPeakY = p.y;
    this.inspectUntil = 0;
    this.lastSlotSwitchTime = 0;
    this.inputState.isShooting = false;
    this.inputState.isReloading = false;
    this.inputState.isSprinting = false;
    this.inputState.isCrouching = false;
    this.inputState.isProne = false;
    this.inputState.isSliding = false;
    if (this.inputState.isAiming) {
      this.inputState.isAiming = false;
      this.callbacks.onAimChange?.(false);
    }
    if (Math.abs(this.camera.fov - 75) > 0.1) {
      this.camera.fov = 75;
      this.camera.updateProjectionMatrix();
    }
    if (this.localCharacter) {
      this.localCharacter.root.position.set(p.x, p.y, p.z);
    }
  }

  public handlePlayerRespawned(p: PlayerNetworkState) {
    if (p.id === this.localPlayerId) {
      this.localState = p;
      this.applyLocalRespawnReset(p);
      this.inputState.weaponSlot = p.weaponSlot;
      if (p.weaponId !== this.currentWeaponId) {
        this.updateViewModelWeapon(p.weaponId);
      }
      this.callbacks.onWeaponChange?.(p.weaponId, p.weaponSlot);
      return;
    }
    const peer = this.otherPlayers.get(p.id);
    if (peer) {
      const charYaw = p.isBot ? p.yaw : p.yaw + Math.PI;
      peer.targetPos.set(p.x, p.y, p.z);
      peer.group.position.set(p.x, p.y, p.z);
      peer.targetYaw = charYaw;
      peer.group.rotation.y = charYaw;
      peer.group.visible = !p.isDead;
    }
  }

  public handleGameSnapshot(
    players: PlayerNetworkState[],
    loot: LootItemNetwork[],
    destructibles: DestructibleObjectState[],
    bunker?: BunkerDoorState,
    activeZones?: ActiveTacticalZone[]
  ) {
    const activeIds = new Set<string>();

    this.currentDestructibles = destructibles;
    if (bunker?.chests) {
      this.currentChests = bunker.chests;
    }
    if (activeZones) {
      this.activeZones = activeZones;
      this.syncTacticalZoneVisuals();
    }

    for (const p of players) {
      if (p.id === this.localPlayerId) {
        const wasDead = !!this.localState?.isDead;
        const justRespawned = wasDead && !p.isDead;
        this.localState = p;
        if (p.isDead) {
          this.inputState.isShooting = false;
          if (this.inputState.isAiming) {
            this.inputState.isAiming = false;
            this.callbacks.onAimChange?.(false);
          }
        }
        if (justRespawned) {
          this.applyLocalRespawnReset(p);
        }
        const nextOutfit = p.outfit || this.localOutfit;
        const nextCosmeticKey = p.cosmeticLoadout ? serializeCosmeticLoadout(p.cosmeticLoadout) : this.localCosmeticKey;
        if (nextOutfit !== this.localOutfit || (p.cosmeticLoadout && nextCosmeticKey !== this.localCosmeticKey)) {
          this.setLocalOutfit(nextOutfit, p.cosmeticLoadout ?? this.localCosmeticLoadout);
        }
        if (justRespawned || performance.now() - this.lastSlotSwitchTime > 250) {
          const slotChanged = p.weaponSlot !== this.inputState.weaponSlot;
          const wepChanged = p.weaponId !== this.currentWeaponId;
          if (slotChanged) {
            this.inputState.weaponSlot = p.weaponSlot;
          }
          if (wepChanged) {
            this.updateViewModelWeapon(p.weaponId);
          }
          if (slotChanged || wepChanged || justRespawned) {
            this.callbacks.onWeaponChange?.(p.weaponId, p.weaponSlot);
          }
        }
        if (!this.hasInitializedPos || justRespawned) {
          this.predictedPos.set(p.x, p.y, p.z);
          this.velocity.set(0, 0, 0);
          this.verticalVelocity = 0;
          this.isGrounded = true;
          this.hasInitializedPos = true;
        } else {
          // Soft server position reconciliation clamped safely out of walls/crates
          const distSq = (this.predictedPos.x - p.x) ** 2 + (this.predictedPos.z - p.z) ** 2;
          if (distSq > 16.0) {
            this.predictedPos.set(p.x, p.y, p.z);
            this.velocity.set(0, 0, 0);
          } else if (distSq > 0.04) {
            const layout = getMapLayout(this.currentMapId, !!bunker?.isOpen || this.lastBunkerOpen);
            const dynColliders = this.getDynColliders();
            const lerpedX = THREE.MathUtils.lerp(this.predictedPos.x, p.x, 0.2);
            const lerpedZ = THREE.MathUtils.lerp(this.predictedPos.z, p.z, 0.2);
            const pHeight = this.inputState.isProne ? 0.55 : this.inputState.isCrouching ? 1.15 : 1.75;
            const clamped = resolveHorizontalCollision(
              layout,
              lerpedX,
              this.predictedPos.y,
              lerpedZ,
              pHeight,
              0.55,
              dynColliders
            );
            this.predictedPos.x = clamped.x;
            this.predictedPos.z = clamped.z;
          }
        }
        continue;
      }

      activeIds.add(p.id);

      let peer = this.otherPlayers.get(p.id);
      if (!peer) {
        const peerCosmetics = sanitizeCosmeticLoadout(p.cosmeticLoadout ?? null, !p.cosmeticLoadout);
        const peerCosmeticKey = serializeCosmeticLoadout(peerCosmetics);
        const char = CharacterRenderer.createCharacter(p.outfit, peerCosmetics);
        const group = char.root;
        group.name = `player_${p.id}`;

        // Equip weapon
        const wep = WeaponRenderer.createWeaponMesh(WEAPON_CATALOG[p.weaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID], false);
        char.weaponMount.add(wep);

        // Remote peer muzzle flash burst mesh + subtle point light
        const flashMesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 6, 6),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(0xffdd66).multiplyScalar(2.0),
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          })
        );
        const peerMuzzle = wep.getObjectByName('muzzle_point');
        if (peerMuzzle) {
          flashMesh.position.copy(peerMuzzle.position);
        } else {
          flashMesh.position.set(0, 0.02, -0.82);
        }
        char.weaponMount.add(flashMesh);

        let flashLight: THREE.PointLight | null = null;
        if (!this.isSoftwareGl && !this.isMobile) {
          flashLight = new THREE.PointLight(0xffaa33, 0, 8);
          flashLight.position.copy(flashMesh.position);
          char.weaponMount.add(flashLight);
        }

        const initCharYaw = p.isBot ? p.yaw : p.yaw + Math.PI;
        group.rotation.y = initCharYaw;
        this.scene.add(group);
        peer = {
          group,
          char,
          outfit: p.outfit || 'woodland',
          cosmeticLoadout: peerCosmetics,
          cosmeticKey: peerCosmeticKey,
          targetPos: new THREE.Vector3(p.x, p.y, p.z),
          targetYaw: initCharYaw,
          weaponId: p.weaponId,
          activeAttachments: p.activeAttachments,
          isSprinting: !!p.isSprinting,
          isCrouching: !!p.isCrouching,
          isProne: !!p.isProne,
          isJumping: !!p.isJumping,
          isShooting: !!p.isShooting,
          isAiming: !!p.isAiming,
          pitch: p.pitch || 0,
          flashMesh,
          flashLight,
          flashTimer: 0,
          lastFlashTrigger: 0,
          lastStepAt: 0,
        };
        this.otherPlayers.set(p.id, peer);
      } else if (peer.weaponId !== p.weaponId) {
        peer.weaponId = p.weaponId;
        while (peer.char.weaponMount.children.length > 0) {
          const child = peer.char.weaponMount.children[0];
          peer.char.weaponMount.remove(child);
          if (child !== peer.flashMesh && child !== peer.flashLight) {
            this.disposeCharacterTree(child);
          }
        }
        const wep = WeaponRenderer.createWeaponMesh(WEAPON_CATALOG[p.weaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID], false);
        peer.char.weaponMount.add(wep);
        const peerMuzzle = wep.getObjectByName('muzzle_point');
        if (peerMuzzle) {
          peer.flashMesh.position.copy(peerMuzzle.position);
          if (peer.flashLight) peer.flashLight.position.copy(peerMuzzle.position);
        }
        peer.char.weaponMount.add(peer.flashMesh);
        if (peer.flashLight) peer.char.weaponMount.add(peer.flashLight);
      }

      if (p.cosmeticLoadout) {
        const nextKey = serializeCosmeticLoadout(p.cosmeticLoadout);
        if (nextKey !== peer.cosmeticKey || (p.outfit && p.outfit !== peer.outfit)) {
          peer.outfit = p.outfit || peer.outfit;
          peer.cosmeticLoadout = sanitizeCosmeticLoadout(p.cosmeticLoadout, false);
          peer.cosmeticKey = nextKey;
          CharacterRenderer.applyCosmetics(peer.char, peer.outfit, peer.cosmeticLoadout);
        }
      }

      const wasHidden = !peer.group.visible;
      const dxPeer = peer.targetPos.x - p.x;
      const dzPeer = peer.targetPos.z - p.z;
      const largeJump = dxPeer * dxPeer + dzPeer * dzPeer > 64;

      const charYaw = p.isBot ? p.yaw : p.yaw + Math.PI;
      peer.targetPos.set(p.x, p.y, p.z);
      peer.targetYaw = charYaw;
      peer.activeAttachments = p.activeAttachments;
      peer.isSprinting = !!p.isSprinting;
      peer.isCrouching = !!p.isCrouching;
      peer.isProne = !!p.isProne;
      peer.isJumping = !!p.isJumping;
      peer.isShooting = !!p.isShooting;
      peer.isAiming = !!p.isAiming;
      peer.pitch = p.pitch || 0;
      peer.group.visible = !p.isDead;
      if ((wasHidden && !p.isDead) || largeJump) {
        peer.group.position.set(p.x, p.y, p.z);
        peer.group.rotation.y = charYaw;
      }
    }

    // Cleanup disconnected players
    for (const [id, peer] of this.otherPlayers.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(peer.group);
        this.disposeCharacterTree(peer.group);
        this.otherPlayers.delete(id);
      }
    }

    // Update Destructibles (doors, glass, 4-stage visual damage + rubble + explosion VFX)
    for (const d of destructibles) {
      const mesh = this.destructibleMeshes.get(d.id);
      if (!mesh) continue;

      if (d.type === 'door') {
        mesh.visible = !d.destroyed;
        (mesh as any).doorState = d;
        const hingePivot = mesh.userData.hingePivot as THREE.Object3D | undefined;
        const wasOpen = mesh.userData.lastIsOpen as boolean | undefined;
        if (hingePivot) {
          hingePivot.userData.targetRotY = d.isOpen ? -1.45 : 0;
        }
        if (wasOpen !== undefined && wasOpen !== !!d.isOpen) {
          soundEngine.playDoorToggle(!!d.isOpen);
          this.dynCollidersDirty = true;
        }
        if (!!mesh.userData.wasDestroyed !== !!d.destroyed) {
          this.dynCollidersDirty = true;
        }
        mesh.userData.lastIsOpen = !!d.isOpen;
        mesh.userData.lastHealth = d.health;
        mesh.userData.wasDestroyed = d.destroyed;
        continue;
      }

      if (d.type === 'glass') {
        mesh.visible = true;
        const intactGroup = mesh.userData.intactGroup as THREE.Object3D | undefined;
        const rubbleGroup = mesh.userData.rubbleGroup as THREE.Object3D | undefined;
        const wasDestroyed = !!mesh.userData.wasDestroyed;
        if (intactGroup) intactGroup.visible = !d.destroyed;
        if (rubbleGroup) rubbleGroup.visible = !!d.destroyed;
        if (d.destroyed && !wasDestroyed) {
          this.dynCollidersDirty = true;
        }
        if (d.destroyed && !wasDestroyed && mesh.userData.lastHealth !== undefined) {
          soundEngine.playGlassShatter();
          if (!this.isSoftwareGl) {
            for (let i = 0; i < 4; i++) {
              this.spawnDustPuff(
                _v5.set(d.x + (Math.random() - 0.5) * 1.4, d.y + 0.6, d.z),
                _v6.set((Math.random() - 0.5) * 1.6, 0.8 + Math.random(), (Math.random() - 0.5) * 1.6),
                0.15,
                0.55,
                0.4,
                0.4,
                0xdbeafe
              );
            }
          }
        }
        mesh.userData.lastHealth = d.health;
        mesh.userData.wasDestroyed = d.destroyed;
        continue;
      }

      mesh.visible = true;

      const intactGroup = mesh.userData.intactGroup as THREE.Object3D | undefined;
      const rubbleGroup = mesh.userData.rubbleGroup as THREE.Object3D | undefined;
      const primaryMat = mesh.userData.primaryMat as THREE.MeshStandardMaterial | undefined;
      const baseHex = (mesh.userData.baseColorHex as number | undefined) ?? 0xffffff;
      const plank1 = mesh.userData.plank1 as THREE.Object3D | undefined;
      const plank2 = mesh.userData.plank2 as THREE.Object3D | undefined;

      const prevHp = mesh.userData.lastHealth as number | undefined;
      const wasDestroyed = !!mesh.userData.wasDestroyed;
      if (!!d.destroyed !== wasDestroyed) {
        this.dynCollidersDirty = true;
      }

      if (d.destroyed) {
        if (intactGroup) intactGroup.visible = false;
        if (rubbleGroup) rubbleGroup.visible = true;

        if (!wasDestroyed && prevHp !== undefined) {
          const origin = _v7.set(d.x, d.y + 0.75, d.z);
          const puffCount = d.type === 'barrel' ? 5 : 3;
          for (let i = 0; i < puffCount; i++) {
            this.spawnDustPuff(
              _v5.set(
                origin.x + (Math.random() - 0.5) * 0.6,
                origin.y + Math.random() * 0.4,
                origin.z + (Math.random() - 0.5) * 0.6
              ),
              _v6.set((Math.random() - 0.5) * 2.2, 1.4 + Math.random() * 1.6, (Math.random() - 0.5) * 2.2),
              d.type === 'barrel' ? 0.55 : 0.35,
              d.type === 'barrel' ? 2.6 : 1.4,
              d.type === 'barrel' ? 0.65 : 0.45,
              0.75,
              d.type === 'barrel' ? 0xff7722 : 0x7c6f64
            );
          }
          soundEngine.playSpatialExplosion(d.type === 'barrel' ? 0.95 : 0.42, this.predictedPos, this.yaw, origin);
          const barrelDist = this.predictedPos.distanceTo(origin);
          if (d.type === 'barrel' && barrelDist < 18) {
            this.cameraShakeTrauma = Math.min(1, this.cameraShakeTrauma + Math.max(0.15, 0.75 * (1 - barrelDist / 18)));
          }
        }
      } else {
        if (intactGroup) intactGroup.visible = true;
        if (rubbleGroup) rubbleGroup.visible = false;

        const ratio = Math.max(0, Math.min(1, d.health / Math.max(1, d.maxHealth)));
        if (primaryMat) {
          primaryMat.color.setHex(baseHex);
          if (ratio <= 0.33) {
            primaryMat.color.lerp(_c1.setHex(0x161210), 0.55);
          } else if (ratio <= 0.66) {
            primaryMat.color.lerp(_c1.setHex(0x2a2018), 0.3);
          }
        }
        if (plank1 && plank2) {
          if (ratio <= 0.33) {
            plank1.rotation.z = -0.14;
            plank2.rotation.z = 0.16;
          } else if (ratio <= 0.66) {
            plank1.rotation.z = -0.05;
            plank2.rotation.z = 0.06;
          } else {
            plank1.rotation.z = 0;
            plank2.rotation.z = 0;
          }
        } else if (intactGroup) {
          intactGroup.rotation.z = ratio <= 0.33 ? 0.12 : ratio <= 0.66 ? 0.05 : 0;
        }

        if (prevHp !== undefined && d.health < prevHp && !this.isSoftwareGl) {
          this.spawnDustPuff(
            _v5.set(d.x, d.y + 0.7, d.z),
            _v6.set((Math.random() - 0.5) * 0.8, 0.9, (Math.random() - 0.5) * 0.8),
            0.22,
            0.75,
            0.35,
            0.45,
            0x44403c
          );
        }
      }

      mesh.userData.lastHealth = d.health;
      mesh.userData.wasDestroyed = d.destroyed;
    }

    // Sync Dynamic Ground Loot Crates (Weapons, Ammo, Medkits, Grenades, Keycards)
    for (const item of loot) {
      let lootGroup = this.lootMeshes.get(item.id);
      if (!lootGroup && !item.taken) {
        lootGroup = MapBuilder.createLootMesh(item);
        this.scene.add(lootGroup);
        this.interactables.push(lootGroup);
        this.lootMeshes.set(item.id, lootGroup);
      }
      if (lootGroup) {
        lootGroup.position.set(item.x, item.y, item.z);
        lootGroup.visible = !item.taken;
        (lootGroup as any).lootData = item;
      }
    }

    // Update Bunker Door & All World/Vault Chest States
    if (bunker && this.bunkerMesh) {
      const door = this.bunkerMesh.getObjectByName('bunker_door');
      const closedY = door?.userData?.closedY ?? 2.0;
      const openY = door?.userData?.openY ?? 5.8;
      this.bunkerTargetDoorY = bunker.isOpen ? openY : closedY;

      if (bunker.isOpen && !this.lastBunkerOpen) {
        soundEngine.playBunkerDoorOpen();
      }
      this.lastBunkerOpen = bunker.isOpen;

      if (door && (door as any).colliderBox) {
        if (bunker.isOpen) {
          (door as any).colliderBox.makeEmpty();
        } else {
          (door as any).colliderBox.setFromObject(door);
        }
      }

      const keypadScreen = this.bunkerMesh.getObjectByName('keypad_screen') as THREE.Mesh;
      if (keypadScreen && keypadScreen.material) {
        const mat = keypadScreen.material as THREE.MeshStandardMaterial;
        mat.color.setHex(bunker.locked ? 0xcc2222 : 0x22cc44);
        mat.emissive.setHex(bunker.locked ? 0x660000 : 0x006611);
      }

      if (bunker.chests) {
        for (const [chestId, chest] of Object.entries(bunker.chests)) {
          let chestGroup = this.chestMeshes.get(chestId) || this.scene.getObjectByName(chestId);
          if (!chestGroup) {
            const crateMat = new THREE.MeshStandardMaterial({
              map: ProceduralTextures.getCrateTexture(),
              roughness: 0.78,
              metalness: 0.4,
            });
            const metalMat = new THREE.MeshStandardMaterial({ color: 0x333840, roughness: 0.6, metalness: 0.85 });
            const hazardMat = new THREE.MeshStandardMaterial({
              map: ProceduralTextures.getHazardTexture(),
              roughness: 0.55,
              metalness: 0.35,
            });
            const builtChest = MapBuilder.buildSupplyChest(chest, crateMat, metalMat, hazardMat, chest.rotY || 0);
            chestGroup = builtChest.chestGroup;
            this.scene.add(chestGroup);
            this.interactables.push(chestGroup);
            this.colliders.push(builtChest.collider);
            this.chestMeshes.set(chestId, chestGroup);
            this.dynCollidersDirty = true;
          }

          if (chestGroup) {
            const prevOpen = !!(chestGroup as any).chestData?.isOpen;
            if (prevOpen !== !!chest.isOpen) {
              this.dynCollidersDirty = true;
            }
            (chestGroup as any).chestData = chest;
            this.chestMeshes.set(chestId, chestGroup);
            const lidPivot = chestGroup.getObjectByName('lid_pivot');
            if (lidPivot) {
              const openRot = (lidPivot as any).openRotX ?? -1.35;
              const closedRot = (lidPivot as any).closedRotX ?? 0;
              (lidPivot as any).targetRotX = chest.isOpen ? openRot : closedRot;
            }
            const rarityHex =
              chest.rarity === 'legendary'
                ? 0xffaa00
                : chest.rarity === 'epic'
                ? 0xaa22ff
                : chest.rarity === 'rare'
                ? 0x2288ff
                : chest.rarity === 'uncommon'
                ? 0x22cc44
                : 0xcbd5e1;
            const beam = chestGroup.getObjectByName('rarity_beam') as THREE.Mesh;
            if (beam && beam.material) {
              const bMat = beam.material as THREE.MeshBasicMaterial;
              bMat.color.setHex(rarityHex);
              bMat.opacity = !chest.isOpen
                ? 0.45
                : chest.rewardWeaponId && !chest.rewardWeaponClaimed
                ? 0.28
                : 0.08;
            }
            const rim = chestGroup.getObjectByName('rarity_rim') as THREE.Mesh;
            if (rim && rim.material) {
              const rMat = rim.material as THREE.MeshStandardMaterial;
              rMat.color.setHex(rarityHex);
              rMat.emissive.setHex(rarityHex);
              rMat.emissiveIntensity = chest.isOpen ? 0.25 : 1.7;
            }
          }
        }
      }
    }
  }

  public triggerShotEffect(weaponId: string) {
    const wep = WEAPON_CATALOG[weaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
    this.shootAnimUntil = performance.now() + 180;

    // Audio & Muzzle Flash (factor in Suppressor & Tactical Grip attachments)
    const atts = this.localState?.activeAttachments || [];
    const hasSuppressor = atts.includes('suppressor') || weaponId.includes('sd') || weaponId === 'val';
    const hasGrip = atts.includes('tactical_grip');
    soundEngine.playGunshot(wep.category, hasSuppressor);

    // Frame-synced Starburst Muzzle Flash + Dynamic Point-Light Illumination
    this.muzzleFlashDuration = hasSuppressor ? 0.032 : 0.056;
    this.muzzleFlashTimer = this.muzzleFlashDuration;
    this.muzzleFlashPeakIntensity = hasSuppressor ? 1.4 : wep.category === 'shotgun' || wep.category === 'sniper' ? 8.5 : 6.8;
    this.muzzleFlashMat.color.setHex(hasSuppressor ? 0x88ccff : 0xffe47a).multiplyScalar(hasSuppressor ? 1.2 : 2.1);
    this.muzzleFlashMesh.rotation.z = Math.random() * Math.PI * 2;
    const flashScale = (hasSuppressor ? 0.38 : wep.category === 'shotgun' ? 1.35 : 0.92) * (0.85 + Math.random() * 0.35);
    this.muzzleFlashMesh.scale.set(flashScale, flashScale, flashScale);

    // Subtle Muzzle Smoke Wisp
    if (!this.isSoftwareGl && this.activeDustPuffs.length < 36) {
      this.muzzleFlashMesh.getWorldPosition(_v5);
      this.spawnDustPuff(
        _v5,
        _v6.set(0, 0.35, 0),
        0.1,
        0.34,
        0.22,
        0.35,
        0xcbd5e1
      );
    }

    // Brass Shell Casing / 12ga Hull Ejection
    if (wep.category !== 'melee' && wep.category !== 'rocket_launcher' && wep.category !== 'grenade_launcher') {
      this.spawnEjectedShell(wep.category);
    }

    // Subtle Camera & Viewmodel Recoil Kick (stabilized when ADS or Tactical Grip equipped)
    const gripFactor = hasGrip ? 0.72 : 1.0;
    const shakeScale = this.reducedShake ? 0.35 : 1.0;
    const recoilFactor = (this.inputState.isAiming ? 0.45 : 1.0) * gripFactor;
    this.recoilPitch = Math.min(0.28, wep.recoil * 0.14 * recoilFactor);
    const maxRecoilZ = this.inputState.isAiming ? 0.045 : 0.18;
    this.recoilZ = Math.min(maxRecoilZ, wep.recoil * 0.1 * recoilFactor);
    this.camRecoilPitch = Math.min(0.065, this.camRecoilPitch + wep.recoil * 0.022 * recoilFactor * shakeScale);
    this.camRecoilYaw += (Math.random() - 0.5) * wep.recoil * 0.012 * recoilFactor * shakeScale;
    this.camRecoilRoll += (Math.random() - 0.5) * wep.recoil * 0.014 * recoilFactor * shakeScale;
  }

  private spawnEjectedShell(category: string) {
    if (this.activeShells.length >= 24) {
      const oldest = this.activeShells.shift();
      if (oldest) this.scene.remove(oldest.mesh);
    }

    const activeWeaponObj = this.isThirdPerson ? this.localCharWeapon : this.currentViewModelWeapon;
    const ejectAnchor = activeWeaponObj?.getObjectByName('ejection_port');
    const spawnPos = new THREE.Vector3();
    if (ejectAnchor) {
      ejectAnchor.getWorldPosition(spawnPos);
    } else {
      spawnPos.copy(this.camera.position).add(new THREE.Vector3(0.25, -0.15, -0.35).applyQuaternion(this.camera.quaternion));
    }

    const isShotgun = category === 'shotgun';
    const mesh = new THREE.Mesh(
      isShotgun ? this.shotgunHullGeo : this.shellGeo,
      isShotgun ? this.shotgunHullMat : this.brassShellMat
    );
    mesh.position.copy(spawnPos);
    mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    this.scene.add(mesh);

    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);

    const vel = right
      .multiplyScalar(1.8 + Math.random() * 0.9)
      .addScaledVector(up, 1.5 + Math.random() * 0.85)
      .addScaledVector(forward, (Math.random() - 0.5) * 0.65);

    this.activeShells.push({
      mesh,
      vel,
      angVel: new THREE.Vector3((Math.random() - 0.5) * 28, (Math.random() - 0.5) * 28, (Math.random() - 0.5) * 28),
      life: 0.85,
      bounced: false,
    });
  }

  private spawnDustPuff(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    startScale: number,
    endScale: number,
    peakOpacity: number,
    maxLife: number,
    tintHex: number
  ) {
    if (this.activeDustPuffs.length >= 42) {
      const oldest = this.activeDustPuffs.shift();
      if (oldest) {
        this.scene.remove(oldest.sprite);
        oldest.mat.dispose();
      }
    }
    const mat = new THREE.SpriteMaterial({
      map: ProceduralTextures.getSmokePuffTexture(),
      color: tintHex,
      transparent: true,
      opacity: peakOpacity,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.setScalar(startScale);
    this.scene.add(sprite);
    this.activeDustPuffs.push({
      sprite,
      mat,
      vel: vel.clone(),
      life: maxLife,
      maxLife,
      startScale,
      endScale,
      peakOpacity,
    });
  }

  private spawnExplosionEffect(center: THREE.Vector3, radiusScale: number = 1.0) {
    const puffCount = this.isSoftwareGl || this.isMobile ? 3 : 6;
    for (let i = 0; i < puffCount; i++) {
      const isCore = i < 2;
      this.spawnDustPuff(
        _v5.set(
          center.x + (Math.random() - 0.5) * 0.7,
          center.y + Math.random() * 0.4,
          center.z + (Math.random() - 0.5) * 0.7
        ),
        _v6.set(
          (Math.random() - 0.5) * 2.8 * radiusScale,
          (1.6 + Math.random() * 1.8) * radiusScale,
          (Math.random() - 0.5) * 2.8 * radiusScale
        ),
        (isCore ? 0.65 : 0.45) * radiusScale,
        (isCore ? 2.9 : 2.1) * radiusScale,
        isCore ? 0.85 : 0.58,
        isCore ? 0.55 : 0.85,
        isCore ? 0xff7722 : 0x3f3a36
      );
    }

    const sparkCount = this.isSoftwareGl ? 4 : this.isMobile ? 6 : 10;
    for (let i = 0; i < sparkCount; i++) {
      const sparkMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(i % 2 === 0 ? 0xffdd77 : 0xff7722).multiplyScalar(2.2),
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const spark = new THREE.Mesh(this.sparkGeo, sparkMat);
      spark.position.copy(center).add(new THREE.Vector3(0, 0.2, 0));
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 9 * radiusScale,
        (2.5 + Math.random() * 5.5) * radiusScale,
        (Math.random() - 0.5) * 9 * radiusScale
      );
      spark.lookAt(spark.position.clone().add(vel));
      this.scene.add(spark);
      this.activeSparks.push({ mesh: spark, vel, life: 0.36, maxLife: 0.36 });
    }
    soundEngine.playSpatialExplosion(Math.min(1.0, 0.88 * radiusScale), this.predictedPos, this.yaw, center);
    const distToPlayer = this.predictedPos.distanceTo(center);
    if (distToPlayer < 22) {
      this.cameraShakeTrauma = Math.min(1, this.cameraShakeTrauma + Math.max(0.2, (1 - distToPlayer / 22) * 0.85));
    }
  }

  public triggerFlashbangEffect(intensity: number, durationMs: number) {
    soundEngine.playFlashbangRing(intensity);
    this.cameraShakeTrauma = Math.min(1, this.cameraShakeTrauma + 0.5 * intensity);
    this.callbacks.onFlashEffect?.(intensity, durationMs);
  }

  public spawnGrenadeThrown(
    origin: [number, number, number],
    target: [number, number, number],
    detonateAt: number,
    grenadeType: ThrowableType = 'frag'
  ) {
    const tint =
      grenadeType === 'smoke'
        ? 0x64748b
        : grenadeType === 'flash'
        ? 0x38bdf8
        : grenadeType === 'molotov'
        ? 0xf97316
        : 0x3b4d32;
    const mat = new THREE.MeshStandardMaterial({
      color: tint,
      metalness: grenadeType === 'molotov' ? 0.15 : 0.55,
      roughness: 0.45,
      emissive: grenadeType === 'molotov' ? 0xea580c : 0x000000,
      emissiveIntensity: grenadeType === 'molotov' ? 0.65 : 0,
    });
    const mesh = new THREE.Mesh(this.grenadeGeo, mat);
    mesh.position.set(origin[0], origin[1], origin[2]);
    mesh.castShadow = true;
    this.scene.add(mesh);
    this.activeGrenades.push({
      mesh,
      grenadeType,
      origin: new THREE.Vector3(origin[0], origin[1], origin[2]),
      target: new THREE.Vector3(target[0], target[1], target[2]),
      startTime: Date.now(),
      detonateAt,
    });
  }

  private syncTacticalZoneVisuals() {
    const activeIds = new Set<string>();
    for (const z of this.activeZones) {
      activeIds.add(z.id);
      if (!this.zoneVisuals.has(z.id)) {
        const group = new THREE.Group();
        group.position.set(z.x, z.y, z.z);
        if (z.kind === 'fire') {
          const glowRing = new THREE.Mesh(
            new THREE.CircleGeometry(Math.max(1.2, z.radius * 0.82), 20),
            new THREE.MeshBasicMaterial({
              color: 0xff5a1f,
              transparent: true,
              opacity: 0.58,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          glowRing.rotation.x = -Math.PI / 2;
          glowRing.position.y = 0.05;
          group.add(glowRing);
        } else {
          soundEngine.playSmokeHiss();
        }
        this.scene.add(group);
        this.zoneVisuals.set(z.id, { group, kind: z.kind, radius: z.radius, lastEmitAt: 0 });
      }
    }

    for (const [id, entry] of this.zoneVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.group);
        this.disposeCharacterTree(entry.group);
        this.zoneVisuals.delete(id);
      }
    }
  }

  private spawnBulletTracerAndSparks(origin: THREE.Vector3, dir: THREE.Vector3, maxRange: number, isExplosive: boolean = false) {
    this.cameraRaycaster.set(origin, dir);
    this.cameraRaycaster.near = 0.25;
    this.cameraRaycaster.far = maxRange;

    const peerGroups: THREE.Object3D[] = [];
    for (const peer of this.otherPlayers.values()) {
      if (peer.group.visible) peerGroups.push(peer.group);
    }
    const targets = peerGroups.length > 0 ? [...this.worldCollisionMeshes, ...peerGroups] : this.worldCollisionMeshes;
    const hits = this.cameraRaycaster.intersectObjects(targets, true).filter((h) => this.isNodeVisible(h.object));

    const endPoint = hits.length > 0 ? hits[0].point.clone() : origin.clone().addScaledVector(dir, Math.min(maxRange, 100));

    if (isExplosive) {
      this.spawnExplosionEffect(endPoint, 1.15);
    }

    // Visual tracer origin: barrel muzzle when in FPP so shots streak naturally from the weapon
    const startPoint = new THREE.Vector3();
    if (!this.isThirdPerson && this.muzzleFlashMesh) {
      this.muzzleFlashMesh.getWorldPosition(startPoint);
    } else {
      startPoint.copy(origin).addScaledVector(dir, 0.55);
    }

    const totalDist = startPoint.distanceTo(endPoint);
    if (totalDist > 0.7) {
      const travelDir = endPoint.clone().sub(startPoint).normalize();

      // Thin additive trail streak
      const tracerGeo = new THREE.BufferGeometry().setFromPoints([startPoint, endPoint]);
      const tracerMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(0xffd275).multiplyScalar(1.4),
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const line = new THREE.Line(tracerGeo, tracerMat);
      this.scene.add(line);
      this.activeTracers.push({ line, mat: tracerMat, life: 0.085, maxLife: 0.085 });

      // High-speed 3D glowing tracer bolt mesh (HDR selective bloom)
      const boltLen = Math.min(2.6, Math.max(0.7, totalDist * 0.25));
      const boltMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xffe588).multiplyScalar(2.3),
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const boltMesh = new THREE.Mesh(this.tracerBoltGeo, boltMat);
      boltMesh.scale.set(1, boltLen, 1);
      boltMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), travelDir);
      boltMesh.position.copy(startPoint).addScaledVector(travelDir, boltLen * 0.5);
      this.scene.add(boltMesh);
      this.activeTracerBolts.push({
        mesh: boltMesh,
        mat: boltMat,
        start: startPoint,
        dir: travelDir,
        totalDist,
        traveled: boltLen * 0.5,
        speed: 250,
      });
    }

    // Material-Aware Bullet Impact Sparks & Concrete/Dirt Dust Puffs
    if (hits.length > 0) {
      const hitPoint = hits[0].point;
      const hitObj = hits[0].object;
      const normal = hits[0].face?.normal
        ? hits[0].face.normal.clone().transformDirection(hitObj.matrixWorld).normalize()
        : dir.clone().negate();

      // Determine metallic vs concrete/dirt surface
      let isMetallic = false;
      const hitMesh = hitObj as THREE.Mesh;
      const matSample = Array.isArray(hitMesh.material) ? hitMesh.material[0] : hitMesh.material;
      if (matSample && (matSample as THREE.MeshStandardMaterial).metalness !== undefined) {
        isMetallic = (matSample as THREE.MeshStandardMaterial).metalness >= 0.45;
      }

      const sparkCount = this.isSoftwareGl ? 3 : isMetallic ? (this.isMobile ? 5 : 9) : 4;
      for (let i = 0; i < sparkCount; i++) {
        const sparkMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(isMetallic ? (i % 2 === 0 ? 0xfff3b0 : 0xffaa22) : 0xff9933).multiplyScalar(
            isMetallic ? 2.2 : 1.5
          ),
          transparent: true,
          opacity: 1.0,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        });
        const spark = new THREE.Mesh(this.sparkGeo, sparkMat);
        spark.position.copy(hitPoint).addScaledVector(normal, 0.05);

        const speedBoost = isMetallic ? 1.45 : 0.85;
        const vel = normal
          .clone()
          .multiplyScalar((2.4 + Math.random() * 4.5) * speedBoost)
          .add(
            _v5.set(
              (Math.random() - 0.5) * 4.5 * speedBoost,
              Math.random() * 3.0 * speedBoost,
              (Math.random() - 0.5) * 4.5 * speedBoost
            )
          );
        spark.lookAt(_v6.copy(spark.position).add(vel));
        this.scene.add(spark);
        this.activeSparks.push({ mesh: spark, vel, life: isMetallic ? 0.28 : 0.16, maxLife: isMetallic ? 0.28 : 0.16 });
      }

      // Expanding volumetric dust puffs on concrete, walls, wood & dusty ground impacts
      if (!isMetallic) {
        const puffCount = this.isSoftwareGl || this.isMobile ? 2 : 3;
        for (let p = 0; p < puffCount; p++) {
          _v5.copy(hitPoint).addScaledVector(normal, 0.08 + p * 0.04);
          _v6
            .copy(normal)
            .multiplyScalar(0.75 + Math.random() * 0.8)
            .add(_v7.set((Math.random() - 0.5) * 0.9, 0.4 + Math.random() * 0.7, (Math.random() - 0.5) * 0.9));
          this.spawnDustPuff(
            _v5,
            _v6,
            0.18 + Math.random() * 0.08,
            0.68 + Math.random() * 0.28,
            0.52,
            0.42 + Math.random() * 0.18,
            0xc8c2b4
          );
        }
      }
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (
      e.target instanceof HTMLInputElement ||
      (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName))
    ) {
      if (e.code === 'Tab') {
        e.preventDefault();
      }
      return;
    }

    if (e.code === 'Tab') {
      e.preventDefault();
      this.callbacks.onToggleScoreboard?.();
      return;
    }

    if (e.code === 'KeyB' || e.code === 'KeyI') {
      e.preventDefault();
      this.callbacks.onToggleBackpack?.();
      return;
    }

    if (this.isOverlayOpen) {
      return;
    }

    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.heldMoveKeys.add(e.code);
        this.syncKeyboardMoveAxes();
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.heldMoveKeys.add(e.code);
        this.syncKeyboardMoveAxes();
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.heldMoveKeys.add(e.code);
        this.syncKeyboardMoveAxes();
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.heldMoveKeys.add(e.code);
        this.syncKeyboardMoveAxes();
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.manualShiftSprint = true;
        this.sprintCancelledUntil = 0;
        break;
      case 'KeyC':
        if (
          this.inputState.isSprinting &&
          !this.isSliding &&
          !this.inputState.isProne &&
          performance.now() >= this.slideCooldownUntil
        ) {
          this.triggerSlide();
        } else {
          this.toggleCrouch();
        }
        break;
      case 'KeyZ':
        this.toggleProne();
        break;
      case 'Space':
        this.inputState.isJumping = true;
        break;
      case 'KeyR':
        this.triggerReload();
        break;
      case 'KeyF':
        this.triggerMelee();
        break;
      case 'KeyQ':
        this.cycleThrowableType();
        break;
      case 'KeyG':
        this.inputState.throwGrenadeType = this.selectedThrowableType;
        this.inputState.throwGrenade = true;
        break;
      case 'KeyH':
        this.inputState.useMedkit = true;
        break;
      case 'KeyX':
      case 'Digit5':
        this.triggerUseFood();
        break;
      case 'KeyY':
        this.inspectUntil = performance.now() + 1850;
        break;
      case 'Digit1':
        this.switchWeaponSlot(0);
        break;
      case 'Digit2':
        this.switchWeaponSlot(1);
        break;
      case 'Digit3':
        this.switchWeaponSlot(2);
        break;
      case 'Digit4':
        this.switchWeaponSlot(3);
        break;
      case 'KeyE':
        this.triggerInteract();
        break;
      case 'KeyV':
      case 'KeyT':
        this.toggleThirdPerson();
        break;
    }
  };

  private syncKeyboardMoveAxes() {
    const fwd =
      (this.heldMoveKeys.has('KeyW') || this.heldMoveKeys.has('ArrowUp') ? 1 : 0) -
      (this.heldMoveKeys.has('KeyS') || this.heldMoveKeys.has('ArrowDown') ? 1 : 0);
    const str =
      (this.heldMoveKeys.has('KeyD') || this.heldMoveKeys.has('ArrowRight') ? 1 : 0) -
      (this.heldMoveKeys.has('KeyA') || this.heldMoveKeys.has('ArrowLeft') ? 1 : 0);

    this.inputState.forward = fwd;
    this.inputState.strafe = str;
    this.isMobileMoveActive = false;

    if (fwd > 0) {
      if (this.forwardHoldStartTime === null) {
        this.forwardHoldStartTime = performance.now();
      }
    } else {
      this.forwardHoldStartTime = null;
      this.inputState.isSprinting = false;
      this.sprintCancelledUntil = 0;
    }
  }

  private onKeyUp = (e: KeyboardEvent) => {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
      case 'KeyS':
      case 'ArrowDown':
      case 'KeyA':
      case 'ArrowLeft':
      case 'KeyD':
      case 'ArrowRight':
        this.heldMoveKeys.delete(e.code);
        this.syncKeyboardMoveAxes();
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.manualShiftSprint = false;
        break;
      case 'Space':
        this.inputState.isJumping = false;
        break;
      case 'KeyG':
        this.inputState.throwGrenade = false;
        break;
      case 'KeyH':
        this.inputState.useMedkit = false;
        break;
      case 'KeyX':
      case 'Digit5':
        this.inputState.useFood = false;
        break;
    }
  };

  private onCanvasContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onWindowContextMenu = (e: MouseEvent) => {
    if (document.pointerLockElement === this.renderer.domElement) {
      e.preventDefault();
    }
  };

  private onCanvasClick = () => {
    safeRequestPointerLock(this.renderer.domElement);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (document.pointerLockElement === this.renderer.domElement) {
      const savedCamSens = parseFloat(localStorage.getItem('tpm_cam_sens') || '100') / 100;
      const savedAdsSens = parseFloat(localStorage.getItem('tpm_ads_sens') || '80') / 100;
      const wep = WEAPON_CATALOG[this.currentWeaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
      const isSniper = wep.category === 'sniper';
      const sensMultiplier = this.inputState.isAiming
        ? isSniper
          ? savedAdsSens * this.sniperSensMultiplier * 0.55
          : savedAdsSens * 0.65
        : savedCamSens;
      const sens = 0.0022 * sensMultiplier;
      const ySign = this.invertY ? -1 : 1;
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens * ySign;
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (document.pointerLockElement === this.renderer.domElement) {
      if (e.button === 0) {
        this.cancelSprint();
        this.inputState.isShooting = true;
        this.fireWeapon();
      } else if (e.button === 2) {
        e.preventDefault();
        if (this.isMeleeEquipped()) {
          return;
        }
        this.cancelSprint();
        this.inputState.isAiming = true;
        this.callbacks.onAimChange?.(true);
      }
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.inputState.isShooting = false;
    } else if (e.button === 2) {
      e.preventDefault();
      this.inputState.isAiming = false;
      this.callbacks.onAimChange?.(false);
    }
  };

  private onWindowBlur = () => {
    this.heldMoveKeys.clear();
    this.inputState.forward = 0;
    this.inputState.strafe = 0;
    this.inputState.isShooting = false;
    this.inputState.isSprinting = false;
    this.manualShiftSprint = false;
    this.forwardHoldStartTime = null;
  };

  private setupInputs() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    this.renderer.domElement.addEventListener('contextmenu', this.onCanvasContextMenu);
    window.addEventListener('contextmenu', this.onWindowContextMenu);
    this.renderer.domElement.addEventListener('click', this.onCanvasClick);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
  }

  public setOverlayOpen(open: boolean) {
    this.isOverlayOpen = open;
    if (open) {
      this.heldMoveKeys.clear();
      this.inputState.forward = 0;
      this.inputState.strafe = 0;
      this.inputState.isShooting = false;
      this.inputState.isAiming = false;
      this.inputState.isSprinting = false;
      this.manualShiftSprint = false;
      this.forwardHoldStartTime = null;
      this.callbacks.onAimChange?.(false);
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
  }

  public isMeleeEquipped(): boolean {
    const wep = WEAPON_CATALOG[this.currentWeaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
    return wep.category === 'melee';
  }

  public cycleThrowableType(): ThrowableType {
    const order: ThrowableType[] = ['frag', 'smoke', 'flash', 'molotov'];
    const idx = order.indexOf(this.selectedThrowableType);
    const counts = this.localState?.throwables;
    let next = order[(idx + 1) % order.length];
    if (counts) {
      for (let i = 1; i <= order.length; i++) {
        const candidate = order[(idx + i) % order.length];
        if ((counts[candidate] || 0) > 0) {
          next = candidate;
          break;
        }
      }
    }
    this.selectedThrowableType = next;
    this.inputState.throwGrenadeType = next;
    soundEngine.playUIClick();
    this.callbacks.onThrowableTypeChange?.(next);
    return next;
  }

  public setThrowableType(t: ThrowableType) {
    this.selectedThrowableType = t;
    this.inputState.throwGrenadeType = t;
    this.callbacks.onThrowableTypeChange?.(t);
  }

  public triggerInspectWeapon() {
    this.inspectUntil = performance.now() + 1850;
  }

  public getProjectedHudMarkers(): Array<{ id: string; name: string; health: number; x: number; y: number; dist: number }> {
    const markers: Array<{ id: string; name: string; health: number; x: number; y: number; dist: number }> = [];
    if (!this.camera || !this.container || this.otherPlayers.size === 0) return markers;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const layout = getMapLayout(this.currentMapId, this.lastBunkerOpen);
    const dynColliders = this.getDynColliders();
    const eyeY = this.predictedPos.y + this.currentEyeHeight;
    const forward = _v1.set(0, 0, -1).applyQuaternion(this.camera.quaternion);

    for (const [id, peer] of this.otherPlayers.entries()) {
      if (!peer.group.visible) continue;
      const px = peer.group.position.x;
      const py = peer.group.position.y + 2.02;
      const pz = peer.group.position.z;
      const dx = px - this.predictedPos.x;
      const dy = py - eyeY;
      const dz = pz - this.predictedPos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 36 || dist < 1.2) continue;

      const invD = 1 / dist;
      const dotF = (dx * forward.x + dy * forward.y + dz * forward.z) * invD;
      if (dotF < 0.45) continue;

      const clearDist = raycastLayoutDistance(
        layout,
        this.predictedPos.x,
        eyeY,
        this.predictedPos.z,
        dx * invD,
        dy * invD,
        dz * invD,
        dist,
        dynColliders
      );
      if (clearDist < dist - 0.5) continue;

      _v2.set(px, py, pz).project(this.camera);
      if (_v2.z > 1) continue;
      const sx = (_v2.x * 0.5 + 0.5) * width;
      const sy = (-_v2.y * 0.5 + 0.5) * height;
      if (sx < 0 || sx > width || sy < 0 || sy > height) continue;

      markers.push({
        id,
        name: peer.char?.root?.name?.replace('player_', '') || id,
        health: 100,
        x: sx,
        y: sy,
        dist: Math.round(dist),
      });
    }
    return markers;
  }

  public switchWeaponSlot(slot: number) {
    const nextWepId = this.localState?.loadoutSlots?.[slot];
    if (nextWepId) {
      this.inputState.weaponSlot = slot;
      this.lastSlotSwitchTime = performance.now();
      if (this.localState) {
        this.localState.weaponSlot = slot;
        this.localState.weaponId = nextWepId;
      }
      if (nextWepId !== this.currentWeaponId) {
        this.updateViewModelWeapon(nextWepId);
      }
      if (this.reloadTimerId !== null) {
        clearTimeout(this.reloadTimerId);
        this.reloadTimerId = null;
      }
      this.inputState.isReloading = false;
      const nextWep = WEAPON_CATALOG[nextWepId];
      if (nextWep?.category === 'melee' && this.inputState.isAiming) {
        this.setAiming(false);
      }
      this.callbacks.onWeaponChange?.(nextWepId, slot);
    }
  }

  public cancelSprint() {
    this.inputState.isSprinting = false;
    this.forwardHoldStartTime = this.inputState.forward > 0.1 ? performance.now() : null;
    this.sprintCancelledUntil = performance.now() + 800;
  }

  public setMoveInput(forward: number, strafe: number) {
    this.inputState.forward = forward;
    this.inputState.strafe = strafe;
    this.isMobileMoveActive = Math.abs(forward) > 0.01 || Math.abs(strafe) > 0.01;
    if (forward < 0.85) {
      this.sprintCancelledUntil = 0;
      if (forward <= 0.1) {
        this.inputState.isSprinting = false;
      }
    }
  }

  public setAiming(aiming: boolean) {
    if (aiming && this.isMeleeEquipped()) {
      aiming = false;
    }
    if (aiming) {
      this.cancelSprint();
    }
    this.inputState.isAiming = aiming;
    this.callbacks.onAimChange?.(aiming);
  }

  public triggerSlide(): boolean {
    const now = performance.now();
    if (
      !this.localState ||
      this.localState.isDead ||
      !this.isGrounded ||
      this.onLadder ||
      this.isSliding ||
      this.inputState.isProne ||
      now < this.slideCooldownUntil
    ) {
      return false;
    }
    this.isSliding = true;
    this.slideUntil = now + 580;
    this.slideCooldownUntil = now + 950;
    this.inputState.isCrouching = true;
    this.inputState.isProne = false;
    this.inputState.isSprinting = false;
    if (this.inputState.isAiming) {
      this.inputState.isAiming = false;
      this.callbacks.onAimChange?.(false);
    }
    soundEngine.playSlide();
    return true;
  }

  public toggleCrouch() {
    if (this.isSliding) {
      this.isSliding = false;
      this.inputState.isCrouching = false;
      return;
    }
    this.inputState.isCrouching = !this.inputState.isCrouching;
    if (this.inputState.isCrouching) {
      this.inputState.isProne = false;
      this.inputState.isSprinting = false;
    }
  }

  public toggleProne() {
    this.inputState.isProne = !this.inputState.isProne;
    if (this.inputState.isProne) {
      this.inputState.isCrouching = false;
      this.inputState.isSprinting = false;
      this.isSliding = false;
    }
  }

  private isNodeVisible(obj: THREE.Object3D): boolean {
    let curr: THREE.Object3D | null = obj;
    while (curr) {
      if (!curr.visible) return false;
      curr = curr.parent;
    }
    return true;
  }

  private computeCrosshairAimRay(outOrigin: THREE.Vector3, outDir: THREE.Vector3) {
    const wep = WEAPON_CATALOG[this.currentWeaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
    const isSniper = wep.category === 'sniper';
    const isActiveTppCamera = this.isThirdPerson && !(this.inputState.isAiming && isSniper);

    // Camera forward vector along center screen crosshair
    outDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();

    if (!isActiveTppCamera) {
      outOrigin.copy(this.camera.position);
      return;
    }

    // In over-the-shoulder TPP: compute world point under center crosshair IN FRONT OF player,
    // then cast shot from player's eye height so bullets hit the center reticle cleanly without hitting walls behind shoulder.
    outOrigin.set(this.predictedPos.x, this.predictedPos.y + this.currentEyeHeight, this.predictedPos.z);
    const camToPlayerPlane = Math.max(0.2, _v3.copy(outOrigin).sub(this.camera.position).dot(outDir));

    this.cameraRaycaster.set(this.camera.position, outDir);
    this.cameraRaycaster.near = camToPlayerPlane + 0.1;
    this.cameraRaycaster.far = 160;

    const peerGroups: THREE.Object3D[] = [];
    for (const peer of this.otherPlayers.values()) {
      if (peer.group.visible) peerGroups.push(peer.group);
    }

    const targets = peerGroups.length > 0 ? [...this.worldCollisionMeshes, ...peerGroups] : this.worldCollisionMeshes;
    const hits = this.cameraRaycaster.intersectObjects(targets, true).filter((h) => this.isNodeVisible(h.object));

    if (hits.length > 0) {
      _v4.copy(hits[0].point);
    } else {
      _v4.copy(this.camera.position).addScaledVector(outDir, 120);
    }

    outDir.copy(_v4).sub(outOrigin).normalize();
  }

  public fireWeapon(isBurstFollowup: boolean = false) {
    if (!this.localState || this.localState.isDead) return;
    this.cancelSprint();

    if (this.isMeleeEquipped()) {
      this.triggerMelee(this.currentWeaponId);
      return;
    }

    if (this.localState.ammo <= 0) {
      if (!isBurstFollowup) this.triggerReload();
      return;
    }

    const wep = WEAPON_CATALOG[this.currentWeaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
    const isAiming = this.inputState.isAiming;
    // Spread calculation: Aiming tightens accuracy by 85% (+ tactical_grip tightens another 18%)
    const baseSpread = wep.spread || 0.02;
    const hasGrip = this.localState.activeAttachments?.includes('tactical_grip');
    const spreadFactor = (isAiming ? baseSpread * 0.15 : baseSpread) * (hasGrip ? 0.82 : 1.0);

    this.computeCrosshairAimRay(_v2, _v1);

    // Subtle aim assist magnet toward visible head/torso within a narrow 4.2-deg cone
    if (this.aimAssistEnabled && this.isMobile && isAiming && !isBurstFollowup) {
      let bestDot = 0.997;
      for (const peer of this.otherPlayers.values()) {
        if (!peer.group.visible) continue;
        _v3.set(peer.group.position.x, peer.group.position.y + 1.35, peer.group.position.z).sub(_v2).normalize();
        const dot = _v3.dot(_v1);
        if (dot > bestDot) {
          bestDot = dot;
          _v1.lerp(_v3, 0.35).normalize();
        }
      }
    }

    if (spreadFactor > 0.0001) {
      _v1.x += (Math.random() - 0.5) * spreadFactor;
      _v1.y += (Math.random() - 0.5) * spreadFactor;
      _v1.z += (Math.random() - 0.5) * spreadFactor;
      _v1.normalize();
    }

    this.callbacks.onFireShot(
      [_v2.x, _v2.y, _v2.z],
      [_v1.x, _v1.y, _v1.z],
      this.currentWeaponId
    );

    this.lastAutoFireTime = performance.now();
    this.triggerShotEffect(this.currentWeaponId);
    this.spawnBulletTracerAndSparks(
      _v2,
      _v1,
      wep.range || 120,
      wep.category === 'rocket_launcher' || wep.category === 'grenade_launcher'
    );

    // Trigger follow-up rounds for burst weapons (e.g., M16A4 3-round burst)
    if (!isBurstFollowup && wep.burstCount && wep.burstCount > 1) {
      for (let b = 1; b < wep.burstCount; b++) {
        const tid = window.setTimeout(() => {
          if (!this.isDisposed && !this.localState?.isDead && this.currentWeaponId === wep.id) {
            this.fireWeapon(true);
          }
        }, b * 75);
        this.burstTimers.push(tid);
      }
    }
  }

  public setFiring(firing: boolean) {
    this.inputState.isShooting = firing;
    if (firing) {
      this.cancelSprint();
      const wep = WEAPON_CATALOG[this.currentWeaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
      const fireIntervalMs = Math.max(70, (60 / (wep.fireRate || 600)) * 1000);
      if (performance.now() - this.lastAutoFireTime >= fireIntervalMs * 0.85) {
        this.fireWeapon();
      }
    }
  }

  public triggerReload() {
    if (this.isMeleeEquipped()) return;
    if (this.inputState.isReloading) return;
    const wep = WEAPON_CATALOG[this.currentWeaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
    if (this.localState) {
      if ((this.localState.reserveAmmo || 0) <= 0 || this.localState.ammo >= wep.magazineSize) {
        return;
      }
    }
    this.inputState.isReloading = true;
    soundEngine.playReload();

    // Reload animation dip synced to exact weapon reloadTime
    this.recoilZ = -0.15;
    if (this.reloadTimerId !== null) {
      clearTimeout(this.reloadTimerId);
    }
    const reloadMs = Math.max(600, Math.round((wep.reloadTime || 1.8) * 1000));
    this.reloadTimerId = window.setTimeout(() => {
      this.inputState.isReloading = false;
      this.reloadTimerId = null;
    }, reloadMs);
  }

  public triggerMelee(meleeWeaponId?: string) {
    const activeMeleeId =
      meleeWeaponId ||
      (this.isMeleeEquipped() ? this.currentWeaponId : this.localState?.loadoutSlots?.[3] || 'combat_knife');
    const meleeWep = WEAPON_CATALOG[activeMeleeId] || WEAPON_CATALOG['combat_knife'];
    const cooldownMs = Math.max(220, (60 / (meleeWep.fireRate || 100)) * 1000 * 0.85);
    const now = performance.now();
    if (now - this.lastMeleeAttackTime < cooldownMs) return;
    this.lastMeleeAttackTime = now;

    soundEngine.playMeleeSwing();
    this.shootAnimUntil = now + 260;
    this.meleeSwingUntil = now + 260;
    this.recoilPitch = -0.45;
    this.recoilZ = -0.26;
    this.computeCrosshairAimRay(_v2, _v1);
    this.callbacks.onFireShot(
      [_v2.x, _v2.y, _v2.z],
      [_v1.x, _v1.y, _v1.z],
      activeMeleeId
    );
  }

  public triggerUseFood(foodIndex: number = 0) {
    if (!this.localState || this.localState.isDead) return;
    const queue = this.localState.foodQueue || [];
    const count = this.localState.foodCount ?? queue.length ?? 0;
    if (count <= 0) return;

    const safeIndex = foodIndex >= 0 && foodIndex < queue.length ? foodIndex : 0;
    const targetId = queue[safeIndex] || this.localState.nextFoodId || 'mre_ration';
    const def = FOOD_CATALOG[targetId] || FOOD_CATALOG['mre_ration'];
    if (this.localState.health >= 100 && !def.speedBoostMultiplier) return;

    soundEngine.playEatFood(def.category === 'drink');
    this.inputState.useFoodIndex = safeIndex;
    this.inputState.useFood = true;
    setTimeout(() => {
      this.inputState.useFood = false;
      this.inputState.useFoodIndex = undefined;
    }, 180);
  }

  public triggerInteract() {
    if (this.nearbyInteraction) {
      if (this.nearbyInteraction.type === 'bunker_code') {
        if (this.callbacks.onOpenKeypad) {
          this.callbacks.onOpenKeypad();
        } else {
          this.callbacks.onInteract(
            this.nearbyInteraction.targetId,
            'bunker_code',
            this.localState?.hasKeycard ? 'KEYCARD' : this.localState?.discoveredCode || ''
          );
        }
      } else if (this.nearbyInteraction.type === 'door') {
        this.callbacks.onInteract(this.nearbyInteraction.targetId, 'door');
      } else if (this.nearbyInteraction.type === 'claim_chest_weapon') {
        this.callbacks.onInteract(this.nearbyInteraction.targetId, 'claim_chest_weapon');
        soundEngine.playPickup();
      } else if (this.nearbyInteraction.type === 'open_chest') {
        this.callbacks.onInteract(this.nearbyInteraction.targetId, 'open_chest');
        soundEngine.playChestOpen();
      } else {
        this.callbacks.onInteract(this.nearbyInteraction.targetId, 'pickup');
        soundEngine.playPickup();
      }
    }
  }

  // Mobile Free-look aim touch handler with precision curve & ADS damping
  public handleTouchAim(deltaX: number, deltaY: number, sensitivity: number = 1.0) {
    const savedCamSens = parseInt(localStorage.getItem('tpm_cam_sens') || '100', 10) / 100;
    const savedAdsSens = parseInt(localStorage.getItem('tpm_ads_sens') || '80', 10) / 100;
    const wep = WEAPON_CATALOG[this.currentWeaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
    const isSniper = wep.category === 'sniper';
    const adsFactor = this.inputState.isAiming
      ? isSniper
        ? savedAdsSens * this.sniperSensMultiplier * 0.55
        : savedAdsSens * 0.68
      : savedCamSens;
    const s = 0.0034 * sensitivity * adsFactor;

    const mag = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
    const accel = mag > 18 ? 1.25 : 1.0;
    const ySign = this.invertY ? -1 : 1;

    this.yaw -= deltaX * s * accel;
    this.pitch -= deltaY * s * accel * ySign;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (this.isContextLost || !gl || gl.isContextLost() || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.isDisposed || this.isContextLost || gl.isContextLost()) {
        try { gl.deleteSync(sync); } catch {}
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    const tick = (now?: number) => {
      if (this.isDisposed) return;

      if (!this.isSoftwareGl && this.targetFps < 60 && typeof now === 'number') {
        const minInterval = 1000 / this.targetFps;
        if (now - this.lastRenderTime < minInterval * 0.92) {
          this.frameId = requestAnimationFrame(tick);
          return;
        }
        this.lastRenderTime = now;
      }

      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);

      try {
        this.updateSimulation(dt);
        if (this.skyDomeMesh) {
          this.skyDomeMesh.position.set(this.camera.position.x, 0, this.camera.position.z);
        }
        if (
          !this.isContextLost &&
          this.container.clientWidth > 0 &&
          this.container.clientHeight > 0 &&
          isRendererContextHealthy(this.renderer)
        ) {
          if (this.composer && !this.isSoftwareGl) {
            this.composer.render();
          } else {
            this.renderer.render(this.scene, this.camera);
          }
        }
      } catch (err) {
        if (!this.loopErrorLogged) {
          this.loopErrorLogged = true;
          console.error('GameEngine frame error recovered:', err);
        }
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    tick();
  }

  private updateSimulation(dt: number) {
    const time = this.clock.getElapsedTime();

    // 1. Calculate camera turning deltas for natural weapon sway & strafe banking
    const deltaYaw = this.yaw - this.lastYaw;
    const deltaPitch = this.pitch - this.lastPitch;
    this.lastYaw = this.yaw;
    this.lastPitch = this.pitch;

    this.swayX = THREE.MathUtils.damp(this.swayX, -deltaYaw * 0.36, 12, dt);
    this.swayY = THREE.MathUtils.damp(this.swayY, deltaPitch * 0.36, 12, dt);
    this.swayRoll = THREE.MathUtils.damp(this.swayRoll, -this.inputState.strafe * 0.035 - deltaYaw * 0.45, 10, dt);

    // 2. Continuous hold-to-fire cadence (supports mobile touch FIRE hold & desktop M1 hold)
    const nowMs = performance.now();
    if (this.inputState.isShooting && !this.inputState.isReloading && !this.localState?.isDead) {
      const activeWep = WEAPON_CATALOG[this.currentWeaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
      if (activeWep.category !== 'melee' && activeWep.fireRate >= 180) {
        const fireIntervalMs = Math.max(65, (60 / activeWep.fireRate) * 1000);
        if (nowMs - this.lastAutoFireTime >= fireIntervalMs) {
          this.fireWeapon();
        }
      }
    }

    // 2b. Slide Expiration, Auto-Sprint Resolution & Client-Side Physics Prediction
    if (this.isSliding && (nowMs >= this.slideUntil || this.inputState.isProne || this.inputState.isAiming)) {
      this.isSliding = false;
      this.inputState.isCrouching = false;
    }
    this.inputState.isSliding = this.isSliding;

    const canSprint =
      !this.isSliding &&
      !this.onLadder &&
      !this.inputState.isAiming &&
      !this.inputState.isShooting &&
      !this.inputState.isReloading &&
      !this.inputState.isProne &&
      this.inputState.forward > 0.1;

    if (!canSprint) {
      if (this.inputState.forward <= 0.1) {
        this.forwardHoldStartTime = null;
      }
      this.inputState.isSprinting = false;
    } else {
      let wantsSprint = false;
      if (this.manualShiftSprint && nowMs >= this.sprintCancelledUntil) {
        wantsSprint = true;
      } else if (this.isMobileMoveActive) {
        wantsSprint = this.inputState.forward >= 0.85 && nowMs >= this.sprintCancelledUntil;
      } else if (nowMs >= this.sprintCancelledUntil) {
        if (this.forwardHoldStartTime === null) {
          this.forwardHoldStartTime = nowMs;
        }
        wantsSprint = nowMs - this.forwardHoldStartTime >= 800;
      }

      if (wantsSprint && this.inputState.isCrouching) {
        if (this.manualShiftSprint || this.isMobileMoveActive) {
          this.inputState.isCrouching = false;
        } else {
          wantsSprint = false;
        }
      }
      this.inputState.isSprinting = wantsSprint;
    }

    const isMoving = Math.abs(this.inputState.forward) > 0.05 || Math.abs(this.inputState.strafe) > 0.05;
    const foodSpeedBuff = Date.now() < (this.localState?.foodBuffUntil || 0) ? 1.1 : 1.0;
    const baseSpeed =
      (this.isSliding
        ? 9.0
        : this.inputState.isSprinting
        ? 7.2
        : this.inputState.isCrouching
        ? 2.6
        : this.inputState.isProne
        ? 1.4
        : 4.8) * foodSpeedBuff;

    const effForward = this.isSliding ? 1 : this.inputState.forward;
    const effStrafe = this.isSliding ? this.inputState.strafe * 0.25 : this.inputState.strafe;
    const moveVec = computeHorizontalMoveVector(this.yaw, effForward, effStrafe);
    const targetVelX = moveVec.x * baseSpeed;
    const targetVelZ = moveVec.z * baseSpeed;

    const accel = this.isSliding ? 10 : isMoving ? (this.isGrounded ? 15 : 4) : 18;
    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, targetVelX, accel, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, targetVelZ, accel, dt);

    const layout = getMapLayout(this.currentMapId, this.lastBunkerOpen);
    const supportBefore = getWalkableSupportY(layout, this.predictedPos.x, this.predictedPos.z, this.predictedPos.y);
    const footSurface = this.getFootstepSurface(layout, this.predictedPos.x, this.predictedPos.z, this.predictedPos.y);

    // Check Ladder Engagement / Climbing
    const nearbyLadder = layout.ladders.find(
      (l) => Math.hypot(l.x - this.predictedPos.x, l.z - this.predictedPos.z) < 1.35
    );
    if (
      nearbyLadder &&
      !this.isSliding &&
      !this.inputState.isProne &&
      Math.abs(this.inputState.forward) > 0.2 &&
      this.predictedPos.y >= nearbyLadder.minY - 0.3 &&
      this.predictedPos.y <= nearbyLadder.maxY + 0.3
    ) {
      if (!this.onLadder && (this.inputState.forward > 0.2 || this.predictedPos.y > nearbyLadder.minY + 0.4)) {
        this.onLadder = true;
        this.lastLadderStepY = this.predictedPos.y;
        this.verticalVelocity = 0;
        this.isGrounded = false;
      }
    } else if (!nearbyLadder) {
      this.onLadder = false;
    }

    const dynColliders = this.getDynColliders();
    const playerHeight = this.inputState.isProne ? 0.55 : this.inputState.isCrouching || this.isSliding ? 1.15 : 1.75;

    if (this.onLadder && nearbyLadder) {
      if (this.inputState.isJumping) {
        this.onLadder = false;
        this.verticalVelocity = 5.4;
        this.inputState.isJumping = false;
      } else {
        this.predictedPos.y += this.inputState.forward * 3.8 * dt;
        if (Math.abs(this.predictedPos.y - this.lastLadderStepY) >= 0.52) {
          this.lastLadderStepY = this.predictedPos.y;
          soundEngine.playLadderStep();
        }
        if (this.predictedPos.y >= nearbyLadder.maxY) {
          // Step cleanly off ladder forward onto roof deck
          const fwd = getForwardVectorFromYaw(this.yaw);
          this.predictedPos.y = nearbyLadder.maxY + 0.08;
          this.predictedPos.x += fwd.x * 1.1;
          this.predictedPos.z += fwd.z * 1.1;
          this.onLadder = false;
          this.isGrounded = true;
          this.verticalVelocity = 0;
        } else if (this.predictedPos.y <= supportBefore && this.inputState.forward < 0) {
          this.predictedPos.y = supportBefore;
          this.onLadder = false;
          this.isGrounded = true;
          this.verticalVelocity = 0;
        } else {
          // Hold horizontally aligned on the ladder
          this.predictedPos.x = THREE.MathUtils.damp(this.predictedPos.x, nearbyLadder.x, 12, dt);
          this.predictedPos.z = THREE.MathUtils.damp(this.predictedPos.z, nearbyLadder.z, 12, dt);
        }
      }
    } else {
      // Swept horizontal collision prediction
      const prevX = this.predictedPos.x;
      const prevZ = this.predictedPos.z;
      const nextX = prevX + this.velocity.x * dt;
      const nextZ = prevZ + this.velocity.z * dt;

      const resolved = resolveSweptCollision(
        layout,
        prevX,
        prevZ,
        nextX,
        nextZ,
        this.predictedPos.y,
        playerHeight,
        0.55,
        dynColliders
      );

      // Jump OR Low-Wall Mantle / Vault if facing low cover (<= 1.35m)
      if (this.inputState.isJumping && this.isGrounded && !this.inputState.isProne) {
        const fwd = getForwardVectorFromYaw(this.yaw);
        const blockedDist = Math.hypot(resolved.x - (prevX + fwd.x * 0.45), resolved.z - (prevZ + fwd.z * 0.45));
        let didMantle = false;
        if (this.inputState.forward > 0.25 && blockedDist > 0.05) {
          const checkVault = resolveHorizontalCollision(
            layout,
            prevX + fwd.x * 0.9,
            this.predictedPos.y + 1.32,
            prevZ + fwd.z * 0.9,
            1.4,
            0.52,
            dynColliders
          );
          if (Math.hypot(checkVault.x - (prevX + fwd.x * 0.9), checkVault.z - (prevZ + fwd.z * 0.9)) < 0.25) {
            this.verticalVelocity = 7.4;
            this.predictedPos.x += fwd.x * 0.35;
            this.predictedPos.z += fwd.z * 0.35;
            this.isGrounded = false;
            this.inputState.isJumping = false;
            soundEngine.playMantle();
            didMantle = true;
          }
        }
        if (!didMantle) {
          this.verticalVelocity = 6.2;
          this.isGrounded = false;
          this.inputState.isJumping = false;
          soundEngine.playFootstep(footSurface);
        }
      }

      if (!this.isGrounded) {
        this.fallPeakY = Math.max(this.fallPeakY, this.predictedPos.y);
      }

      this.predictedPos.x = resolved.x;
      this.predictedPos.z = resolved.z;

      const supportY = getWalkableSupportY(layout, this.predictedPos.x, this.predictedPos.z, this.predictedPos.y);
      if (!this.isGrounded) {
        this.verticalVelocity -= 19.6 * dt;
        this.predictedPos.y += this.verticalVelocity * dt;
        if (this.predictedPos.y <= supportY) {
          const dropHeight = this.fallPeakY - supportY;
          this.predictedPos.y = supportY;
          this.verticalVelocity = 0;
          this.isGrounded = true;
          if (dropHeight > 2.4) {
            this.cameraShakeTrauma = Math.min(1, this.cameraShakeTrauma + Math.min(0.85, (dropHeight - 2.2) * 0.16));
            soundEngine.playFootstep(footSurface);
          }
          this.fallPeakY = supportY;
        }
      } else if (supportY < supportBefore - 0.45 && this.predictedPos.y - supportY > 0.45) {
        this.isGrounded = false;
        this.fallPeakY = this.predictedPos.y;
        this.verticalVelocity = 0;
      } else {
        this.predictedPos.y = THREE.MathUtils.damp(this.predictedPos.y, supportY, 22, dt);
        this.fallPeakY = this.predictedPos.y;
      }
    }

    // 3. Dynamic Eye Height & Head Bobbing
    const targetEyeHeight = this.inputState.isProne
      ? 0.35
      : this.isSliding
      ? 0.78
      : this.inputState.isCrouching
      ? 1.05
      : 1.7;
    this.currentEyeHeight = THREE.MathUtils.damp(this.currentEyeHeight, targetEyeHeight, 14, dt);

    const actualSpeed = Math.sqrt(this.velocity.x * this.velocity.x + this.velocity.z * this.velocity.z);
    if (actualSpeed > 0.2 && this.isGrounded && !this.isSliding) {
      const bobFreq = this.inputState.isSprinting ? 14.5 : 8.5;
      this.walkCycle += dt * bobFreq;
    }

    const bobAmountY = (this.inputState.isAiming ? 0.005 : this.inputState.isSprinting ? 0.05 : 0.02) * (actualSpeed / 5.0);
    const bobAmountRoll = (this.inputState.isAiming ? 0.002 : this.inputState.isSprinting ? 0.015 : 0.005) * (actualSpeed / 5.0);

    const headBobY = this.isSliding ? 0 : Math.sin(this.walkCycle) * bobAmountY;
    const slideTiltRoll = this.isSliding ? -0.11 : 0;
    const headBobRoll = (this.isSliding ? 0 : Math.cos(this.walkCycle * 0.5) * bobAmountRoll) + slideTiltRoll;

    // Subtle camera recoil & trauma shake decay
    this.camRecoilPitch = THREE.MathUtils.damp(this.camRecoilPitch, 0, 16, dt);
    this.camRecoilYaw = THREE.MathUtils.damp(this.camRecoilYaw, 0, 16, dt);
    this.camRecoilRoll = THREE.MathUtils.damp(this.camRecoilRoll, 0, 16, dt);
    this.cameraShakeTrauma = Math.max(0, this.cameraShakeTrauma - dt * 2.1);
    const traumaAmp = this.cameraShakeTrauma * this.cameraShakeTrauma * (this.reducedShake ? 0.008 : 0.032);
    const shakePitch = traumaAmp > 0.0005 ? Math.sin(time * 47.0) * traumaAmp : 0;
    const shakeYaw = traumaAmp > 0.0005 ? Math.cos(time * 53.0) * traumaAmp : 0;

    // Camera Orientation with tactical head-bob roll, slide tilt & damped recoil/trauma
    _euler.set(
      this.pitch + this.camRecoilPitch + shakePitch,
      this.yaw + this.camRecoilYaw + shakeYaw,
      headBobRoll + this.camRecoilRoll
    );
    this.camera.quaternion.setFromEuler(_euler);

    // 4. Viewmodel & Over-the-Shoulder TPP Camera + Wall Collision + ADS Scope Handling
    const wep = WEAPON_CATALOG[this.currentWeaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
    const isMelee = wep.category === 'melee';
    if (isMelee && this.inputState.isAiming) {
      this.inputState.isAiming = false;
      this.callbacks.onAimChange?.(false);
    }
    const isSniper = wep.category === 'sniper';
    const useSniperScopeInTpp = this.isThirdPerson && this.inputState.isAiming && isSniper;
    const showThirdPersonBody = this.isThirdPerson && !useSniperScopeInTpp;

    if (!showThirdPersonBody) {
      this.camera.position.set(
        this.predictedPos.x,
        this.predictedPos.y + this.currentEyeHeight + headBobY,
        this.predictedPos.z
      );
      // When looking through a sniper optical scope, hide 3D model to give pure optical reticle view
      this.viewModelGroup.visible = !(this.inputState.isAiming && isSniper);
      if (this.localCharacter) {
        this.localCharacter.root.visible = false;
      }
    } else {
      this.viewModelGroup.visible = false;

      // Shoulder pivot at player's eye/head center
      _v3.set(
        this.predictedPos.x,
        this.predictedPos.y + this.currentEyeHeight + headBobY * 0.35,
        this.predictedPos.z
      );

      // Desired camera-space over-the-shoulder offsets (right, up, back)
      const desiredRight = this.inputState.isAiming ? 0.48 : this.inputState.isSprinting ? 0.65 : 0.62;
      const desiredUp = this.inputState.isAiming ? 0.08 : 0.18;
      const desiredBack = this.inputState.isAiming ? 1.25 : this.inputState.isSprinting ? 2.85 : 2.65;

      this.currentTppRight = THREE.MathUtils.damp(this.currentTppRight, desiredRight, 14, dt);
      this.currentTppUp = THREE.MathUtils.damp(this.currentTppUp, desiredUp, 14, dt);

      // Transform desired offset vector into world space along camera orientation
      _v1.set(this.currentTppRight, this.currentTppUp, desiredBack).applyQuaternion(this.camera.quaternion);
      const desiredLen = _v1.length();
      _v4.copy(_v1).normalize();

      // Wall / bunker / obstacle collision raycast from head pivot toward camera
      this.cameraRaycaster.set(_v3, _v4);
      this.cameraRaycaster.near = 0.05;
      this.cameraRaycaster.far = desiredLen + 0.25;

      let targetLen = desiredLen;
      const hits = this.cameraRaycaster.intersectObjects(this.worldCollisionMeshes, false).filter((h) => this.isNodeVisible(h.object));
      if (hits.length > 0) {
        targetLen = Math.max(0.35, hits[0].distance - 0.28);
      }

      // Snap inward immediately if hitting a wall so camera never clips; smooth outward recovery
      if (targetLen < this.currentTppDist) {
        this.currentTppDist = targetLen;
      } else {
        this.currentTppDist = THREE.MathUtils.damp(this.currentTppDist, targetLen, 12, dt);
      }

      this.camera.position.copy(_v3).addScaledVector(_v4, this.currentTppDist);
      // Keep camera above terrain floor
      if (this.camera.position.y < this.predictedPos.y + 0.35) {
        this.camera.position.y = this.predictedPos.y + 0.35;
      }

      // Position & animate full-body local operator character
      if (this.localCharacter) {
        this.localCharacter.root.visible = !this.localState?.isDead;
        this.localCharacter.root.position.set(this.predictedPos.x, this.predictedPos.y, this.predictedPos.z);
        // CharacterRenderer faces +Z while Three camera looks along -Z -> rotate by yaw + PI
        this.localCharacter.root.rotation.y = this.yaw + Math.PI;
        const isFiringNow = this.inputState.isShooting || nowMs < this.shootAnimUntil;
        CharacterRenderer.animateLocomotion(
          this.localCharacter,
          actualSpeed,
          time,
          this.inputState.isSprinting && actualSpeed > 1.0,
          {
            isCrouching: this.inputState.isCrouching,
            isProne: this.inputState.isProne,
            isJumping: !this.isGrounded,
            isShooting: isFiringNow,
            isAiming: this.inputState.isAiming,
            pitch: this.pitch,
            dt,
          }
        );
      }
    }

    // Surface-aware footstep audio triggers
    const stepInterval = this.inputState.isSprinting ? 0.27 : 0.42;
    if (actualSpeed > 0.8 && this.isGrounded && !this.isSliding && time - this.lastFootstepTime > stepInterval) {
      this.lastFootstepTime = time;
      soundEngine.playFootstep(footSurface);
    }

    // Frame-synced Muzzle Flash + Point Light decay
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      const t = this.muzzleFlashTimer / this.muzzleFlashDuration;
      this.muzzleFlashLight.intensity = this.muzzleFlashPeakIntensity * t;
      this.muzzleFlashMat.opacity = 0.96 * t;
    } else if (this.muzzleFlashLight.intensity > 0 || this.muzzleFlashMat.opacity > 0) {
      this.muzzleFlashLight.intensity = 0;
      this.muzzleFlashMat.opacity = 0;
    }

    const isSprintingActive = this.inputState.isSprinting && !this.inputState.isAiming && actualSpeed > 1.0;
    const sprintBobX = isSprintingActive ? Math.sin(this.walkCycle) * 0.022 : 0;
    const sprintBobY = isSprintingActive ? Math.abs(Math.cos(this.walkCycle)) * 0.026 : 0;

    // Smooth ADS blend + weapon-specific sight alignment (EOTech window / G17 tritium sights)
    const targetAds = this.inputState.isAiming && !isMelee ? 1 : 0;
    this.adsBlend = THREE.MathUtils.damp(this.adsBlend, targetAds, 16, dt);

    // Organic figure-8 breathing sway (tightly stabilized when ADS so optic reticle stays centered)
    const breathAmp = 1 - this.adsBlend * 0.88;
    const breathX = Math.sin(time * 1.8) * 0.003 * breathAmp;
    const breathY = Math.cos(time * 0.9) * 0.002 * breathAmp;

    const hipX = isSprintingActive ? 0.17 + sprintBobX : 0.22;
    const hipY = isSprintingActive ? -0.25 + sprintBobY : -0.21;
    const hipZ = isSprintingActive ? -0.40 : -0.44;
    const adsX = this.currentAdsTarget.x;
    const adsY = this.currentAdsTarget.y;
    const adsZ = this.currentAdsTarget.z;

    const desiredVmX = THREE.MathUtils.lerp(hipX, adsX, this.adsBlend) + this.swayX * breathAmp + breathX;
    const desiredVmY = THREE.MathUtils.lerp(hipY, adsY, this.adsBlend) + this.swayY * breathAmp + breathY;
    const desiredVmZ = THREE.MathUtils.lerp(hipZ, adsZ, this.adsBlend);

    this.viewModelGroup.position.x = THREE.MathUtils.damp(this.viewModelGroup.position.x, desiredVmX, 16, dt);
    this.viewModelGroup.position.y = THREE.MathUtils.damp(this.viewModelGroup.position.y, desiredVmY, 16, dt);
    this.viewModelGroup.position.z = THREE.MathUtils.damp(this.viewModelGroup.position.z, desiredVmZ, 16, dt);

    // Subtle diagonal weapon sprint cant
    this.sprintCantY = THREE.MathUtils.damp(this.sprintCantY, isSprintingActive ? 0.28 : 0, 12, dt);
    this.sprintCantZ = THREE.MathUtils.damp(this.sprintCantZ, isSprintingActive ? 0.14 : 0, 12, dt);

    // Dynamic FOV (factors Holo Sight attachment tightening & Slide FOV kick)
    const isDmr = wep.category === 'dmr';
    const hasHolo = this.localState?.activeAttachments?.includes('holo_sight');
    const targetFov =
      this.inputState.isAiming && !isMelee
        ? isSniper
          ? 16
          : isDmr && !showThirdPersonBody
          ? 32
          : showThirdPersonBody
          ? 52
          : hasHolo
          ? 41
          : 48
        : this.isSliding
        ? 85
        : this.inputState.isSprinting
        ? 82
        : 75;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, isSniper ? 18 : 12, dt);
      this.camera.updateProjectionMatrix();
    }

    // Smooth recoil, melee slash arc & weapon inspect rotation
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 14, dt);
    this.recoilZ = THREE.MathUtils.damp(this.recoilZ, 0, 12, dt);

    const meleeSwingFactor =
      nowMs < this.meleeSwingUntil ? Math.sin(((this.meleeSwingUntil - nowMs) / 260) * Math.PI) : 0;
    const inspectProgress =
      nowMs < this.inspectUntil && !this.inputState.isAiming && !this.inputState.isShooting
        ? Math.sin(((this.inspectUntil - nowMs) / 1850) * Math.PI)
        : 0;

    if (this.currentViewModelWeapon) {
      const adsClampZ = THREE.MathUtils.lerp(this.recoilZ, Math.min(0.045, this.recoilZ), this.adsBlend);
      this.currentViewModelWeapon.rotation.x =
        this.recoilPitch * (1 - this.adsBlend * 0.35) + this.swayY * 0.5 * breathAmp - meleeSwingFactor * 0.55 + inspectProgress * 0.25;
      this.currentViewModelWeapon.rotation.y =
        this.swayX * 0.6 * breathAmp + this.sprintCantY * (1 - this.adsBlend) + meleeSwingFactor * 0.85 + inspectProgress * 0.78;
      this.currentViewModelWeapon.rotation.z =
        this.sprintCantZ * (1 - this.adsBlend) + this.swayRoll * breathAmp + meleeSwingFactor * 0.45 - inspectProgress * 0.32;
      this.currentViewModelWeapon.position.z = adsClampZ - meleeSwingFactor * 0.18;

      const hideRearSight = this.adsBlend > 0.45 && this.inputState.isAiming && !showThirdPersonBody;
      this.currentViewModelWeapon.traverse((obj) => {
        if (obj.userData?.hideInAds) {
          obj.visible = !hideRearSight;
        }
      });
    }

    // 5. Interpolate Other Players + Occluded Spatial Gunfire, Footsteps & Muzzle Flash Bursts
    for (const [, peer] of this.otherPlayers.entries()) {
      const moveSpeed = peer.group.position.distanceTo(peer.targetPos);
      peer.group.position.lerp(peer.targetPos, dt * 14);
      peer.group.rotation.y = THREE.MathUtils.damp(peer.group.rotation.y, peer.targetYaw, 12, dt);

      const needShotAudio = peer.isShooting && peer.group.visible && nowMs - peer.lastFlashTrigger > 125;
      const stepCooldown = peer.isSprinting ? 280 : 440;
      const peerDistSq =
        (peer.group.position.x - this.predictedPos.x) ** 2 +
        (peer.group.position.z - this.predictedPos.z) ** 2;
      const needStepAudio =
        peer.group.visible &&
        !peer.isProne &&
        moveSpeed > 0.035 &&
        peerDistSq < 28 * 28 &&
        nowMs - peer.lastStepAt > stepCooldown;

      let peerOccluded = false;
      if ((needShotAudio || needStepAudio) && peerDistSq > 1.0) {
        const listenerEyeY = this.predictedPos.y + this.currentEyeHeight;
        const peerEyeY = peer.group.position.y + 1.35;
        const dxS = peer.group.position.x - this.predictedPos.x;
        const dyS = peerEyeY - listenerEyeY;
        const dzS = peer.group.position.z - this.predictedPos.z;
        const distS = Math.hypot(dxS, dyS, dzS);
        if (distS > 1.0) {
          const hitD = raycastLayoutDistance(
            layout,
            this.predictedPos.x,
            listenerEyeY,
            this.predictedPos.z,
            dxS / distS,
            dyS / distS,
            dzS / distS,
            distS,
            dynColliders
          );
          peerOccluded = hitD < distS - 0.55;
        }
      }

      if (needShotAudio) {
        peer.lastFlashTrigger = nowMs;
        peer.flashTimer = 0.048;
        const peerWep = WEAPON_CATALOG[peer.weaponId] || WEAPON_CATALOG[STARTER_WEAPON_ID];
        const peerSuppressed =
          !!peer.activeAttachments?.includes('suppressor') ||
          peer.weaponId.includes('sd') ||
          peer.weaponId === 'val';
        soundEngine.playSpatialGunshot(
          peerWep.category,
          this.predictedPos,
          this.yaw,
          peer.group.position,
          peerSuppressed,
          peerOccluded
        );
      }

      if (needStepAudio) {
        peer.lastStepAt = nowMs;
        const peerSurface = this.getFootstepSurface(
          layout,
          peer.group.position.x,
          peer.group.position.z,
          peer.group.position.y
        );
        soundEngine.playSpatialFootstep(
          peerSurface,
          this.predictedPos,
          this.yaw,
          peer.group.position,
          peerOccluded
        );
      }

      if (peer.flashTimer > 0) {
        peer.flashTimer = Math.max(0, peer.flashTimer - dt);
        const f = peer.flashTimer / 0.048;
        (peer.flashMesh.material as THREE.MeshBasicMaterial).opacity = 0.92 * f;
        peer.flashMesh.scale.setScalar(0.85 + Math.random() * 0.35);
        if (peer.flashLight) peer.flashLight.intensity = 4.2 * f;
      } else {
        (peer.flashMesh.material as THREE.MeshBasicMaterial).opacity = 0;
        if (peer.flashLight) peer.flashLight.intensity = 0;
      }

      CharacterRenderer.animateLocomotion(peer.char, moveSpeed * 10, time, peer.isSprinting, {
        isCrouching: peer.isCrouching,
        isProne: peer.isProne,
        isJumping: peer.isJumping,
        isShooting: peer.isShooting,
        isAiming: peer.isAiming,
        pitch: peer.pitch,
        dt,
        distanceSq: peerDistSq,
      });
    }

    // 6. Animate bunker blast door, tactical hinged doors & armory supply chests
    if (this.bunkerMesh) {
      const door = this.bunkerMesh.getObjectByName('bunker_door');
      if (door) {
        door.position.y = THREE.MathUtils.damp(door.position.y, this.bunkerTargetDoorY, 4, dt);
      }
    }

    for (const dMesh of this.destructibleMeshes.values()) {
      if (dMesh.userData.type === 'door' && dMesh.userData.hingePivot) {
        const pivot = dMesh.userData.hingePivot as THREE.Object3D;
        if (typeof pivot.userData.targetRotY === 'number') {
          pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, pivot.userData.targetRotY, 10, dt);
        }
      }
    }

    for (const chestGroup of this.chestMeshes.values()) {
      const lidPivot = chestGroup.getObjectByName('lid_pivot');
      if (lidPivot && (lidPivot as any).targetRotX !== undefined) {
        lidPivot.rotation.x = THREE.MathUtils.damp(lidPivot.rotation.x, (lidPivot as any).targetRotX, 6, dt);
      }
    }

    // 6a. Emit continuous smoke clouds & fire embers inside active tactical zones
    for (const entry of this.zoneVisuals.values()) {
      if (nowMs - entry.lastEmitAt > (entry.kind === 'smoke' ? 220 : 180)) {
        entry.lastEmitAt = nowMs;
        const pos = entry.group.position;
        const r = Math.max(1.2, entry.radius * 0.72);
        const angle = Math.random() * Math.PI * 2;
        const rad = Math.random() * r;
        const ox = pos.x + Math.cos(angle) * rad;
        const oz = pos.z + Math.sin(angle) * rad;
        if (entry.kind === 'smoke') {
          this.spawnDustPuff(
            _v5.set(ox, pos.y + 0.6 + Math.random() * 1.4, oz),
            _v6.set((Math.random() - 0.5) * 0.45, 0.35 + Math.random() * 0.35, (Math.random() - 0.5) * 0.45),
            1.4,
            3.2,
            0.78,
            1.5,
            0x94a3b8
          );
        } else {
          this.spawnDustPuff(
            _v5.set(ox, pos.y + 0.25, oz),
            _v6.set((Math.random() - 0.5) * 0.4, 1.1 + Math.random() * 0.8, (Math.random() - 0.5) * 0.4),
            0.42,
            1.25,
            0.72,
            0.55,
            Math.random() > 0.4 ? 0xff6b1a : 0xffbb33
          );
        }
      }
    }

    // 6b. Update active bullet tracers, 3D tracer bolts, impact sparks, dust puffs & shell casings
    for (let i = this.activeTracers.length - 1; i >= 0; i--) {
      const tr = this.activeTracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        tr.mat.dispose();
        this.activeTracers.splice(i, 1);
      } else {
        tr.mat.opacity = 0.45 * (tr.life / tr.maxLife);
      }
    }

    for (let i = this.activeTracerBolts.length - 1; i >= 0; i--) {
      const b = this.activeTracerBolts[i];
      b.traveled += b.speed * dt;
      if (b.traveled >= b.totalDist) {
        this.scene.remove(b.mesh);
        b.mat.dispose();
        this.activeTracerBolts.splice(i, 1);
      } else {
        b.mesh.position.copy(b.start).addScaledVector(b.dir, b.traveled);
      }
    }

    for (let i = this.activeSparks.length - 1; i >= 0; i--) {
      const sp = this.activeSparks[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        if (sp.mesh.material instanceof THREE.Material) {
          sp.mesh.material.dispose();
        }
        this.activeSparks.splice(i, 1);
      } else {
        sp.vel.y -= 14 * dt;
        sp.mesh.position.addScaledVector(sp.vel, dt);
        sp.mesh.scale.setScalar(Math.max(0.15, sp.life / sp.maxLife));
        if (sp.mesh.material instanceof THREE.MeshBasicMaterial) {
          sp.mesh.material.opacity = sp.life / sp.maxLife;
        }
      }
    }

    for (let i = this.activeDustPuffs.length - 1; i >= 0; i--) {
      const pf = this.activeDustPuffs[i];
      pf.life -= dt;
      if (pf.life <= 0) {
        this.scene.remove(pf.sprite);
        pf.mat.dispose();
        this.activeDustPuffs.splice(i, 1);
      } else {
        const progress = 1 - pf.life / pf.maxLife;
        pf.vel.multiplyScalar(Math.max(0, 1 - 2.6 * dt));
        pf.sprite.position.addScaledVector(pf.vel, dt);
        const s = THREE.MathUtils.lerp(pf.startScale, pf.endScale, progress);
        pf.sprite.scale.setScalar(s);
        pf.mat.opacity = pf.peakOpacity * (1 - progress);
      }
    }

    const groundY = this.predictedPos.y + 0.02;
    for (let i = this.activeShells.length - 1; i >= 0; i--) {
      const sh = this.activeShells[i];
      sh.life -= dt;
      if (sh.life <= 0) {
        this.scene.remove(sh.mesh);
        this.activeShells.splice(i, 1);
      } else {
        sh.vel.y -= 14 * dt;
        sh.mesh.position.addScaledVector(sh.vel, dt);
        sh.mesh.rotation.x += sh.angVel.x * dt;
        sh.mesh.rotation.y += sh.angVel.y * dt;
        sh.mesh.rotation.z += sh.angVel.z * dt;
        if (!sh.bounced && sh.mesh.position.y <= groundY) {
          sh.mesh.position.y = groundY;
          sh.vel.y = Math.abs(sh.vel.y) * 0.36;
          sh.vel.x *= 0.55;
          sh.vel.z *= 0.55;
          sh.angVel.multiplyScalar(0.45);
          sh.bounced = true;
        } else if (sh.bounced && sh.mesh.position.y <= groundY) {
          sh.mesh.position.y = groundY;
          sh.vel.set(0, 0, 0);
          sh.angVel.set(0, 0, 0);
        }
      }
    }

    // 6c. Animate thrown throwables along ballistic arc + trigger detonation blast
    const nowWall = Date.now();
    for (let i = this.activeGrenades.length - 1; i >= 0; i--) {
      const gr = this.activeGrenades[i];
      if (nowWall >= gr.detonateAt) {
        this.scene.remove(gr.mesh);
        if (gr.mesh.material instanceof THREE.Material) {
          gr.mesh.material.dispose();
        }
        if (gr.grenadeType === 'smoke') {
          soundEngine.playSmokeHiss();
          for (let k = 0; k < 6; k++) {
            this.spawnDustPuff(
              _v5.set(gr.target.x + (Math.random() - 0.5) * 1.8, gr.target.y + 0.5 + Math.random(), gr.target.z + (Math.random() - 0.5) * 1.8),
              _v6.set((Math.random() - 0.5) * 1.2, 0.65, (Math.random() - 0.5) * 1.2),
              1.1,
              3.4,
              0.85,
              1.6,
              0x94a3b8
            );
          }
        } else if (gr.grenadeType === 'flash') {
          soundEngine.playSpatialExplosion(0.55, this.predictedPos, this.yaw, gr.target);
          for (let k = 0; k < 5; k++) {
            this.spawnDustPuff(
              gr.target,
              _v6.set((Math.random() - 0.5) * 4, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 4),
              0.5,
              2.6,
              0.92,
              0.35,
              0xffffff
            );
          }
        } else if (gr.grenadeType === 'molotov') {
          soundEngine.playSpatialExplosion(0.65, this.predictedPos, this.yaw, gr.target);
          for (let k = 0; k < 6; k++) {
            this.spawnDustPuff(
              _v5.set(gr.target.x + (Math.random() - 0.5) * 1.6, gr.target.y + 0.25, gr.target.z + (Math.random() - 0.5) * 1.6),
              _v6.set((Math.random() - 0.5) * 1.6, 1.8, (Math.random() - 0.5) * 1.6),
              0.45,
              1.6,
              0.82,
              0.7,
              0xff6b1a
            );
          }
        } else {
          this.spawnExplosionEffect(gr.target, 1.0);
        }
        this.activeGrenades.splice(i, 1);
      } else {
        const totalMs = Math.max(100, gr.detonateAt - gr.startTime);
        const p = Math.max(0, Math.min(1, (nowWall - gr.startTime) / totalMs));
        gr.mesh.position.lerpVectors(gr.origin, gr.target, p);
        gr.mesh.position.y += Math.sin(p * Math.PI) * 1.9;
        gr.mesh.rotation.x += dt * 11;
        gr.mesh.rotation.z += dt * 8;
      }
    }

    // 7. Check Nearby Interactables
    this.checkInteractions();

    // 8. Send input to server
    this.inputState.seq += 1;
    this.inputState.yaw = this.yaw;
    this.inputState.pitch = this.pitch;
    this.inputState.y = this.predictedPos.y;
    this.inputState.isSliding = this.isSliding;
    this.inputState.throwGrenadeType = this.selectedThrowableType;
    this.callbacks.onSendInput(this.inputState);
  }

  private getFootstepSurface(layout: MapLayoutSpec, x: number, z: number, y: number): FootstepSurface {
    if (y > 0.25) {
      const bb = layout.bunkerBounds;
      if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ) return 'metal';
      return 'metal';
    }
    for (const seg of layout.roads) {
      const halfW = seg.w * 0.5;
      const halfD = seg.d * 0.5;
      if (Math.abs(x - seg.x) <= halfW && Math.abs(z - seg.z) <= halfD) {
        if (seg.surface === 'grate') return 'metal';
        if (seg.surface === 'dirt') return this.currentMapId === 'snow_base' ? 'snow' : 'grass';
        return 'concrete';
      }
    }
    if (this.currentMapId === 'snow_base') return 'snow';
    if (this.currentMapId === 'dense_forest' || this.currentMapId === 'army_trench') return 'grass';
    return 'concrete';
  }

  private checkInteractions() {
    if (!this.localState) return;

    let nearest: {
      prompt: string;
      targetId: string;
      type: 'pickup' | 'bunker_code' | 'door' | 'open_chest' | 'claim_chest_weapon';
    } | null = null;
    let minDistance = 4.0;

    for (const obj of this.interactables) {
      if (!obj.visible) continue;
      const pos = _v1;
      obj.getWorldPosition(pos);
      const dy = Math.abs((this.localState.y ?? 0) - pos.y);
      if (dy > 2.5) continue;
      const dist = Math.sqrt((this.localState.x - pos.x) ** 2 + (this.localState.z - pos.z) ** 2);

      if (dist < minDistance) {
        if ((obj as any).interactiveType === 'bunker_code') {
          minDistance = dist;
          nearest = {
            prompt: this.localState.hasKeycard
              ? 'Unlock B-3 Vault [Swipe Keycard or Enter Cipher]'
              : 'Access Vault Keypad Terminal [Security Cipher]',
            targetId: obj.name,
            type: 'bunker_code',
          };
        } else if ((obj as any).interactiveType === 'door') {
          const dState = (obj as any).doorState as DestructibleObjectState | undefined;
          minDistance = dist;
          nearest = {
            prompt: dState?.isOpen ? 'Close Tactical Door' : 'Open Tactical Door',
            targetId: obj.name,
            type: 'door',
          };
        } else if ((obj as any).interactiveType === 'open_chest') {
          const chest = (obj as any).chestData as BunkerChestState;
          if (!chest?.isOpen) {
            minDistance = dist;
            nearest = {
              prompt: `Open ${chest?.name || 'Supply Chest'} [${(chest?.rarity || 'common').toUpperCase()}]`,
              targetId: obj.name,
              type: 'open_chest',
            };
          } else if (chest.rewardWeaponId && !chest.rewardWeaponClaimed) {
            minDistance = dist;
            const wepName = WEAPON_CATALOG[chest.rewardWeaponId]?.name || chest.rewardWeaponId;
            nearest = {
              prompt: `Claim ${wepName} [${chest.rarity.toUpperCase()}]`,
              targetId: obj.name,
              type: 'claim_chest_weapon',
            };
          }
        } else if ((obj as any).lootData) {
          minDistance = dist;
          const loot = (obj as any).lootData as LootItemNetwork;
          nearest = {
            prompt:
              loot.type === 'death_crate'
                ? `Loot ${loot.name}`
                : `Pick Up ${loot.name}`,
            targetId: loot.id,
            type: 'pickup',
          };
        }
      }
    }

    this.nearbyInteraction = nearest;
  }

  private onResize = () => {
    if (!this.container || this.isDisposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)));
    }
  };

  public dispose() {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.skyDomeMesh = null;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('contextmenu', this.onWindowContextMenu);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.removeEventListener('contextmenu', this.onCanvasContextMenu);
    this.renderer.domElement.removeEventListener('click', this.onCanvasClick);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }

    for (const tr of this.activeTracers) {
      this.scene.remove(tr.line);
      tr.line.geometry.dispose();
      tr.mat.dispose();
    }
    this.activeTracers = [];
    for (const b of this.activeTracerBolts) {
      this.scene.remove(b.mesh);
      b.mat.dispose();
    }
    this.activeTracerBolts = [];
    for (const sp of this.activeSparks) {
      this.scene.remove(sp.mesh);
      if (sp.mesh.material instanceof THREE.Material) {
        sp.mesh.material.dispose();
      }
    }
    this.activeSparks = [];
    for (const pf of this.activeDustPuffs) {
      this.scene.remove(pf.sprite);
      pf.mat.dispose();
    }
    this.activeDustPuffs = [];
    for (const sh of this.activeShells) {
      this.scene.remove(sh.mesh);
    }
    this.activeShells = [];
    for (const gr of this.activeGrenades) {
      this.scene.remove(gr.mesh);
    }
    this.activeGrenades = [];
    if (this.collisionRebuildTimer !== null) {
      clearTimeout(this.collisionRebuildTimer);
      this.collisionRebuildTimer = null;
    }
    if (this.reloadTimerId !== null) {
      clearTimeout(this.reloadTimerId);
      this.reloadTimerId = null;
    }
    for (const tid of this.burstTimers) {
      clearTimeout(tid);
    }
    this.burstTimers = [];
    this.zoneVisuals.clear();
    this.disposeCharacterTree(this.scene);
    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;
    this.scene.environment = null;
    this.sparkGeo.dispose();
    this.shellGeo.dispose();
    this.shotgunHullGeo.dispose();
    this.tracerBoltGeo.dispose();
    this.grenadeGeo.dispose();
    this.brassShellMat.dispose();
    this.shotgunHullMat.dispose();
    this.grenadeMat.dispose();
    this.composer?.dispose();
    this.composerTarget?.dispose();
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
    safeDisposeRenderer(this.renderer);
  }
}
