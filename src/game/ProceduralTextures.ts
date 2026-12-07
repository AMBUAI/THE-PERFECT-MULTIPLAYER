import * as THREE from 'three';
import { CamoPattern } from '../../shared/types.ts';
import type { CosmeticMaterialFinish, CosmeticPatternStyle } from '../../shared/cosmetics.ts';

/**
 * Procedural PBR Texture Generator
 * Zero external asset URLs (never 404 or CORS) - 100% Canvas-generated PBR maps:
 * - Diffuse / Albedo maps (sRGB)
 * - Tangent-space Normal maps derived via Sobel gradient filtering (Linear)
 * - Roughness maps (Linear)
 * - Atmospheric Sky Dome gradients & metallic/wood/asphalt/concrete/cloth surfaces
 */

export class ProceduralTextures {
  private static cache = new Map<string, THREE.CanvasTexture>();
  private static maxAnisotropy = 4;

  public static applyAnisotropy(anisotropy: number) {
    const clamped = Math.max(1, Math.min(8, anisotropy || 1));
    this.maxAnisotropy = clamped;
    for (const tex of this.cache.values()) {
      tex.anisotropy = clamped;
    }
  }

  // Helper to create and configure a cached canvas texture
  private static makeTexture(
    name: string,
    draw: (ctx: CanvasRenderingContext2D, size: number) => void,
    size = 512,
    isColor = true
  ): THREE.CanvasTexture {
    if (this.cache.has(name)) return this.cache.get(name)!;

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    draw(ctx, size);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    if (isColor) {
      texture.colorSpace = THREE.SRGBColorSpace;
    } else {
      texture.colorSpace = THREE.NoColorSpace;
    }
    texture.anisotropy = this.maxAnisotropy;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    this.cache.set(name, texture);
    return texture;
  }

  // Convert a grayscale height canvas drawing into a tangent-space RGB normal map
  private static makeNormalMap(
    name: string,
    drawHeight: (ctx: CanvasRenderingContext2D, size: number) => void,
    size = 256,
    strength = 2.4
  ): THREE.CanvasTexture {
    if (this.cache.has(name)) return this.cache.get(name)!;

    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = size;
    heightCanvas.height = size;
    const hCtx = heightCanvas.getContext('2d')!;
    drawHeight(hCtx, size);
    const src = hCtx.getImageData(0, 0, size, size).data;

    return this.makeTexture(
      name,
      (ctx, s) => {
        const out = ctx.createImageData(s, s);
        const dst = out.data;
        const sample = (x: number, y: number) => {
          const wx = ((x % s) + s) % s;
          const wy = ((y % s) + s) % s;
          return src[(wy * s + wx) * 4] / 255;
        };

        for (let y = 0; y < s; y++) {
          for (let x = 0; x < s; x++) {
            const tl = sample(x - 1, y - 1);
            const t = sample(x, y - 1);
            const tr = sample(x + 1, y - 1);
            const l = sample(x - 1, y);
            const r = sample(x + 1, y);
            const bl = sample(x - 1, y + 1);
            const b = sample(x, y + 1);
            const br = sample(x + 1, y + 1);

            const dx = tr + 2 * r + br - (tl + 2 * l + bl);
            const dy = bl + 2 * b + br - (tl + 2 * t + tr);

            let nx = -dx * strength;
            let ny = -dy * strength;
            let nz = 1.0;
            const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
            nx /= len;
            ny /= len;
            nz /= len;

            const idx = (y * s + x) * 4;
            dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
            dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
            dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
            dst[idx + 3] = 255;
          }
        }
        ctx.putImageData(out, 0, 0);
      },
      size,
      false
    );
  }

