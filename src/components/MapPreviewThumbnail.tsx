import React, { useEffect, useState } from 'react';
import { MapId } from '../../shared/types.ts';
import { MAPS_CATALOG } from '../../shared/maps.ts';

const THUMBNAIL_CACHE = new Map<MapId, string>();

const CUSTOM_MAP_THUMBNAILS: Partial<Record<MapId, string>> = {
  military_base: '/assets/aistudio/image_3f41d67d.png',
  abandoned_city: '/assets/aistudio/image_c877fd88.png',
  desert_outpost: '/assets/aistudio/image_6844cc01.png',
  dense_forest: '/assets/aistudio/image_c23798d0.png',
  snow_base: '/assets/aistudio/image_66b466ae.png',
  army_trench: '/assets/aistudio/image_0d395f7d.png',
  warehouse: '/assets/aistudio/image_7be59735.png',
  destroyed_city: '/assets/aistudio/image_cf4cdc11.png',
  training_ground: '/assets/aistudio/image_b1e73d6e.png',
  underground_bunker: '/assets/aistudio/image_a924c7e3.png',
};

const WIDTH = 480;
const HEIGHT = 270; // Exact 16:9

function drawHorizonGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  innerColor: string,
  outerColor: string
) {
  const g = ctx.createRadialGradient(x, y, 4, x, y, radius);
  g.addColorStop(0, innerColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

function drawGround(ctx: CanvasRenderingContext2D, horizonY: number, topColor: string, bottomColor: string) {
  const g = ctx.createLinearGradient(0, horizonY, 0, HEIGHT);
  g.addColorStop(0, topColor);
  g.addColorStop(1, bottomColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, horizonY, WIDTH, HEIGHT - horizonY);
}

function drawSky(ctx: CanvasRenderingContext2D, horizonY: number, topColor: string, bottomColor: string) {
  const g = ctx.createLinearGradient(0, 0, 0, horizonY);
  g.addColorStop(0, topColor);
  g.addColorStop(1, bottomColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WIDTH, horizonY);
}

function renderMilitaryBase(ctx: CanvasRenderingContext2D) {
  const hy = 152;
  drawSky(ctx, hy, '#2c352d', '#6e7a68');
  drawHorizonGlow(ctx, 355, 130, 190, 'rgba(245, 190, 100, 0.25)', 'rgba(0,0,0,0)');
  drawGround(ctx, hy, '#444d42', '#262b23');

  // Asphalt apron perspective
  ctx.fillStyle = '#333834';
  ctx.beginPath();
  ctx.moveTo(110, hy);
  ctx.lineTo(370, hy);
  ctx.lineTo(470, HEIGHT);
  ctx.lineTo(10, HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Apron tactical lane stripes
  ctx.strokeStyle = 'rgba(235, 179, 52, 0.38)';
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(240, hy + 8);
  ctx.lineTo(240, HEIGHT);
  ctx.stroke();
  ctx.setLineDash([]);

  // Central fortified concrete Bunker B-3
  ctx.fillStyle = '#394038';
  ctx.beginPath();
  ctx.moveTo(148, hy + 12);
  ctx.lineTo(166, hy - 34);
  ctx.lineTo(314, hy - 34);
  ctx.lineTo(332, hy + 12);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#272c26';
  ctx.fillRect(198, hy - 22, 84, 34);
  // Steel blast hatch & warning stripe
  ctx.fillStyle = '#181b18';
  ctx.fillRect(216, hy - 14, 48, 26);
  ctx.fillStyle = '#d97706';
  ctx.fillRect(216, hy - 17, 48, 3);

  // Left & right guard watchtowers
  const drawTower = (tx: number) => {
    ctx.strokeStyle = '#1d221c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tx - 16, hy + 8);
    ctx.lineTo(tx - 9, hy - 58);
    ctx.moveTo(tx + 16, hy + 8);
    ctx.lineTo(tx + 9, hy - 58);
    ctx.moveTo(tx - 13, hy - 20);
    ctx.lineTo(tx + 13, hy - 20);
    ctx.stroke();
    ctx.fillStyle = '#262d25';
    ctx.fillRect(tx - 17, hy - 74, 34, 18);
    ctx.fillStyle = '#181c17';
    ctx.fillRect(tx - 21, hy - 80, 42, 6);
    // Warm tower interior light
    ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
    ctx.fillRect(tx - 10, hy - 69, 20, 6);
  };
  drawTower(72);
  drawTower(408);

  // Searchlight cones
  const beam = ctx.createLinearGradient(72, 85, 210, 175);
  beam.addColorStop(0, 'rgba(253, 224, 130, 0.28)');
  beam.addColorStop(1, 'rgba(253, 224, 130, 0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(72, 85);
  ctx.lineTo(240, 165);
  ctx.lineTo(170, 190);
  ctx.closePath();
  ctx.fill();

  // Foreground concrete jersey barriers
  ctx.fillStyle = '#4e554c';
  ctx.fillRect(36, 215, 76, 22);
  ctx.fillRect(368, 215, 76, 22);
  ctx.fillStyle = '#2f342d';
  ctx.fillRect(36, 232, 76, 5);
  ctx.fillRect(368, 232, 76, 5);
}

function renderAbandonedCity(ctx: CanvasRenderingContext2D) {
  const hy = 158;
  drawSky(ctx, hy, '#2d3336', '#5a6266');
  drawHorizonGlow(ctx, 250, 120, 180, 'rgba(200, 215, 225, 0.16)', 'rgba(0,0,0,0)');
  drawGround(ctx, hy, '#3a3c3d', '#1c1d1e');

  // Distant decaying skyline silhouettes
  const distantBuildings = [
    [15, 62, 58, 96],
    [82, 42, 64, 116],
    [164, 78, 52, 80],
    [262, 50, 68, 108],
    [348, 34, 62, 124],
    [420, 70, 50, 88],
  ];
  ctx.fillStyle = '#2e3235';
  for (const [x, y, w, h] of distantBuildings) {
    ctx.fillRect(x, y, w, h);
  }

  // Left brutalist ruined high-rise
  ctx.fillStyle = '#232629';
  ctx.beginPath();
  ctx.moveTo(16, 26);
  ctx.lineTo(126, 48);
  ctx.lineTo(126, hy + 20);
  ctx.lineTo(16, hy + 20);
  ctx.closePath();
  ctx.fill();

  // Broken window grid
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = (row + col) % 3 === 0 ? '#111315' : '#3a4146';
      ctx.fillRect(28 + col * 22, 58 + row * 20, 14, 12);
    }
  }

  // Right ruined apartment block
  ctx.fillStyle = '#202326';
  ctx.fillRect(342, 32, 124, hy + 18 - 32);
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = row === 2 && col === 1 ? 'rgba(245, 158, 11, 0.35)' : '#121416';
      ctx.fillRect(354 + col * 26, 44 + row * 20, 16, 13);
    }
  }

  // Road perspective & dashed yellow lines
  ctx.fillStyle = '#26282a';
  ctx.beginPath();
  ctx.moveTo(160, hy);
  ctx.lineTo(310, hy);
  ctx.lineTo(410, HEIGHT);
  ctx.lineTo(70, HEIGHT);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(217, 179, 76, 0.4)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  ctx.moveTo(235, hy + 5);
  ctx.lineTo(240, HEIGHT);
  ctx.stroke();
  ctx.setLineDash([]);

  // Fallen concrete beam & abandoned car silhouette
  ctx.fillStyle = '#141517';
  ctx.beginPath();
  ctx.moveTo(118, 224);
  ctx.lineTo(138, 206);
  ctx.lineTo(186, 206);
  ctx.lineTo(202, 224);
  ctx.lineTo(208, 240);
  ctx.lineTo(112, 240);
  ctx.closePath();
  ctx.fill();
}

