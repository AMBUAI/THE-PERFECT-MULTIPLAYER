import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

import { getWebGLCapabilities } from './webglCapabilities.ts';

let sharedDracoLoader: DRACOLoader | null = null;

function getSharedDracoLoader(): DRACOLoader {
  if (!sharedDracoLoader) {
    sharedDracoLoader = new DRACOLoader();
    sharedDracoLoader.setDecoderPath('/draco/');
  }
  return sharedDracoLoader;
}

// Limit simultaneous GLB decodes to prevent memory spikes on mobile / low-RAM laptops
const MAX_CONCURRENT_GLB = 3;
let activeGlbCount = 0;
const glbQueue: Array<() => void> = [];

let cachedMaxTexDim: number | null = null;

function getTargetMaxTextureDim(): number {
  if (cachedMaxTexDim !== null) return cachedMaxTexDim;
  try {
    const caps = getWebGLCapabilities();
    const isSoftwareGl = caps.isSoftwareGl;
    const maxGpuTex = caps.maxTextureSize;

    const isMobile =
      /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      window.matchMedia?.('(pointer: coarse)').matches;
    const deviceMem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
    const isLowMemory = typeof deviceMem === 'number' && deviceMem <= 4;
    const isHighEndMobile =
      isMobile &&
      !isLowMemory &&
      maxGpuTex >= 4096 &&
      ((window.devicePixelRatio || 1) >= 2.5 || (typeof deviceMem === 'number' && deviceMem >= 6));

    if (isSoftwareGl) {
      cachedMaxTexDim = 512;
    } else if (isHighEndMobile) {
      cachedMaxTexDim = Math.min(1536, maxGpuTex);
    } else if (isMobile || isLowMemory || maxGpuTex <= 2048) {
      cachedMaxTexDim = Math.min(1024, maxGpuTex);
    } else {
      cachedMaxTexDim = Math.min(2048, maxGpuTex);
    }
  } catch {
    cachedMaxTexDim = 1024;
  }
  return cachedMaxTexDim;
}

export function enqueueGlbLoad<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      activeGlbCount++;
      task()
        .then(resolve, reject)
        .finally(() => {
          activeGlbCount--;
          const next = glbQueue.shift();
          if (next) next();
        });
    };

    if (activeGlbCount < MAX_CONCURRENT_GLB) {
      run();
    } else {
      glbQueue.push(run);
    }
  });
}

function createPlaceholderTexture(rgba: [number, number, number, number] = [255, 255, 255, 255]): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array(rgba), 1, 1, THREE.RGBAFormat);
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

function rasterizeToCanvas(
  source: HTMLImageElement | ImageBitmap,
  srcW: number,
  srcH: number,
  maxDim: number
): HTMLCanvasElement | null {
  const scale = srcW > maxDim || srcH > maxDim ? maxDim / Math.max(srcW, srcH) : 1;
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, targetW, targetH);
  return canvas;
}

function decodeBlobViaImageElement(blob: Blob): Promise<HTMLImageElement | HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const canvas = rasterizeToCanvas(img, w, h, getTargetMaxTextureDim());
      resolve(canvas || img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
}

/**
 * Converts a MeshPhysicalMaterial into a compatible MeshStandardMaterial while
 * preserving visual attributes and shared texture references.
 */
