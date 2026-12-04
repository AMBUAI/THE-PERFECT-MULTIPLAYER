export type AnimationCategory =
  | 'idle'
  | 'movement'
  | 'combat'
  | 'reactions'
  | 'death'
  | 'other';

export type SoldierAnimState =
  | 'idle'
  | 'walk'
  | 'sprint'
  | 'crouch'
  | 'jump'
  | 'prone';

export type AnimationFormat = 'fbx' | 'glb';
export type AnimationLoopMode = 'repeat' | 'once';

export interface AnimationAssetEntry {
  id: string;
  name: string;
  category: AnimationCategory;
  state: SoldierAnimState;
  url: string;
  sourceUrl?: string;
  format: AnimationFormat;
  embeddedClipIndex?: number;
  loopMode: AnimationLoopMode;
  clampWhenFinished: boolean;
  priority: number;
  fadeIn: number;
  fadeOut: number;
  preservePelvisY: boolean;
  stripRootXZ: boolean;
  fps?: number;
  durationSec?: number;
  sourceConvention: string;
  status: 'integrated' | 'incompatible' | 'missing_source';
}

export interface RetargetedAnimationMeta {
  id: string;
  name: string;
  category: AnimationCategory;
  state: SoldierAnimState;
  url: string;
  format: AnimationFormat;
  duration: number;
  mappedBones: number;
  totalSourceBones: number;
  trackCount: number;
  loopMode: AnimationLoopMode;
  clampWhenFinished: boolean;
  fadeIn: number;
  fadeOut: number;
  priority: number;
  pelvisDropOffsetY: number;
  compatible: boolean;
  reason?: string;
}

export const ANIMATION_DIRECTORIES: Readonly<Record<AnimationCategory, string>> = {
  idle: '/models/animations/idle',
  movement: '/models/animations/movement',
  combat: '/models/animations/combat',
  reactions: '/models/animations/reactions',
  death: '/models/animations/death',
  other: '/models/animations/other',
};

/**
 * Registry of verified character animation assets present in the workspace.
 * Additional Mixamo FBX animations added under /public/models/animations/{category}/
 * can be registered here for automatic retargeting onto soldier_full_tactical_gear.glb.
 */
export const MIXAMO_ANIMATION_REGISTRY: ReadonlyArray<AnimationAssetEntry> = [
  {
    id: 'crouch_alert',
    name: 'Crouch_Alert',
    category: 'movement',
    state: 'crouch',
    url: '/models/characters/soldier_crouched_alert_anim.glb',
    format: 'glb',
    embeddedClipIndex: 0,
    loopMode: 'repeat',
    clampWhenFinished: false,
    priority: 3,
    fadeIn: 0.12,
    fadeOut: 0.12,
    preservePelvisY: false,
    stripRootXZ: true,
    fps: 30,
    durationSec: 2.533,
    sourceConvention: 'Mixamo_Numbered_GLB',
    status: 'integrated',
  },
  {
    id: 'jump_up',
    name: 'Jump_Up',
    category: 'movement',
    state: 'jump',
    url: '/models/animations/movement/jump_up.fbx',
    sourceUrl: 'https://jump-up-lake.vercel.app/jump%20up.fbx',
    format: 'fbx',
    embeddedClipIndex: 0,
    loopMode: 'once',
    clampWhenFinished: true,
    priority: 4,
    fadeIn: 0.07,
    fadeOut: 0.14,
    preservePelvisY: true,
    stripRootXZ: true,
    fps: 30,
    durationSec: 0.5333,
    sourceConvention: 'Mixamo_FBX_NoSkin',
    status: 'integrated',
  },
];
