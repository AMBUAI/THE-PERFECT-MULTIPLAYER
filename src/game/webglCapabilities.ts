import * as THREE from 'three';

export interface WebGLCapabilitiesSummary {
  isSoftwareGl: boolean;
  maxTextureSize: number;
  webglSupported: boolean;
}

let cachedCaps: WebGLCapabilitiesSummary | null = null;

/**
 * Probes WebGL capabilities at most ONCE per page lifetime and releases the probe context immediately.
 * Prevents multiple modules from churning WebGL contexts and triggering Chrome's active-context eviction.
 */
export function getWebGLCapabilities(): WebGLCapabilitiesSummary {
  if (cachedCaps) return cachedCaps;

  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) as WebGLRenderingContext | null);

    if (!gl) {
      cachedCaps = {
        isSoftwareGl: true,
        maxTextureSize: 1024,
        webglSupported: false,
      };
      return cachedCaps;
    }

    const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererParam = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(rendererParam) || '');
    const isSoftwareGl =
      /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Microsoft Basic/i.test(gpu);

    gl.getExtension('WEBGL_lose_context')?.loseContext();

    cachedCaps = {
      isSoftwareGl,
      maxTextureSize,
      webglSupported: true,
    };
  } catch {
    cachedCaps = {
      isSoftwareGl: true,
      maxTextureSize: 1024,
      webglSupported: false,
    };
  }

  return cachedCaps;
}

export function isRendererContextHealthy(renderer: THREE.WebGLRenderer | null | undefined): boolean {
  if (!renderer) return false;
  try {
    const gl = renderer.getContext();
    return Boolean(gl && !gl.isContextLost());
  } catch {
    return false;
  }
}

export function safeDisposeRenderer(renderer: THREE.WebGLRenderer | null | undefined): void {
  if (!renderer) return;
  try {
    renderer.dispose();
  } catch {
    // Ignore disposal errors when WebGL context is already lost
  }
}
