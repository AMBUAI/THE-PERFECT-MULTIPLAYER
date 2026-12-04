import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CamoPattern } from '../../shared/types.ts';
import { CharacterRenderer, OperatorCharacter } from '../game/CharacterRenderer.ts';
import { WeaponRenderer } from '../game/WeaponRenderer.ts';
import { ProceduralTextures } from '../game/ProceduralTextures.ts';
import { loadSoldierModelTemplate, setSoldierTextureAnisotropy } from '../game/SoldierModelLoader.ts';
import {
  isM4a1ModelReady,
  loadM4a1ModelTemplate,
  setWeaponTextureAnisotropy,
} from '../game/WeaponModelLoader.ts';
import { WEAPON_CATALOG } from '../../shared/weapons.ts';
import {
  getWebGLCapabilities,
  isRendererContextHealthy,
  safeDisposeRenderer,
} from '../game/webglCapabilities.ts';

interface OperatorPreviewProps {
  camo: CamoPattern;
  className?: string;
}

type OperatorChar = OperatorCharacter;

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

export const OperatorPreview: React.FC<OperatorPreviewProps> = ({ camo, className }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [isLoadingModel, setIsLoadingModel] = useState(false);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const charRef = useRef<OperatorChar | null>(null);
  const isSoftwareGlRef = useRef<boolean>(false);
  const contextLostRef = useRef<boolean>(false);
  const yawRef = useRef<number>(0.35);
  const targetYawRef = useRef<number>(0.35);
  const draggingRef = useRef<boolean>(false);
  const lastPointerXRef = useRef<number>(0);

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
    renderer.toneMappingExposure = 0.96;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;
    contextLostRef.current = false;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    ProceduralTextures.applyAnisotropy(maxAniso);
    setSoldierTextureAnisotropy(maxAniso);
    setWeaponTextureAnisotropy(maxAniso);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0c0e12, 0.065);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 30);
    camera.position.set(0, 1.38, 3.35);
    camera.lookAt(0, 1.02, 0);
    cameraRef.current = camera;

    // Studio IBL environment reflection
    let envRT: THREE.WebGLRenderTarget | null = null;
    if (isRendererContextHealthy(renderer)) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.65;
      roomEnv.dispose();
      pmrem.dispose();
    }

    // Balanced three-point tactical studio lighting rig (keeps dark & arctic outfits sharp without clipping)
    const hemi = new THREE.HemisphereLight(0xdce8f8, 0x16191d, 0.55);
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

    const fillLight = new THREE.DirectionalLight(0x9bc4f0, 0.45);
    fillLight.position.set(-2.4, 1.5, 2.2);
    scene.add(fillLight);

    // Stage group (floor grid + multi-part turntable pedestal + soft contact shadow)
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

    // ResizeObserver for crisp responsive fitting inside landscape mobile/desktop containers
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

    // Pointer drag inspection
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
      const sync = !contextLostRef.current && gl && !gl.isContextLost() && gl.fenceSync
        ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
        : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed || contextLostRef.current || gl.isContextLost()) {
          try { gl.deleteSync(sync); } catch {}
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

      if (!draggingRef.current) {
        targetYawRef.current += dt * 0.42;
      }
      yawRef.current = THREE.MathUtils.damp(yawRef.current, targetYawRef.current, 10, dt);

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

  // Swap operator camo smoothly and upgrade to custom GLB asset once downloaded
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    if (!scene) return;

    let cancelled = false;

    const mountWeaponInHand = (char: OperatorChar) => {
      while (char.weaponMount.children.length > 0) {
        const old = char.weaponMount.children[0];
        char.weaponMount.remove(old);
        disposeObjectTree(old);
      }
      const wep = WeaponRenderer.createWeaponMesh(WEAPON_CATALOG['m4a1'], false);
      wep.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = !isSoftwareGlRef.current;
        }
      });
      char.weaponMount.add(wep);
    };

    const mountOperatorCharacter = (activeCamo: CamoPattern) => {
      if (cancelled || !sceneRef.current || !isRendererContextHealthy(rendererRef.current)) return null;

      if (charRef.current) {
        sceneRef.current.remove(charRef.current.root);
        disposeObjectTree(charRef.current.root);
        charRef.current = null;
      }

      const char = CharacterRenderer.createCharacter(activeCamo);
      char.root.position.y = 0.145;
      char.root.rotation.y = yawRef.current;
      char.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mat = (obj as THREE.Mesh).material;
          const matName = Array.isArray(mat) ? mat[0]?.name : mat?.name;
          const isGlass =
            (matName || '').toLowerCase().includes('sungluss') ||
            (matName || '').toLowerCase().includes('glass') ||
            (Array.isArray(mat) ? mat[0]?.transparent : mat?.transparent);
          obj.castShadow = !isSoftwareGlRef.current && !isGlass;
          obj.receiveShadow = !isGlass;
        }
      });

      mountWeaponInHand(char);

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

    if (!isM4a1ModelReady()) {
      loadM4a1ModelTemplate().then((tpl) => {
        if (
          cancelled ||
          !tpl ||
          !sceneRef.current ||
          !charRef.current ||
          !isRendererContextHealthy(rendererRef.current)
        ) {
          return;
        }
        mountWeaponInHand(charRef.current);
      });
    }

    return () => {
      cancelled = true;
    };
  }, [camo]);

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
      <div className="pointer-events-none absolute top-2 left-3 text-[10px] font-mono text-amber-400 uppercase tracking-widest bg-black/60 px-2 py-0.5 rounded border border-neutral-800">
        LIVE 3D OPERATOR INSPECT
      </div>
      {isLoadingModel && (
        <div className="pointer-events-none absolute bottom-2 right-3 text-[10px] font-mono text-neutral-300 uppercase tracking-wider bg-black/70 px-2 py-0.5 rounded border border-white/10">
          LOADING 3D SOLDIER...
        </div>
      )}
    </div>
  );
};

