import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CamoPattern, CosmeticCategory, CosmeticLoadout } from '../../shared/types.ts';
import { COSMETIC_CATEGORIES } from '../../shared/cosmetics.ts';
import { CharacterRenderer, OperatorCharacter } from '../game/CharacterRenderer.ts';
import { ProceduralTextures } from '../game/ProceduralTextures.ts';
import { loadSoldierModelTemplate, setSoldierTextureAnisotropy } from '../game/SoldierModelLoader.ts';
import {
  loadDuffelBackpackTemplate,
  loadFuturisticWingsBackpackTemplate,
  loadMilitaryBackpackTemplate,
  loadPicnicBasketTemplate,
  loadSmallBackpackTemplate,
  setCosmeticModelAnisotropy,
  subscribeCosmeticModelReady,
} from '../game/CosmeticModelLoader.ts';
import {
  getWebGLCapabilities,
  isRendererContextHealthy,
  safeDisposeRenderer,
} from '../game/webglCapabilities.ts';

interface OperatorPreviewProps {
  camo: CamoPattern;
  cosmeticLoadout?: CosmeticLoadout | null;
  focusCategory?: CosmeticCategory | 'full';
  className?: string;
}

type OperatorChar = OperatorCharacter;

const PEDESTAL_TOP_Y = 0.145;

function detectSoftwareGl(): boolean {
  const caps = getWebGLCapabilities();
  return !caps.webglSupported || caps.isSoftwareGl;
}

function disposeObjectTree(root: THREE.Object3D) {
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

function applyCharacterShadowFlags(root: THREE.Object3D, isSoftwareGl: boolean) {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mat = (obj as THREE.Mesh).material;
      const matName = Array.isArray(mat) ? mat[0]?.name : mat?.name;
      const isGlass =
        (matName || '').toLowerCase().includes('sungluss') ||
        (matName || '').toLowerCase().includes('glass') ||
        (Array.isArray(mat) ? mat[0]?.transparent : mat?.transparent);
      obj.castShadow = !isSoftwareGl && !isGlass;
      obj.receiveShadow = !isGlass;
    }
  });
}