function renderDesertOutpost(ctx: CanvasRenderingContext2D) {
  const hy = 152;
  drawSky(ctx, hy, '#9c6d41', '#e0c896');
  // Sun disc & bloom
  drawHorizonGlow(ctx, 345, 76, 135, 'rgba(255, 243, 196, 0.72)', 'rgba(224, 200, 150, 0)');
  ctx.fillStyle = '#fff5d1';
  ctx.beginPath();
  ctx.arc(345, 76, 22, 0, Math.PI * 2);
  ctx.fill();

  // Canyon sandstone mesas
  ctx.fillStyle = '#8b623f';
  ctx.beginPath();
  ctx.moveTo(0, hy);
  ctx.lineTo(0, 96);
  ctx.lineTo(70, 90);
  ctx.lineTo(106, 122);
  ctx.lineTo(175, 118);
  ctx.lineTo(212, hy);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#9c7048';
  ctx.beginPath();
  ctx.moveTo(260, hy);
  ctx.lineTo(310, 108);
  ctx.lineTo(420, 100);
  ctx.lineTo(480, 120);
  ctx.lineTo(480, hy);
  ctx.closePath();
  ctx.fill();

  // Dunes foreground
  drawGround(ctx, hy, '#c49a6c', '#9a7147');
  ctx.fillStyle = '#b38858';
  ctx.beginPath();
  ctx.moveTo(0, 185);
  ctx.quadraticCurveTo(160, 158, 310, 198);
  ctx.lineTo(480, 178);
  ctx.lineTo(480, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Tall lattice radar mast
  ctx.strokeStyle = '#3d2c1e';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(314, hy + 10);
  ctx.lineTo(324, 48);
  ctx.lineTo(334, hy + 10);
  ctx.moveTo(317, 122);
  ctx.lineTo(331, 122);
  ctx.moveTo(319, 92);
  ctx.lineTo(329, 92);
  ctx.stroke();
  ctx.fillStyle = '#4a3524';
  ctx.beginPath();
  ctx.arc(324, 48, 12, Math.PI * 0.85, Math.PI * 1.9);
  ctx.fill();

  // Olive canvas supply tent & sandbag redoubt
  ctx.fillStyle = '#5c5838';
  ctx.beginPath();
  ctx.moveTo(92, 186);
  ctx.lineTo(132, 148);
  ctx.lineTo(212, 148);
  ctx.lineTo(234, 186);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3e3b25';
  ctx.fillRect(142, 162, 26, 24);

  // Sandbag wall foreground
  ctx.fillStyle = '#ab8857';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.roundRect(260 + i * 32, 206, 30, 12, 5);
    ctx.roundRect(274 + i * 30, 217, 29, 12, 5);
    ctx.fill();
  }
}