export function convertPhysicalToStandardMaterial(srcMat: THREE.Material): THREE.Material {
  const phys = srcMat as THREE.MeshPhysicalMaterial;
  if (!phys || !(phys as unknown as { isMeshPhysicalMaterial?: boolean }).isMeshPhysicalMaterial) {
    return srcMat;
  }

  const std = new THREE.MeshStandardMaterial({
    name: phys.name,
    color: phys.color ? phys.color.clone() : new THREE.Color(0xffffff),
    map: phys.map ?? null,
    normalMap: phys.normalMap ?? null,
    normalScale: phys.normalScale ? phys.normalScale.clone() : new THREE.Vector2(1, 1),
    roughnessMap: phys.roughnessMap ?? null,
    metalnessMap: phys.metalnessMap ?? null,
    emissive: phys.emissive ? phys.emissive.clone() : new THREE.Color(0x000000),
    emissiveMap: phys.emissiveMap ?? null,
    emissiveIntensity: phys.emissiveIntensity ?? 1,
    aoMap: phys.aoMap ?? null,
    aoMapIntensity: phys.aoMapIntensity ?? 1,
    alphaMap: phys.alphaMap ?? null,
    alphaTest: phys.alphaTest ?? 0,
    roughness: phys.roughness ?? 0.5,
    metalness: phys.metalness ?? 0.0,
    envMapIntensity: phys.envMapIntensity ?? 1.0,
    transparent: Boolean(phys.transparent),
    opacity: phys.opacity ?? 1,
    depthWrite: phys.depthWrite ?? true,
    depthTest: phys.depthTest ?? true,
    side: phys.side ?? THREE.FrontSide,
    vertexColors: Boolean(phys.vertexColors),
    flatShading: Boolean(phys.flatShading),
    toneMapped: phys.toneMapped ?? true,
  });

  if (phys.userData) {
    std.userData = { ...phys.userData };
  }
  std.needsUpdate = true;

  // Dispose only the unused MeshPhysicalMaterial program wrapper; keep shared textures alive
  try {
    phys.dispose();
  } catch {
    // Ignore disposal issues
  }
  return std;
}

/**
 * Sanitizes GLB materials, vertex attributes, skinWeights, and shadow flags on transparent surfaces
 * so WebGL2/ANGLE drivers validate and link every shader cleanly without Shader Error 0 / 1282.
 */
export function sanitizeSceneMaterialsAndGeometry(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    if (mesh.geometry) {
      const geom = mesh.geometry;
      const posAttr = geom.getAttribute('position');
      if (posAttr && !geom.getAttribute('normal')) {
        geom.computeVertexNormals();
      }
      if (geom.getAttribute('tangent') && (!geom.getAttribute('normal') || !geom.getAttribute('uv'))) {
        geom.deleteAttribute('tangent');
      }

      const skinned = obj as THREE.SkinnedMesh;
      if (skinned.isSkinnedMesh) {
        const skinWeight = geom.getAttribute('skinWeight');
        const skinIndex = geom.getAttribute('skinIndex');
        if (skinWeight) {
          for (let i = 0; i < skinWeight.count; i++) {
            const w0 = Math.max(0, Number.isFinite(skinWeight.getX(i)) ? skinWeight.getX(i) : 0);
            const w1 = Math.max(0, Number.isFinite(skinWeight.getY(i)) ? skinWeight.getY(i) : 0);
            const w2 = Math.max(0, Number.isFinite(skinWeight.getZ(i)) ? skinWeight.getZ(i) : 0);
            const w3 = Math.max(0, Number.isFinite(skinWeight.getW(i)) ? skinWeight.getW(i) : 0);
            const sum = w0 + w1 + w2 + w3;
            if (sum <= 1e-6) {
              skinWeight.setXYZW(i, 1, 0, 0, 0);
              if (skinIndex) {
                skinIndex.setX(i, Math.max(0, skinIndex.getX(i) || 0));
              }
            } else if (Math.abs(sum - 1) > 1e-3) {
              skinWeight.setXYZW(i, w0 / sum, w1 / sum, w2 / sum, w3 / sum);
            }
          }
          skinWeight.needsUpdate = true;
        }
        if (skinIndex) {
          let touched = false;
          for (let i = 0; i < skinIndex.count; i++) {
            const x = Number.isFinite(skinIndex.getX(i)) ? Math.max(0, Math.floor(skinIndex.getX(i))) : 0;
            const y = Number.isFinite(skinIndex.getY(i)) ? Math.max(0, Math.floor(skinIndex.getY(i))) : 0;
            const z = Number.isFinite(skinIndex.getZ(i)) ? Math.max(0, Math.floor(skinIndex.getZ(i))) : 0;
            const w = Number.isFinite(skinIndex.getW(i)) ? Math.max(0, Math.floor(skinIndex.getW(i))) : 0;
            if (
              x !== skinIndex.getX(i) ||
              y !== skinIndex.getY(i) ||
              z !== skinIndex.getZ(i) ||
              w !== skinIndex.getW(i)
            ) {
              skinIndex.setXYZW(i, x, y, z, w);
              touched = true;
            }
          }
          if (touched) skinIndex.needsUpdate = true;
        }
      }
    }

    if (!mesh.material) return;

    const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    let hasTransparentSurface = false;
    const sanitized = origMats.map((m) => {
      if (!m) return m;
      const converted = convertPhysicalToStandardMaterial(m);
      const name = (converted.name || '').toLowerCase();
      if (converted.transparent || name.includes('glass') || name.includes('lens') || name.includes('sungluss')) {
        hasTransparentSurface = true;
      }
      return converted;
    });

    mesh.material = Array.isArray(mesh.material) ? sanitized : sanitized[0];
    if (hasTransparentSurface) {
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    }
  });
}

