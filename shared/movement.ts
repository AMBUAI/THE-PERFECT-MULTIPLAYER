export interface HorizontalVec2 {
  x: number;
  z: number;
}

/**
 * Returns the camera horizontal forward unit vector matching Three.js YXZ Euler (pitch, yaw, roll),
 * where local camera forward is (0, 0, -1).
 */
export function getForwardVectorFromYaw(yaw: number): HorizontalVec2 {
  return {
    x: -Math.sin(yaw),
    z: -Math.cos(yaw),
  };
}

/**
 * Returns the camera horizontal right unit vector matching Three.js YXZ Euler (pitch, yaw, roll),
 * where local camera right is (+1, 0, 0).
 */
export function getRightVectorFromYaw(yaw: number): HorizontalVec2 {
  return {
    x: Math.cos(yaw),
    z: -Math.sin(yaw),
  };
}

/**
 * Computes normalized horizontal movement direction from (forward, strafe) inputs and camera yaw.
 * forward > 0 (W / mobile joystick UP) moves along camera forward (-sin(yaw), -cos(yaw)).
 * forward < 0 (S / mobile joystick DOWN) moves backward (+sin(yaw), +cos(yaw)).
 * strafe  > 0 (D / mobile joystick RIGHT) moves right (+cos(yaw), -sin(yaw)).
 * strafe  < 0 (A / mobile joystick LEFT) moves left (-cos(yaw), +sin(yaw)).
 */
export function computeHorizontalMoveVector(
  yaw: number,
  forward: number,
  strafe: number
): HorizontalVec2 {
  const f = Number.isFinite(forward) ? Math.max(-1, Math.min(1, forward)) : 0;
  const s = Number.isFinite(strafe) ? Math.max(-1, Math.min(1, strafe)) : 0;
  const magSq = f * f + s * s;
  const scale = magSq > 1 ? 1 / Math.sqrt(magSq) : 1;
  const nf = f * scale;
  const ns = s * scale;

  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  return {
    x: ns * cosY - nf * sinY,
    z: -ns * sinY - nf * cosY,
  };
}