function renderDenseForest(ctx: CanvasRenderingContext2D) {
  const hy = 158;
  drawSky(ctx, hy, '#253128', '#4d5d4d');
  drawHorizonGlow(ctx, 220, 95, 220, 'rgba(186, 218, 178, 0.25)', 'rgba(0,0,0,0)');
  drawGround(ctx, hy, '#2b382d', '#151d16');

  const drawPine = (px: number, baseY: number, h: number, w: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(px - 3, baseY - h * 0.22, 6, h * 0.22);
    for (let tier = 0; tier < 3; tier++) {
      const ty = baseY - h * (0.2 + tier * 0.25);
      const tw = w * (1 - tier * 0.22);
      const th = h * 0.36;
      ctx.beginPath();
      ctx.moveTo(px, ty - th);
      ctx.lineTo(px + tw / 2, ty);
      ctx.lineTo(px - tw / 2, ty);
      ctx.closePath();
      ctx.fill();
    }
  };

  // Back misty pines
  for (let x = 20; x < 480; x += 36) {
    drawPine(x + (x % 7), hy + 6, 95 + (x % 30), 42, '#2a382c');
  }

  // Diagonal volumetric sunbeams
  const ray = ctx.createLinearGradient(140, 0, 280, 220);
  ray.addColorStop(0, 'rgba(215, 238, 205, 0.16)');
  ray.addColorStop(1, 'rgba(215, 238, 205, 0)');
  ctx.fillStyle = ray;
  ctx.beginPath();
  ctx.moveTo(120, 0);
  ctx.lineTo(205, 0);
  ctx.lineTo(340, HEIGHT);
  ctx.lineTo(210, HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Mid pines
  for (let x = 34; x < 460; x += 58) {
    if (x > 180 && x < 290) continue; // Clearing for cabin
    drawPine(x, hy + 26, 125 + (x % 25), 56, '#1a251c');
  }

  // Timber ranger cabin with warm amber window glow
  ctx.fillStyle = '#261e17';
  ctx.fillRect(198, 134, 86, 46);
  ctx.beginPath();
  ctx.moveTo(188, 136);
  ctx.lineTo(241, 108);
  ctx.lineTo(294, 136);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(216, 148, 16, 14);
  ctx.fillRect(250, 148, 16, 14);

  // Foreground mossy boulders & trees
  drawPine(32, 236, 180, 74, '#0f1610');
  drawPine(448, 240, 190, 78, '#0f1610');
  ctx.fillStyle = '#2d392e';
  ctx.beginPath();
  ctx.ellipse(122, 226, 36, 18, 0, 0, Math.PI * 2);
  ctx.fill();
}

function renderSnowBase(ctx: CanvasRenderingContext2D) {
  const hy = 152;
  drawSky(ctx, hy, '#5d748c', '#b0c2d4');
  // Jagged glacial mountains
  ctx.fillStyle = '#7b92a8';
  ctx.beginPath();
  ctx.moveTo(0, hy);
  ctx.lineTo(68, 86);
  ctx.lineTo(138, 118);
  ctx.lineTo(216, 72);
  ctx.lineTo(296, 112);
  ctx.lineTo(378, 80);
  ctx.lineTo(480, 124);
  ctx.lineTo(480, hy);
  ctx.closePath();
  ctx.fill();

  // Snow drifts ground
  drawGround(ctx, hy, '#d6e2eb', '#9fb3c5');

  // Twin geodesic arctic radar domes
  const drawDome = (cx: number, cy: number, r: number) => {
    ctx.fillStyle = '#e7f0f7';
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, 0);
    ctx.moveTo(cx - r * 0.7, cy - r * 0.6);
    ctx.lineTo(cx + r * 0.7, cy - r * 0.6);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    // Red aviation beacon
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(cx, cy - r - 3, 2.5, 0, Math.PI * 2);
    ctx.fill();
  };
  drawDome(150, hy + 12, 34);
  drawDome(245, hy + 18, 26);

  // Frosted blue arctic shipping containers
  ctx.fillStyle = '#2d4b6e';
  ctx.fillRect(306, 146, 116, 46);
  ctx.fillStyle = '#dce7f0';
  ctx.fillRect(306, 142, 116, 6); // snow cap
  ctx.fillStyle = '#385d87';
  for (let x = 314; x < 414; x += 12) {
    ctx.fillRect(x, 152, 4, 34);
  }

  // Blizzard diagonal snow streaks
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 38; i++) {
    const sx = (i * 47) % WIDTH;
    const sy = (i * 29) % HEIGHT;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - 18, sy + 10);
    ctx.stroke();
  }
}