  // Deterministic pseudo-random helper for clean repeatable procedural patterns
  private static hash(n: number): number {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  // 1. Military Camouflage Patterns (Woodland, Desert, Arctic, Urban Digital, Black Ops) & Ripstop Fabric Normal Map
  public static getCamoTexture(camo: CamoPattern): THREE.CanvasTexture {
    return this.makeTexture(`camo_${camo}_v3`, (ctx, size) => {
      if (camo === 'woodland') {
        // M81 / MultiCam Woodland: mossy olive base + organic irregular patches + twig breakup
        ctx.fillStyle = '#475736';
        ctx.fillRect(0, 0, size, size);

        const layers: Array<{ color: string; count: number; minR: number; maxR: number }> = [
          { color: '#2b3a24', count: 38, minR: 26, maxR: 62 },
          { color: '#5c4128', count: 32, minR: 22, maxR: 54 },
          { color: '#8a7a53', count: 24, minR: 16, maxR: 40 },
          { color: '#1a2018', count: 28, minR: 12, maxR: 34 },
        ];
        layers.forEach((layer, lIdx) => {
          ctx.fillStyle = layer.color;
          for (let i = 0; i < layer.count; i++) {
            const seed = lIdx * 101 + i * 17;
            const cx = this.hash(seed) * size;
            const cy = this.hash(seed + 3) * size;
            const rx = layer.minR + this.hash(seed + 7) * (layer.maxR - layer.minR);
            const ry = rx * (0.55 + this.hash(seed + 11) * 0.55);
            const rot = this.hash(seed + 13) * Math.PI;
            // Wrap edges seamlessly
            for (const ox of [-size, 0, size]) {
              for (const oy of [-size, 0, size]) {
                ctx.beginPath();
                ctx.ellipse(cx + ox, cy + oy, rx, ry, rot, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        });
      } else if (camo === 'desert') {
        // Arid Desert MultiCam: sun-bleached sand + sweeping khaki bands + earth + chocolate-chip pebbles
        ctx.fillStyle = '#cbb184';
        ctx.fillRect(0, 0, size, size);

        // Sweeping horizontal arid bands
        for (let b = 0; b < 14; b++) {
          ctx.fillStyle = b % 2 === 0 ? 'rgba(173, 141, 96, 0.65)' : 'rgba(227, 206, 166, 0.55)';
          const y = (b / 14) * size;
          ctx.beginPath();
          ctx.ellipse(this.hash(b * 19) * size, y, 120 + (b % 3) * 40, 22 + (b % 4) * 8, 0.12, 0, Math.PI * 2);
          ctx.fill();
        }
        // Earth & tan blotches
        ctx.fillStyle = '#8e6a45';
        for (let i = 0; i < 28; i++) {
          const cx = this.hash(i * 23 + 5) * size;
          const cy = this.hash(i * 31 + 9) * size;
          ctx.beginPath();
          ctx.ellipse(cx, cy, 18 + (i % 24), 11 + (i % 14), this.hash(i) * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
        // Sparse dark/bone desert stone chips
        for (let i = 0; i < 42; i++) {
          ctx.fillStyle = i % 3 === 0 ? '#f0e2c6' : '#57422d';
          ctx.fillRect(this.hash(i * 41) * size, this.hash(i * 53) * size, 5 + (i % 4), 4 + (i % 3));
        }
      } else if (camo === 'arctic') {
        // Matte Alpine Tundra Disruptive: cool slate-frost cloth that never blows out under sunlight
        ctx.fillStyle = '#97a8b8';
        ctx.fillRect(0, 0, size, size);

        const shardPalette = ['#7e91a3', '#617487', '#435566', '#b2c2d0'];
        for (let i = 0; i < 58; i++) {
          ctx.fillStyle = shardPalette[i % shardPalette.length];
          const x = this.hash(i * 13) * size;
          const y = this.hash(i * 29) * size;
          const s = 26 + this.hash(i * 43) * 55;
          const a = this.hash(i * 7) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
          ctx.lineTo(x + Math.cos(a + 1.9) * (s * 0.72), y + Math.sin(a + 1.9) * (s * 0.72));
          ctx.lineTo(x + Math.cos(a + 3.6) * (s * 0.85), y + Math.sin(a + 3.6) * (s * 0.85));
          ctx.closePath();
          ctx.fill();
        }
      } else if (camo === 'urban') {
        // Urban Digital Concrete MARPAT: crisp micro-pixel digital blocks
        ctx.fillStyle = '#5a6068';
        ctx.fillRect(0, 0, size, size);

        const pixel = 8;
        const urbanPalette = ['#34383e', '#767f8a', '#202327', '#929ca8', '#484d54'];
        for (let i = 0; i < 180; i++) {
          ctx.fillStyle = urbanPalette[i % urbanPalette.length];
          const gx = Math.floor(this.hash(i * 11) * (size / pixel)) * pixel;
          const gy = Math.floor(this.hash(i * 23) * (size / pixel)) * pixel;
          const w = (1 + (i % 5)) * pixel;
          const h = (1 + ((i * 3) % 3)) * pixel;
          ctx.fillRect(gx, gy, w, h);
          if (i % 2 === 0) {
            ctx.fillRect(gx + pixel, gy - pixel, Math.max(pixel, w - pixel), pixel);
          }
        }
      } else {
        // Black Ops Stealth: matte obsidian + ballistic hex carbon weave + charcoal tonal breakup
        ctx.fillStyle = '#15171b';
        ctx.fillRect(0, 0, size, size);

        ctx.fillStyle = '#1f2329';
        for (let i = 0; i < 36; i++) {
          const cx = this.hash(i * 17) * size;
          const cy = this.hash(i * 29) * size;
          ctx.beginPath();
          ctx.ellipse(cx, cy, 24 + (i % 34), 16 + (i % 22), this.hash(i) * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        }
        // Subtle carbon diagonal cross-hatch
        ctx.strokeStyle = 'rgba(58, 65, 76, 0.35)';
        ctx.lineWidth = 1.5;
        const step = 12;
        for (let i = -size; i < size * 2; i += step) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i + size, size);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(i + size, 0);
          ctx.lineTo(i, size);
          ctx.stroke();
        }
      }

      // Ripstop tactical weave micro-grid
      ctx.strokeStyle = camo === 'arctic' ? 'rgba(34, 48, 62, 0.16)' : 'rgba(0, 0, 0, 0.16)';
      ctx.lineWidth = 1;
      const step = 8;
      for (let x = 0; x < size; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, size);
        ctx.stroke();
      }
      for (let y = 0; y < size; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
      }

      const imgData = ctx.getImageData(0, 0, size, size);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const noise = (this.hash(i * 0.13) - 0.5) * 14;
        data[i] = Math.min(255, Math.max(0, data[i] + noise));
        data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
        data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
      }
      ctx.putImageData(imgData, 0, 0);
    });
  }

  public static getFabricNormalMap(): THREE.CanvasTexture {
    return this.makeNormalMap(
      'fabric_normal',
      (ctx, size) => {
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = '#b4b4b4';
        ctx.lineWidth = 2;
        for (let i = 0; i < size; i += 8) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, size);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(size, i);
          ctx.stroke();
        }
      },
      256,
      1.6
    );
  }

  // 2. Weathered Bunker Concrete (Albedo, Normal, Roughness)
  public static getConcreteTexture(): THREE.CanvasTexture {
    return this.makeTexture('bunker_concrete', (ctx, size) => {
      ctx.fillStyle = '#686d72';
      ctx.fillRect(0, 0, size, size);

      const imgData = ctx.getImageData(0, 0, size, size);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const n = (this.hash(i * 0.17) - 0.5) * 28;
        data[i] = Math.min(255, Math.max(0, data[i] + n));
        data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
        data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n));
      }
      ctx.putImageData(imgData, 0, 0);

      // Cast formwork panel seams
      ctx.strokeStyle = 'rgba(26, 28, 31, 0.78)';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, size, size);
      ctx.strokeRect(size / 2, 0, size / 2, size);
      ctx.strokeRect(0, size / 2, size, size / 2);

      // Stress hairline cracks
      ctx.strokeStyle = 'rgba(30, 32, 34, 0.55)';
      ctx.lineWidth = 1.5;
      for (let c = 0; c < 5; c++) {
        let cx = 60 + c * 95;
        let cy = (c * 83) % size;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let seg = 0; seg < 6; seg++) {
          cx += (this.hash(c * 13 + seg) - 0.35) * 32;
          cy += 18 + this.hash(c * 29 + seg) * 24;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }

      // Formwork tie-rod holes
      ctx.fillStyle = 'rgba(18, 20, 22, 0.9)';
      const holes = [
        [32, 32], [size - 32, 32],
        [32, size - 32], [size - 32, size - 32],
        [size / 2 - 32, size / 2 - 32], [size / 2 + 32, size / 2 + 32],
      ];
      holes.forEach(([x, y]) => {
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.stroke();
      });

      // Weathering grime & rust streaks
      ctx.fillStyle = 'rgba(72, 54, 38, 0.2)';
      for (let i = 0; i < 7; i++) {
        const x = 45 + i * 74;
        ctx.fillRect(x, 0, 16, 110 + (i % 3) * 65);
      }
    });
  }

  public static getConcreteNormalMap(): THREE.CanvasTexture {
    return this.makeNormalMap(
      'bunker_concrete_normal',
      (ctx, size) => {
        ctx.fillStyle = '#9a9a9a';
        ctx.fillRect(0, 0, size, size);
        const img = ctx.getImageData(0, 0, size, size);
        for (let i = 0; i < img.data.length; i += 4) {
          const pit = this.hash(i * 0.23) > 0.85 ? -40 : (this.hash(i * 0.41) - 0.5) * 26;
          const v = Math.min(255, Math.max(0, 154 + pit));
          img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        }
        ctx.putImageData(img, 0, 0);
        ctx.strokeStyle = '#303030';
        ctx.lineWidth = 3;
        ctx.strokeRect(0, 0, size, size);
        ctx.strokeRect(size / 2, 0, size / 2, size);
        ctx.strokeRect(0, size / 2, size, size / 2);
      },
      256,
      2.8
    );
  }

  public static getConcreteRoughnessMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'bunker_concrete_roughness',
      (ctx, size) => {
        ctx.fillStyle = '#d4d4d4';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#ababab';
        for (let i = 0; i < 24; i++) {
          ctx.beginPath();
          ctx.arc(this.hash(i) * size, this.hash(i + 50) * size, 18 + (i % 24), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#f2f2f2';
        ctx.fillRect(0, size * 0.48, size, 12);
      },
      256,
      false
    );
  }

  // 3. Cracked Asphalt Texture (Roadways & Helipad)
  public static getAsphaltTexture(): THREE.CanvasTexture {
    return this.makeTexture('cracked_asphalt', (ctx, size) => {
      ctx.fillStyle = '#26282b';
      ctx.fillRect(0, 0, size, size);

      const img = ctx.getImageData(0, 0, size, size);
      for (let i = 0; i < img.data.length; i += 4) {
        const g = (this.hash(i * 0.19) - 0.5) * 26;
        img.data[i] = Math.min(255, Math.max(0, img.data[i] + g));
        img.data[i + 1] = Math.min(255, Math.max(0, img.data[i + 1] + g));
        img.data[i + 2] = Math.min(255, Math.max(0, img.data[i + 2] + g));
      }
      ctx.putImageData(img, 0, 0);

      // Cracks
      ctx.strokeStyle = '#111214';
      ctx.lineWidth = 2;
      for (let c = 0; c < 8; c++) {
        let x = this.hash(c * 11) * size;
        let y = this.hash(c * 23) * size;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let k = 0; k < 7; k++) {
          x += (this.hash(c * 7 + k) - 0.5) * 44;
          y += 18 + this.hash(c * 19 + k) * 22;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Faded dashed center tactical stripe
      ctx.fillStyle = 'rgba(218, 178, 56, 0.55)';
      ctx.fillRect(size / 2 - 7, 24, 14, size * 0.35);
      ctx.fillRect(size / 2 - 7, size * 0.58, 14, size * 0.35);
    });
  }

  public static getAsphaltNormalMap(): THREE.CanvasTexture {
    return this.makeNormalMap(
      'asphalt_normal',
      (ctx, size) => {
        ctx.fillStyle = '#888888';
        ctx.fillRect(0, 0, size, size);
        const img = ctx.getImageData(0, 0, size, size);
        for (let i = 0; i < img.data.length; i += 4) {
          const grain = (this.hash(i * 0.31) - 0.5) * 44;
          const v = Math.min(255, Math.max(0, 136 + grain));
          img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        }
        ctx.putImageData(img, 0, 0);
        ctx.strokeStyle = '#181818';
        ctx.lineWidth = 2;
        for (let c = 0; c < 6; c++) {
          let x = this.hash(c * 11) * size;
          let y = this.hash(c * 23) * size;
          ctx.beginPath();
          ctx.moveTo(x, y);
          for (let k = 0; k < 5; k++) {
            x += (this.hash(c * 7 + k) - 0.5) * 32;
            y += 18 + this.hash(c * 19 + k) * 16;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      },
      256,
      2.6
    );
  }

  public static getAsphaltRoughnessMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'asphalt_roughness',
      (ctx, size) => {
        ctx.fillStyle = '#dcdcdc';
        ctx.fillRect(0, 0, size, size);
        // Subtle damp/oil slick spots with lower roughness
        ctx.fillStyle = '#888888';
        for (let i = 0; i < 10; i++) {
          ctx.beginPath();
          ctx.ellipse(
            this.hash(i * 3) * size,
            this.hash(i * 9) * size,
            18 + (i % 15),
            12 + (i % 10),
            i,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      },
      256,
      false
    );
  }

  // 4. Dusty Ground Detail & Normal Map (multiplied against map groundColor)
  public static getGroundTexture(): THREE.CanvasTexture {
    return this.makeTexture('dusty_ground', (ctx, size) => {
      ctx.fillStyle = '#d8d4ca';
      ctx.fillRect(0, 0, size, size);

      const img = ctx.getImageData(0, 0, size, size);
      for (let i = 0; i < img.data.length; i += 4) {
        const n = (this.hash(i * 0.27) - 0.5) * 38;
        img.data[i] = Math.min(255, Math.max(0, img.data[i] + n));
        img.data[i + 1] = Math.min(255, Math.max(0, img.data[i + 1] + n * 0.95));
        img.data[i + 2] = Math.min(255, Math.max(0, img.data[i + 2] + n * 0.85));
      }
      ctx.putImageData(img, 0, 0);

      // Pebbles & soil clumps
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(90, 82, 70, 0.22)' : 'rgba(245, 240, 228, 0.18)';
        ctx.beginPath();
        ctx.arc(this.hash(i * 5) * size, this.hash(i * 11) * size, 2 + (i % 5), 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  public static getGroundNormalMap(): THREE.CanvasTexture {
    return this.makeNormalMap(
      'ground_normal',
      (ctx, size) => {
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, size, size);
        const img = ctx.getImageData(0, 0, size, size);
        for (let i = 0; i < img.data.length; i += 4) {
          const n = (this.hash(i * 0.37) - 0.5) * 48;
          const v = Math.min(255, Math.max(0, 128 + n));
          img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        }
        ctx.putImageData(img, 0, 0);
      },
      256,
      2.2
    );
  }

  // 5. Sandbag Burlap Weave & Normal Map
  public static getSandbagTexture(): THREE.CanvasTexture {
    return this.makeTexture('sandbag_burlap', (ctx, size) => {
      ctx.fillStyle = '#9c845b';
      ctx.fillRect(0, 0, size, size);

      ctx.strokeStyle = 'rgba(70, 58, 38, 0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < size; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
      }

      const imgData = ctx.getImageData(0, 0, size, size);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const n = (this.hash(i * 0.21) - 0.5) * 35;
        data[i] = Math.min(255, Math.max(0, data[i] + n));
        data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n * 0.9));
        data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n * 0.7));
      }
      ctx.putImageData(imgData, 0, 0);
    });
  }

  // 6. Wood Grain & Military Supply Crate Textures
  public static getWoodTexture(): THREE.CanvasTexture {
    return this.makeTexture('tactical_wood', (ctx, size) => {
      ctx.fillStyle = '#6b472b';
      ctx.fillRect(0, 0, size, size);

      for (let y = 0; y < size; y += 3) {
        const shade = Math.sin(y * 0.08 + this.hash(y) * 0.5) * 14;
        ctx.fillStyle = `rgb(${Math.round(104 + shade)}, ${Math.round(68 + shade * 0.7)}, ${Math.round(40 + shade * 0.5)})`;
        ctx.fillRect(0, y, size, 3);
      }

      // Plank seams
      ctx.strokeStyle = '#332012';
      ctx.lineWidth = 3;
      for (let y = size / 4; y < size; y += size / 4) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
      }
    });
  }

  public static getWoodNormalMap(): THREE.CanvasTexture {
    return this.makeNormalMap(
      'wood_normal',
      (ctx, size) => {
        ctx.fillStyle = '#909090';
        ctx.fillRect(0, 0, size, size);
        for (let y = 0; y < size; y += 3) {
          const g = Math.round(140 + Math.sin(y * 0.14) * 28);
          ctx.fillStyle = `rgb(${g},${g},${g})`;
          ctx.fillRect(0, y, size, 3);
        }
        ctx.strokeStyle = '#202020';
        ctx.lineWidth = 3;
        for (let y = size / 4; y < size; y += size / 4) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(size, y);
          ctx.stroke();
        }
      },
      256,
      2.4
    );
  }

  public static getCrateTexture(): THREE.CanvasTexture {
    return this.makeTexture('ammo_crate', (ctx, size) => {
      ctx.fillStyle = '#434b3e';
      ctx.fillRect(0, 0, size, size);

      // Subtle wood grain under olive paint
      for (let y = 0; y < size; y += 4) {
        const shade = Math.sin(y * 0.12) * 8;
        ctx.fillStyle = `rgba(${Math.round(55 + shade)}, ${Math.round(65 + shade)}, ${Math.round(50 + shade)}, 0.45)`;
        ctx.fillRect(0, y, size, 3);
      }

      ctx.strokeStyle = '#252a22';
      ctx.lineWidth = 3;
      const plankH = size / 4;
      for (let y = plankH; y < size; y += plankH) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
      }

      // Corner metal brackets
      ctx.fillStyle = '#202320';
      ctx.fillRect(0, 0, 48, 48);
      ctx.fillRect(size - 48, 0, 48, 48);
      ctx.fillRect(0, size - 48, 48, 48);
      ctx.fillRect(size - 48, size - 48, 48, 48);

      // Stenciled white military markings
      ctx.fillStyle = 'rgba(235, 235, 230, 0.85)';
      ctx.font = 'bold 26px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('AMMO 5.56x45mm NATO', size / 2, size / 2 - 20);
      ctx.font = 'bold 18px monospace';
      ctx.fillText('LOT-7749-US / ARMORY', size / 2, size / 2 + 15);
      ctx.strokeStyle = 'rgba(235, 235, 230, 0.8)';
      ctx.lineWidth = 2;
      ctx.strokeRect(size / 2 - 160, size / 2 - 50, 320, 85);
    });
  }

  // 7. Caution Hazard Stripes
  public static getHazardTexture(): THREE.CanvasTexture {
    return this.makeTexture('hazard_stripes', (ctx, size) => {
      ctx.fillStyle = '#d49b13';
      ctx.fillRect(0, 0, size, size);

      ctx.fillStyle = '#1c1c1c';
      const stripeW = 40;
      for (let x = -size; x < size * 2; x += stripeW * 2) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + stripeW, 0);
        ctx.lineTo(x + stripeW - size, size);
        ctx.lineTo(x - size, size);
        ctx.closePath();
        ctx.fill();
      }
    });
  }

  // 8. Rusted Industrial Metal (Albedo, Normal, Roughness)
  public static getRustedMetalTexture(): THREE.CanvasTexture {
    return this.makeTexture('rusted_metal', (ctx, size) => {
      ctx.fillStyle = '#464b50';
      ctx.fillRect(0, 0, size, size);

      // Brushed metal streaks
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
      for (let y = 0; y < size; y += 3) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
      }

      // Rust oxidation patches
      for (let i = 0; i < 20; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(138, 66, 30, 0.5)' : 'rgba(110, 50, 22, 0.38)';
        ctx.beginPath();
        ctx.arc((i * 47) % size, (i * 73) % size, 22 + (i % 24), 0, Math.PI * 2);
        ctx.fill();
      }

      // Perimeter rivets
      ctx.fillStyle = '#1e2124';
      for (let p = 20; p < size; p += 40) {
        ctx.beginPath();
        ctx.arc(p, 16, 4, 0, Math.PI * 2);
        ctx.arc(p, size - 16, 4, 0, Math.PI * 2);
        ctx.arc(16, p, 4, 0, Math.PI * 2);
        ctx.arc(size - 16, p, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  public static getRustedMetalNormalMap(): THREE.CanvasTexture {
    return this.makeNormalMap(
      'rusted_metal_normal',
      (ctx, size) => {
        ctx.fillStyle = '#909090';
        ctx.fillRect(0, 0, size, size);
        // Raised rivets
        ctx.fillStyle = '#e5e5e5';
        for (let p = 20; p < size; p += 40) {
          ctx.beginPath();
          ctx.arc(p, 16, 4, 0, Math.PI * 2);
          ctx.arc(p, size - 16, 4, 0, Math.PI * 2);
          ctx.arc(16, p, 4, 0, Math.PI * 2);
          ctx.arc(size - 16, p, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        // Pitted rust craters
        ctx.fillStyle = '#555555';
        for (let i = 0; i < 16; i++) {
          ctx.beginPath();
          ctx.arc((i * 47) % size, (i * 73) % size, 12 + (i % 14), 0, Math.PI * 2);
          ctx.fill();
        }
      },
      256,
      2.6
    );
  }

  public static getRustedMetalRoughnessMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'rusted_metal_roughness',
      (ctx, size) => {
        // Bare steel is shinier (#555555), oxidized rust patches are very rough (#e8e8e8)
        ctx.fillStyle = '#5e5e5e';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#e8e8e8';
        for (let i = 0; i < 20; i++) {
          ctx.beginPath();
          ctx.arc((i * 47) % size, (i * 73) % size, 22 + (i % 24), 0, Math.PI * 2);
          ctx.fill();
        }
      },
      256,
      false
    );
  }

  // 9. Tactical Operator Goggles Reflective Lens
  public static getGogglesLensTexture(): THREE.CanvasTexture {
    return this.makeTexture('goggles_lens', (ctx, size) => {
      const grad = ctx.createLinearGradient(0, 0, size, size);
      grad.addColorStop(0, '#113038');
      grad.addColorStop(0.5, '#1e5f52');
      grad.addColorStop(1, '#0e242a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      const sheen = ctx.createLinearGradient(0, size * 0.3, size, size * 0.7);
      sheen.addColorStop(0, 'rgba(0, 255, 200, 0)');
      sheen.addColorStop(0.5, 'rgba(0, 255, 200, 0.35)');
      sheen.addColorStop(1, 'rgba(0, 255, 200, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, size, size);
    });
  }

  // 10. Atmospheric Sky Dome Texture
  public static getSkyDomeTexture(skyHex: string, fogHex: string): THREE.CanvasTexture {
    return this.makeTexture(
      `sky_dome_v2_${skyHex}_${fogHex}`,
      (ctx, size) => {
        const zenith = new THREE.Color(skyHex).lerp(new THREE.Color('#9ec2e6'), 0.22).getStyle();
        const midSky = new THREE.Color(skyHex).lerp(new THREE.Color('#c8d9e6'), 0.14).getStyle();
        const horizon = new THREE.Color(fogHex).lerp(new THREE.Color('#dce3de'), 0.18).getStyle();

        const grad = ctx.createLinearGradient(0, 0, 0, size);
        grad.addColorStop(0.0, zenith);
        grad.addColorStop(0.36, midSky);
        grad.addColorStop(0.56, horizon);
        grad.addColorStop(0.75, fogHex);
        grad.addColorStop(1.0, fogHex);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);

        // Soft warm solar scatter on upper horizon (capped alpha to avoid HDR bloom washout)
        const sunGrad = ctx.createRadialGradient(size * 0.65, size * 0.34, 6, size * 0.65, size * 0.34, size * 0.28);
        sunGrad.addColorStop(0, 'rgba(255, 246, 224, 0.52)');
        sunGrad.addColorStop(0.28, 'rgba(255, 232, 185, 0.24)');
        sunGrad.addColorStop(1, 'rgba(255, 225, 180, 0)');
        ctx.fillStyle = sunGrad;
        ctx.fillRect(0, 0, size, size);

        // Crisp high-altitude cloud streaks for clear spatial reference
        ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
        for (let i = 0; i < 20; i++) {
          ctx.beginPath();
          ctx.ellipse(
            this.hash(i * 19) * size,
            size * (0.14 + this.hash(i * 31) * 0.28),
            38 + (i % 48),
            7 + (i % 9),
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      },
      512,
      true
    );
  }

  // 11. Concrete & Asphalt & Ground AO + Ground Roughness
  public static getConcreteAoMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'bunker_concrete_ao',
      (ctx, size) => {
        ctx.fillStyle = '#f0f0f0';
        ctx.fillRect(0, 0, size, size);

        // Subtle moisture & edge seam AO darkening
        const grad = ctx.createLinearGradient(0, 0, 0, size);
        grad.addColorStop(0, 'rgba(95,95,95,0.45)');
        grad.addColorStop(0.18, 'rgba(255,255,255,0)');
        grad.addColorStop(0.82, 'rgba(255,255,255,0)');
        grad.addColorStop(1, 'rgba(70,70,70,0.58)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);

        ctx.strokeStyle = '#606060';
        ctx.lineWidth = 4;
        ctx.strokeRect(0, 0, size, size);
        ctx.strokeRect(size / 2, 0, size / 2, size);
        ctx.strokeRect(0, size / 2, size, size / 2);

        // Tie-rod cavity AO
        ctx.fillStyle = '#383838';
        [
          [32, 32],
          [size - 32, 32],
          [32, size - 32],
          [size - 32, size - 32],
        ].forEach(([x, y]) => {
          ctx.beginPath();
          ctx.arc(x * (size / 512), y * (size / 512), 6, 0, Math.PI * 2);
          ctx.fill();
        });
      },
      256,
      false
    );
  }

  public static getAsphaltAoMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'asphalt_ao',
      (ctx, size) => {
        ctx.fillStyle = '#ececec';
        ctx.fillRect(0, 0, size, size);
        // Darkened road shoulders & cracks
        const shoulder = ctx.createLinearGradient(0, 0, size, 0);
        shoulder.addColorStop(0, '#727272');
        shoulder.addColorStop(0.12, '#ececec');
        shoulder.addColorStop(0.88, '#ececec');
        shoulder.addColorStop(1, '#727272');
        ctx.fillStyle = shoulder;
        ctx.fillRect(0, 0, size, size);

        ctx.strokeStyle = '#555555';
        ctx.lineWidth = 3;
        for (let c = 0; c < 6; c++) {
          let x = this.hash(c * 11) * size;
          let y = this.hash(c * 23) * size;
          ctx.beginPath();
          ctx.moveTo(x, y);
          for (let k = 0; k < 5; k++) {
            x += (this.hash(c * 7 + k) - 0.5) * 32;
            y += 18 + this.hash(c * 19 + k) * 16;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      },
      256,
      false
    );
  }

  public static getGroundRoughnessMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'ground_roughness',
      (ctx, size) => {
        ctx.fillStyle = '#dedede';
        ctx.fillRect(0, 0, size, size);
        // Slightly smoother compacted gravel patches
        ctx.fillStyle = '#a8a8a8';
        for (let i = 0; i < 18; i++) {
          ctx.beginPath();
          ctx.ellipse(
            this.hash(i * 13) * size,
            this.hash(i * 29) * size,
            16 + (i % 18),
            10 + (i % 14),
            i * 0.7,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      },
      256,
      false
    );
  }

  public static getGroundAoMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'ground_ao',
      (ctx, size) => {
        ctx.fillStyle = '#ededed';
        ctx.fillRect(0, 0, size, size);
        for (let i = 0; i < 65; i++) {
          ctx.fillStyle = 'rgba(110,110,110,0.4)';
          ctx.beginPath();
          ctx.arc(this.hash(i * 5) * size, this.hash(i * 11) * size, 3 + (i % 6), 0, Math.PI * 2);
          ctx.fill();
        }
      },
      256,
      false
    );
  }

  // 12. Rusted Metal Metalness + AO Maps
  public static getRustedMetalMetalnessMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'rusted_metal_metalness',
      (ctx, size) => {
        // Unoxidized steel has strong metalness (#e6e6e6); oxidized rust spots drop metalness (#262626)
        ctx.fillStyle = '#e6e6e6';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#262626';
        for (let i = 0; i < 20; i++) {
          ctx.beginPath();
          ctx.arc((i * 47) % size, (i * 73) % size, 12 + (i % 16), 0, Math.PI * 2);
          ctx.fill();
        }
      },
      256,
      false
    );
  }

  public static getRustedMetalAoMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'rusted_metal_ao',
      (ctx, size) => {
        ctx.fillStyle = '#f2f2f2';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = '#666666';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, size - 4, size - 4);
        ctx.fillStyle = '#525252';
        for (let p = 16; p < size; p += 32) {
          ctx.beginPath();
          ctx.arc(p, 12, 4, 0, Math.PI * 2);
          ctx.arc(p, size - 12, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      256,
      false
    );
  }

  // 13. Sandbag Normal + Roughness + AO Maps
  public static getSandbagNormalMap(): THREE.CanvasTexture {
    return this.makeNormalMap(
      'sandbag_normal',
      (ctx, size) => {
        ctx.fillStyle = '#888888';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = '#585858';
        ctx.lineWidth = 2;
        for (let i = 0; i < size; i += 6) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, size);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(size, i);
          ctx.stroke();
        }
        // Center stitch fold crease
        ctx.strokeStyle = '#2c2c2c';
        ctx.lineWidth = 4;
        ctx.strokeRect(6, 6, size - 12, size - 12);
      },
      256,
      2.3
    );
  }

  public static getSandbagRoughnessMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'sandbag_roughness',
      (ctx, size) => {
        ctx.fillStyle = '#e8e8e8';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#c8c8c8';
        ctx.beginPath();
        ctx.ellipse(size / 2, size / 2, size * 0.34, size * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
      },
      256,
      false
    );
  }

  public static getSandbagAoMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'sandbag_ao',
      (ctx, size) => {
        const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.14, size / 2, size / 2, size * 0.65);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.75, '#c4c4c4');
        grad.addColorStop(1, '#585858');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
      },
      256,
      false
    );
  }

  // 14. Dirt Track / Rutted Tire Track PBR Suite (Albedo, Normal, Roughness, AO)
  public static getDirtTrackTexture(): THREE.CanvasTexture {
    return this.makeTexture('dirt_track', (ctx, size) => {
      ctx.fillStyle = '#6f5c43';
      ctx.fillRect(0, 0, size, size);

      // Parallel darker tire/boot tracks
      const trackPositions = [size * 0.28, size * 0.72];
      for (const tx of trackPositions) {
        ctx.fillStyle = 'rgba(48, 38, 26, 0.55)';
        ctx.fillRect(tx - 38, 0, 76, size);
        // Tire lug chevrons
        ctx.strokeStyle = 'rgba(30, 22, 14, 0.42)';
        ctx.lineWidth = 4;
        for (let y = 0; y < size; y += 22) {
          ctx.beginPath();
          ctx.moveTo(tx - 30, y);
          ctx.lineTo(tx, y + 8);
          ctx.lineTo(tx + 30, y);
          ctx.stroke();
        }
      }

      const img = ctx.getImageData(0, 0, size, size);
      for (let i = 0; i < img.data.length; i += 4) {
        const n = (this.hash(i * 0.29) - 0.5) * 32;
        img.data[i] = Math.min(255, Math.max(0, img.data[i] + n));
        img.data[i + 1] = Math.min(255, Math.max(0, img.data[i + 1] + n * 0.92));
        img.data[i + 2] = Math.min(255, Math.max(0, img.data[i + 2] + n * 0.8));
      }
      ctx.putImageData(img, 0, 0);
    });
  }

  public static getDirtTrackNormalMap(): THREE.CanvasTexture {
    return this.makeNormalMap(
      'dirt_track_normal',
      (ctx, size) => {
        ctx.fillStyle = '#909090';
        ctx.fillRect(0, 0, size, size);
        const trackPositions = [size * 0.28, size * 0.72];
        for (const tx of trackPositions) {
          ctx.fillStyle = '#525252';
          ctx.fillRect(tx - 18, 0, 36, size);
          ctx.strokeStyle = '#323232';
          ctx.lineWidth = 3;
          for (let y = 0; y < size; y += 14) {
            ctx.beginPath();
            ctx.moveTo(tx - 16, y);
            ctx.lineTo(tx, y + 6);
            ctx.lineTo(tx + 16, y);
            ctx.stroke();
          }
        }
      },
      256,
      2.6
    );
  }

  public static getDirtTrackRoughnessMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'dirt_track_roughness',
      (ctx, size) => {
        ctx.fillStyle = '#e5e5e5';
        ctx.fillRect(0, 0, size, size);
        // Slightly compacted damp ruts reflect subtle sunlight
        ctx.fillStyle = '#9e9e9e';
        ctx.fillRect(size * 0.28 - 18, 0, 36, size);
        ctx.fillRect(size * 0.72 - 18, 0, 36, size);
      },
      256,
      false
    );
  }

  public static getDirtTrackAoMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'dirt_track_ao',
      (ctx, size) => {
        ctx.fillStyle = '#efefef';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#8b8b8b';
        ctx.fillRect(size * 0.28 - 18, 0, 36, size);
        ctx.fillRect(size * 0.72 - 18, 0, 36, size);
      },
      256,
      false
    );
  }

  // 15. Supply Crate & Wood AO / Roughness / Metalness
  public static getCrateNormalMap(): THREE.CanvasTexture {
    return this.makeNormalMap(
      'crate_normal',
      (ctx, size) => {
        ctx.fillStyle = '#8e8e8e';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = '#252525';
        ctx.lineWidth = 4;
        const plank = size / 4;
        for (let y = plank; y < size; y += plank) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(size, y);
          ctx.stroke();
        }
        // Raised steel corner brackets
        ctx.fillStyle = '#e0e0e0';
        const b = size * 0.1;
        ctx.fillRect(0, 0, b, b);
        ctx.fillRect(size - b, 0, b, b);
        ctx.fillRect(0, size - b, b, b);
        ctx.fillRect(size - b, size - b, b, b);
      },
      256,
      2.3
    );
  }

  public static getCrateRoughnessMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'crate_roughness',
      (ctx, size) => {
        ctx.fillStyle = '#cfcfcf';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#686868';
        const b = size * 0.1;
        ctx.fillRect(0, 0, b, b);
        ctx.fillRect(size - b, 0, b, b);
        ctx.fillRect(0, size - b, b, b);
        ctx.fillRect(size - b, size - b, b, b);
      },
      256,
      false
    );
  }

  public static getCrateMetalnessMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'crate_metalness',
      (ctx, size) => {
        ctx.fillStyle = '#121212';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#dcdcdc';
        const b = size * 0.1;
        ctx.fillRect(0, 0, b, b);
        ctx.fillRect(size - b, 0, b, b);
        ctx.fillRect(0, size - b, b, b);
        ctx.fillRect(size - b, size - b, b, b);
      },
      256,
      false
    );
  }

  public static getCrateAoMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'crate_ao',
      (ctx, size) => {
        ctx.fillStyle = '#f2f2f2';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = '#505050';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, size - 4, size - 4);
        const plank = size / 4;
        for (let y = plank; y < size; y += plank) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(size, y);
          ctx.stroke();
        }
      },
      256,
      false
    );
  }

  // 16. Hazard Stripe Wear (Roughness + Metalness)
  public static getHazardRoughnessMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'hazard_roughness',
      (ctx, size) => {
        ctx.fillStyle = '#909090';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#4e4e4e';
        for (let i = 0; i < 24; i++) {
          ctx.fillRect(this.hash(i * 7) * size, this.hash(i * 17) * size, 16, 4);
        }
      },
      256,
      false
    );
  }

  // 17. Urban Brick / Damaged Masonry PBR Suite
  public static getBrickTexture(): THREE.CanvasTexture {
    return this.makeTexture('urban_brick', (ctx, size) => {
      ctx.fillStyle = '#6f594c';
      ctx.fillRect(0, 0, size, size);
      const rows = 12;
      const cols = 6;
      const bh = size / rows;
      const bw = size / cols;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (bw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const shade = (this.hash(r * 19 + c * 7) - 0.5) * 28;
          ctx.fillStyle = `rgb(${Math.round(122 + shade)}, ${Math.round(88 + shade * 0.8)}, ${Math.round(74 + shade * 0.7)})`;
          ctx.fillRect(c * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
        }
      }
      // Mortar & soot streaks
      ctx.fillStyle = 'rgba(20, 20, 22, 0.25)';
      for (let s = 0; s < 5; s++) {
        ctx.fillRect(this.hash(s * 11) * size, 0, 24, size * 0.65);
      }
    });
  }

  public static getBrickNormalMap(): THREE.CanvasTexture {
    return this.makeNormalMap(
      'urban_brick_normal',
      (ctx, size) => {
        ctx.fillStyle = '#404040';
        ctx.fillRect(0, 0, size, size);
        const rows = 12;
        const cols = 6;
        const bh = size / rows;
        const bw = size / cols;
        ctx.fillStyle = '#c8c8c8';
        for (let r = 0; r < rows; r++) {
          const offset = (r % 2) * (bw * 0.5);
          for (let c = -1; c <= cols; c++) {
            ctx.fillRect(c * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
          }
        }
      },
      256,
      2.6
    );
  }

  public static getBrickAoMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'urban_brick_ao',
      (ctx, size) => {
        ctx.fillStyle = '#707070';
        ctx.fillRect(0, 0, size, size);
        const rows = 12;
        const cols = 6;
        const bh = size / rows;
        const bw = size / cols;
        ctx.fillStyle = '#f0f0f0';
        for (let r = 0; r < rows; r++) {
          const offset = (r % 2) * (bw * 0.5);
          for (let c = -1; c <= cols; c++) {
            ctx.fillRect(c * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
          }
        }
      },
      256,
      false
    );
  }

  // 18. Bunker Exterior Signage ("B-3" Stencil per Reference Board)
  public static getBunkerSignTexture(): THREE.CanvasTexture {
    return this.makeTexture('bunker_sign_b3', (ctx, size) => {
      ctx.fillStyle = '#5c6166';
      ctx.fillRect(0, 0, size, size);

      // Weathering & steel stencil frame
      ctx.strokeStyle = '#222528';
      ctx.lineWidth = 14;
      ctx.strokeRect(10, 10, size - 20, size - 20);

      ctx.fillStyle = '#d49b13';
      ctx.fillRect(22, 22, size - 44, 42);
      ctx.fillStyle = '#181a1c';
      ctx.font = 'bold 28px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('SECTOR COMMAND // VAULT', size / 2, 52);

      ctx.fillStyle = '#e5e7eb';
      ctx.font = 'bold 210px monospace';
      ctx.fillText('B-3', size / 2, size * 0.66);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 24px monospace';
      ctx.fillText('RESTRICTED ARMORY ACCESS', size / 2, size * 0.85);
    });
  }

  // 19. Lobby 3D Operator Preview Studio Floor Grid & Soft Contact Shadow
  public static getTacticalGridTexture(): THREE.CanvasTexture {
    return this.makeTexture('lobby_tactical_grid', (ctx, size) => {
      ctx.fillStyle = '#121518';
      ctx.fillRect(0, 0, size, size);

      ctx.strokeStyle = 'rgba(245, 158, 11, 0.14)';
      ctx.lineWidth = 1;
      const step = size / 16;
      for (let i = 0; i <= size; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
      }

      // Radar range concentric rings
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 2;
      for (const r of [size * 0.18, size * 0.34, size * 0.46]) {
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    });
  }

  public static getContactShadowTexture(): THREE.CanvasTexture {
    return this.makeTexture('operator_contact_shadow', (ctx, size) => {
      ctx.clearRect(0, 0, size, size);
      const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.48);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0.88)');
      grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    });
  }

  // 20. Cordura 1000D Armor Plate & PALS/MOLLE Webbing Normal Map
  public static getArmorPlateNormalMap(): THREE.CanvasTexture {
    return this.makeNormalMap(
      'armor_cordura_normal',
      (ctx, size) => {
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, size, size);

        // Coarse ballistic nylon weave
        ctx.strokeStyle = '#9e9e9e';
        ctx.lineWidth = 2;
        for (let i = 0; i < size; i += 6) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, size);
          ctx.stroke();
        }
        // Horizontal MOLLE/PALS raised webbing strips & bar-tack stitches
        const rowH = size / 5;
        for (let r = 0; r < 5; r++) {
          const y = r * rowH + 6;
          ctx.fillStyle = '#d4d4d4';
          ctx.fillRect(0, y, size, rowH * 0.56);
          ctx.strokeStyle = '#383838';
          ctx.lineWidth = 3;
          ctx.strokeRect(0, y, size, rowH * 0.56);
          for (let x = 24; x < size; x += 32) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x, y + rowH * 0.56);
            ctx.stroke();
          }
        }
      },
      256,
      2.5
    );
  }

  // 21. Weapon Gunmetal PBR Suite (Albedo, CNC Machined Normal, Edge-Wear Roughness)
  public static getGunmetalTexture(): THREE.CanvasTexture {
    return this.makeTexture('gunmetal_albedo', (ctx, size) => {
      ctx.fillStyle = '#25292e';
      ctx.fillRect(0, 0, size, size);

      // Fine horizontal brushed parkerized steel grain
      for (let y = 0; y < size; y += 2) {
        const v = Math.round(35 + (this.hash(y * 0.7) - 0.5) * 10);
        ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
        ctx.fillRect(0, y, size, 2);
      }

      // Subtle oiled receiver sheen & worn silvered edge scratches
      ctx.strokeStyle = 'rgba(175, 185, 196, 0.16)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 24; i++) {
        const x = this.hash(i * 19) * size;
        const y = this.hash(i * 31) * size;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 12 + (i % 18), y + (this.hash(i) - 0.5) * 6);
        ctx.stroke();
      }
    }, 256, true);
  }

  public static getGunmetalNormalMap(): THREE.CanvasTexture {
    return this.makeNormalMap(
      'gunmetal_normal',
      (ctx, size) => {
        ctx.fillStyle = '#888888';
        ctx.fillRect(0, 0, size, size);
        for (let y = 0; y < size; y += 2) {
          const g = Math.round(134 + (this.hash(y * 1.13) - 0.5) * 20);
          ctx.fillStyle = `rgb(${g},${g},${g})`;
          ctx.fillRect(0, y, size, 2);
        }
        // Subtle machined mill lines
        ctx.strokeStyle = '#606060';
        ctx.lineWidth = 2;
        ctx.strokeRect(4, 4, size - 8, size - 8);
      },
      256,
      1.6
    );
  }

  public static getGunmetalRoughnessMap(): THREE.CanvasTexture {
    return this.makeTexture(
      'gunmetal_roughness',
      (ctx, size) => {
        // Matte parkerized body (#787878) with shinier oiled/worn edges (#3a3a3a)
        ctx.fillStyle = '#6e6e6e';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = '#383838';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, size - 6, size - 6);
        for (let i = 0; i < 18; i++) {
          ctx.fillStyle = 'rgba(65, 65, 65, 0.45)';
          ctx.fillRect(this.hash(i * 13) * size, this.hash(i * 29) * size, 28, 3);
        }
      },
      256,
      false
    );
  }

  // 22. Stippled / Knurled Tactical Polymer Grip Normal Map
  public static getPolymerGripNormalMap(): THREE.CanvasTexture {
    return this.makeNormalMap(
      'polymer_grip_normal',
      (ctx, size) => {
        ctx.fillStyle = '#646464';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#cfcfcf';
        const step = 8;
        for (let y = 0; y < size; y += step) {
          const ox = ((y / step) % 2) * (step * 0.5);
          for (let x = 0; x < size; x += step) {
            ctx.beginPath();
            ctx.arc((x + ox) % size, y + step * 0.5, 2.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      },
      128,
      2.4
    );
  }

  // 23. EOTech-Style Glowing Holographic Sight Reticle Texture
  public static getHolographicReticleTexture(): THREE.CanvasTexture {
    return this.makeTexture(
      'holo_reticle',
      (ctx, size) => {
        ctx.clearRect(0, 0, size, size);
        const cx = size / 2;
        const cy = size / 2;
        const r = size * 0.28;

        ctx.strokeStyle = '#ff2233';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();

        // 4 quadrant outer hash ticks
        const tickLen = size * 0.085;
        ctx.lineWidth = 7;
        const dirs = [
          [0, -1],
          [0, 1],
          [-1, 0],
          [1, 0],
        ];
        for (const [dx, dy] of dirs) {
          ctx.beginPath();
          ctx.moveTo(cx + dx * (r - tickLen * 0.45), cy + dy * (r - tickLen * 0.45));
          ctx.lineTo(cx + dx * (r + tickLen * 0.75), cy + dy * (r + tickLen * 0.75));
          ctx.stroke();
        }

        // 1-MOA crisp center dot
        ctx.fillStyle = '#ff4444';
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fill();
      },
      256,
      true
    );
  }

  // 24. Volumetric Impact Dust / Smoke Puff Texture
  public static getSmokePuffTexture(): THREE.CanvasTexture {
    return this.makeTexture(
      'impact_smoke_puff',
      (ctx, size) => {
        ctx.clearRect(0, 0, size, size);
        const lobes = [
          [0.5, 0.5, 0.44, 0.7],
          [0.38, 0.44, 0.28, 0.45],
          [0.63, 0.46, 0.26, 0.45],
          [0.48, 0.36, 0.25, 0.4],
          [0.52, 0.62, 0.27, 0.4],
        ];
        for (const [lx, ly, lr, alpha] of lobes) {
          const g = ctx.createRadialGradient(lx * size, ly * size, 2, lx * size, ly * size, lr * size);
          g.addColorStop(0, `rgba(218, 212, 198, ${alpha})`);
          g.addColorStop(0.55, `rgba(175, 168, 155, ${alpha * 0.45})`);
          g.addColorStop(1, 'rgba(140, 135, 126, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, size, size);
        }
      },
      128,
      true
    );
  }

  // 25. Crisp Botanical Grass Tuft Alpha-Cutout Texture (Zero 404 external sprites)
  public static getGrassTuftTexture(): THREE.CanvasTexture {
    return this.makeTexture(
      'foliage_grass_tuft',
      (ctx, size) => {
        ctx.clearRect(0, 0, size, size);
        const bladeCount = 11;
        for (let i = 0; i < bladeCount; i++) {
          const t = i / (bladeCount - 1);
          const baseX = size * (0.2 + t * 0.6);
          const lean = (t - 0.5) * size * 0.44 + (this.hash(i * 17) - 0.5) * 10;
          const tipY = size * (0.06 + this.hash(i * 31) * 0.28);
          const baseHalfW = 4.5 + (i % 3) * 1.4;

          const grad = ctx.createLinearGradient(baseX, size, baseX + lean, tipY);
          grad.addColorStop(0, '#5a6e38');
          grad.addColorStop(0.55, '#8cab56');
          grad.addColorStop(1, '#bad87a');

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(baseX - baseHalfW, size);
          ctx.quadraticCurveTo(baseX + lean * 0.35 - baseHalfW * 0.3, (size + tipY) * 0.5, baseX + lean, tipY);
          ctx.quadraticCurveTo(baseX + lean * 0.35 + baseHalfW * 0.3, (size + tipY) * 0.5, baseX + baseHalfW, size);
          ctx.closePath();
          ctx.fill();
        }
      },
      128,
      true
    );
  }

  // 26. Modular Cosmetic Pattern & Fabric Surface Albedo Textures
  public static getCosmeticPatternTexture(
    pattern: CosmeticPatternStyle,
    primaryHex: string,
    secondaryHex: string,
    accentHex: string,
    finish: CosmeticMaterialFinish = 'matte_cloth'
  ): THREE.CanvasTexture {
    const key = `cosmetic_${pattern}_${finish}_${primaryHex}_${secondaryHex}_${accentHex}`;
    return this.makeTexture(
      key,
      (ctx, size) => {
        ctx.fillStyle = primaryHex;
        ctx.fillRect(0, 0, size, size);

        if (pattern === 'plaid') {
          ctx.fillStyle = secondaryHex;
          ctx.globalAlpha = 0.65;
          for (let i = 0; i < size; i += 32) {
            ctx.fillRect(i, 0, 14, size);
            ctx.fillRect(0, i, size, 14);
          }
          ctx.globalAlpha = 0.78;
          ctx.fillStyle = accentHex;
          for (let i = 16; i < size; i += 32) {
            ctx.fillRect(i, 0, 4, size);
            ctx.fillRect(0, i, size, 4);
          }
          ctx.globalAlpha = 1;
        } else if (pattern === 'stripes') {
          ctx.fillStyle = secondaryHex;
          for (let y = 0; y < size; y += 24) {
            ctx.fillRect(0, y, size, 11);
          }
          ctx.fillStyle = accentHex;
          for (let y = 11; y < size; y += 48) {
            ctx.fillRect(0, y, size, 3);
          }
        } else if (pattern === 'pinstripe') {
          ctx.fillStyle = secondaryHex;
          for (let x = 4; x < size; x += 14) {
            ctx.fillRect(x, 0, 2, size);
          }
        } else if (pattern === 'racing') {
          ctx.fillStyle = secondaryHex;
          ctx.fillRect(size * 0.36, 0, size * 0.12, size);
          ctx.fillRect(size * 0.52, 0, size * 0.12, size);
          ctx.fillStyle = accentHex;
          ctx.fillRect(size * 0.48, 0, size * 0.04, size);
        } else if (pattern === 'hazard') {
          ctx.fillStyle = secondaryHex;
          const stripeW = 20;
          for (let x = -size; x < size * 2; x += stripeW * 2) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x + stripeW, 0);
            ctx.lineTo(x + stripeW - size, size);
            ctx.lineTo(x - size, size);
            ctx.closePath();
            ctx.fill();
          }
        } else if (pattern === 'polka') {
          for (let i = 0; i < 28; i++) {
            const x = this.hash(i * 13 + 1) * size;
            const y = this.hash(i * 29 + 3) * size;
            const r = 4 + (i % 5);
            ctx.fillStyle = i % 2 === 0 ? secondaryHex : accentHex;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (pattern === 'floral') {
          for (let f = 0; f < 14; f++) {
            const cx = this.hash(f * 17 + 2) * size;
            const cy = this.hash(f * 31 + 5) * size;
            const pr = 5 + (f % 4);
            ctx.fillStyle = f % 2 === 0 ? secondaryHex : accentHex;
            for (let p = 0; p < 5; p++) {
              const a = (p / 5) * Math.PI * 2;
              ctx.beginPath();
              ctx.arc(cx + Math.cos(a) * pr, cy + Math.sin(a) * pr, pr * 0.55, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.fillStyle = accentHex;
            ctx.beginPath();
            ctx.arc(cx, cy, pr * 0.42, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (pattern === 'animal') {
          for (let i = 0; i < 26; i++) {
            const cx = this.hash(i * 19) * size;
            const cy = this.hash(i * 37) * size;
            ctx.fillStyle = secondaryHex;
            ctx.beginPath();
            ctx.ellipse(cx, cy, 8 + (i % 6), 5 + (i % 4), this.hash(i) * Math.PI, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = accentHex;
            ctx.beginPath();
            ctx.arc(cx, cy, 3, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (
          pattern === 'woodland' ||
          pattern === 'desert' ||
          pattern === 'arctic' ||
          pattern === 'urban' ||
          pattern === 'black_ops' ||
          pattern === 'camo_digital'
        ) {
          const isPix = pattern === 'camo_digital' || pattern === 'urban';
          const count = isPix ? 64 : 26;
          for (let i = 0; i < count; i++) {
            const x = this.hash(i * 11 + 7) * size;
            const y = this.hash(i * 23 + 9) * size;
            ctx.fillStyle = i % 3 === 0 ? accentHex : secondaryHex;
            if (isPix) {
              const px = 8;
              ctx.fillRect(Math.floor(x / px) * px, Math.floor(y / px) * px, (1 + (i % 3)) * px, px);
            } else {
              ctx.beginPath();
              ctx.ellipse(x, y, 10 + (i % 14), 7 + (i % 10), this.hash(i) * Math.PI, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        // Surface weave / knit / denim / sequin texture micro-detail
        if (finish === 'knit') {
          ctx.strokeStyle = 'rgba(255,255,255,0.14)';
          ctx.lineWidth = 1.2;
          for (let y = 0; y < size; y += 8) {
            for (let x = 0; x < size; x += 8) {
              ctx.beginPath();
              ctx.moveTo(x, y);
              ctx.lineTo(x + 4, y + 5);
              ctx.lineTo(x + 8, y);
              ctx.stroke();
            }
          }
        } else if (finish === 'denim') {
          ctx.strokeStyle = 'rgba(255,255,255,0.08)';
          ctx.lineWidth = 1;
          for (let i = -size; i < size * 2; i += 6) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i + size, size);
            ctx.stroke();
          }
        } else if (finish === 'sequin') {
          for (let y = 4; y < size; y += 10) {
            for (let x = ((y / 10) % 2) * 5; x < size; x += 10) {
              ctx.fillStyle = (x + y) % 20 === 0 ? accentHex : 'rgba(255,255,255,0.32)';
              ctx.beginPath();
              ctx.arc(x, y, 3, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else if (finish === 'ghillie') {
          ctx.strokeStyle = accentHex;
          ctx.lineWidth = 2;
          for (let i = 0; i < 42; i++) {
            const x = this.hash(i * 19) * size;
            const y = this.hash(i * 29) * size;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + (this.hash(i) - 0.5) * 14, y + 12);
            ctx.stroke();
          }
        } else {
          // Subtle ripstop / matte fabric micro-weave
          ctx.strokeStyle = 'rgba(0,0,0,0.09)';
          ctx.lineWidth = 1;
          for (let i = 0; i < size; i += 8) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i, size);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, i);
            ctx.lineTo(size, i);
            ctx.stroke();
          }
        }
      },
      128,
      true
    );
  }
}