export const OperatorPreview: React.FC<OperatorPreviewProps> = ({
  camo,
  cosmeticLoadout,
  focusCategory = 'full',
  className,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [isLoadingModel, setIsLoadingModel] = useState(false);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const charRef = useRef<OperatorChar | null>(null);
  const isSoftwareGlRef = useRef<boolean>(false);
  const contextLostRef = useRef<boolean>(false);
  const yawRef = useRef<number>(0.32);
  const targetYawRef = useRef<number>(0.32);
  const draggingRef = useRef<boolean>(false);
  const lastPointerXRef = useRef<number>(0);

  const latestCamoRef = useRef<CamoPattern>(camo);
  latestCamoRef.current = camo;

  const latestCosmeticsRef = useRef<CosmeticLoadout | null | undefined>(cosmeticLoadout);
  latestCosmeticsRef.current = cosmeticLoadout;

  const focusCategoryRef = useRef<CosmeticCategory | 'full'>(focusCategory);
  focusCategoryRef.current = focusCategory;

  const targetFocusRef = useRef({ targetY: 1.02, camY: 1.38, dist: 3.35 });
  const currentFocusRef = useRef({ targetY: 1.02, camY: 1.38, dist: 3.35 });

  // Update camera framing preset when focus category changes
  useEffect(() => {
    if (!focusCategory || focusCategory === 'full') {
      targetFocusRef.current = { targetY: 1.02, camY: 1.38, dist: 3.35 };
      return;
    }
    const meta = COSMETIC_CATEGORIES.find((c) => c.id === focusCategory);
    if (!meta) return;
    const targetY = meta.cameraY + PEDESTAL_TOP_Y * 0.85;
    const dist = Math.max(1.38, meta.cameraDist * 1.48);
    const camY = targetY + (focusCategory === 'boots' ? 0.24 : 0.12);
    targetFocusRef.current = { targetY, camY, dist };

    // Smoothly turn operator toward the natural inspection angle for this slot (e.g. rear for Backpacks)
    const twoPi = Math.PI * 2;
    const curNorm = ((targetYawRef.current % twoPi) + twoPi) % twoPi;
    let delta = meta.defaultAngle - curNorm;
    if (delta > Math.PI) delta -= twoPi;
    if (delta < -Math.PI) delta += twoPi;
    targetYawRef.current += delta;
  }, [focusCategory]);

  // Initialize studio renderer, three-point lighting, floor grid & pedestal once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 320;
    const height = container.clientHeight || 260;
    const caps = getWebGLCapabilities();
    if (!caps.webglSupported) return;

    const isSoftwareGl = detectSoftwareGl();
    isSoftwareGlRef.current = isSoftwareGl;
    const isMobile =
      window.matchMedia('(pointer: coarse)').matches ||
      /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const maxDpr = isSoftwareGl ? 1 : isMobile ? 1.5 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;
    contextLostRef.current = false;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    ProceduralTextures.applyAnisotropy(maxAniso);
    setSoldierTextureAnisotropy(maxAniso);
    setCosmeticModelAnisotropy(maxAniso);
    void loadMilitaryBackpackTemplate();
    void loadSmallBackpackTemplate();
    void loadDuffelBackpackTemplate();
    void loadFuturisticWingsBackpackTemplate();
    void loadPicnicBasketTemplate();
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0c0e12, 0.06);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 30);
    camera.position.set(0, currentFocusRef.current.camY, currentFocusRef.current.dist);
    camera.lookAt(0, currentFocusRef.current.targetY, 0);
    cameraRef.current = camera;

    let envRT: THREE.WebGLRenderTarget | null = null;
    if (isRendererContextHealthy(renderer)) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.68;
      roomEnv.dispose();
      pmrem.dispose();
    }

    const hemi = new THREE.HemisphereLight(0xdce8f8, 0x16191d, 0.58);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe6c7, 1.45);
    keyLight.position.set(2.6, 3.8, 3.0);
    keyLight.castShadow = !isSoftwareGl;
    const shadowSize = 1024;
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    keyLight.shadow.camera.left = -2.2;
    keyLight.shadow.camera.right = 2.2;
    keyLight.shadow.camera.top = 2.6;
    keyLight.shadow.camera.bottom = -2.0;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 12;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 2.5;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x55aaff, 0.95);
    rimLight.position.set(-2.6, 2.4, -2.8);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0x9bc4f0, 0.5);
    fillLight.position.set(-2.4, 1.5, 2.2);
    scene.add(fillLight);

    const stageGroup = new THREE.Group();

    const gridTex = ProceduralTextures.getTacticalGridTexture();
    const floorGrid = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshStandardMaterial({
        map: gridTex,
        roughness: 0.78,
        metalness: 0.25,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      })
    );
    floorGrid.rotation.x = -Math.PI / 2;
    floorGrid.position.y = 0;
    floorGrid.receiveShadow = true;
    stageGroup.add(floorGrid);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.28, 0.14, 48),
      new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.55, metalness: 0.5 })
    );
    pedestal.position.y = 0.07;
    pedestal.receiveShadow = true;
    stageGroup.add(pedestal);

    const rimTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(1.21, 1.24, 0.032, 48),
      new THREE.MeshStandardMaterial({ color: 0x5d6672, roughness: 0.28, metalness: 0.85 })
    );
    rimTrim.position.y = 0.132;
    rimTrim.receiveShadow = true;
    stageGroup.add(rimTrim);

    const accentRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 0.99, 48),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.65,
        roughness: 0.4,
        metalness: 0.3,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    accentRing.rotation.x = -Math.PI / 2;
    accentRing.position.y = 0.143;
    stageGroup.add(accentRing);

    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshBasicMaterial({
        map: ProceduralTextures.getContactShadowTexture(),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.146;
    stageGroup.add(contactShadow);

    scene.add(stageGroup);

    const handleResize = () => {
      if (!container || disposed || contextLostRef.current || !isRendererContextHealthy(renderer)) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const onPointerDown = (e: PointerEvent) => {
      draggingRef.current = true;
      lastPointerXRef.current = e.clientX;
      container.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const dx = e.clientX - lastPointerXRef.current;
      lastPointerXRef.current = e.clientX;
      targetYawRef.current += dx * 0.012;
    };
    const onPointerUp = (e: PointerEvent) => {
      draggingRef.current = false;
      container.releasePointerCapture?.(e.pointerId);
    };
    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointercancel', onPointerUp);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLostRef.current = true;
    };
    const onContextRestored = () => {
      contextLostRef.current = false;
      if (isRendererContextHealthy(renderer)) {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        envRT?.dispose();
        envRT = pmrem.fromScene(roomEnv, 0.04);
        scene.environment = envRT.texture;
        roomEnv.dispose();
        pmrem.dispose();
      }
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync =
        !contextLostRef.current && gl && !gl.isContextLost() && gl.fenceSync
          ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
          : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed || contextLostRef.current || gl.isContextLost()) {
          try {
            gl.deleteSync(sync);
          } catch {}
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const animate = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      if (!draggingRef.current && focusCategoryRef.current === 'full') {
        targetYawRef.current += dt * 0.36;
      }
      yawRef.current = THREE.MathUtils.damp(yawRef.current, targetYawRef.current, 10, dt);

      const cur = currentFocusRef.current;
      const tgt = targetFocusRef.current;
      cur.targetY = THREE.MathUtils.damp(cur.targetY, tgt.targetY, 7, dt);
      cur.camY = THREE.MathUtils.damp(cur.camY, tgt.camY, 7, dt);
      cur.dist = THREE.MathUtils.damp(cur.dist, tgt.dist, 7, dt);
      camera.position.set(0, cur.camY, cur.dist);
      camera.lookAt(0, cur.targetY, 0);

      const char = charRef.current;
      if (char) {
        char.root.rotation.y = yawRef.current;
        CharacterRenderer.animateLocomotion(char, 0, elapsed, false, { dt });
      }

      const cw = container.clientWidth;
      const ch = container.clientHeight;
      if (!contextLostRef.current && cw > 0 && ch > 0 && isRendererContextHealthy(renderer)) {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(animate);
      } else {
        frameId = requestAnimationFrame(animate);
      }
    };

    if (isSoftwareGl) {
      afterDraw(animate);
    } else {
      frameId = requestAnimationFrame(animate);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      if (charRef.current) {
        scene.remove(charRef.current.root);
        disposeObjectTree(charRef.current.root);
        charRef.current = null;
      }
      scene.remove(stageGroup);
      disposeObjectTree(stageGroup);

      envRT?.dispose();
      envRT = null;
      scene.environment = null;
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement);
      }
      safeDisposeRenderer(renderer);
      sceneRef.current = null;
      rendererRef.current = null;
      cameraRef.current = null;
    };
  }, []);

  // Build unarmed operator character when base camo changes or GLB finishes loading
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    let cancelled = false;

    const mountOperatorCharacter = (activeCamo: CamoPattern) => {
      if (cancelled || !sceneRef.current || !isRendererContextHealthy(rendererRef.current)) return null;

      if (charRef.current) {
        sceneRef.current.remove(charRef.current.root);
        disposeObjectTree(charRef.current.root);
        charRef.current = null;
      }

      const char = CharacterRenderer.createCharacter(activeCamo, latestCosmeticsRef.current);
      char.root.position.y = PEDESTAL_TOP_Y;
      char.root.rotation.y = yawRef.current;
      applyCharacterShadowFlags(char.root, isSoftwareGlRef.current);

      sceneRef.current.add(char.root);
      charRef.current = char;
      return char;
    };

    const initialChar = mountOperatorCharacter(camo);
    if (initialChar && !initialChar.isGltf) {
      setIsLoadingModel(true);
      loadSoldierModelTemplate().then((tpl) => {
        if (cancelled) return;
        setIsLoadingModel(false);
        if (tpl && sceneRef.current && isRendererContextHealthy(rendererRef.current)) {
          mountOperatorCharacter(camo);
        }
      });
    } else {
      setIsLoadingModel(false);
    }

    return () => {
      cancelled = true;
    };
  }, [camo]);

  // Apply modular cosmetic changes in-place without recreating the 3D soldier or Three.js scene
  useEffect(() => {
    const char = charRef.current;
    if (!char) return;
    CharacterRenderer.applyCosmetics(char, camo, cosmeticLoadout);
    applyCharacterShadowFlags(char.root, isSoftwareGlRef.current);
  }, [camo, cosmeticLoadout]);

  // Refresh equipped cosmetics once external cosmetic GLBs (e.g. military backpack) finish downloading
  useEffect(() => {
    return subscribeCosmeticModelReady(() => {
      const char = charRef.current;
      if (!char) return;
      CharacterRenderer.applyCosmetics(char, latestCamoRef.current, latestCosmeticsRef.current);
      applyCharacterShadowFlags(char.root, isSoftwareGlRef.current);
    });
  }, []);

  return (
    <div
      className={`relative w-full rounded-2xl bg-gradient-to-b from-neutral-950 via-neutral-900 to-neutral-950 border border-neutral-800 overflow-hidden shadow-inner flex items-center justify-center ${
        className || 'h-56 sm:h-64'
      }`}
    >
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing touch-none select-none"
      />
      {isLoadingModel && (
        <div className="pointer-events-none absolute bottom-2.5 right-3 text-[10px] font-mono text-neutral-300 uppercase tracking-wider bg-black/80 px-2 py-0.5 rounded border border-white/10">
          LOADING 3D SOLDIER...
        </div>
      )}
    </div>
  );
};