function renderArmyTrench(ctx: CanvasRenderingContext2D) {
  const hy = 114;
  drawSky(ctx, hy, '#3d342b', '#6e6255');
  drawHorizonGlow(ctx, 240, 108, 175, 'rgba(245, 165, 90, 0.25)', 'rgba(0,0,0,0)');
  drawGround(ctx, hy, '#4a3e32', '#261f18');

  // Barbed wire X-stakes along No Man's Land rim
  ctx.strokeStyle = '#1e1915';
  ctx.lineWidth = 2;
  for (let x = 40; x <= 440; x += 66) {
    if (x > 175 && x < 305) continue;
    ctx.beginPath();
    ctx.moveTo(x - 10, hy + 6);
    ctx.lineTo(x + 10, hy - 14);
    ctx.moveTo(x + 10, hy + 6);
    ctx.lineTo(x - 10, hy - 14);
    ctx.stroke();
  }
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, hy - 4);
  ctx.lineTo(WIDTH, hy - 4);
  ctx.stroke();

  // Deep central V-trench perspective
  ctx.fillStyle = '#1c1712';
  ctx.beginPath();
  ctx.moveTo(212, hy + 6);
  ctx.lineTo(268, hy + 6);
  ctx.lineTo(420, HEIGHT);
  ctx.lineTo(60, HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Left & Right earthen/corrugated trench walls
  ctx.fillStyle = '#3b3026';
  ctx.beginPath();
  ctx.moveTo(0, hy + 20);
  ctx.lineTo(212, hy + 6);
  ctx.lineTo(148, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#332920';
  ctx.beginPath();
  ctx.moveTo(WIDTH, hy + 20);
  ctx.lineTo(268, hy + 6);
  ctx.lineTo(332, HEIGHT);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Timber duckboards on trench floor
  ctx.fillStyle = '#634f3b';
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const y = hy + 20 + t * (HEIGHT - hy - 26);
    const halfW = 14 + t * 72;
    ctx.fillRect(240 - halfW, y, halfW * 2, 4 + t * 5);
  }
}

