import React, { useState, useEffect, useRef } from 'react';
import { RotateCw, AlertTriangle, X, UserCheck, Copy, Check, RefreshCw, LogOut } from 'lucide-react';
import {
  PlayerProfile,
  RoomState,
  MapId,
  MatchRankingRow,
  PlayerNetworkState,
  LootRarity,
  WeaponOfferPrompt,
  ThrowableType,
  WeaponAttachmentId,
} from '../shared/types.ts';
import { MAPS_CATALOG, resolveWinningMap } from '../shared/maps.ts';
import { NetworkClient } from './game/NetworkClient.ts';
import { GameEngine } from './game/GameEngine.ts';
import { OfflinePracticeSession } from './game/OfflinePracticeSession.ts';
import { MainMenu } from './components/MainMenu.tsx';
import { OutfitForBattlePage } from './components/OutfitForBattlePage.tsx';
import { LobbyScreen } from './components/LobbyScreen.tsx';
import { HUD } from './components/HUD.tsx';
import { ScoreboardModal } from './components/ScoreboardModal.tsx';
import { ProfileModal } from './components/ProfileModal.tsx';
import { FriendsModal } from './components/FriendsModal.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { PauseModal } from './components/PauseModal.tsx';
import { KeypadModal } from './components/KeypadModal.tsx';
import { LiveScoreboardOverlay } from './components/LiveScoreboardOverlay.tsx';
import { BackpackModal, BackpackFocusCategory } from './components/BackpackModal.tsx';
import { HudEditorModal } from './components/HudEditorModal.tsx';
import { HelpModal } from './components/HelpModal.tsx';
import { MapPreviewThumbnail } from './components/MapPreviewThumbnail.tsx';
import { OfflineIndicator } from './components/PWAControls.tsx';
import { soundEngine } from './audio/SoundSystem.ts';
import { getBackendHttpBase } from './game/backendConfig.ts';
import { loadSoldierModelTemplate } from './game/SoldierModelLoader.ts';
import { safeRequestPointerLock } from './game/pointerLock.ts';

const TACTICAL_TIPS = [
  'Instant 0ms Respawn assigns a fresh randomized 4-slot loadout every redeployment.',
  'Loot Suppressors, Extended Mags, Holo Sights, and Grips, then toggle them anytime in Backpack [I].',
  'Search Recon Supply Boxes for the B-3 Keycard or 4-Digit Cipher Paper to breach the Bunker Vault.',
  'Press [V] anytime to switch between crisp First-Person Optics and Tactical Third-Person Over-Shoulder.',
  'Customize HUD cluster positions, button scale, opacity, and high-contrast borders in Settings.',
];

async function syncProfileToBackend(
  playerProfile: PlayerProfile
): Promise<{ recoveryKey?: string; sessionToken?: string } | null> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (playerProfile.sessionToken) {
      headers['Authorization'] = `Bearer ${playerProfile.sessionToken}`;
    }
    const res = await fetch(`${getBackendHttpBase()}/api/players/upsert`, {
      method: 'POST',
      headers,
      body: JSON.stringify(playerProfile),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      recoveryKey: typeof data?.recoveryKey === 'string' ? data.recoveryKey : undefined,
      sessionToken: typeof data?.sessionToken === 'string' ? data.sessionToken : undefined,
    };
  } catch {
    return null;
  }
}

function generate15DigitCode(): string {
  const segment = () => Math.floor(1000 + Math.random() * 9000);
  return `${segment()}-${segment()}-${segment()}-${Math.floor(100 + Math.random() * 900)}`;
}