/**
 * Creates a GLTFLoader configured with a shared DRACOLoader, canvas-rasterized texture
 * decoding (preventing cross-context ImageBitmap invalidation), and mobile/low-RAM texture capping.
 */
export function createResilientGltfLoader(options?: { skipTextures?: boolean }): GLTFLoader {
  const loader = new GLTFLoader();
  try {
    loader.setDRACOLoader(getSharedDracoLoader());
  } catch {
    // Optional Draco decoder
  }

  const skipTextures = !!options?.skipTextures;

  loader.register((parser: any) => {
    const originalLoadImageSource = parser.loadImageSource.bind(parser);

    parser.loadImageSource = function patchedLoadImageSource(sourceIndex: number, texLoader: any) {
      if (this.sourceCache[sourceIndex] !== undefined) {
        return this.sourceCache[sourceIndex].then((tex: THREE.Texture) => {
          const cloned = tex.clone();
          cloned.flipY = tex.flipY;
          cloned.needsUpdate = true;
          return cloned;
        });
      }

      if (skipTextures) {
        const promise = Promise.resolve(createPlaceholderTexture([200, 200, 200, 255]));
        this.sourceCache[sourceIndex] = promise;
        return promise;
      }

      const sourceDef = this.json?.images?.[sourceIndex];
      if (!sourceDef || sourceDef.bufferView === undefined || texLoader?.isKTX2Loader) {
        return originalLoadImageSource(sourceIndex, texLoader);
      }

      const promise = this.getDependency('bufferView', sourceDef.bufferView)
        .then(async (bufferView: ArrayBuffer) => {
          const mimeType = sourceDef.mimeType || 'image/png';
          const blob = new Blob([bufferView], { type: mimeType });
          const maxDim = getTargetMaxTextureDim();

          let texture: THREE.Texture;
          if (typeof createImageBitmap === 'function') {
            try {
              const rawBitmap = await createImageBitmap(blob, {
                premultiplyAlpha: 'none',
                colorSpaceConversion: 'none',
              });
              const canvas = rasterizeToCanvas(rawBitmap, rawBitmap.width, rawBitmap.height, maxDim);
              if (canvas) {
                rawBitmap.close();
                texture = new THREE.Texture(canvas);
              } else {
                texture = new THREE.Texture(rawBitmap);
              }
              texture.flipY = false;
              texture.needsUpdate = true;
            } catch {
              const source = await decodeBlobViaImageElement(blob);
              texture = new THREE.Texture(source);
              texture.flipY = false;
              texture.needsUpdate = true;
            }
          } else {
            const source = await decodeBlobViaImageElement(blob);
            texture = new THREE.Texture(source);
            texture.flipY = false;
            texture.needsUpdate = true;
          }

          if (sourceDef.extras !== undefined && typeof sourceDef.extras === 'object') {
            texture.userData = { ...sourceDef.extras };
          }
          texture.userData.mimeType = mimeType;
          return texture;
        })
        .catch((err: unknown) => {
          console.warn('[GLTFLoader] Fallback texture applied for embedded image index', sourceIndex, err);
          return createPlaceholderTexture([210, 210, 210, 255]);
        });

      this.sourceCache[sourceIndex] = promise;
      return promise;
    };

    return {
      name: 'RESILIENT_EMBEDDED_TEXTURE_DECODER',
    };
  });

  return loader;
}