function renderWarehouse(ctx: CanvasRenderingContext2D) {
  // Vaulted indoor industrial ceiling
  ctx.fillStyle = '#1a1d20';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Back wall
  ctx.fillStyle = '#292e33';
  ctx.fillRect(90, 56, 300, 126);

  // Concrete floor
  ctx.fillStyle = '#24272b';
  ctx.beginPath();
  ctx.moveTo(90, 182);
  ctx.lineTo(390, 182);
  ctx.lineTo(480, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Overhead steel cross-trusses & gantry crane beam
  ctx.strokeStyle = '#3e444b';
  ctx.lineWidth = 3;
  for (const y of [22, 48]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WIDTH, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#b45309';
  ctx.fillRect(0, 56, WIDTH, 8); // amber crane beam

  // 3 overhead sodium lights casting volumetric cones
  for (const lx of [120, 240, 360]) {
    const cone = ctx.createLinearGradient(lx, 48, lx, 240);
    cone.addColorStop(0, 'rgba(251, 191, 36, 0.34)');
    cone.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(lx - 10, 48);
    ctx.lineTo(lx + 10, 48);
    ctx.lineTo(lx + 72, 248);
    ctx.lineTo(lx - 72, 248);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(lx - 12, 45, 24, 5);
  }

  // Left steel pallet racks + wooden crates
  ctx.fillStyle = '#475569';
  ctx.fillRect(28, 72, 108, 132);
  ctx.fillStyle = '#1e2328';
  ctx.fillRect(36, 80, 92, 50);
  ctx.fillRect(36, 140, 92, 54);
  ctx.fillStyle = '#855f38';
  ctx.fillRect(46, 94, 34, 34);
  ctx.fillRect(86, 152, 36, 40);

  // Right stacked shipping containers
  ctx.fillStyle = '#7f2c2c';
  ctx.fillRect(326, 140, 128, 66);
  ctx.fillStyle = '#294866';
  ctx.fillRect(334, 88, 114, 52);
}

function renderDestroyedCity(ctx: CanvasRenderingContext2D) {
  const hy = 156;
  drawSky(ctx, hy, '#2e2a2b', '#5c5758');
  drawHorizonGlow(ctx, 180, 140, 175, 'rgba(234, 88, 12, 0.28)', 'rgba(0,0,0,0)');
  drawGround(ctx, hy, '#363334', '#1b1a1b');

  // Rising dark smoke plume
  ctx.fillStyle = 'rgba(24, 22, 23, 0.65)';
  ctx.beginPath();
  ctx.moveTo(155, hy);
  ctx.quadraticCurveTo(175, 95, 145, 36);
  ctx.lineTo(205, 0);
  ctx.lineTo(240, 0);
  ctx.quadraticCurveTo(215, 86, 185, hy);
  ctx.closePath();
  ctx.fill();

  // Left shattered building with jagged missing corner
  ctx.fillStyle = '#262425';
  ctx.beginPath();
  ctx.moveTo(20, 28);
  ctx.lineTo(132, 48);
  ctx.lineTo(106, 98);
  ctx.lineTo(148, 128);
  ctx.lineTo(148, hy + 22);
  ctx.lineTo(20, hy + 22);
  ctx.closePath();
  ctx.fill();

  // Right shattered concrete pillars
  ctx.fillStyle = '#222021';
  ctx.fillRect(326, 56, 32, 122);
  ctx.fillRect(382, 40, 42, 138);
  ctx.fillStyle = '#383435';
  ctx.fillRect(320, 112, 116, 10);

  // Fallen girder diagonal
  ctx.strokeStyle = '#141314';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(118, 222);
  ctx.lineTo(278, 166);
  ctx.stroke();

  // Artillery crater & rubble foreground
  ctx.fillStyle = '#181617';
  ctx.beginPath();
  ctx.ellipse(252, 218, 72, 20, 0, 0, Math.PI * 2);
  ctx.fill();
}

function renderTrainingGround(ctx: CanvasRenderingContext2D) {
  const hy = 148;
  drawSky(ctx, hy, '#4b5849', '#7a8576');
  drawHorizonGlow(ctx, 240, 125, 200, 'rgba(235, 240, 215, 0.2)', 'rgba(0,0,0,0)');
  drawGround(ctx, hy, '#454d42', '#2f352d');

  // Concrete firing lane lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(175, hy);
  ctx.lineTo(80, HEIGHT);
  ctx.moveTo(240, hy);
  ctx.lineTo(240, HEIGHT);
  ctx.moveTo(305, hy);
  ctx.lineTo(400, HEIGHT);
  ctx.stroke();

  // Modular plywood shoot-house bays
  ctx.fillStyle = '#8b6f47';
  ctx.fillRect(54, 116, 110, 56);
  ctx.fillStyle = '#6f5634';
  ctx.fillRect(88, 132, 28, 40);

  // Wooden observation tower right
  ctx.fillStyle = '#3b3328';
  ctx.fillRect(366, 74, 52, 28);
  ctx.fillRect(374, 102, 6, 70);
  ctx.fillRect(404, 102, 6, 70);

  // Pop-up silhouette targets downrange
  for (const [tx, ty, s] of [
    [182, 166, 0.75],
    [244, 174, 0.9],
    [306, 164, 0.72],
  ]) {
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(tx, ty - 14 * s, 6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(tx - 10 * s, ty - 7 * s, 20 * s, 22 * s);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(tx, ty + 2 * s, 3.5 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Range sandbag firing bench foreground
  ctx.fillStyle = '#9c8359';
  ctx.fillRect(18, 224, 150, 26);
  ctx.fillRect(312, 224, 150, 26);
}

function renderUndergroundBunker(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#121417';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Ribbed concrete vault perspective walls
  ctx.fillStyle = '#1f242a';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(135, 62);
  ctx.lineTo(135, 198);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(WIDTH, 0);
  ctx.lineTo(345, 62);
  ctx.lineTo(345, 198);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Floor concrete wet reflection slab
  ctx.fillStyle = '#181c20';
  ctx.beginPath();
  ctx.moveTo(135, 198);
  ctx.lineTo(345, 198);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Perspective vault ribs
  ctx.strokeStyle = '#2d333b';
  ctx.lineWidth = 5;
  for (const inset of [35, 78, 114]) {
    const top = inset * 0.52;
    const bottom = HEIGHT - inset * 0.62;
    ctx.strokeRect(inset, top, WIDTH - inset * 2, bottom - top);
  }

  // Cyan overhead fluorescent strip & floor reflection
  ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
  ctx.fillRect(195, 18, 90, 5);
  ctx.fillRect(205, 44, 70, 4);
  const floorGlow = ctx.createLinearGradient(240, 195, 240, HEIGHT);
  floorGlow.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
  floorGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = floorGlow;
  ctx.fillRect(150, 198, 180, 72);

  // Iconic circular/octagonal Vault-07 steel blast door
  ctx.fillStyle = '#2c3239';
  ctx.fillRect(160, 74, 160, 124);
  ctx.fillStyle = '#3b424c';
  ctx.beginPath();
  ctx.arc(240, 138, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(240, 138, 34, 0, Math.PI * 2);
  ctx.stroke();

  // Keypad lock panel glow
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(328, 126, 14, 22);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(331, 130, 8, 5);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(331, 138, 8, 6);
}

function drawPreviewScene(ctx: CanvasRenderingContext2D, mapId: MapId) {
  switch (mapId) {
    case 'military_base':
      renderMilitaryBase(ctx);
      break;
    case 'abandoned_city':
      renderAbandonedCity(ctx);
      break;
    case 'desert_outpost':
      renderDesertOutpost(ctx);
      break;
    case 'dense_forest':
      renderDenseForest(ctx);
      break;
    case 'snow_base':
      renderSnowBase(ctx);
      break;
    case 'army_trench':
      renderArmyTrench(ctx);
      break;
    case 'warehouse':
      renderWarehouse(ctx);
      break;
    case 'destroyed_city':
      renderDestroyedCity(ctx);
      break;
    case 'training_ground':
      renderTrainingGround(ctx);
      break;
    case 'underground_bunker':
      renderUndergroundBunker(ctx);
      break;
  }

  // Subtle tactical scanline + edge vignette
  ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
  for (let y = 0; y < HEIGHT; y += 4) {
    ctx.fillRect(0, y, WIDTH, 1);
  }
  const vig = ctx.createRadialGradient(
    WIDTH * 0.5,
    HEIGHT * 0.45,
    WIDTH * 0.25,
    WIDTH * 0.5,
    HEIGHT * 0.5,
    WIDTH * 0.68
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.52)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

function getOrGenerateThumbnail(mapId: MapId): string | null {
  const cached = THUMBNAIL_CACHE.get(mapId);
  if (cached) return cached;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    drawPreviewScene(ctx, mapId);
    const dataUrl = canvas.toDataURL('image/png');
    THUMBNAIL_CACHE.set(mapId, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

interface MapPreviewThumbnailProps {
  mapId: MapId;
  isSelected: boolean;
  isLeading: boolean;
  compact?: boolean;
}

export const MapPreviewThumbnail: React.FC<MapPreviewThumbnailProps> = ({
  mapId,
  isSelected,
  isLeading,
  compact = false,
}) => {
  const customImage = CUSTOM_MAP_THUMBNAILS[mapId] ?? null;
  const [src, setSrc] = useState<string | null>(() => customImage ?? THUMBNAIL_CACHE.get(mapId) ?? null);
  const meta = MAPS_CATALOG[mapId];

  useEffect(() => {
    if (customImage) {
      setSrc(customImage);
    } else {
      setSrc(getOrGenerateThumbnail(mapId));
    }
  }, [mapId, customImage]);

  return (
    <div
      className={`relative w-full rounded-xl overflow-hidden border transition-colors ${
        compact ? 'h-[66px] mb-1' : 'aspect-video mb-1.5'
      } ${
        isSelected
          ? 'border-amber-400/70'
          : isLeading
          ? 'border-emerald-400/50'
          : 'border-white/10'
      }`}
      style={{
        background: `linear-gradient(180deg, ${meta.skyColor} 0%, ${meta.fogColor} 58%, ${meta.groundColor} 100%)`,
      }}
    >
      {src && (
        <img
          src={src}
          alt={meta.name}
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-full h-full object-cover block"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/15 pointer-events-none" />
      {(isLeading || isSelected) && (
        <div className="absolute bottom-1 right-1.5 flex items-center gap-1.5 text-[9px] font-mono font-bold tracking-wider uppercase pointer-events-none">
          {isSelected && <span className="text-amber-300">YOUR VOTE</span>}
          {isSelected && isLeading && <span className="text-neutral-400">/</span>}
          {isLeading && <span className="text-emerald-300">LEADING</span>}
        </div>
      )}
    </div>
  );
};