export default function App() {
  const [isKeypadOpen, setIsKeypadOpen] = useState(false);
  // Local Anonymous Profile State
  const [profile, setProfile] = useState<PlayerProfile>(() => {
    const saved = localStorage.getItem('tpm_player_profile');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {}
    }
    const initial: PlayerProfile = {
      id: 'p_' + Math.random().toString(36).substring(2, 9),
      publicCode: generate15DigitCode(),
      nickname: 'Operator_' + Math.floor(100 + Math.random() * 900),
      outfit: 'woodland',
      createdTime: Date.now(),
      stats: {
        totalKills: 0,
        totalDeaths: 0,
        matchesPlayed: 0,
        headshots: 0,
      },
    };
    localStorage.setItem('tpm_player_profile', JSON.stringify(initial));
    return initial;
  });

  // Navigation State
  const [gameState, setGameState] = useState<'menu' | 'outfit' | 'lobby' | 'playing' | 'results'>('menu');
  const [outfitReturnTarget, setOutfitReturnTarget] = useState<'menu' | 'profile'>('menu');
  const [activeModal, setActiveModal] = useState<'profile' | 'friends' | 'settings' | 'pause' | null>(null);
  const [isPracticeMode, setIsPracticeMode] = useState(false);
  const [practiceMapId, setPracticeMapId] = useState<MapId>('training_ground');
  const [isDeploying, setIsDeploying] = useState(false);
  const [deployTipIdx, setDeployTipIdx] = useState(0);
  const [isJoiningRoom, setIsJoiningRoom] = useState(false);
  const [isHudEditorOpen, setIsHudEditorOpen] = useState(false);
  const [isFirstRunOnboarding, setIsFirstRunOnboarding] = useState(() => localStorage.getItem('tpm_onboarding_seen') !== 'true');
  const [isHelpOpen, setIsHelpOpen] = useState(() => localStorage.getItem('tpm_onboarding_seen') !== 'true');
  const [matchOverBanner, setMatchOverBanner] = useState(false);
  const [hudVersion, setHudVersion] = useState(0);
  const [disconnectCountdown, setDisconnectCountdown] = useState(60);
  const [diagCopied, setDiagCopied] = useState(false);
  const [confirmInviteSwitch, setConfirmInviteSwitch] = useState(false);

  // Network & Room State
  const [isConnected, setIsConnected] = useState(false);
  const [ping, setPing] = useState(24);
  const [currentRoom, setCurrentRoom] = useState<RoomState | null>(null);
  const [remainingTime, setRemainingTime] = useState(300);
  const [rankings, setRankings] = useState<MatchRankingRow[]>([]);
  const [livePlayers, setLivePlayers] = useState<PlayerNetworkState[]>([]);
  const [isScoreboardOpen, setIsScoreboardOpen] = useState(false);
  const [isBackpackOpen, setIsBackpackOpen] = useState(false);
  const [backpackFocusCategory, setBackpackFocusCategory] = useState<BackpackFocusCategory | null>(null);
  const [isAiming, setIsAiming] = useState(false);
  const [chatMessages, setChatMessages] = useState<
    Array<{ sender: string; senderId?: string; senderCode?: string; text: string; time: number }>
  >([{ sender: 'HQ', senderId: 'SYSTEM', text: 'Welcome to The Perfect Multiplayer. Radio channels active.', time: Date.now() }]);

  // Combat Feed, Loot, Vault, Alerts & Accessibility State
  const [killFeed, setKillFeed] = useState<Array<{ killer: string; victim: string; weapon: string; isHeadshot: boolean }>>([]);
  const [hitMarker, setHitMarker] = useState(false);
  const [isHeadshotMarker, setIsHeadshotMarker] = useState(false);
  const [isThirdPerson, setIsThirdPerson] = useState(false);
  const [equippedWeaponId, setEquippedWeaponId] = useState<string>('m4a1');
  const [selectedThrowableType, setSelectedThrowableType] = useState<ThrowableType>('frag');
  const [flashIntensity, setFlashIntensity] = useState(0);
  const [enemyMarkers, setEnemyMarkers] = useState<Array<{ id: string; name: string; health: number; x: number; y: number; dist: number }>>([]);
  const [subtitleBanner, setSubtitleBanner] = useState<string | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [pendingInvite, setPendingInvite] = useState<{
    fromCode: string;
    fromName: string;
    roomCode: string;
    mapId: MapId;
  } | null>(null);
  const [lootToast, setLootToast] = useState<{ message: string; rarity?: LootRarity; items: string[] } | null>(null);
  const [weaponOffer, setWeaponOffer] = useState<WeaponOfferPrompt | null>(null);
  const [bunkerCodeResult, setBunkerCodeResult] = useState<{ success: boolean; message: string; nonce: number } | null>(null);
  const lootToastTimerRef = useRef<number | null>(null);
  const subtitleTimerRef = useRef<number | null>(null);
  const matchOverTimerRef = useRef<number | null>(null);
  const flashRafRef = useRef<number>(0);

  // References
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const gameEngineRef = useRef<GameEngine | null>(null);
  const networkClientRef = useRef<NetworkClient | null>(null);
  const practiceSessionRef = useRef<OfflinePracticeSession | null>(null);
  const isPracticeModeRef = useRef<boolean>(false);
  isPracticeModeRef.current = isPracticeMode;
  const profileRef = useRef<PlayerProfile>(profile);
  profileRef.current = profile;
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const currentRoomRef = useRef(currentRoom);
  currentRoomRef.current = currentRoom;

  const pushSubtitle = (caption: string) => {
    setSubtitleBanner(caption);
    if (subtitleTimerRef.current) clearTimeout(subtitleTimerRef.current);
    subtitleTimerRef.current = window.setTimeout(() => setSubtitleBanner(null), 2400);
  };

  const triggerFlashVisual = (intensity: number, durationMs: number) => {
    if (flashRafRef.current) cancelAnimationFrame(flashRafRef.current);
    const start = performance.now();
    const total = Math.max(400, durationMs);
    const step = (now: number) => {
      const elapsed = now - start;
      if (elapsed >= total) {
        setFlashIntensity(0);
        return;
      }
      const rem = 1 - elapsed / total;
      setFlashIntensity(Math.max(0, Math.min(0.95, intensity * rem * rem)));
      flashRafRef.current = requestAnimationFrame(step);
    };
    flashRafRef.current = requestAnimationFrame(step);
  };

  // Persist Profile to backend registry, store recoveryKey/sessionToken, and preload 3D soldier
  useEffect(() => {
    syncProfileToBackend(profile).then((tokens) => {
      if (tokens && (tokens.recoveryKey || tokens.sessionToken)) {
        setProfile((prev) => {
          const next: PlayerProfile = {
            ...prev,
            recoveryKey: tokens.recoveryKey || prev.recoveryKey,
            sessionToken: tokens.sessionToken || prev.sessionToken,
          };
          localStorage.setItem('tpm_player_profile', JSON.stringify(next));
          return next;
        });
      }
    });
    loadSoldierModelTemplate();
  }, []);

  // Compulsory Fullscreen + Landscape Lock on User's First Tap (Mobile / Touch PWA)
  const requestFullscreenLandscape = () => {
    try {
      const rootEl = document.documentElement;
      if (!document.fullscreenElement && rootEl.requestFullscreen) {
        rootEl.requestFullscreen().catch(() => {});
      }
      const orient = screen.orientation as { lock?: (mode: string) => Promise<void> } | undefined;
      orient?.lock?.('landscape')?.catch(() => {});
    } catch {
      // Safe no-op in restricted browser/iframe contexts
    }
  };

  useEffect(() => {
    const handleFirstTap = () => {
      const isTouchDevice =
        window.matchMedia('(pointer: coarse)').matches ||
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0;
      if (isTouchDevice) {
        requestFullscreenLandscape();
      }
    };

    window.addEventListener('pointerdown', handleFirstTap, { once: true, capture: true });
    window.addEventListener('touchstart', handleFirstTap, { once: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstTap, { capture: true });
      window.removeEventListener('touchstart', handleFirstTap, { capture: true });
    };
  }, []);

  const updateProfile = (updated: Partial<PlayerProfile>) => {
    setProfile((prev) => {
      const next = { ...prev, ...updated };
      localStorage.setItem('tpm_player_profile', JSON.stringify(next));
      syncProfileToBackend(next).then((tokens) => {
        if (tokens && (tokens.recoveryKey || tokens.sessionToken)) {
          setProfile((cur) => {
            const merged: PlayerProfile = {
              ...cur,
              recoveryKey: tokens.recoveryKey || cur.recoveryKey,
              sessionToken: tokens.sessionToken || cur.sessionToken,
            };
            localStorage.setItem('tpm_player_profile', JSON.stringify(merged));
            return merged;
          });
        }
      });
      if (isConnected) {
        networkClientRef.current?.registerPresence(next);
      }
      if (updated.outfit && gameEngineRef.current) {
        gameEngineRef.current.setLocalOutfit(updated.outfit);
      }
      return next;
    });
  };

  // Initialize Network Client
  useEffect(() => {
    const net = new NetworkClient({
      onConnectionChange: (conn) => {
        setIsConnected(conn);
        if (conn) {
          net.registerPresence(profileRef.current);
        }
      },
      onPingUpdate: (p) => setPing(p),
      onJoinedRoom: (room, _yourId) => {
        setIsJoiningRoom(false);
        setIsPracticeMode(false);
        practiceSessionRef.current?.stop();
        practiceSessionRef.current = null;
        const isResumingSameMatch =
          gameStateRef.current === 'playing' &&
          currentRoomRef.current?.roomId === room.roomId &&
          room.status === 'playing' &&
          !!gameEngineRef.current;

        setCurrentRoom(room);
        if (room.remainingSeconds) {
          setRemainingTime(room.remainingSeconds);
        }
        if (room.players) {
          setLivePlayers(Object.values(room.players));
        }
        if (isResumingSameMatch) {
          return;
        }
        if (room.status === 'playing') {
          enterMatchScene(room.selectedMap, false);
        } else if (room.status === 'ended') {
          setGameState('results');
        } else {
          setGameState('lobby');
        }
      },
      onLobbyUpdate: (room) => {
        setCurrentRoom(room);
      },
      onMatchStarting: (mapId, room) => {
        setIsJoiningRoom(false);
        setMatchOverBanner(false);
        if (matchOverTimerRef.current) {
          clearTimeout(matchOverTimerRef.current);
          matchOverTimerRef.current = null;
        }
        setIsPracticeMode(false);
        setCurrentRoom(room);
        setRemainingTime(room.settings.durationSeconds || 300);
        setIsScoreboardOpen(false);
        setIsBackpackOpen(false);
        setBackpackFocusCategory(null);
        setWeaponOffer(null);
        setKillFeed([]);
        enterMatchScene(mapId, false);
      },
      onGameSnapshot: (players, loot, destructibles, bunker, snapshotRemainingTime, activeZones) => {
        if (isPracticeModeRef.current) return;
        if (snapshotRemainingTime !== undefined) {
          setRemainingTime(snapshotRemainingTime);
        }
        setLivePlayers(players);
        const me = players.find((pl) => pl.id === profileRef.current.id);
        if (me?.weaponId) {
          setEquippedWeaponId(me.weaponId);
        }
        if (gameEngineRef.current) {
          gameEngineRef.current.handleGameSnapshot(players, loot, destructibles, bunker, activeZones);
        }
      },
      onKillEvent: (event) => {
        setKillFeed((prev) => [
          ...prev.slice(-4),
          {
            killer: event.killerName,
            victim: event.victimName,
            weapon: event.weaponName,
            isHeadshot: event.isHeadshot,
          },
        ]);
        pushSubtitle(`[Kill] ${event.killerName} eliminated ${event.victimName} (${event.weaponName})`);
      },
      onHitFeedback: (_damage, isHeadshot) => {
        setHitMarker(true);
        setIsHeadshotMarker(isHeadshot);
        soundEngine.playHitMarker(isHeadshot);
        setTimeout(() => setHitMarker(false), 120);
      },
      onGrenadeThrown: (event) => {
        gameEngineRef.current?.spawnGrenadeThrown(
          event.origin,
          event.target,
          event.detonateAt,
          event.grenadeType || 'frag'
        );
        if (event.grenadeType === 'smoke') pushSubtitle('[Audio] Smoke canister deployed');
        else if (event.grenadeType === 'flash') pushSubtitle('[Audio] Flashbang deployed');
        else if (event.grenadeType === 'molotov') pushSubtitle('[Audio] Incendiary fire ignited');
      },
      onFlashEffect: (intensity, durationMs) => {
        gameEngineRef.current?.triggerFlashbangEffect(intensity, durationMs);
        triggerFlashVisual(intensity, durationMs);
        pushSubtitle('[Audio] Flashbang stun ring');
      },
      onPlayerRespawned: (player) => {
        if (player.id === profileRef.current.id) {
          setWeaponOffer(null);
          if (player.weaponId) {
            setEquippedWeaponId(player.weaponId);
          }
        }
        gameEngineRef.current?.handlePlayerRespawned(player);
      },
      onBunkerCodeResult: (success, msg) => {
        if (success) {
          soundEngine.playKeypadSuccess();
          soundEngine.playBunkerDoorOpen();
          pushSubtitle('[Vault] Fortified bunker blast door opened');
        } else {
          soundEngine.playKeypadError();
        }
        setBunkerCodeResult({ success, message: msg, nonce: Date.now() });
      },
      onChestOpened: (_chestId, _weaponName, _rarity, openerName) => {
        soundEngine.playChestOpen();
        pushSubtitle(`[Loot] ${openerName} opened supply cache`);
      },
      onLootFeedback: (feedback) => {
        soundEngine.playPickup();
        setLootToast({
          message: feedback.message,
          rarity: feedback.rarity,
          items: feedback.items,
        });
        if (lootToastTimerRef.current) {
          clearTimeout(lootToastTimerRef.current);
        }
        lootToastTimerRef.current = window.setTimeout(() => {
          setLootToast(null);
        }, 2800);
        if (feedback.weaponOffer) {
          setWeaponOffer(feedback.weaponOffer);
        }
      },
      onInviteReceived: (invite) => {
        soundEngine.playUIClick();
        setConfirmInviteSwitch(false);
        setPendingInvite(invite);
      },
      onMatchOver: (finalRankings) => {
        concludeMatchSession(finalRankings, true);
      },
      onChatBroadcast: (msg) => {
        setChatMessages((prev) => [
          ...prev.slice(-15),
          {
            sender: msg.senderName,
            senderId: msg.senderId,
            senderCode: msg.senderCode,
            text: msg.text,
            time: msg.time,
          },
        ]);
      },
      onError: (errMsg) => {
        setIsJoiningRoom(false);
        setNetworkError(errMsg);
        setTimeout(() => {
          setNetworkError((prev) => (prev === errMsg ? null : prev));
        }, 5000);
      },
      onReconnectFailed: () => {
        setIsJoiningRoom(false);
        setMatchOverBanner(false);
        soundEngine.stopAmbience();
        if (gameEngineRef.current) {
          gameEngineRef.current.dispose();
          gameEngineRef.current = null;
        }
        setCurrentRoom(null);
        setIsKeypadOpen(false);
        setIsBackpackOpen(false);
        setBackpackFocusCategory(null);
        setWeaponOffer(null);
        setGameState('menu');
        setActiveModal(null);
      },
    });

    net.connect();
    networkClientRef.current = net;

    return () => {
      net.disconnect();
      practiceSessionRef.current?.stop();
      if (flashRafRef.current) cancelAnimationFrame(flashRafRef.current);
      if (matchOverTimerRef.current) clearTimeout(matchOverTimerRef.current);
    };
  }, []);

  // 60-Second Disconnect Countdown Timer for active multiplayer rooms
  useEffect(() => {
    if (isConnected || (gameState !== 'lobby' && gameState !== 'playing') || isPracticeMode) {
      setDisconnectCountdown(60);
      return;
    }
    setDisconnectCountdown(60);
    const id = window.setInterval(() => {
      setDisconnectCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [isConnected, gameState, isPracticeMode]);

  // Poll projected enemy line-of-sight HUD markers at ~10Hz while in-game
  useEffect(() => {
    if (gameState !== 'playing') {
      setEnemyMarkers([]);
      return;
    }
    const timer = window.setInterval(() => {
      if (gameEngineRef.current) {
        setEnemyMarkers(gameEngineRef.current.getProjectedHudMarkers());
      }
    }, 100);
    return () => clearInterval(timer);
  }, [gameState]);

  // Synchronize GameEngine overlay guard whenever any full-screen modal / backpack is active
  useEffect(() => {
    const anyOverlay =
      isBackpackOpen || isScoreboardOpen || isKeypadOpen || isHudEditorOpen || isHelpOpen || activeModal !== null;
    gameEngineRef.current?.setOverlayOpen(anyOverlay);
  }, [isBackpackOpen, isScoreboardOpen, isKeypadOpen, isHudEditorOpen, isHelpOpen, activeModal]);

  const returnToGameCanvas = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (canvasMountRef.current) {
      const canvas = (canvasMountRef.current.querySelector('canvas') || canvasMountRef.current) as HTMLElement;
      canvas.focus?.();
      safeRequestPointerLock(canvas);
    }
  };

  const triggerGrenadeAction = () => {
    if (gameEngineRef.current) {
      gameEngineRef.current.inputState.throwGrenadeType = gameEngineRef.current.selectedThrowableType;
      gameEngineRef.current.inputState.throwGrenade = true;
      setTimeout(() => {
        if (gameEngineRef.current) gameEngineRef.current.inputState.throwGrenade = false;
      }, 200);
    }
  };

  const triggerMedkitAction = () => {
    if (gameEngineRef.current) {
      gameEngineRef.current.inputState.useMedkit = true;
      setTimeout(() => {
        if (gameEngineRef.current) gameEngineRef.current.inputState.useMedkit = false;
      }, 200);
    }
  };

  const concludeMatchSession = (finalRankings: MatchRankingRow[], recordOnlineStats: boolean) => {
    soundEngine.stopAmbience();
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    gameEngineRef.current?.setFiring(false);
    gameEngineRef.current?.setOverlayOpen(true);
    setIsDeploying(false);
    setActiveModal(null);
    setIsScoreboardOpen(false);
    setIsBackpackOpen(false);
    setBackpackFocusCategory(null);
    setIsKeypadOpen(false);
    setIsHudEditorOpen(false);
    setWeaponOffer(null);
    setRankings(finalRankings);

    if (recordOnlineStats) {
      const myRow = finalRankings.find((r) => r.id === profileRef.current.id);
      if (myRow) {
        const prevStats = profileRef.current.stats;
        updateProfile({
          stats: {
            totalKills: (prevStats?.totalKills || 0) + (myRow.kills || 0),
            totalDeaths: (prevStats?.totalDeaths || 0) + (myRow.deaths || 0),
            headshots: (prevStats?.headshots || 0) + (myRow.headshots || 0),
            matchesPlayed: (prevStats?.matchesPlayed || 0) + 1,
          },
        });
      }
    }

    setMatchOverBanner(true);
    setGameState('results');
    if (matchOverTimerRef.current) clearTimeout(matchOverTimerRef.current);
    matchOverTimerRef.current = window.setTimeout(() => {
      setMatchOverBanner(false);
      matchOverTimerRef.current = null;
    }, 1600);
  };

  const enterMatchScene = (mapId: MapId, practiceMode: boolean = false) => {
    setDeployTipIdx((prev) => (prev + 1) % TACTICAL_TIPS.length);
    setIsDeploying(true);
    setGameState('playing');
    setActiveModal(null);
    setFlashIntensity(0);
    soundEngine.startAmbience();

    setTimeout(() => {
      if (gameStateRef.current !== 'playing') {
        setIsDeploying(false);
        return;
      }
      if (canvasMountRef.current && !gameEngineRef.current) {
        const engine = new GameEngine(canvasMountRef.current, {
          onSendInput: (input) => {
            const payload = {
              ...input,
              x: gameEngineRef.current?.predictedPos.x,
              y: gameEngineRef.current?.predictedPos.y,
              z: gameEngineRef.current?.predictedPos.z,
              weaponId: gameEngineRef.current?.localState?.weaponId,
              ammo: gameEngineRef.current?.localState?.ammo,
            };
            if (isPracticeModeRef.current && practiceSessionRef.current) {
              practiceSessionRef.current.handleInput(payload);
            } else {
              networkClientRef.current?.sendInput(payload);
            }
          },
          onFireShot: (origin, direction, weaponId) => {
            if (isPracticeModeRef.current && practiceSessionRef.current) {
              practiceSessionRef.current.fireShot(origin, direction, weaponId);
            } else {
              networkClientRef.current?.fireShot(origin, direction, weaponId);
            }
          },
          onInteract: (targetId, type, codeInput, targetSlot) => {
            if (isPracticeModeRef.current && practiceSessionRef.current) {
              practiceSessionRef.current.interact(targetId, type, codeInput, targetSlot);
            } else {
              networkClientRef.current?.interact(targetId, type, codeInput, targetSlot);
            }
          },
          onOpenKeypad: () => {
            setBunkerCodeResult(null);
            setIsKeypadOpen(true);
          },
          onHitMarker: () => {},
          onAimChange: (aiming) => {
            setIsAiming(aiming);
          },
          onCameraModeChange: (isTpp) => {
            setIsThirdPerson(isTpp);
          },
          onWeaponChange: (weaponId) => {
            setEquippedWeaponId(weaponId);
          },
          onThrowableTypeChange: (t) => {
            setSelectedThrowableType(t);
          },
          onFlashEffect: (intensity, durationMs) => {
            triggerFlashVisual(intensity, durationMs);
          },
          onToggleScoreboard: () => {
            setIsScoreboardOpen((prev) => !prev);
          },
          onToggleBackpack: () => {
            setBackpackFocusCategory(null);
            setIsBackpackOpen((prev) => !prev);
          },
        });
        engine.localPlayerId = profileRef.current.id;
        engine.setLocalOutfit(profileRef.current.outfit);
        engine.setThirdPerson(isThirdPerson);
        gameEngineRef.current = engine;
      }

      if (gameEngineRef.current) {
        gameEngineRef.current.setLocalOutfit(profileRef.current.outfit);
        gameEngineRef.current.loadMap(mapId, [], []);
      }

      if (practiceMode) {
        practiceSessionRef.current?.stop();
        const session = new OfflinePracticeSession(
          mapId,
          profileRef.current,
          {
            onSnapshot: (players, loot, destructibles, bunker, remSec, zones) => {
              setRemainingTime(remSec);
              setLivePlayers(players);
              const me = players.find((pl) => pl.id === profileRef.current.id);
              if (me?.weaponId) setEquippedWeaponId(me.weaponId);
              gameEngineRef.current?.handleGameSnapshot(players, loot, destructibles, bunker, zones);
            },
            onKillEvent: (event) => {
              setKillFeed((prev) => [
                ...prev.slice(-4),
                { killer: event.killerName, victim: event.victimName, weapon: event.weaponName, isHeadshot: event.isHeadshot },
              ]);
            },
            onHitFeedback: (_dmg, isHeadshot) => {
              setHitMarker(true);
              setIsHeadshotMarker(isHeadshot);
              soundEngine.playHitMarker(isHeadshot);
              setTimeout(() => setHitMarker(false), 120);
            },
            onGrenadeThrown: (event) => {
              gameEngineRef.current?.spawnGrenadeThrown(event.origin, event.target, event.detonateAt, event.grenadeType);
            },
            onFlashEffect: (intensity, durationMs) => {
              gameEngineRef.current?.triggerFlashbangEffect(intensity, durationMs);
            },
            onPlayerRespawned: (player) => {
              if (player.id === profileRef.current.id) {
                setWeaponOffer(null);
                if (player.weaponId) setEquippedWeaponId(player.weaponId);
              }
              gameEngineRef.current?.handlePlayerRespawned(player);
            },
            onBunkerCodeResult: (success, msg) => {
              if (success) {
                soundEngine.playKeypadSuccess();
                soundEngine.playBunkerDoorOpen();
              } else {
                soundEngine.playKeypadError();
              }
              setBunkerCodeResult({ success, message: msg, nonce: Date.now() });
            },
            onChestOpened: () => {
              soundEngine.playChestOpen();
            },
            onLootFeedback: (feedback) => {
              soundEngine.playPickup();
              setLootToast({ message: feedback.message, rarity: feedback.rarity, items: feedback.items });
              if (lootToastTimerRef.current) clearTimeout(lootToastTimerRef.current);
              lootToastTimerRef.current = window.setTimeout(() => setLootToast(null), 2800);
              if (feedback.weaponOffer) setWeaponOffer(feedback.weaponOffer);
            },
            onMatchOver: (finalRankings) => {
              concludeMatchSession(finalRankings, false);
            },
          },
          5,
          300
        );
        practiceSessionRef.current = session;
        session.start();
      }

      setTimeout(() => setIsDeploying(false), 1100);
    }, 50);
  };

  const handleStartPractice = (mapId: MapId) => {
    networkClientRef.current?.leaveRoom();
    setCurrentRoom(null);
    setIsPracticeMode(true);
    setPracticeMapId(mapId);
    setKillFeed([]);
    setWeaponOffer(null);
    setLootToast(null);
    setIsScoreboardOpen(false);
    setIsBackpackOpen(false);
    enterMatchScene(mapId, true);
  };

  const handleQuickMatch = () => {
    if (isJoiningRoom) return;
    setIsJoiningRoom(true);
    setIsPracticeMode(false);
    networkClientRef.current?.quickMatch(profile);
    window.setTimeout(() => setIsJoiningRoom(false), 6000);
  };

  const handleHostGame = () => {
    if (isJoiningRoom) return;
    setIsJoiningRoom(true);
    setIsPracticeMode(false);
    networkClientRef.current?.joinLobby(profile);
    window.setTimeout(() => setIsJoiningRoom(false), 6000);
  };

  const handleJoinGame = (code: string) => {
    if (isJoiningRoom) return;
    setIsJoiningRoom(true);
    setIsPracticeMode(false);
    networkClientRef.current?.joinLobby(profile, code);
    window.setTimeout(() => setIsJoiningRoom(false), 6000);
  };

  const handleVoteMap = (mapId: MapId) => {
    setCurrentRoom((prev) => {
      if (!prev) return prev;
      const nextVotes = { ...(prev.mapVotes || {}), [profile.id]: mapId };
      return {
        ...prev,
        mapVotes: nextVotes,
        selectedMap: resolveWinningMap(nextVotes, prev.selectedMap, mapId),
      };
    });
    networkClientRef.current?.voteMap(mapId);
  };

  const handleUpdateSettings = (settings: any) => {
    networkClientRef.current?.updateSettings(settings);
  };

  const handleStartMatch = () => {
    networkClientRef.current?.startMatch();
  };

  const handleLeaveMatch = () => {
    soundEngine.stopAmbience();
    practiceSessionRef.current?.stop();
    practiceSessionRef.current = null;
    setIsPracticeMode(false);
    if (gameEngineRef.current) {
      gameEngineRef.current.dispose();
      gameEngineRef.current = null;
    }
    networkClientRef.current?.leaveRoom();
    setCurrentRoom(null);
    setLivePlayers([]);
    setEnemyMarkers([]);
    setFlashIntensity(0);
    setIsKeypadOpen(false);
    setIsBackpackOpen(false);
    setBackpackFocusCategory(null);
    setBunkerCodeResult(null);
    setWeaponOffer(null);
    setLootToast(null);
    setGameState('menu');
    setActiveModal(null);
  };

  return (
    <div className="fixed inset-0 w-[100dvw] h-[100dvh] max-w-[100dvw] max-h-[100dvh] overflow-hidden bg-black font-sans select-none">
      {/* 3D WebGL Canvas Isolated Mount Container */}
      <div
        ref={canvasMountRef}
        className={`absolute inset-0 z-0 ${gameState === 'playing' ? 'block' : 'hidden'}`}
      />

      {/* GAMEPLAY HUD OVERLAY */}
      {gameState === 'playing' && (
        <HUD
          playerState={gameEngineRef.current?.localState ?? null}
          equippedWeaponId={equippedWeaponId}
          mapId={isPracticeMode ? practiceMapId : currentRoom?.selectedMap || 'military_base'}
          remainingSeconds={remainingTime}
          ping={ping}
          isThirdPerson={isThirdPerson}
          isAiming={isAiming}
          flashIntensity={flashIntensity}
          selectedThrowableType={selectedThrowableType}
          onCycleThrowableType={() => {
            if (gameEngineRef.current) {
              setSelectedThrowableType(gameEngineRef.current.cycleThrowableType());
            }
          }}
          isPracticeMode={isPracticeMode}
          onResetPractice={() => practiceSessionRef.current?.resetMatch()}
          enemyMarkers={enemyMarkers}
          subtitleBanner={subtitleBanner}
          onToggleCamera={() => {
            if (gameEngineRef.current) {
              gameEngineRef.current.toggleThirdPerson();
            } else {
              setIsThirdPerson((prev) => !prev);
            }
          }}
          onFire={() => gameEngineRef.current?.fireWeapon()}
          onFireStart={() => gameEngineRef.current?.setFiring(true)}
          onFireEnd={() => gameEngineRef.current?.setFiring(false)}
          onAim={(aiming) => {
            setIsAiming(aiming);
            if (gameEngineRef.current) {
              gameEngineRef.current.setAiming(aiming);
            }
          }}
          onReload={() => gameEngineRef.current?.triggerReload()}
          onJump={() => {
            if (gameEngineRef.current) {
              gameEngineRef.current.inputState.isJumping = true;
              setTimeout(() => {
                if (gameEngineRef.current) gameEngineRef.current.inputState.isJumping = false;
              }, 200);
            }
          }}
          onCrouch={() => {
            if (gameEngineRef.current) {
              gameEngineRef.current.inputState.isCrouching = !gameEngineRef.current.inputState.isCrouching;
            }
          }}
          onProne={() => {
            if (gameEngineRef.current) {
              gameEngineRef.current.inputState.isProne = !gameEngineRef.current.inputState.isProne;
            }
          }}
          onMelee={() => gameEngineRef.current?.triggerMelee()}
          onGrenade={triggerGrenadeAction}
          onMedkit={triggerMedkitAction}
          onFood={() => gameEngineRef.current?.triggerUseFood()}
          onSwitchSlot={(slot) => {
            gameEngineRef.current?.switchWeaponSlot(slot);
          }}
          onInteract={() => gameEngineRef.current?.triggerInteract()}
          nearbyInteraction={gameEngineRef.current?.nearbyInteraction ?? null}
          hitMarker={hitMarker}
          isHeadshotMarker={isHeadshotMarker}
          killFeed={killFeed}
          onOpenScoreboard={() => setIsScoreboardOpen((prev) => !prev)}
          onOpenPause={() => setActiveModal('pause')}
          onOpenBackpack={(focusCat) => {
            setBackpackFocusCategory(focusCat || null);
            setIsBackpackOpen(true);
          }}
          onSendChat={(text) => {
            if (isPracticeMode) {
              setChatMessages((prev) => [...prev.slice(-15), { sender: profile.nickname, text, time: Date.now() }]);
            } else {
              networkClientRef.current?.sendChat(text);
            }
          }}
          chatMessages={chatMessages}
          roomMode={isPracticeMode ? undefined : currentRoom?.roomMode}
          onTouchAim={(dx, dy) => gameEngineRef.current?.handleTouchAim(dx, dy)}
          onMoveInput={(f, s) => {
            gameEngineRef.current?.setMoveInput(f, s);
          }}
          lootToast={lootToast}
          weaponOffer={weaponOffer}
          onAcceptWeaponOffer={(slot) => {
            if (!weaponOffer) return;
            const actionType = weaponOffer.sourceType === 'chest' ? 'claim_chest_weapon' : 'pickup';
            if (isPracticeMode && practiceSessionRef.current) {
              practiceSessionRef.current.interact(weaponOffer.sourceId, actionType, undefined, slot);
            } else {
              networkClientRef.current?.interact(weaponOffer.sourceId, actionType, undefined, slot);
            }
            soundEngine.playPickup();
            setWeaponOffer(null);
          }}
          onDismissWeaponOffer={() => setWeaponOffer(null)}
          onReturnToGame={returnToGameCanvas}
        />
      )}

      {/* MINECRAFT-STYLE VIRTUAL BACKPACK MODAL */}
      {gameState === 'playing' && isBackpackOpen && (
        <BackpackModal
          playerState={gameEngineRef.current?.localState ?? null}
          equippedWeaponId={equippedWeaponId}
          initialFocusCategory={backpackFocusCategory}
          onSwitchWeaponSlot={(slot) => gameEngineRef.current?.switchWeaponSlot(slot)}
          onThrowGrenade={triggerGrenadeAction}
          onUseMedkit={triggerMedkitAction}
          onConsumeFoodIndex={(idx) => gameEngineRef.current?.triggerUseFood(idx)}
          onToggleAttachment={(attId: WeaponAttachmentId) => {
            soundEngine.playUIClick();
            if (isPracticeMode && practiceSessionRef.current) {
              practiceSessionRef.current.interact(attId, 'toggle_attachment');
            } else {
              networkClientRef.current?.interact(attId, 'toggle_attachment');
            }
          }}
          onClose={() => {
            setIsBackpackOpen(false);
            setBackpackFocusCategory(null);
            returnToGameCanvas();
          }}
        />
      )}

      {/* REAL-TIME IN-GAME LIVE SCOREBOARD OVERLAY */}
      {gameState === 'playing' && isScoreboardOpen && (
        <LiveScoreboardOverlay
          players={livePlayers.length > 0 ? livePlayers : currentRoom ? Object.values(currentRoom.players) : []}
          myPlayerId={profile.id}
          mapId={isPracticeMode ? practiceMapId : currentRoom?.selectedMap || 'military_base'}
          remainingSeconds={remainingTime}
          onClose={() => setIsScoreboardOpen(false)}
        />
      )}

      {/* MAIN MENU */}
      {gameState === 'menu' && (
        <MainMenu
          profile={profile}
          ping={ping}
          isConnected={isConnected}
          isJoining={isJoiningRoom}
          onQuickMatch={handleQuickMatch}
          onHostGame={handleHostGame}
          onJoinGame={handleJoinGame}
          onStartPractice={handleStartPractice}
          onOpenProfile={() => setActiveModal('profile')}
          onOpenOutfit={() => {
            setOutfitReturnTarget('menu');
            setActiveModal(null);
            setGameState('outfit');
          }}
          onOpenSettings={() => setActiveModal('settings')}
        />
      )}

      {/* DEDICATED OUTFIT FOR THE BATTLE PAGE */}
      {gameState === 'outfit' && (
        <OutfitForBattlePage
          profile={profile}
          onSelectOutfit={(outfit) => updateProfile({ outfit })}
          backLabel={outfitReturnTarget === 'profile' ? 'Back to Profile' : 'Back to Dashboard'}
          onBack={() => {
            setGameState('menu');
            if (outfitReturnTarget === 'profile') {
              setActiveModal('profile');
            }
          }}
        />
      )}

      {/* LOBBY SCREEN */}
      {gameState === 'lobby' && currentRoom && (
        <LobbyScreen
          room={currentRoom}
          myProfile={profile}
          onVoteMap={handleVoteMap}
          onUpdateSettings={handleUpdateSettings}
          onToggleReady={() => networkClientRef.current?.toggleReady()}
          onOpenInviteFriends={() => setActiveModal('friends')}
          onStartMatch={handleStartMatch}
          onLeaveLobby={handleLeaveMatch}
          onSendChat={(t) => networkClientRef.current?.sendChat(t)}
          chatMessages={chatMessages}
        />
      )}

      {/* MATCH OVER 1.6S TRANSITION BANNER */}
      {gameState === 'results' && matchOverBanner && (
        <div
          onClick={() => setMatchOverBanner(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center gap-2 text-white cursor-pointer animate-fade-in"
        >
          <span className="text-xs font-mono uppercase tracking-[0.35em] text-amber-400 font-bold">
            OPERATION CONCLUDED
          </span>
          <h2 className="text-4xl sm:text-6xl font-black uppercase tracking-widest text-white drop-shadow-[0_0_30px_rgba(245,158,11,0.45)]">
            MATCH OVER
          </h2>
          <span className="text-[11px] font-mono text-neutral-400">
            Tabulating Final Rankings… (Click to Skip)
          </span>
        </div>
      )}

      {/* SCOREBOARD / RESULTS MODAL */}
      {gameState === 'results' && !matchOverBanner && (
        <ScoreboardModal
          rankings={rankings}
          isQuickMatch={currentRoom?.roomMode === 'quick'}
          isPracticeMode={isPracticeMode}
          onPlayAgain={() => handleStartPractice(practiceMapId)}
          onReturnToLobby={() => {
            soundEngine.stopAmbience();
            if (gameEngineRef.current) {
              gameEngineRef.current.dispose();
              gameEngineRef.current = null;
            }
            networkClientRef.current?.returnToLobby();
            setLivePlayers([]);
            setLootToast(null);
            setIsScoreboardOpen(false);
            setIsBackpackOpen(false);
            setBackpackFocusCategory(null);
            setIsKeypadOpen(false);
            setWeaponOffer(null);
            setGameState('lobby');
          }}
          onReturnToMenu={handleLeaveMatch}
        />
      )}

      {/* IN-MATCH PAUSE MODAL */}
      {activeModal === 'pause' && (
        <PauseModal
          onResume={() => setActiveModal(null)}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenScoreboard={() => {
            setActiveModal(null);
            setIsScoreboardOpen(true);
          }}
          onOpenHelp={() => {
            setIsFirstRunOnboarding(false);
            setIsHelpOpen(true);
          }}
          onLeaveMatch={handleLeaveMatch}
        />
      )}

      {/* PROFILE MODAL */}
      {activeModal === 'profile' && (
        <ProfileModal
          profile={profile}
          onUpdateProfile={updateProfile}
          onOpenOutfit={() => {
            setOutfitReturnTarget('profile');
            setActiveModal(null);
            setGameState('outfit');
          }}
          onOpenFriends={() => setActiveModal('friends')}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* FRIENDS MODAL */}
      {activeModal === 'friends' && (
        <FriendsModal
          myPublicCode={profile.publicCode}
          sessionToken={profile.sessionToken}
          activeRoomCode={currentRoom?.roomCode}
          onClose={() => setActiveModal(null)}
          onInviteFriend={(code) => {
            if (currentRoom) {
              networkClientRef.current?.sendInvite(code, currentRoom.roomCode);
            }
          }}
        />
      )}

      {/* SETTINGS MODAL */}
      {activeModal === 'settings' && (
        <SettingsModal
          playerPublicCode={profile.publicCode}
          onClose={() => setActiveModal(null)}
          onSettingsChanged={() => {
            gameEngineRef.current?.applyRuntimeSettings();
            setHudVersion((v) => v + 1);
          }}
          onOpenHudEditor={() => setIsHudEditorOpen(true)}
          onOpenHelp={() => {
            setIsFirstRunOnboarding(false);
            setIsHelpOpen(true);
          }}
          onOpenProfile={
            gameState === 'menu' || gameState === 'outfit'
              ? () => setActiveModal('profile')
              : undefined
          }
          onOpenOutfit={
            gameState === 'menu' || gameState === 'outfit'
              ? () => {
                  setOutfitReturnTarget('menu');
                  setActiveModal(null);
                  setGameState('outfit');
                }
              : undefined
          }
          onOpenFriends={
            gameState === 'menu' || gameState === 'outfit' || gameState === 'lobby'
              ? () => setActiveModal('friends')
              : undefined
          }
        />
      )}

      {/* INTERACTIVE HUD LAYOUT CUSTOMIZER */}
      <HudEditorModal
        isOpen={isHudEditorOpen}
        onClose={() => setIsHudEditorOpen(false)}
        onSaved={() => {
          gameEngineRef.current?.applyRuntimeSettings();
          setHudVersion((v) => v + 1);
        }}
      />

      {/* OPERATOR FIELD MANUAL & FIRST-RUN ONBOARDING */}
      <HelpModal
        isOpen={isHelpOpen}
        isFirstRun={isFirstRunOnboarding}
        onClose={() => {
          localStorage.setItem('tpm_onboarding_seen', 'true');
          setIsHelpOpen(false);
          setIsFirstRunOnboarding(false);
        }}
        onCompleteOnboarding={() => {
          localStorage.setItem('tpm_onboarding_seen', 'true');
          setIsFirstRunOnboarding(false);
        }}
      />

      {/* BUNKER VAULT KEYPAD ACCESS MODAL */}
      {isKeypadOpen && (
        <KeypadModal
          onClose={() => {
            setIsKeypadOpen(false);
            setBunkerCodeResult(null);
          }}
          onSubmitCode={(code) => {
            if (isPracticeMode && practiceSessionRef.current) {
              practiceSessionRef.current.interact('bunker_keypad', 'bunker_code', code);
            } else {
              networkClientRef.current?.interact('bunker_keypad', 'bunker_code', code);
            }
          }}
          bunkerName="SECTOR B-3 VAULT ACCESS TERMINAL"
          hasKeycard={!!gameEngineRef.current?.localState?.hasKeycard}
          discoveredCode={gameEngineRef.current?.localState?.discoveredCode}
          bunkerResult={bunkerCodeResult}
        />
      )}

      {/* DEPLOYMENT SECTOR BRIEFING OVERLAY (SKIPPABLE) */}
      {isDeploying && (
        <div
          key={`deploy-${hudVersion}`}
          className="fixed inset-0 z-50 bg-neutral-950/92 backdrop-blur-md flex items-center justify-center p-4 text-white pointer-events-auto"
        >
          {(() => {
            const activeMapId = isPracticeMode ? practiceMapId : currentRoom?.selectedMap || 'military_base';
            const meta = MAPS_CATALOG[activeMapId] || MAPS_CATALOG['military_base'];
            return (
              <div className="max-w-md w-full bg-neutral-900 border border-amber-400/40 rounded-3xl p-5 shadow-2xl flex flex-col gap-3.5 animate-fade-in">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-amber-400 font-black uppercase tracking-widest">SECTOR BRIEFING</span>
                  <span className="text-neutral-400 uppercase">{meta.size} ARENA</span>
                </div>
                <MapPreviewThumbnail mapId={activeMapId} isSelected={false} isLeading={false} />
                <div>
                  <h3 className="text-lg font-black uppercase tracking-wide text-white">{meta.name}</h3>
                  <p className="text-xs text-neutral-400 mt-0.5 leading-relaxed">{meta.description}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-black/50 border border-white/10 text-[11px] font-mono text-emerald-300">
                  TIP: {TACTICAL_TIPS[deployTipIdx]}
                </div>
                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-2 text-xs font-mono text-amber-300">
                    <div className="w-4 h-4 rounded-full border-2 border-amber-400 border-t-transparent animate-spin" />
                    <span>Synchronizing Sector…</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsDeploying(false)}
                    className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs font-mono uppercase tracking-wider cursor-pointer"
                  >
                    Enter Arena
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* 60-SECOND RECONNECT COUNTDOWN OVERLAY WHEN MULTIPLAYER WS DROPS */}
      {!isConnected && (gameState === 'lobby' || gameState === 'playing') && !isPracticeMode && (
        <div className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-neutral-900 border-2 border-amber-400/60 rounded-3xl p-6 shadow-2xl text-white flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <div className="flex items-center gap-2.5 text-amber-400 font-mono text-xs font-black uppercase tracking-wider">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
                <span>CONNECTION INTERRUPTED</span>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-300 font-mono font-black text-xs tabular-nums">
                {disconnectCountdown}s LEFT
              </span>
            </div>

            <p className="text-xs font-mono text-neutral-300 leading-relaxed">
              Attempting automatic reconnection to your match slot ({currentRoom?.roomCode || 'Active Session'}). Your seat is held for up to 60 seconds.
            </p>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => networkClientRef.current?.connect()}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Retry Connection Now</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const info = `Operator=${profile.publicCode} Room=${currentRoom?.roomCode || 'none'} State=${gameState} Countdown=${disconnectCountdown}s`;
                    navigator.clipboard?.writeText(info).catch(() => {});
                    setDiagCopied(true);
                    setTimeout(() => setDiagCopied(false), 1800);
                  }}
                  className="py-2 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {diagCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{diagCopied ? 'Copied' : 'Copy Diagnostics'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLeaveMatch}
                  className="py-2 px-3 rounded-xl bg-red-950/60 hover:bg-red-900/70 border border-red-500/40 text-red-300 font-bold text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Main Menu</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DISMISSIBLE NETWORK ERROR TOAST */}
      {networkError && (
        <div className="fixed top-14 right-4 z-50 max-w-sm bg-red-950/95 border border-red-400/60 text-red-200 px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2.5 text-xs font-mono">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          <span className="flex-1">{networkError}</span>
          <button type="button" onClick={() => setNetworkError(null)} className="text-red-300 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ACTIONABLE ROOM INVITE TOAST WITH MID-MATCH CONFIRMATION GUARD */}
      {pendingInvite && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[105] bg-neutral-950/95 border border-amber-400/70 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 text-xs font-mono">
          <UserCheck className="w-4 h-4 text-amber-400 shrink-0" />
          {confirmInviteSwitch ? (
            <>
              <div className="text-amber-200">
                Leave current match/lobby and join Room <span className="font-bold text-white">{pendingInvite.roomCode}</span>?
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUIClick();
                  const code = pendingInvite.roomCode;
                  setConfirmInviteSwitch(false);
                  setPendingInvite(null);
                  handleLeaveMatch();
                  handleJoinGame(code);
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-[11px] uppercase whitespace-nowrap"
              >
                Leave &amp; Join
              </button>
              <button
                type="button"
                onClick={() => setConfirmInviteSwitch(false)}
                className="px-2 py-1 text-neutral-400 hover:text-white"
              >
                Stay
              </button>
            </>
          ) : (
            <>
              <div>
                <div className="font-bold text-amber-300">
                  {pendingInvite.fromName} invited you to Room {pendingInvite.roomCode}
                </div>
                <div className="text-[10px] text-neutral-400">
                  Sector: {MAPS_CATALOG[pendingInvite.mapId]?.name || pendingInvite.mapId}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUIClick();
                  if (gameState === 'playing' || gameState === 'lobby') {
                    setConfirmInviteSwitch(true);
                    return;
                  }
                  const code = pendingInvite.roomCode;
                  setPendingInvite(null);
                  handleJoinGame(code);
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-[11px] uppercase whitespace-nowrap"
              >
                Join
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmInviteSwitch(false);
                  setPendingInvite(null);
                }}
                className="p-1 text-neutral-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      )}

      {/* OFFLINE STATUS INDICATOR */}
      <OfflineIndicator />

      {/* COMPULSORY LANDSCAPE PORTRAIT BLOCKER OVERLAY (@media orientation: portrait) */}
      <div className="portrait-lock-overlay bg-neutral-950/98 backdrop-blur-xl flex-col items-center justify-center p-6 text-center text-white">
        <div className="w-20 h-20 rounded-3xl bg-amber-500/10 border border-amber-400/40 flex items-center justify-center text-amber-400 mb-5 shadow-[0_0_30px_rgba(245,158,11,0.25)]">
          <RotateCw className="w-10 h-10 animate-spin" style={{ animationDuration: '4s' }} />
        </div>
        <h2 className="text-xl font-black uppercase tracking-wider text-white mb-2">
          Rotate Device to Landscape
        </h2>
        <p className="text-xs font-mono text-neutral-400 max-w-xs leading-relaxed mb-6">
          The Perfect Multiplayer requires horizontal landscape orientation for tactical combat controls.
        </p>
        <button
          type="button"
          onClick={requestFullscreenLandscape}
          className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs font-mono uppercase tracking-wider shadow-lg active:scale-95 transition touch-manipulation"
        >
          Lock Landscape Mode
        </button>
      </div>
    </div>
  );
}
