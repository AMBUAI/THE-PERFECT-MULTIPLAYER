import React, { useState, useRef, useEffect } from 'react';
import {
  Crosshair,
  ShieldAlert,
  Eye,
  RotateCcw,
  MessageSquare,
  Users,
  Cross,
  Bomb,
  Sword,
  Wifi,
  X,
  Target,
  Maximize2,
  KeyRound,
  CreditCard,
  PackageOpen,
  Utensils,
  Zap,
  VolumeX,
  Volume2,
  Edit3,
  Check,
} from 'lucide-react';
import { PlayerNetworkState, WeaponData, MapId, LootRarity, WeaponOfferPrompt, ThrowableType } from '../../shared/types.ts';
import {
  WEAPON_CATALOG,
  FOOD_CATALOG,
  ATTACHMENT_CATALOG,
  getValidSlotsForWeapon,
} from '../../shared/weapons.ts';
import { MAPS_CATALOG } from '../../shared/maps.ts';
import { getMapLayout, getSpiralConfig } from '../../shared/mapLayouts.ts';
import { MinecraftHotbar } from './MinecraftHotbar.tsx';
import { BackpackFocusCategory } from './BackpackModal.tsx';
import { ItemThumbnail } from './ItemThumbnail.tsx';
import { getRarityTheme } from '../game/ItemIconRegistry.ts';
import {
  HUD_LAYOUT_STORAGE_KEY,
  HUD_OPACITY_STORAGE_KEY,
  loadHudButtonSizes,
  loadHudLayout,
} from './HudEditorModal.tsx';

const DEFAULT_QUICK_MESSAGES = ['Need Backup', 'Vault Open!', 'Nice Shot', 'Watch Flank', 'GG'];
const QUICK_MSGS_STORAGE_KEY = 'tpm_quick_msgs';

function loadQuickMessages(): string[] {
  try {
    const raw = localStorage.getItem(QUICK_MSGS_STORAGE_KEY);
    if (!raw) return DEFAULT_QUICK_MESSAGES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const cleaned = parsed
        .map((s) => (typeof s === 'string' ? s.trim().slice(0, 28) : ''))
        .filter(Boolean)
        .slice(0, 6);
      if (cleaned.length > 0) return cleaned;
    }
  } catch {
    // ignore invalid JSON
  }
  return DEFAULT_QUICK_MESSAGES;
}

interface HUDProps {
  playerState: PlayerNetworkState | null;
  equippedWeaponId?: string;
  mapId: MapId;
  remainingSeconds: number;
  ping: number;
  isThirdPerson: boolean;
  isAiming?: boolean;
  flashIntensity?: number;
  selectedThrowableType?: ThrowableType;
  onCycleThrowableType?: () => void;
  isPracticeMode?: boolean;
  onResetPractice?: () => void;
  enemyMarkers?: Array<{ id: string; name: string; health: number; x: number; y: number; dist: number }>;
  subtitleBanner?: string | null;
  onToggleCamera: () => void;
  onFire: () => void;
  onFireStart?: () => void;
  onFireEnd?: () => void;
  onAim: (aiming: boolean) => void;
  onReload: () => void;
  onJump: () => void;
  onSlide?: () => void;
  onCrouch: () => void;
  onProne: () => void;
  onMelee: () => void;
  onGrenade: () => void;
  onMedkit: () => void;
  onFood?: () => void;
  onSwitchSlot: (slot: number) => void;
  onInteract: () => void;
  nearbyInteraction: { prompt: string; targetId: string } | null;
  hitMarker: boolean;
  isHeadshotMarker: boolean;
  killFeed: Array<{ killer: string; victim: string; weapon: string; isHeadshot: boolean }>;
  onOpenScoreboard: () => void;
  onOpenPause: () => void;
  onOpenBackpack?: (focusCategory?: BackpackFocusCategory) => void;
  onSendChat: (text: string) => void;
  chatMessages: Array<{ sender: string; senderId?: string; senderCode?: string; text: string; time: number }>;
  roomMode?: 'quick' | 'private';
  onTouchAim: (dx: number, dy: number) => void;
  onMoveInput: (forward: number, strafe: number) => void;
  onReturnToGame?: () => void;
  lootToast?: { message: string; rarity?: LootRarity; items: string[] } | null;
  weaponOffer?: WeaponOfferPrompt | null;
  onAcceptWeaponOffer?: (slot: number) => void;
  onDismissWeaponOffer?: () => void;
  compact?: boolean;
}

const THROWABLE_LABELS: Record<ThrowableType, string> = {
  frag: 'FRAG',
  smoke: 'SMKE',
  flash: 'FLSH',
  molotov: 'MOLY',
};

export const HUD: React.FC<HUDProps> = ({
  playerState,
  equippedWeaponId,
  mapId,
  remainingSeconds,
  ping,
  isThirdPerson,
  isAiming = false,
  flashIntensity = 0,
  selectedThrowableType = 'frag',
  onCycleThrowableType,
  isPracticeMode = false,
  onResetPractice,
  enemyMarkers = [],
  subtitleBanner = null,
  onToggleCamera,
  onFire,
  onFireStart,
  onFireEnd,
  onAim,
  onReload,
  onJump,
  onSlide,
  onCrouch,
  onProne,
  onGrenade,
  onMedkit,
  onFood,
  onSwitchSlot,
  onInteract,
  nearbyInteraction,
  hitMarker,
  isHeadshotMarker,
  killFeed,
  onOpenScoreboard,
  onOpenPause,
  onOpenBackpack,
  onSendChat,
  chatMessages,
  roomMode,
  onTouchAim,
  onMoveInput,
  onReturnToGame,
  lootToast,
  weaponOffer,
  onAcceptWeaponOffer,
  onDismissWeaponOffer,
  compact = false,
}) => {
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [isAimingHeld, setIsAimingHeld] = useState(false);
  const [mutedSenders, setMutedSenders] = useState<Set<string>>(() => new Set());
  const [quickMsgs, setQuickMsgs] = useState<string[]>(() => loadQuickMessages());
  const [editingQuickMsgs, setEditingQuickMsgs] = useState(false);
  const [quickMsgsDraft, setQuickMsgsDraft] = useState('');
  const chatInputRef = useRef<HTMLInputElement>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement>(null);

  // Virtual Joystick state
  const joystickRef = useRef<HTMLDivElement>(null);
  const [joystickPos, setJoystickPos] = useState({ x: 0, y: 0 });
  const [joystickSprinting, setJoystickSprinting] = useState(false);
  const touchIdRef = useRef<number | null>(null);
  const joyCenterRef = useRef({ x: 0, y: 0 });
  const joyRadiusRef = useRef(44);

  // Right side aim touch handlers
  const aimTouchIdRef = useRef<number | null>(null);
  const lastAimTouchRef = useRef({ x: 0, y: 0 });
  const adsTouchStartRef = useRef<number>(0);
  const wasAimingBeforeTouchRef = useRef<boolean>(false);

  const effectiveAiming = isAiming || isAimingHeld;

  // Focus management for chat to never trap the user
  useEffect(() => {
    if (chatOpen && chatInputRef.current) {
      chatInputRef.current.focus();
    }
  }, [chatOpen]);

  const handleCloseChat = () => {
    setChatOpen(false);
    setChatInput('');
    if (chatInputRef.current) {
      chatInputRef.current.blur();
    }
    if (onReturnToGame) {
      onReturnToGame();
    }
  };

  const handleJoystickTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (touchIdRef.current !== null) return;
    const touch = e.changedTouches[0];
    touchIdRef.current = touch.identifier;

    if (joystickRef.current) {
      const rect = joystickRef.current.getBoundingClientRect();
      joyCenterRef.current = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
      joyRadiusRef.current = Math.max(24, rect.width * 0.42);
    }
  };

  const handleJoystickTouchMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    const maxR = joyRadiusRef.current || 44;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier === touchIdRef.current) {
        const dx = touch.clientX - joyCenterRef.current.x;
        const dy = touch.clientY - joyCenterRef.current.y;
        const dist = Math.min(maxR, Math.sqrt(dx * dx + dy * dy));
        const angle = Math.atan2(dy, dx);

        const clampedX = Math.cos(angle) * dist;
        const clampedY = Math.sin(angle) * dist;
        setJoystickPos({ x: clampedX, y: clampedY });

        // Forward: -Y in screen space is +forward in 3D
        const forward = -(clampedY / maxR);
        const strafe = clampedX / maxR;
        setJoystickSprinting(forward >= 0.85 && !effectiveAiming);
        onMoveInput(forward, strafe);
      }
    }
  };

  const handleJoystickTouchEnd = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === touchIdRef.current) {
        touchIdRef.current = null;
        setJoystickPos({ x: 0, y: 0 });
        setJoystickSprinting(false);
        onMoveInput(0, 0);
      }
    }
  };

  const handleAimZoneTouchStart = (e: React.TouchEvent) => {
    if (aimTouchIdRef.current !== null) return;
    const touch = e.changedTouches[0];
    aimTouchIdRef.current = touch.identifier;
    lastAimTouchRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleAimZoneTouchMove = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier === aimTouchIdRef.current) {
        const dx = touch.clientX - lastAimTouchRef.current.x;
        const dy = touch.clientY - lastAimTouchRef.current.y;
        lastAimTouchRef.current = { x: touch.clientX, y: touch.clientY };
        onTouchAim(dx, dy);
      }
    }
  };

  const handleAimZoneTouchEnd = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === aimTouchIdRef.current) {
        aimTouchIdRef.current = null;
      }
    }
  };

  const activeWeaponId = equippedWeaponId || playerState?.weaponId || 'm4a1';
  const currentWep: WeaponData = WEAPON_CATALOG[activeWeaponId] || WEAPON_CATALOG['m4a1'];

  const mins = Math.max(0, Math.floor(remainingSeconds / 60));
  const secs = Math.max(0, Math.floor(remainingSeconds % 60));
  const timeFormatted = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;

  const currentMap = MAPS_CATALOG[mapId] || MAPS_CATALOG['military_base'];
  const health = playerState?.health ?? 100;
  const isLowHealth = health > 0 && health <= 30;
  const isMelee = currentWep.category === 'melee';
  const isSniper = currentWep.category === 'sniper';
  const foodCount = playerState?.foodCount ?? playerState?.foodQueue?.length ?? 0;
  const nextFoodId = playerState?.nextFoodId || playerState?.foodQueue?.[0];
  const nextFoodDef = nextFoodId ? FOOD_CATALOG[nextFoodId] : undefined;
  const buffRemainingSec =
    playerState?.foodBuffUntil && playerState.foodBuffUntil > Date.now()
      ? Math.ceil((playerState.foodBuffUntil - Date.now()) / 1000)
      : 0;
  const activeAttachments = playerState?.activeAttachments || [];
  const selectedThrowableCount =
    playerState?.throwables?.[selectedThrowableType] ??
    (selectedThrowableType === 'frag' ? playerState?.grenades ?? 0 : 0);
  const rotateMinimap = localStorage.getItem('tpm_minimap_rotate') === 'true';
  const showSubtitles = localStorage.getItem('tpm_subtitles') !== 'false';
  const colorblindMode = localStorage.getItem('tpm_colorblind') || 'none';
  const hudScale = localStorage.getItem('tpm_hud_scale') || '100';
  const hudScaleNum = hudScale === '85' ? 0.85 : hudScale === '115' ? 1.15 : 1;
  const leftHandFire = localStorage.getItem('tpm_hud_left_fire') === 'true';
  const hudLayout = loadHudLayout();
  const buttonSizes = loadHudButtonSizes();
  const hasCustomLayout = !!localStorage.getItem(HUD_LAYOUT_STORAGE_KEY);
  const hudOpacityParsed = parseInt(localStorage.getItem(HUD_OPACITY_STORAGE_KEY) || '100', 10);
  const hudOpacityRatio = (Number.isNaN(hudOpacityParsed) ? 100 : Math.max(35, Math.min(100, hudOpacityParsed))) / 100;
  const highContrast = localStorage.getItem('tpm_high_contrast') === 'true';
  const reducedMotion = localStorage.getItem('tpm_reduced_motion') === 'true';
  const hcBorder = highContrast ? 'border-white/75 border-2' : 'border-white/10';

  const getClusterStyle = (id: keyof typeof hudLayout): React.CSSProperties => {
    const cfg = hudLayout[id];
    const effectiveScale = hasCustomLayout ? cfg.scale : hudScaleNum;
    const hasTransform = cfg.offsetX !== 0 || cfg.offsetY !== 0 || effectiveScale !== 1;
    return {
      opacity: hudOpacityRatio,
      transform: hasTransform ? `translate(${cfg.offsetX}px, ${cfg.offsetY}px) scale(${effectiveScale})` : undefined,
    };
  };

  const toggleMuteSender = (senderKey: string) => {
    setMutedSenders((prev) => {
      const next = new Set(prev);
      if (next.has(senderKey)) next.delete(senderKey);
      else next.add(senderKey);
      return next;
    });
  };

  const hudFilterStyle =
    colorblindMode === 'deuteranopia'
      ? 'hue-rotate(-14deg) saturate(1.15)'
      : colorblindMode === 'protanopia'
      ? 'hue-rotate(16deg) contrast(1.06)'
      : colorblindMode === 'tritanopia'
      ? 'hue-rotate(115deg) saturate(1.08)'
      : undefined;

  // Render Circular Tactical Minimap (North-up or Heading-up based on settings)
  useEffect(() => {
    const canvas = minimapCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const cx = size / 2;
    const cy = size / 2;
    const scale = 0.85; // px per meter (~58m visibility radius)

    const px = playerState?.x ?? 0;
    const pz = playerState?.z ?? 0;
    const yaw = playerState?.yaw ?? 0;
    const layout = getMapLayout(mapId, false);

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 1, 0, Math.PI * 2);
    ctx.clip();

    // Base ground
    ctx.fillStyle = '#0c120e';
    ctx.fillRect(0, 0, size, size);

    // Subtle radar rings
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, cx * 0.45, 0, Math.PI * 2);
    ctx.arc(cx, cy, cx * 0.82, 0, Math.PI * 2);
    ctx.stroke();

    if (rotateMinimap) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(yaw);
      ctx.translate(-cx, -cy);
    }

    const toX = (wx: number) => cx + (wx - px) * scale;
    const toY = (wz: number) => cy + (wz - pz) * scale;

    // Compound perimeter outline
    const he = layout.halfExtent;
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(toX(-he), toY(-he), he * 2 * scale, he * 2 * scale);

    // Dynamic Map Roadways & Lanes
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    for (const road of layout.roads) {
      ctx.save();
      ctx.translate(toX(road.x), toY(road.z));
      if (road.rotY) ctx.rotate(-road.rotY);
      ctx.fillRect((-road.w * scale) / 2, (-road.d * scale) / 2, road.w * scale, road.d * scale);
      ctx.restore();
    }

    // Helipad plaza circle (when present)
    if (layout.helipadCenter) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.beginPath();
      ctx.arc(toX(layout.helipadCenter.x), toY(layout.helipadCenter.z), 9 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Bunker Vault Footprint
    const bb = layout.bunkerBounds;
    ctx.fillStyle = 'rgba(245, 158, 11, 0.24)';
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.fillRect(toX(bb.minX), toY(bb.minZ), (bb.maxX - bb.minX) * scale, (bb.maxZ - bb.minZ) * scale);
    ctx.strokeRect(toX(bb.minX), toY(bb.minZ), (bb.maxX - bb.minX) * scale, (bb.maxZ - bb.minZ) * scale);

    // Solid Structures & Buildings
    ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
    for (const s of layout.structures) {
      if (s.h > 4.2 && s.w > 12 && s.d > 12) continue; // skip wide roofs so walls read crisply
      ctx.fillRect(toX(s.x - s.w / 2), toY(s.z - s.d / 2), Math.max(1.5, s.w * scale), Math.max(1.5, s.d * scale));
    }

    // Watchtowers
    ctx.fillStyle = 'rgba(56, 189, 248, 0.42)';
    for (const tw of layout.watchtowers) {
      const hs = tw.deckSize / 2;
      ctx.fillRect(toX(tw.deckX - hs), toY(tw.deckZ - hs), tw.deckSize * scale, tw.deckSize * scale);
    }

    // Bunker Interior Spiral Staircases
    if (layout.spiralStairs) {
      for (const st of layout.spiralStairs) {
        const cfg = getSpiralConfig(st);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
        ctx.fillRect(
          toX(cfg.landMinX),
          toY(cfg.landMinZ),
          (cfg.landMaxX - cfg.landMinX) * scale,
          (cfg.landMaxZ - cfg.landMinZ) * scale
        );
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(toX(st.cx), toY(st.cz), Math.max(2.4, st.outerR * scale), cfg.aStart, cfg.aStart + cfg.sweep, cfg.sweep < 0);
        ctx.stroke();
        ctx.fillStyle = 'rgba(251, 191, 36, 0.95)';
        ctx.beginPath();
        ctx.arc(toX(st.cx), toY(st.cz), Math.max(1.2, st.innerR * scale), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Boulders & Silos cover blips
    ctx.fillStyle = 'rgba(120, 113, 108, 0.55)';
    for (const lm of layout.landmarks) {
      if (lm.type === 'rock' || lm.type === 'boulder_sm') {
        const rad = lm.type === 'rock' ? 2.6 : 1.3;
        ctx.beginPath();
        ctx.arc(toX(lm.x), toY(lm.z), rad * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (rotateMinimap) {
      ctx.restore();
    }

    // Local Player Directional View Cone & Chevron (center)
    ctx.save();
    ctx.translate(cx, cy);
    if (!rotateMinimap) {
      ctx.rotate(-yaw);
    }

    // FOV Cone
    const coneGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
    coneGrad.addColorStop(0, 'rgba(52, 211, 153, 0.32)');
    coneGrad.addColorStop(1, 'rgba(52, 211, 153, 0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 22, -Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45);
    ctx.closePath();
    ctx.fill();

    // Operator Arrow
    ctx.fillStyle = '#34d399';
    ctx.strokeStyle = '#022c22';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 4.5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-4.5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }, [mapId, playerState?.x, playerState?.z, playerState?.yaw, rotateMinimap]);

  useEffect(() => {
    if ((isMelee || playerState?.isDead) && isAimingHeld) {
      setIsAimingHeld(false);
    }
  }, [isMelee, playerState?.isDead, isAimingHeld]);

  const allowedOfferSlots = weaponOffer ? getValidSlotsForWeapon(weaponOffer.category) : [];

  useEffect(() => {
    if (!weaponOffer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Digit1' && allowedOfferSlots.includes(0)) {
        e.preventDefault();
        e.stopPropagation();
        onAcceptWeaponOffer?.(0);
      } else if (e.code === 'Digit2' && allowedOfferSlots.includes(1)) {
        e.preventDefault();
        e.stopPropagation();
        onAcceptWeaponOffer?.(1);
      } else if (e.code === 'Digit3' && allowedOfferSlots.includes(2)) {
        e.preventDefault();
        e.stopPropagation();
        onAcceptWeaponOffer?.(2);
      } else if (e.code === 'Digit4' && allowedOfferSlots.includes(3)) {
        e.preventDefault();
        e.stopPropagation();
        onAcceptWeaponOffer?.(3);
      } else if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onDismissWeaponOffer?.();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [weaponOffer, allowedOfferSlots, onAcceptWeaponOffer, onDismissWeaponOffer]);

  // Get weapon names for the 4 slots from player loadout
  const hasServerLoadout = Array.isArray(playerState?.loadoutSlots) && playerState.loadoutSlots.length === 4;
  const activeSlotIdx = playerState?.weaponSlot ?? 0;
  const slotWepIds = hasServerLoadout
    ? [
        playerState!.loadoutSlots![0] || '',
        playerState!.loadoutSlots![1] || '',
        playerState!.loadoutSlots![2] || '',
        playerState!.loadoutSlots![3] || '',
      ]
    : [0, 1, 2, 3].map((idx) => (idx === activeSlotIdx ? activeWeaponId : ''));
  const slotWepNames = [
    slotWepIds[0] ? WEAPON_CATALOG[slotWepIds[0]]?.name || slotWepIds[0] : 'EMPTY',
    slotWepIds[1] ? WEAPON_CATALOG[slotWepIds[1]]?.name || slotWepIds[1] : 'EMPTY',
    slotWepIds[2] ? WEAPON_CATALOG[slotWepIds[2]]?.name || slotWepIds[2] : 'EMPTY',
    slotWepIds[3] ? WEAPON_CATALOG[slotWepIds[3]]?.name || slotWepIds[3] : 'EMPTY',
  ];

  const getBtnSizeStyle = (
    scale: number,
    baseW: number,
    baseH: number,
    baseFont: number
  ): React.CSSProperties => ({
    width: `${Math.round(baseW * scale)}px`,
    height: `${Math.round(baseH * scale)}px`,
    fontSize: `${Math.round(baseFont * Math.min(1.25, Math.max(0.8, scale)) * 10) / 10}px`,
  });

  const fireDim = Math.round((compact ? 56 : 74) * buttonSizes.fire);
  const fireFont = Math.round((compact ? 11 : 13) * Math.min(1.25, Math.max(0.8, buttonSizes.fire)));

  const fireButtonNode = (
    <button
      type="button"
      onPointerDown={(e) => {
        e.stopPropagation();
        setJoystickSprinting(false);
        if (onFireStart) {
          onFireStart();
        } else {
          onFire();
        }
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        onFireEnd?.();
      }}
      onPointerLeave={() => onFireEnd?.()}
      onPointerCancel={() => onFireEnd?.()}
      style={{
        width: `${fireDim}px`,
        height: `${fireDim}px`,
        fontSize: `${fireFont}px`,
      }}
      className={`rounded-full border-2 flex items-center justify-center text-white font-black font-mono tracking-widest active:scale-95 active:brightness-125 transition touch-none ${
        isMelee
          ? 'bg-gradient-to-br from-orange-500 to-red-700 border-orange-300/90 shadow-[0_0_24px_rgba(249,115,22,0.5)]'
          : 'bg-gradient-to-br from-red-600 to-red-700 border-red-400/80 shadow-[0_0_24px_rgba(239,68,68,0.45)]'
      }`}
      title={isMelee ? 'Melee Attack Swing' : 'Fire Weapon'}
    >
      {isMelee ? 'ATTACK' : 'FIRE'}
    </button>
  );

  const fireWithStanceNode = (
    <div className={`flex flex-col items-center ${compact ? 'gap-1' : 'gap-1.5 sm:gap-2'}`}>
      {/* Jump, Slide, Crouch, Prone directly above Fire */}
      <div className={`grid grid-cols-2 items-center justify-items-center ${compact ? 'gap-1' : 'gap-1.5'}`}>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onJump}
          style={getBtnSizeStyle(buttonSizes.jump, compact ? 42 : 52, compact ? 27 : 34, compact ? 8.5 : 10)}
          className={`${
            compact ? 'rounded-lg' : 'rounded-xl'
          } bg-neutral-950/75 backdrop-blur-md border border-white/15 hover:border-amber-400/50 text-white font-mono font-bold flex items-center justify-center active:scale-95 shadow-xl transition touch-manipulation leading-none`}
          title="Jump / Mantle [Space]"
        >
          JUMP
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onSlide?.()}
          style={getBtnSizeStyle(buttonSizes.slide, compact ? 42 : 52, compact ? 27 : 34, compact ? 8.5 : 10)}
          className={`${
            compact ? 'rounded-lg' : 'rounded-xl'
          } border font-mono font-bold flex items-center justify-center active:scale-95 shadow-xl transition touch-manipulation leading-none ${
            playerState?.isSliding
              ? 'bg-amber-500 text-black border-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.45)]'
              : 'bg-neutral-950/75 backdrop-blur-md border-white/15 text-white hover:border-amber-400/50'
          }`}
          title="Tactical Slide [C while sprinting]"
        >
          SLIDE
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onCrouch}
          style={getBtnSizeStyle(buttonSizes.crouch, compact ? 42 : 52, compact ? 27 : 34, compact ? 8 : 9.5)}
          className={`${
            compact ? 'rounded-lg' : 'rounded-xl'
          } border font-mono font-bold flex items-center justify-center active:scale-95 shadow-xl transition touch-manipulation leading-none ${
            playerState?.isCrouching && !playerState?.isSliding
              ? 'bg-amber-500 text-black border-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.4)]'
              : 'bg-neutral-950/75 backdrop-blur-md border-white/15 text-white hover:border-neutral-500'
          }`}
          title="Crouch [C]"
        >
          CROUCH
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onProne}
          style={getBtnSizeStyle(buttonSizes.prone, compact ? 42 : 52, compact ? 27 : 34, compact ? 8.5 : 10)}
          className={`${
            compact ? 'rounded-lg' : 'rounded-xl'
          } border font-mono font-bold flex items-center justify-center active:scale-95 shadow-xl transition touch-manipulation leading-none ${
            playerState?.isProne
              ? 'bg-amber-500 text-black border-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.4)]'
              : 'bg-neutral-950/75 backdrop-blur-md border-white/15 text-white hover:border-neutral-500'
          }`}
          title="Prone [Z]"
        >
          PRONE
        </button>
      </div>
      {fireButtonNode}
    </div>
  );

  return (
    <div
      className="absolute inset-0 w-full h-full select-none overflow-hidden font-sans pointer-events-none"
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        filter: hudFilterStyle,
      }}
    >
      <div className="relative w-full h-full overflow-hidden">
      {/* Flashbang Whiteout Overlay */}
      {flashIntensity > 0.01 && (
        <div
          className="absolute inset-0 bg-white pointer-events-none z-50 transition-opacity duration-75"
          style={{ opacity: Math.min(0.96, flashIntensity) }}
        />
      )}

      {/* Unoccluded Line-of-Sight Enemy Markers */}
      {enemyMarkers.map((em) => (
        <div
          key={em.id}
          className="absolute -translate-x-1/2 -translate-y-full pointer-events-none z-20 flex flex-col items-center"
          style={{ left: `${em.x}px`, top: `${em.y - 6}px` }}
        >
          <span className="px-1.5 py-0.5 rounded bg-black/75 border border-red-500/45 text-[9px] font-mono font-bold text-red-300 whitespace-nowrap shadow">
            {em.name} · {em.dist}m
          </span>
        </div>
      ))}

      {/* Low Health Blood Vignette Overlay */}
      {isLowHealth && (
        <div
          className={`absolute inset-0 border-[6px] border-red-600/40 shadow-[inset_0_0_120px_rgba(220,38,38,0.7)] pointer-events-none ${
            reducedMotion ? '' : 'animate-pulse'
          }`}
        />
      )}

      {/* Right-side Free-Look Swipe Area */}
      <div
        className="absolute top-0 right-0 bottom-0 w-1/2 pointer-events-auto touch-none"
        onTouchStart={handleAimZoneTouchStart}
        onTouchMove={handleAimZoneTouchMove}
        onTouchEnd={handleAimZoneTouchEnd}
        onTouchCancel={handleAimZoneTouchEnd}
      />

      {/* TOP BAR: CLEAN TACTICAL CLUSTER */}
      <div
        className={`absolute ${
          compact ? 'top-1.5 left-2 right-2' : 'top-2 sm:top-3 left-3 sm:left-4 right-3 sm:right-4'
        } flex items-center justify-between text-white pointer-events-auto z-30 origin-top`}
        style={getClusterStyle('topBar')}
      >
        {/* Top-Left: Health & Network Status */}
        <div
          className={`flex items-center bg-neutral-950/85 backdrop-blur-md border shadow-2xl ${hcBorder} ${
            compact ? 'gap-2 rounded-xl px-2.5 py-1' : 'gap-2 sm:gap-3 rounded-2xl px-3 sm:px-4 py-1.5 sm:py-2'
          }`}
        >
          <div className={`flex flex-col gap-0.5 ${compact ? 'min-w-[78px]' : 'min-w-[96px] sm:min-w-[120px]'}`}>
            <div className={`flex items-center justify-between font-mono tracking-wider ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
              <span className="text-neutral-400 font-semibold">HEALTH</span>
              <span className={`font-black tabular-nums ${health < 35 ? 'text-red-400' : 'text-emerald-400'}`}>
                {health} <span className="text-[9px] text-neutral-500 font-normal">/ 100</span>
              </span>
            </div>
            {/* Health Bar Track */}
            <div className="w-full h-1.5 bg-neutral-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-150 rounded-full ${
                  health < 35 ? 'bg-gradient-to-r from-red-600 to-red-500' : 'bg-gradient-to-r from-emerald-500 to-emerald-400'
                }`}
                style={{ width: `${Math.max(0, health)}%` }}
              />
            </div>
          </div>

          <div className={`${compact ? 'h-5' : 'h-6'} w-[1px] bg-neutral-800`} />

          {/* Latency / Practice Mode */}
          {isPracticeMode ? (
            <div className="flex items-center gap-1.5 text-emerald-400 font-mono text-[10px] whitespace-nowrap">
              <span className="font-bold uppercase">{compact ? 'PRACTICE' : 'SOLO PRACTICE'}</span>
              {onResetPractice && (
                <button
                  type="button"
                  onClick={onResetPractice}
                  className="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 text-[9px] font-bold transition"
                >
                  RESET
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-neutral-400 font-mono text-[10px]">
              <div className={`w-2 h-2 rounded-full ${ping < 60 ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' : ping < 130 ? 'bg-amber-400' : 'bg-red-400'}`} />
              <span className="tabular-nums font-semibold">{ping}ms</span>
            </div>
          )}
        </div>

        {/* Top-Center: Real-Time Stopwatch Timer & Sector Map */}
        <div
          className={`flex items-center bg-neutral-950/85 backdrop-blur-md border shadow-2xl ${hcBorder} ${
            compact ? 'gap-1.5 rounded-xl px-3 py-1' : 'gap-2 rounded-2xl px-3.5 sm:px-5 py-1.5 sm:py-2'
          }`}
        >
          <span
            className={`${compact ? 'text-xs' : 'text-sm'} font-black font-mono tracking-widest tabular-nums ${
              remainingSeconds < 30 ? `text-red-400 font-extrabold ${reducedMotion ? '' : 'animate-pulse'}` : 'text-white'
            }`}
          >
            {timeFormatted}
          </span>
          <span className="text-neutral-600 text-xs font-mono">·</span>
          <span className={`${compact ? 'text-[10px] max-w-[96px]' : 'text-[11px] max-w-[110px] sm:max-w-[140px]'} font-mono uppercase tracking-wider text-amber-400 font-bold truncate`}>
            {currentMap.name.split(':')[0]}
          </span>
          {roomMode === 'quick' && !compact && (
            <span className="hidden sm:inline-block text-[9px] font-mono font-black uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-300">
              QUICK · ROTATING
            </span>
          )}
        </div>

        {/* Top-Right: Kills/Deaths & Live Scoreboard & Menu */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={onOpenScoreboard}
            className={`flex items-center gap-1.5 bg-neutral-950/85 backdrop-blur-md border hover:border-amber-400/60 text-white font-mono transition shadow-2xl active:scale-95 group ${hcBorder} ${
              compact ? 'rounded-xl px-2.5 py-1 text-[11px]' : 'rounded-2xl px-3 sm:px-3.5 py-1.5 sm:py-2 text-xs'
            }`}
            title="Toggle Live Scoreboard [TAB]"
          >
            <Users className="w-3.5 h-3.5 text-amber-400 group-hover:scale-110 transition" />
            <span className="text-emerald-400 font-bold">{playerState?.kills ?? 0} K</span>
            <span className="text-neutral-600">/</span>
            <span className="text-red-400 font-bold">{playerState?.deaths ?? 0} D</span>
            {!compact && (
              <span className="text-[9px] bg-neutral-800 text-neutral-400 px-1 py-0.5 rounded font-mono hidden sm:inline">TAB</span>
            )}
          </button>

          <button
            onClick={onOpenPause}
            className={`${compact ? 'p-1.5 rounded-xl' : 'p-2 rounded-2xl'} bg-neutral-950/85 backdrop-blur-md border hover:border-neutral-500 text-neutral-300 hover:text-white transition shadow-2xl active:scale-95 ${hcBorder}`}
            title="Menu & Settings"
          >
            <ShieldAlert className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* TOP-LEFT ALWAYS-VISIBLE CIRCULAR TACTICAL MINIMAP + VAULT STATUS BADGES */}
      <div
        className={`absolute ${
          compact ? 'top-11 left-2 gap-2' : 'top-14 sm:top-16 left-3 sm:left-4 gap-2.5'
        } flex items-start pointer-events-none z-25 origin-top-left`}
        style={getClusterStyle('minimap')}
      >
        <div
          className={`relative ${
            compact ? 'w-16 h-16' : 'w-20 h-20 sm:w-24 sm:h-24'
          } rounded-full bg-neutral-950/85 backdrop-blur-md border-2 shadow-2xl overflow-hidden shrink-0 ${highContrast ? 'border-white/75' : 'border-white/15'}`}
        >
          <canvas ref={minimapCanvasRef} width={112} height={112} className="w-full h-full block" />
          <span className="absolute top-0.5 left-1/2 -translate-x-1/2 text-[8px] font-mono font-black text-amber-400 leading-none">
            {rotateMinimap ? '▲' : 'N'}
          </span>
        </div>

        {(playerState?.hasKeycard || playerState?.discoveredCode || buffRemainingSec > 0) && (
          <div className="flex flex-col gap-1 pt-0.5">
            {playerState?.hasKeycard && (
              <div className="flex items-center gap-1.5 bg-emerald-950/85 border border-emerald-400/50 text-emerald-300 px-2 py-0.5 rounded-lg font-mono text-[9px] font-bold shadow-lg">
                <CreditCard className="w-3 h-3" />
                <span>VAULT KEYCARD</span>
              </div>
            )}
            {playerState?.discoveredCode && (
              <div className="flex items-center gap-1.5 bg-amber-950/85 border border-amber-400/50 text-amber-300 px-2 py-0.5 rounded-lg font-mono text-[9px] font-bold shadow-lg">
                <KeyRound className="w-3 h-3" />
                <span>CIPHER: {playerState.discoveredCode}</span>
              </div>
            )}
            {buffRemainingSec > 0 && (
              <div className="flex items-center gap-1 bg-cyan-950/85 border border-cyan-400/50 text-cyan-300 px-2 py-0.5 rounded-lg font-mono text-[9px] font-bold shadow-lg">
                <Zap className="w-3 h-3" />
                <span>+10% SPD · {buffRemainingSec}s</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* LOOT & CHEST FEEDBACK TOAST */}
      {lootToast && (
        <div className={`absolute ${compact ? 'top-11' : 'top-14 sm:top-16'} left-1/2 -translate-x-1/2 pointer-events-none z-30 animate-fade-in`}>
          <div
            className={`px-3 py-1 rounded-xl bg-neutral-950/90 backdrop-blur-md border shadow-2xl flex items-center gap-1.5 font-mono text-[11px] ${
              lootToast.rarity === 'legendary'
                ? 'border-amber-400/70 text-amber-300'
                : lootToast.rarity === 'epic'
                ? 'border-purple-400/70 text-purple-300'
                : lootToast.rarity === 'rare'
                ? 'border-sky-400/70 text-sky-300'
                : 'border-emerald-400/60 text-emerald-300'
            }`}
          >
            <PackageOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="font-bold tracking-wide">{lootToast.message}</span>
            {lootToast.items.length > 0 && (
              <span className="text-[10px] text-neutral-300">· {lootToast.items.join(' · ')}</span>
            )}
          </div>
        </div>
      )}

      {/* KILL FEED (Top-Right) */}
      <div className={`absolute ${compact ? 'top-11 right-2' : 'top-16 right-4'} flex flex-col gap-1 items-end pointer-events-none max-w-xs z-20`}>
        {killFeed.slice(-4).map((feed, i) => (
          <div
            key={i}
            className="bg-neutral-950/80 backdrop-blur-sm border border-neutral-800/80 text-[10px] px-2.5 py-0.5 rounded-lg flex items-center gap-1.5 shadow-lg animate-fade-in font-mono"
          >
            <span className="text-amber-400 font-bold">{feed.killer}</span>
            <span className="text-neutral-500 text-[9px]">[{feed.weapon}]</span>
            <span className="text-red-400 font-bold">{feed.victim}</span>
            {feed.isHeadshot && <span className="text-yellow-300 text-[10px] font-black">🎯</span>}
          </div>
        ))}
      </div>

      {/* TACTICAL SNIPER SCOPE OPTICAL OVERLAY */}
      {effectiveAiming && !isMelee && isSniper && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center select-none overflow-hidden animate-fade-in z-20">
          {/* Black Outer Mask with circular lens opening */}
          <div
            className="absolute inset-0"
            style={{
              background: 'radial-gradient(circle closest-side at center, transparent 0%, transparent 90%, rgba(0,0,0,0.96) 98%, #000 100%)',
            }}
          />

          {/* Scope Outer Housing & Heavy Vignette Ring */}
          <div className="relative h-[84%] aspect-square max-w-[680px] max-h-[680px] rounded-full border-[8px] border-neutral-900 shadow-[0_0_0_2000px_#000,inset_0_0_90px_rgba(0,0,0,0.85)] flex items-center justify-center">
            {/* Optical Glass Reflection */}
            <div className="absolute inset-0 rounded-full bg-emerald-950/10 pointer-events-none" />
            <div className="absolute -top-16 -left-16 w-72 h-72 rounded-full bg-white/[0.03] blur-2xl pointer-events-none" />

            {/* Horizontal Windage Axis with Mil-Dots */}
            <div className="absolute inset-x-0 h-[1.5px] bg-black flex items-center justify-between px-8">
              <div className="flex gap-4 items-center">
                <span className="text-[9px] font-mono font-bold text-neutral-400 select-none">-10</span>
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-200" />
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-200" />
                <span className="text-[9px] font-mono font-bold text-neutral-400 select-none">-5</span>
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-200" />
              </div>
              <div className="flex gap-4 items-center">
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-200" />
                <span className="text-[9px] font-mono font-bold text-neutral-400 select-none">+5</span>
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-200" />
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-200" />
                <span className="text-[9px] font-mono font-bold text-neutral-400 select-none">+10</span>
              </div>
            </div>

            {/* Vertical Elevation Axis with Ballistic Subtensions */}
            <div className="absolute inset-y-0 w-[1.5px] bg-black flex flex-col items-center justify-between py-8">
              <div className="flex flex-col gap-4 items-center">
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-200" />
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-200" />
              </div>
              <div className="flex flex-col gap-3.5 items-center">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-[1.5px] bg-neutral-300" />
                  <span className="text-[8px] font-mono text-neutral-300">200M</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-9 h-[1.5px] bg-neutral-300" />
                  <span className="text-[8px] font-mono text-neutral-300">400M</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-12 h-[1.5px] bg-neutral-300" />
                  <span className="text-[8px] font-mono text-neutral-300">600M</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-14 h-[1.5px] bg-neutral-300" />
                  <span className="text-[8px] font-mono text-neutral-300">800M</span>
                </div>
              </div>
            </div>

            {/* Illuminated Center Aimpoint */}
            <div className="absolute w-2.5 h-2.5 rounded-full bg-red-500 shadow-[0_0_10px_#ef4444] border border-red-200" />

            {/* Stadiametric Rangefinder (Lower Left) */}
            <div className="absolute bottom-14 left-14 flex flex-col items-start gap-1 font-mono text-[9px] text-neutral-400 border-l border-b border-neutral-600/60 p-2 bg-black/40 rounded-bl-lg">
              <span className="font-bold text-amber-400">STADIA RANGE [1.7M]</span>
              <div className="flex items-end gap-2.5 h-8">
                <div className="w-1.5 h-8 bg-neutral-400/50" />
                <div className="w-1.5 h-6 bg-neutral-400/50" />
                <div className="w-1.5 h-4 bg-neutral-400/50" />
                <div className="w-1.5 h-2 bg-neutral-400/50" />
              </div>
              <span className="text-[8px] text-neutral-400">200 · 400 · 600 · 800</span>
            </div>

            {/* Optical Telemetry Overlay */}
            <div className="absolute top-10 left-16 text-[10px] font-mono text-emerald-400 font-bold tracking-wider">
              OPTIC: LEUPOLD MK4 LR/T 8.5-25x50
            </div>
            <div className="absolute top-10 right-16 text-[10px] font-mono text-amber-400 font-black tracking-wider">
              MAG: 8.0X DIGITAL
            </div>
            <div className="absolute bottom-10 right-16 text-[10px] font-mono text-neutral-300 tracking-wider">
              WIND: 2.1 KT [E] · STABILIZED
            </div>
          </div>
        </div>
      )}

      {/* TACTICAL ADS RETICLE (FULL RETICLE IN TPP; ULTRA-CLEAN PRECISION DOT IN FPP SO 3D OPTICS & IRON SIGHTS STAY UNCLUTTERED) */}
      {effectiveAiming && !isMelee && !isSniper && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-15 animate-fade-in">
          {isThirdPerson ? (
            <div className="relative w-20 h-20 flex items-center justify-center">
              <div className="absolute w-16 h-16 rounded-full border border-red-500/70 shadow-[0_0_12px_rgba(239,68,68,0.5)]" />
              <div className="absolute w-2.5 h-[1.5px] bg-red-500 -left-1" />
              <div className="absolute w-2.5 h-[1.5px] bg-red-500 -right-1" />
              <div className="absolute w-[1.5px] h-2.5 bg-red-500 -top-1" />
              <div className="absolute w-[1.5px] h-2.5 bg-red-500 -bottom-1" />
              <div className="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_10px_#ef4444] border border-red-200" />
            </div>
          ) : (
            <div className="relative flex items-center justify-center">
              <div className="w-1.5 h-1.5 rounded-full bg-red-500/90 shadow-[0_0_6px_#ef4444] ring-1 ring-red-200/70" />
            </div>
          )}
        </div>
      )}

      {/* STANDARD HIPFIRE CROSSHAIR & CRISP HITMARKER */}
      {(!effectiveAiming || isMelee) && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
          {/* Dynamic Hipfire Reticle */}
          <div className="relative w-8 h-8 flex items-center justify-center">
            <div className="absolute w-2 h-[1.5px] bg-white/85 left-0.5 rounded-full" />
            <div className="absolute w-2 h-[1.5px] bg-white/85 right-0.5 rounded-full" />
            <div className="absolute w-[1.5px] h-2 bg-white/85 top-0.5 rounded-full" />
            <div className="absolute w-[1.5px] h-2 bg-white/85 bottom-0.5 rounded-full" />
            <div className="w-1 h-1 bg-amber-400 rounded-full shadow-[0_0_4px_#fbbf24]" />
          </div>

          {/* Hit Confirmation Marker */}
          {hitMarker && (
            <div
              className={`absolute w-10 h-10 flex items-center justify-center ${reducedMotion ? '' : 'animate-ping'} ${
                isHeadshotMarker ? 'text-red-500' : 'text-amber-300'
              }`}
            >
              <div className="w-3.5 h-3.5 border-2 border-current rotate-45" />
            </div>
          )}
        </div>
      )}

      {/* HIT CONFIRMATION (WHEN AIMING) */}
      {effectiveAiming && !isMelee && hitMarker && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30">
          <div
            className={`w-12 h-12 flex items-center justify-center ${reducedMotion ? '' : 'animate-ping'} ${
              isHeadshotMarker ? 'text-red-500' : 'text-amber-300'
            }`}
          >
            <div className="w-4 h-4 border-2 border-current rotate-45" />
          </div>
        </div>
      )}

      {/* CLEAN CONTEXTUAL INTERACTION PROMPT */}
      {nearbyInteraction && !weaponOffer && (
        <div className="absolute top-[62%] left-1/2 -translate-x-1/2 bg-neutral-950/90 backdrop-blur-md border border-amber-400/60 text-white rounded-2xl px-4 py-2 shadow-2xl flex items-center gap-2.5 pointer-events-auto animate-fade-in z-30">
          <button
            onClick={onInteract}
            className="bg-amber-500 hover:bg-amber-400 text-black font-black font-mono text-[11px] px-2.5 py-1 rounded-lg uppercase tracking-wider transition active:scale-95 shadow"
          >
            [E] TAP
          </button>
          <span className="text-xs font-semibold tracking-wide text-neutral-200">{nearbyInteraction.prompt}</span>
        </div>
      )}

      {/* SLOT-TYPED WEAPON REPLACE OFFER PROMPT (BIG GUNS REPLACE SLOT 1 OR 2 ONLY) */}
      {weaponOffer && (() => {
        const offerRarity = getRarityTheme(weaponOffer.rarity);
        return (
          <div
            className={`absolute top-[52%] left-1/2 -translate-x-1/2 bg-neutral-950/95 backdrop-blur-md border-2 ${offerRarity.borderClass} ${offerRarity.glowClass} text-white rounded-2xl p-3 shadow-2xl flex flex-col gap-2 pointer-events-auto animate-fade-in z-40 min-w-[290px] max-w-[92vw]`}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`w-10 h-10 rounded-xl bg-neutral-900 border ${offerRarity.borderClass} flex items-center justify-center shrink-0`}>
                  <ItemThumbnail itemId={weaponOffer.weaponId} size="md" />
                </div>
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className={`px-1.5 py-0.5 rounded bg-black/60 border ${offerRarity.borderClass} ${offerRarity.textClass} font-mono text-[9px] font-black uppercase`}>
                      {offerRarity.symbol} {offerRarity.label}
                    </span>
                    <span className="text-[9px] font-mono text-neutral-400 uppercase">
                      {weaponOffer.category.replace('_', ' ')}
                    </span>
                  </div>
                  <span className="text-xs font-black font-mono uppercase tracking-wide text-white truncate">
                    SWAP FOR {weaponOffer.weaponName}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onDismissWeaponOffer}
                className="p-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-[10px] font-mono shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className={`grid gap-1.5 ${allowedOfferSlots.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
              {allowedOfferSlots.map((slotIdx) => (
                <button
                  key={slotIdx}
                  type="button"
                  onClick={() => onAcceptWeaponOffer?.(slotIdx)}
                  className="px-2.5 py-1.5 rounded-xl bg-neutral-900 hover:bg-amber-500 hover:text-black border border-white/15 text-left transition active:scale-95 font-mono"
                >
                  <div className="text-[9px] font-black opacity-75">
                    [{slotIdx + 1}] {slotIdx === 0 ? 'PRIMARY' : slotIdx === 1 ? 'SECONDARY' : slotIdx === 2 ? 'SIDEARM' : 'MELEE'}
                  </div>
                  <div className="text-[11px] font-bold truncate">{slotWepNames[slotIdx]}</div>
                </button>
              ))}
            </div>
          </div>
        );
      })()}

      {/* LOWER LEFT: VIRTUAL JOYSTICK (OR LEFT-HAND FIRE + STANCE) */}
      <div
        className={`absolute ${
          compact ? 'bottom-2 left-2 gap-1.5' : 'bottom-3 left-3 sm:bottom-5 sm:left-5 gap-2.5 sm:gap-4'
        } pointer-events-auto flex items-end z-30 origin-bottom-left`}
        style={getClusterStyle('joystick')}
        onTouchStart={(e) => e.stopPropagation()}
      >
        {leftHandFire && fireWithStanceNode}
        {/* Modern Virtual Joystick with Auto-Sprint (>85% upward) Indicator */}
        <div className="relative flex flex-col items-center">
          {(joystickSprinting || (playerState?.isSprinting && !effectiveAiming)) && (
            <div className="absolute -top-5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-amber-500/90 text-black font-mono font-black text-[8px] tracking-widest uppercase shadow-[0_0_12px_rgba(245,158,11,0.5)] pointer-events-none">
              SPRINT
            </div>
          )}
          <div
            ref={joystickRef}
            onTouchStart={handleJoystickTouchStart}
            onTouchMove={handleJoystickTouchMove}
            onTouchEnd={handleJoystickTouchEnd}
            onTouchCancel={handleJoystickTouchEnd}
            className={`relative ${
              compact ? 'w-[84px] h-[84px]' : 'w-24 h-24 sm:w-28 sm:h-28'
            } rounded-full bg-neutral-950/60 backdrop-blur-md border flex items-center justify-center shadow-2xl touch-none transition-colors ${
              joystickSprinting
                ? 'border-white/15 border-t-amber-400 shadow-[0_-4px_16px_rgba(245,158,11,0.25)]'
                : 'border-white/15'
            }`}
          >
            {/* Subtle directional cross guides */}
            <div className="absolute inset-x-3 h-[1px] bg-white/5 pointer-events-none" />
            <div className="absolute inset-y-3 w-[1px] bg-white/5 pointer-events-none" />

            {/* Smooth Thumb Knob */}
            <div
              className={`${
                compact ? 'w-9 h-9' : 'w-10 h-10 sm:w-12 sm:h-12'
              } rounded-full bg-gradient-to-br border shadow-[0_4px_12px_rgba(0,0,0,0.5)] flex items-center justify-center ${
                joystickSprinting ? 'from-amber-200 to-amber-400 border-amber-100' : 'from-neutral-200 to-neutral-400 border-white/80'
              }`}
              style={{
                transform: `translate(${joystickPos.x}px, ${joystickPos.y}px)`,
                transition: touchIdRef.current ? 'none' : 'transform 0.15s cubic-bezier(0, 0, 0.2, 1)',
              }}
            >
              <div className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full bg-neutral-600/50" />
            </div>
          </div>
        </div>
      </div>

      {/* LOWER CENTER: MINECRAFT-STYLE TYPED INVENTORY HOTBAR */}
      <MinecraftHotbar
        playerState={playerState}
        activeWeaponId={activeWeaponId}
        onSwitchSlot={onSwitchSlot}
        onGrenade={onGrenade}
        onMedkit={onMedkit}
        onFood={onFood}
        onOpenBackpack={(cat) => onOpenBackpack?.(cat)}
        compact={compact}
        opacity={hudOpacityRatio}
        offsetX={hudLayout.hotbar.offsetX}
        offsetY={hudLayout.hotbar.offsetY}
        scale={hasCustomLayout ? hudLayout.hotbar.scale : 1}
        highContrast={highContrast}
        leftHandFire={leftHandFire}
      />

      {/* LOWER RIGHT: COMBAT SUITE (FIRE, ADS, RELOAD, 2x2 TACTICALS) WITH SAFE SPACING */}
      <div
        className={`absolute ${
          compact ? 'bottom-2 right-2 gap-1.5' : 'bottom-3 right-3 sm:bottom-5 sm:right-5 gap-2 sm:gap-3.5'
        } pointer-events-auto flex items-end z-30 origin-bottom-right`}
        style={getClusterStyle('actionPad')}
        onTouchStart={(e) => e.stopPropagation()}
      >
        {/* Tactical Actions 2x2 Grid (Camera, Medkit, Food/Drink, Grenade) */}
        <div className={`grid grid-cols-2 ${compact ? 'gap-1' : 'gap-1.5'}`}>
          <button
            type="button"
            onClick={onToggleCamera}
            className={`${
              compact ? 'w-8 h-8 rounded-lg text-[7px]' : 'w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl text-[8px] sm:text-[9px]'
            } backdrop-blur-md border font-mono font-bold flex flex-col items-center justify-center gap-0.5 shadow-xl active:scale-95 transition touch-manipulation ${
              isThirdPerson
                ? 'bg-amber-500/20 border-amber-400 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.35)]'
                : 'bg-neutral-950/70 border-white/15 hover:border-amber-400/60 text-neutral-300 hover:text-white'
            }`}
            title="Toggle FPP / TPP [V]"
          >
            <Eye className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400" />
            <span className="leading-none">{isThirdPerson ? 'TPP' : 'FPP'}</span>
          </button>

          <button
            type="button"
            onClick={onMedkit}
            className={`${
              compact ? 'w-8 h-8 rounded-lg text-[7px]' : 'w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl text-[8px] sm:text-[9px]'
            } bg-neutral-950/70 backdrop-blur-md border border-white/15 hover:border-emerald-400/60 text-emerald-400 font-bold font-mono flex flex-col items-center justify-center shadow-xl active:scale-95 transition touch-manipulation`}
            title="Use Medkit [H]"
          >
            <span className="leading-none">MED</span>
            <span className="text-white text-[8px] opacity-80 leading-none mt-0.5">x{playerState?.medkits ?? 1}</span>
          </button>

          <button
            type="button"
            onClick={() => onFood?.()}
            disabled={foodCount <= 0}
            className={`${
              compact ? 'w-8 h-8 rounded-lg text-[7px]' : 'w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl text-[8px]'
            } backdrop-blur-md border font-bold font-mono flex flex-col items-center justify-center shadow-xl active:scale-95 transition touch-manipulation ${
              foodCount > 0
                ? nextFoodDef?.category === 'drink'
                  ? 'bg-neutral-950/70 border-white/15 hover:border-cyan-400/60 text-cyan-300'
                  : 'bg-neutral-950/70 border-white/15 hover:border-lime-400/60 text-lime-300'
                : 'bg-neutral-950/50 border-white/10 text-neutral-600 cursor-default'
            }`}
            title={nextFoodDef ? `Consume ${nextFoodDef.name} (+${nextFoodDef.healAmount} HP) [X]` : 'No Rations [X]'}
          >
            <span className="flex items-center gap-0.5 leading-none">
              <Utensils className="w-2.5 h-2.5 shrink-0" />
              {nextFoodDef?.shortName || 'FOOD'}
            </span>
            <span className="text-white text-[8px] opacity-80 leading-none mt-0.5">x{foodCount}</span>
          </button>

          <div className="flex flex-col gap-0.5">
            <button
              type="button"
              onClick={onGrenade}
              className={`${
                compact ? 'w-8 h-7 rounded-lg text-[7px]' : 'w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl text-[8px] sm:text-[9px]'
              } bg-neutral-950/70 backdrop-blur-md border border-white/15 hover:border-amber-400/60 text-amber-400 font-bold font-mono flex flex-col items-center justify-center shadow-xl active:scale-95 transition touch-manipulation`}
              title={`Throw ${THROWABLE_LABELS[selectedThrowableType]} [G] · Cycle [Q]`}
            >
              <span className="leading-none">{THROWABLE_LABELS[selectedThrowableType]}</span>
              <span className="text-white text-[7px] opacity-80 leading-none mt-0.5">x{selectedThrowableCount}</span>
            </button>
            {onCycleThrowableType && (
              <button
                type="button"
                onClick={onCycleThrowableType}
                className={`${compact ? 'w-8' : 'w-9 sm:w-10'} py-0.5 rounded-md bg-neutral-900/90 border border-white/10 hover:border-amber-400/60 text-[7px] font-mono font-bold text-neutral-300 leading-none text-center touch-manipulation`}
                title="Cycle Throwable Type [Q]"
              >
                [Q]
              </button>
            )}
          </div>
        </div>

        {/* Ammo Readout, Attachments Strip & Reload (or Melee Status) */}
        <div className="flex flex-col items-end gap-1">
          {activeAttachments.length > 0 && !compact && (
            <div className="flex items-center gap-1 bg-neutral-950/85 border border-amber-400/30 rounded-lg px-2 py-0.5 text-[8px] font-mono text-amber-300 font-bold">
              {activeAttachments.map((att) => (
                <span key={att}>{ATTACHMENT_CATALOG[att]?.shortName || att}</span>
              ))}
            </div>
          )}
          <div
            className={`bg-neutral-950/80 backdrop-blur-md border border-white/10 text-right shadow-2xl flex flex-col items-end ${
              compact ? 'rounded-xl px-2 py-0.5 min-w-[70px]' : 'rounded-xl sm:rounded-2xl px-2.5 py-1 sm:px-4 sm:py-2 min-w-[84px] sm:min-w-[105px]'
            }`}
          >
            <span
              className={`${
                compact ? 'text-[8px] max-w-[72px]' : 'text-[9px] sm:text-[10px] max-w-[88px] sm:max-w-[115px]'
              } text-amber-400 font-mono font-bold uppercase tracking-wider truncate`}
            >
              {currentWep.name}
            </span>
            {isMelee ? (
              <div className="flex items-baseline gap-1 font-mono">
                <span className={`${compact ? 'text-xs' : 'text-sm sm:text-xl'} font-black text-orange-400 tracking-wide`}>
                  MELEE
                </span>
                <span className="text-[10px] text-neutral-400 font-semibold uppercase">∞</span>
              </div>
            ) : playerState?.isReloading ? (
              <div className="flex items-center gap-1 font-mono py-0.5">
                <RotateCcw className={`w-3 h-3 text-amber-400 ${reducedMotion ? '' : 'animate-spin'}`} />
                <span className={`text-[10px] sm:text-sm font-black text-amber-400 tracking-wider ${reducedMotion ? '' : 'animate-pulse'}`}>
                  RELOAD
                </span>
              </div>
            ) : (
              <div className="flex items-baseline gap-1 font-mono">
                <span className={`${compact ? 'text-base' : 'text-lg sm:text-2xl'} font-black text-white tabular-nums tracking-tight`}>
                  {playerState?.ammo ?? currentWep.magazineSize}
                </span>
                <span className="text-neutral-600 text-[10px]">/</span>
                <span className="text-[10px] sm:text-xs text-neutral-400 font-semibold tabular-nums">
                  {playerState?.reserveAmmo ?? currentWep.reserveAmmo}
                </span>
              </div>
            )}
          </div>

          {!isMelee && (
            <button
              type="button"
              onClick={onReload}
              disabled={!!playerState?.isReloading}
              className={`w-full ${
                compact ? 'py-0.5 px-1.5 rounded-lg text-[9px]' : 'py-1 sm:py-2 px-2 rounded-xl text-[10px] sm:text-xs'
              } border font-mono font-bold flex items-center justify-center gap-1 shadow-lg active:scale-95 transition touch-manipulation ${
                playerState?.isReloading
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                  : 'bg-neutral-900/80 border-white/10 hover:border-amber-400/60 text-neutral-200'
              }`}
              title="Reload Magazine"
            >
              <RotateCcw className={`w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 ${playerState?.isReloading ? 'animate-spin' : ''}`} />
              <span>{playerState?.isReloading ? 'WAIT' : 'RELOAD'}</span>
            </button>
          )}
        </div>

        {/* Responsive ADS Scope Button (Hidden whenever Melee weapon is equipped) */}
        {!isMelee && (
          <button
            type="button"
            onTouchStart={(e) => {
              e.stopPropagation();
              adsTouchStartRef.current = Date.now();
              wasAimingBeforeTouchRef.current = isAiming;
              setIsAimingHeld(true);
              onAim(true);
            }}
            onTouchEnd={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const elapsed = Date.now() - adsTouchStartRef.current;
              setIsAimingHeld(false);
              if (elapsed < 250) {
                onAim(!wasAimingBeforeTouchRef.current);
              } else {
                onAim(false);
              }
            }}
            onClick={() => {
              onAim(!effectiveAiming);
            }}
            className={`${
              compact ? 'w-10 h-10 rounded-xl' : 'w-11 h-11 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl'
            } border flex items-center justify-center shadow-2xl transition active:scale-95 touch-none ${
              effectiveAiming
                ? 'bg-amber-500 border-amber-300 text-black shadow-[0_0_16px_rgba(245,158,11,0.5)]'
                : 'bg-neutral-950/80 backdrop-blur-md border-white/15 text-white hover:border-neutral-400'
            }`}
            title="ADS Aim / Scope [Right-Click or Tap]"
          >
            <Crosshair className={`${compact ? 'w-4 h-4' : 'w-5 h-5 sm:w-6 sm:h-6'}`} />
          </button>
        )}

        {/* Primary Fire / Melee Attack Trigger with Jump, Slide, Crouch & Prone above it */}
        {!leftHandFire && fireWithStanceNode}
      </div>

      {/* RADIO CHAT OVERLAY WITH EXPLICIT EXIT, PER-SENDER MUTE & QUICK CHIPS */}
      <div
        className={`absolute ${
          compact ? 'bottom-[104px] left-2' : 'bottom-[114px] sm:bottom-36 left-3 sm:left-5'
        } flex flex-col gap-1 pointer-events-auto max-w-sm z-30 origin-bottom-left`}
        style={getClusterStyle('radio')}
        onTouchStart={(e) => e.stopPropagation()}
      >
        {chatOpen ? (
          <div className={`bg-neutral-950/95 backdrop-blur-md border rounded-2xl p-3 shadow-2xl flex flex-col gap-2 ${compact ? 'w-72 max-h-[210px]' : 'w-80'} animate-fade-in ${highContrast ? 'border-white/75 border-2' : 'border-white/15'}`}>
            {/* Header with Close [X] Button */}
            <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
              <div className="flex items-center gap-1.5 text-amber-400 font-mono text-[10px] font-bold uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                TACTICAL RADIO TRANSMITTER
              </div>
              <div className="flex items-center gap-1">
                {mutedSenders.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setMutedSenders(new Set())}
                    className="px-1.5 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-[9px] font-mono text-amber-300"
                    title="Unmute all senders"
                  >
                    Unmute ({mutedSenders.size})
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCloseChat}
                  className="p-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white transition text-xs font-mono"
                  title="Return to Game (ESC)"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Messages Log with per-sender mute toggle */}
            <div className="max-h-32 overflow-y-auto flex flex-col gap-1 text-[11px] font-mono pr-1">
              {chatMessages.slice(-8).map((msg, i) => {
                const isSystem = msg.senderId === 'SYSTEM' || msg.senderId === 'HQ_ALERT' || msg.sender === 'COMMAND';
                const senderKey = msg.senderCode || msg.senderId || msg.sender;
                const isMutedSender = !isSystem && mutedSenders.has(senderKey);
                return (
                  <div key={i} className="flex items-start justify-between gap-1.5 text-neutral-300 leading-tight group">
                    <div className="min-w-0 flex-1 break-words">
                      <span className={isSystem ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                        {msg.sender}:
                      </span>{' '}
                      {isMutedSender ? (
                        <span className="italic text-neutral-600">[sender muted]</span>
                      ) : (
                        <span>{msg.text}</span>
                      )}
                    </div>
                    {!isSystem && (
                      <button
                        type="button"
                        onClick={() => toggleMuteSender(senderKey)}
                        className="shrink-0 p-0.5 rounded text-neutral-500 hover:text-amber-300 opacity-70 group-hover:opacity-100"
                        title={isMutedSender ? `Unmute ${msg.sender}` : `Mute ${msg.sender}`}
                      >
                        {isMutedSender ? <Volume2 className="w-3 h-3 text-amber-400" /> : <VolumeX className="w-3 h-3" />}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 1-Tap Tactical Quick-Message Chips */}
            <div className="border-t border-white/5 pt-1.5">
              {editingQuickMsgs ? (
                <div className="flex flex-col gap-1.5">
                  <input
                    type="text"
                    value={quickMsgsDraft}
                    onChange={(e) => setQuickMsgsDraft(e.target.value)}
                    placeholder="Comma-separated quick calls..."
                    className="bg-neutral-900 border border-neutral-700 rounded-lg px-2 py-1 text-[10px] text-white font-mono focus:outline-none focus:border-amber-400"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingQuickMsgs(false)}
                      className="px-2 py-0.5 rounded bg-neutral-800 text-[9px] font-mono text-neutral-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const updated = quickMsgsDraft
                          .split(',')
                          .map((s) => s.trim().slice(0, 28))
                          .filter(Boolean)
                          .slice(0, 6);
                        if (updated.length > 0) {
                          setQuickMsgs(updated);
                          localStorage.setItem(QUICK_MSGS_STORAGE_KEY, JSON.stringify(updated));
                        }
                        setEditingQuickMsgs(false);
                      }}
                      className="px-2 py-0.5 rounded bg-amber-500 text-black text-[9px] font-mono font-bold flex items-center gap-1"
                    >
                      <Check className="w-2.5 h-2.5" /> Save Chips
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1">
                  {quickMsgs.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        onSendChat(chip);
                      }}
                      className="px-2 py-0.5 rounded-md bg-neutral-900 hover:bg-amber-500 hover:text-black border border-white/10 text-[10px] font-mono font-semibold text-neutral-200 transition active:scale-95"
                    >
                      {chip}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMsgsDraft(quickMsgs.join(', '));
                      setEditingQuickMsgs(true);
                    }}
                    className="p-1 rounded-md bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-neutral-400 hover:text-amber-300"
                    title="Customize quick messages"
                  >
                    <Edit3 className="w-2.5 h-2.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Input Form with Escape Key Listener */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (chatInput.trim()) {
                  onSendChat(chatInput);
                }
                handleCloseChat();
              }}
              className="flex gap-1.5"
            >
              <input
                ref={chatInputRef}
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    handleCloseChat();
                  }
                }}
                placeholder="Radio message (ESC to exit)..."
                className="bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-1.5 text-xs text-white flex-1 focus:outline-none focus:border-amber-400 font-mono placeholder:text-neutral-500"
              />
              <button
                type="submit"
                className="bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs px-3 py-1.5 rounded-xl font-mono transition active:scale-95"
              >
                SEND
              </button>
            </form>

            {/* Return to Play Quick Button */}
            <button
              type="button"
              onClick={handleCloseChat}
              className="w-full text-center py-1 rounded-xl bg-white/5 hover:bg-white/10 text-[10px] text-neutral-400 hover:text-white font-mono tracking-wider transition uppercase"
            >
              [ESC] Return to Combat
            </button>
          </div>
        ) : (
          <button
            onClick={() => setChatOpen(true)}
            className={`self-start bg-neutral-950/85 backdrop-blur-md border hover:border-amber-400/50 rounded-xl px-3 py-1.5 text-neutral-300 hover:text-white text-xs flex items-center gap-1.5 shadow-lg transition active:scale-95 ${hcBorder}`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
            <span className="font-mono text-[11px]">Radio Chat</span>
          </button>
        )}
      </div>

      {/* Accessibility Combat Subtitles Banner */}
      {showSubtitles && subtitleBanner && (
        <div className="absolute bottom-20 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-xl bg-neutral-950/85 border border-white/15 text-[11px] font-mono text-neutral-100 pointer-events-none z-25 shadow-lg whitespace-nowrap">
          {subtitleBanner}
        </div>
      )}
      </div>
    </div>
  );
};
