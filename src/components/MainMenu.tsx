import React, { useState } from 'react';
import {
  Play,
  PlusCircle,
  LogIn,
  User,
  Settings,
  Crosshair,
  Target,
  Shirt,
  Users,
  Shield,
  ChevronRight,
  ArrowLeft,
  Clock,
  Bot,
  Map as MapIcon,
  Check,
  Minus,
  Plus,
} from 'lucide-react';
import { PlayerProfile, CamoPattern, MapId } from '../../shared/types.ts';
import { ALL_MAP_IDS, MAPS_CATALOG } from '../../shared/maps.ts';
import { countEquippedCosmetics, sanitizeCosmeticLoadout } from '../../shared/cosmetics.ts';
import { soundEngine } from '../audio/SoundSystem.ts';
import { getBackendHttpBase } from '../game/backendConfig.ts';
import { preloadMatchAssets } from '../game/GameEngine.ts';
import { FullscreenButton } from './FullscreenButton.tsx';
import { LandscapeFitContainer } from './LandscapeFitContainer.tsx';
import { MapPreviewThumbnail } from './MapPreviewThumbnail.tsx';

interface MainMenuProps {
  profile: PlayerProfile;
  ping: number;
  isConnected: boolean;
  onQuickMatch: () => void;
  onHostGame: (settings: { durationSeconds: number; botCount: number }, mapVote: MapId) => void;
  onJoinGame: (code: string, mapVote?: MapId) => void;
  onStartPractice: (mapId: MapId) => void;
  onOpenProfile: () => void;
  onOpenOutfit: () => void;
  onOpenSettings: () => void;
  isJoining?: boolean;
}

type MenuStep = 'home' | 'host_setup' | 'host_map' | 'join_code' | 'join_map' | 'practice_map';

interface VerifiedRoomPreview {
  roomCode: string;
  humanCount: number;
  botCount: number;
  maxPlayers: number;
  selectedMap: MapId;
  durationSeconds: number;
}

const DURATION_OPTIONS_MIN = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30];
const BOT_PRESETS = [0, 2, 4, 6, 8, 10, 12, 14];

const CAMO_META: Record<CamoPattern, { label: string; swatch: string }> = {
  woodland: { label: 'Woodland Standard', swatch: '#3d4f3b' },
  desert: { label: 'Desert Tan Khaki', swatch: '#c2a677' },
  arctic: { label: 'Arctic Snowdrifts', swatch: '#dee5eb' },
  urban: { label: 'Urban Slate Gray', swatch: '#4f5459' },
  black_ops: { label: 'Black Ops Night', swatch: '#1c1e21' },
};

export const MainMenu: React.FC<MainMenuProps> = ({
  profile,
  ping,
  isConnected,
  onQuickMatch,
  onHostGame,
  onJoinGame,
  onStartPractice,
  onOpenProfile,
  onOpenOutfit,
  onOpenSettings,
  isJoining = false,
}) => {
  const [step, setStep] = useState<MenuStep>('home');

  // Host room wizard state
  const [hostDurationMin, setHostDurationMin] = useState<number>(5);
  const [hostBotCount, setHostBotCount] = useState<number>(4);
  const [hostMapVote, setHostMapVote] = useState<MapId>('military_base');

  // Join room wizard state
  const [roomCode, setRoomCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isCheckingRoom, setIsCheckingRoom] = useState(false);
  const [verifiedRoom, setVerifiedRoom] = useState<VerifiedRoomPreview | null>(null);
  const [guestMapVote, setGuestMapVote] = useState<MapId>('military_base');

  // Practice map state
  const [practiceMapId, setPracticeMapId] = useState<MapId>('training_ground');

  const handleJoinLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,6}$/.test(cleaned)) {
      setJoinError('Enter 4–6 alphanumeric characters (e.g. X7K2P).');
      return;
    }

    setJoinError(null);
    setIsCheckingRoom(true);
    soundEngine.playUIClick();

    try {
      const res = await fetch(`${getBackendHttpBase()}/api/rooms/${encodeURIComponent(cleaned)}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.exists) {
        setJoinError(data?.error || 'Room not found or match already closed.');
        setIsCheckingRoom(false);
        return;
      }
      if (typeof data.humanCount === 'number' && typeof data.maxPlayers === 'number' && data.humanCount >= data.maxPlayers) {
        setJoinError(`Room ${cleaned} is full (${data.humanCount}/${data.maxPlayers} players).`);
        setIsCheckingRoom(false);
        return;
      }

      const preview: VerifiedRoomPreview = {
        roomCode: data.roomCode || cleaned,
        humanCount: Number(data.humanCount) || 1,
        botCount: Number(data.botCount) || 0,
        maxPlayers: Number(data.maxPlayers) || 15,
        selectedMap: (data.selectedMap as MapId) || 'military_base',
        durationSeconds: Number(data.durationSeconds) || 300,
      };
      setVerifiedRoom(preview);
      setGuestMapVote(preview.selectedMap);
      void preloadMatchAssets();
      setStep('join_map');
    } catch {
      setJoinError('Unable to reach server. Check your connection.');
    } finally {
      setIsCheckingRoom(false);
    }
  };

  const kdRatio =
    profile.stats.totalDeaths === 0
      ? profile.stats.totalKills
      : Math.round((profile.stats.totalKills / profile.stats.totalDeaths) * 100) / 100;

  const activeCamo = CAMO_META[profile.outfit] || CAMO_META.woodland;
  const equippedCosmeticCount = countEquippedCosmetics(
    sanitizeCosmeticLoadout(profile.cosmeticLoadout ?? null, !profile.cosmeticLoadout)
  );

  const handleHeaderBack = () => {
    soundEngine.playUIClick();
    if (step === 'host_map') {
      setStep('host_setup');
    } else if (step === 'join_map') {
      setStep('join_code');
    } else {
      setJoinError(null);
      setStep('home');
    }
  };

  const renderMapGrid = (
    selectedMapId: MapId,
    onSelect: (mId: MapId) => void
  ) => (
    <div className="grid grid-cols-5 gap-2 flex-1 min-h-0">
      {ALL_MAP_IDS.map((mId) => {
        const meta = MAPS_CATALOG[mId];
        const isSelected = selectedMapId === mId;
        return (
          <button
            type="button"
            key={mId}
            onClick={() => {
              soundEngine.playUIClick();
              onSelect(mId);
            }}
            className={`relative text-left p-1.5 rounded-xl border transition flex flex-col justify-between touch-manipulation active:scale-[0.98] ${
              isSelected
                ? 'bg-amber-500/15 border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.25)]'
                : 'bg-neutral-900/75 border-white/10 hover:border-white/30'
            }`}
          >
            <div className="w-full min-w-0">
              <MapPreviewThumbnail mapId={mId} isSelected={isSelected} isLeading={false} compact />
              <div className="text-[11px] font-black text-white truncate leading-tight">{meta.name}</div>
              <div className="text-[9.5px] text-neutral-400 line-clamp-1 mt-0.5 leading-tight">
                {meta.description}
              </div>
            </div>
            <div className="mt-1 flex items-center justify-between text-[9.5px] font-mono">
              <span className="text-neutral-500 uppercase">{meta.size}</span>
              {isSelected ? (
                <span className="text-amber-400 font-black flex items-center gap-1">
                  <Check className="w-2.5 h-2.5" /> SELECTED
                </span>
              ) : (
                <span className="text-neutral-500 uppercase">TAP</span>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );

  return (
    <LandscapeFitContainer minWidth={1000} minHeight={460} className="bg-neutral-950">
      <div className="relative w-full h-full flex flex-col bg-neutral-950 text-white overflow-hidden select-none font-sans">
        {/* Background Subtle Atmosphere */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(245,158,11,0.09),rgba(255,255,255,0))] pointer-events-none" />
        <div className="absolute inset-0 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:32px_32px] opacity-[0.03] pointer-events-none" />

        {/* AUTO-SCALED HEADER BAR */}
        <header className="relative z-10 border-b border-white/10 bg-neutral-950/90 backdrop-blur-md shrink-0">
          <div className="w-full max-w-6xl mx-auto flex items-center justify-between gap-4 px-5 py-2">
            <div className="flex items-center gap-3 min-w-0">
              {step !== 'home' ? (
                <button
                  type="button"
                  onClick={handleHeaderBack}
                  className="min-h-[38px] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 hover:border-amber-400/50 text-xs font-bold text-white transition active:scale-95 touch-manipulation whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Back</span>
                </button>
              ) : (
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0">
                  <Crosshair className="w-4 h-4" />
                </div>
              )}

              <div className="min-w-0">
                <h1 className="text-base font-black tracking-wide uppercase truncate leading-tight">
                  {step === 'home' && 'The Perfect Multiplayer'}
                  {step === 'host_setup' && 'Host Custom Room · Match Parameters'}
                  {step === 'host_map' && 'Host Custom Room · Vote Your Sector'}
                  {step === 'join_code' && 'Join Private Room · Enter Access Code'}
                  {step === 'join_map' && 'Join Private Room · Vote Your Sector'}
                  {step === 'practice_map' && 'Offline Practice · Select Battleground'}
                </h1>
                <div className="flex items-center gap-2 text-[11px] text-neutral-400 font-mono leading-tight mt-0.5">
                  <span>Tactical 3D FPS</span>
                  <span aria-hidden="true" className="text-neutral-600">·</span>
                  <span className={isConnected ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
                    {isConnected ? `Server ${ping}ms` : 'Offline'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Controls: Fullscreen, Profile & Settings */}
            <div className="flex items-center gap-2.5 shrink-0">
              <FullscreenButton />

              <button
                type="button"
                onClick={() => {
                  soundEngine.playUIClick();
                  onOpenProfile();
                }}
                className="min-h-[40px] flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 hover:border-amber-400/50 transition text-xs font-bold text-white active:scale-95 touch-manipulation whitespace-nowrap shrink-0"
              >
                <User className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Profile</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playUIClick();
                  onOpenSettings();
                }}
                className="min-h-[40px] flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 hover:border-amber-400/50 transition text-xs font-bold text-white active:scale-95 touch-manipulation whitespace-nowrap shrink-0"
              >
                <Settings className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Settings</span>
              </button>
            </div>
          </div>
        </header>

        {/* ZERO-SCROLL MAIN STAGE */}
        <main className="relative z-10 flex-1 min-h-0 w-full max-w-6xl mx-auto px-5 py-2 overflow-hidden flex flex-col justify-between gap-2">
          {step === 'home' && (
            <>
              <div className="flex flex-col gap-2.5 [@media(min-height:740px)]:my-auto">
                <div className="grid grid-cols-12 gap-3.5 items-stretch">
                  {/* Hero Combat Deployment Card (8 cols) */}
                  <div className="col-span-8 rounded-3xl bg-neutral-900/85 border border-white/10 p-4 shadow-2xl backdrop-blur-xl flex flex-col justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2 text-[11px] font-mono text-neutral-400">
                        <span className="text-amber-400 font-bold tracking-wider uppercase">Combat Deployment</span>
                        <span aria-hidden="true" className="text-neutral-600">·</span>
                        <span>15-Player Free-For-All</span>
                        <span aria-hidden="true" className="text-neutral-600">·</span>
                        <span>0ms Instant Respawn</span>
                      </div>

                      <h2 className="text-xl font-black uppercase tracking-tight text-white leading-none mt-0.5">
                        Free-For-All Deathmatch
                      </h2>
                      <p className="text-xs text-neutral-300 leading-snug max-w-2xl">
                        Deploy across 10 tactical 3D battlegrounds with fortified Vault-07 bunkers, destructible cover, and 80 randomized armaments.
                      </p>
                    </div>

                    {/* Primary & Secondary Play CTAs */}
                    <div className="flex flex-col gap-2">
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          disabled={isJoining}
                          onClick={() => {
                            soundEngine.playUIClick();
                            onQuickMatch();
                          }}
                          className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 disabled:opacity-60 disabled:cursor-wait text-black font-black text-sm tracking-wide uppercase transition shadow-[0_0_24px_rgba(245,158,11,0.3)] flex items-center justify-center gap-2 active:scale-[0.98] touch-manipulation whitespace-nowrap"
                        >
                          <Play className="w-4 h-4 fill-black shrink-0" />
                          <span>{isJoining ? 'Deploying...' : 'Instant Quick Match'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isJoining}
                          onClick={() => {
                            soundEngine.playUIClick();
                            setStep('host_setup');
                          }}
                          className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.11] disabled:opacity-60 border border-white/15 hover:border-amber-400/50 text-white font-bold text-sm tracking-wide transition flex items-center justify-center gap-2 active:scale-[0.98] touch-manipulation whitespace-nowrap"
                        >
                          <PlusCircle className="w-4 h-4 text-amber-400 shrink-0" />
                          <span>Host Custom Room</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/10">
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUIClick();
                            setJoinError(null);
                            setStep('join_code');
                          }}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 hover:border-amber-400/40 text-neutral-100 text-xs font-semibold transition flex items-center justify-center gap-2 touch-manipulation whitespace-nowrap active:scale-[0.98]"
                        >
                          <LogIn className="w-4 h-4 text-amber-400 shrink-0" />
                          <span>Join Private Room</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUIClick();
                            void preloadMatchAssets();
                            setStep('practice_map');
                          }}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/35 hover:border-emerald-400/60 text-emerald-300 text-xs font-semibold transition flex items-center justify-center gap-2 touch-manipulation whitespace-nowrap active:scale-[0.98]"
                        >
                          <Target className="w-4 h-4 shrink-0" />
                          <span>Offline Practice Range</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Operator & Customization Hub (4 cols, zero 3D model, zero wasted space) */}
                  <div className="col-span-4 rounded-3xl bg-neutral-900/85 border border-white/10 p-3.5 shadow-2xl backdrop-blur-xl flex flex-col justify-between gap-2">
                    <div className="flex items-center gap-2.5 pb-2 border-b border-white/10">
                      <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                        <Shield className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-black text-white truncate leading-tight">{profile.nickname}</div>
                        <div className="flex items-center gap-1.5 text-[11px] text-neutral-400 mt-0.5">
                          <span
                            className="w-3 h-3 rounded-sm border border-white/30 shrink-0 inline-block"
                            style={{ backgroundColor: activeCamo.swatch }}
                          />
                          <span className="truncate">
                            {activeCamo.label}
                            {equippedCosmeticCount > 0 ? ` · ${equippedCosmeticCount}/8 Custom` : ' · Base Skin'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUIClick();
                          onOpenOutfit();
                        }}
                        className="min-h-[42px] w-full px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 font-bold text-xs transition flex items-center justify-between gap-2 active:scale-[0.98] touch-manipulation"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Shirt className="w-4 h-4 text-amber-400 shrink-0" />
                          <span className="truncate">Outfit for the Battle</span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-amber-400 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUIClick();
                          onOpenProfile();
                        }}
                        className="min-h-[42px] w-full px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 hover:border-sky-400/40 text-left flex items-center justify-between gap-2 transition active:scale-[0.98] touch-manipulation"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Users className="w-4 h-4 text-sky-400 shrink-0" />
                          <span className="min-w-0">
                            <span className="block text-xs font-bold text-white leading-tight">Profile</span>
                            <span className="block text-[10px] text-neutral-400 truncate">Outfit &amp; Friend List</span>
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUIClick();
                          onOpenSettings();
                        }}
                        className="min-h-[42px] w-full px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 hover:border-amber-400/40 text-left flex items-center justify-between gap-2 transition active:scale-[0.98] touch-manipulation"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Settings className="w-4 h-4 text-neutral-300 shrink-0" />
                          <span className="min-w-0">
                            <span className="block text-xs font-bold text-white leading-tight">Settings</span>
                            <span className="block text-[10px] text-neutral-400 truncate">Controls &amp; Field Manual</span>
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Career Combat Stats Row */}
                <div className="grid grid-cols-4 gap-3 shrink-0">
                  {[
                    { label: 'K/D Ratio', val: kdRatio.toFixed(2), color: 'text-amber-400' },
                    { label: 'Total Kills', val: profile.stats.totalKills, color: 'text-emerald-400' },
                    { label: 'Headshots', val: profile.stats.headshots, color: 'text-yellow-300' },
                    { label: 'Matches', val: profile.stats.matchesPlayed, color: 'text-white' },
                  ].map((stat, i) => (
                    <div
                      key={i}
                      className="bg-neutral-900/65 border border-white/10 rounded-2xl py-2 px-3 flex flex-col items-center justify-center text-center shadow-lg"
                    >
                      <span className="text-[10px] font-mono uppercase text-neutral-400 tracking-wider">
                        {stat.label}
                      </span>
                      <span className={`text-lg font-black font-mono tabular-nums leading-tight mt-0.5 ${stat.color}`}>
                        {stat.val}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Clean Quiet Footer Text Only (ZERO BUTTONS IN DOWN BAR) */}
              <footer className="flex items-center justify-between gap-3 border-t border-white/10 pt-1.5 text-[11px] font-mono text-neutral-500 shrink-0">
                <span className="truncate">Thumbstick or WASD Move · Touch or Mouse Aim · Hold ADS Scope · Vault-07 Interact</span>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="hidden lg:inline">Standard Issue: M4A1 5.56 · G17 9mm</span>
                  <span aria-hidden="true" className="hidden lg:inline text-neutral-700">|</span>
                  <span className="text-amber-400/90 font-bold tracking-wider uppercase">
                    Developed by PRAKALP STUDIOS
                  </span>
                </div>
              </footer>
            </>
          )}

          {/* HOST FLOW STEP 1: DURATION SCROLL BAR + BOT COUNT */}
          {step === 'host_setup' && (
            <div className="flex-1 min-h-0 flex flex-col justify-between gap-2">
              <div className="flex flex-col [@media(min-height:740px)]:my-auto">
                <div className="grid grid-cols-12 gap-3.5 items-stretch">
                  {/* Left: Easy Horizontal Scrollable Match Duration Selector */}
                  <div className="col-span-7 rounded-3xl bg-neutral-900/85 border border-white/10 p-4 shadow-2xl flex flex-col justify-between gap-2">
                    <div className="flex items-center justify-between border-b border-white/10 pb-2">
                      <div className="flex items-center gap-2.5">
                        <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                        <div>
                          <h2 className="text-sm font-black uppercase tracking-wide text-white leading-tight">
                            Match Duration
                          </h2>
                          <p className="text-[11px] font-mono text-neutral-400">
                            Swipe horizontally to choose operation time (1–30 min)
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 bg-black/60 border border-amber-400/40 rounded-xl px-2 py-1">
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUIClick();
                            setHostDurationMin((m) => Math.max(1, m - 1));
                          }}
                          className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] flex items-center justify-center text-white touch-manipulation"
                          aria-label="Decrease duration"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="min-w-[58px] text-center font-mono font-black text-sm text-amber-400 tabular-nums">
                          {hostDurationMin} MIN
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUIClick();
                            setHostDurationMin((m) => Math.min(30, m + 1));
                          }}
                          className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] flex items-center justify-center text-white touch-manipulation"
                          aria-label="Increase duration"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Horizontally Scrollable Duration Bar */}
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[10.5px] font-mono uppercase tracking-wider text-neutral-400">
                        Scrollable Time Bar (Tap Any Duration)
                      </span>
                      <div className="w-full overflow-x-auto touch-pan-x snap-x flex items-center gap-1.5 pb-1">
                        {DURATION_OPTIONS_MIN.map((min) => {
                          const active = hostDurationMin === min;
                          return (
                            <button
                              type="button"
                              key={min}
                              onClick={() => {
                                soundEngine.playUIClick();
                                setHostDurationMin(min);
                              }}
                              className={`snap-start shrink-0 min-w-[68px] min-h-[40px] px-2.5 py-1.5 rounded-xl font-mono font-black text-xs border transition active:scale-95 touch-manipulation ${
                                active
                                  ? 'bg-amber-500 text-black border-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.35)]'
                                  : 'bg-black/50 border-white/10 text-neutral-200 hover:border-amber-400/50'
                              }`}
                            >
                              {min} MIN
                            </button>
                          );
                        })}
                      </div>

                      <div className="pt-0.5">
                        <input
                          type="range"
                          min={1}
                          max={30}
                          value={hostDurationMin}
                          onChange={(e) => setHostDurationMin(Math.max(1, Math.min(30, Number(e.target.value) || 5)))}
                          className="w-full accent-amber-500 cursor-pointer h-2"
                        />
                        <div className="flex justify-between text-[10px] font-mono text-neutral-500 mt-0.5">
                          <span>1 MIN (Blitz)</span>
                          <span>5 MIN (Standard)</span>
                          <span>15 MIN (Extended)</span>
                          <span>30 MIN (Endurance)</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-[10.5px] font-mono text-neutral-400 bg-black/40 border border-white/5 rounded-xl p-2">
                      Matches conclude automatically and show rankings when the timer reaches 00:00.
                    </div>
                  </div>

                  {/* Right: Number of Bots Selector */}
                  <div className="col-span-5 rounded-3xl bg-neutral-900/85 border border-white/10 p-4 shadow-2xl flex flex-col justify-between gap-2">
                    <div className="flex items-center justify-between border-b border-white/10 pb-2">
                      <div className="flex items-center gap-2">
                        <Bot className="w-4 h-4 text-sky-400 shrink-0" />
                        <div>
                          <h2 className="text-sm font-black uppercase tracking-wide text-white leading-tight">
                            AI Opponents
                          </h2>
                          <p className="text-[11px] font-mono text-neutral-400">
                            Named bots visible in lobby
                          </p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-sky-500/15 border border-sky-400/40 font-mono font-black text-sm text-sky-300 tabular-nums">
                        {hostBotCount} BOTS
                      </span>
                    </div>

                    <div className="flex flex-col gap-2">
                      <div className="grid grid-cols-4 gap-1.5">
                        {BOT_PRESETS.map((count) => (
                          <button
                            type="button"
                            key={count}
                            onClick={() => {
                              soundEngine.playUIClick();
                              setHostBotCount(count);
                            }}
                            className={`min-h-[38px] rounded-xl font-mono font-bold text-xs border transition active:scale-95 touch-manipulation ${
                              hostBotCount === count
                                ? 'bg-sky-500 text-black border-sky-300 shadow-[0_0_16px_rgba(56,189,248,0.3)]'
                                : 'bg-black/50 border-white/10 text-neutral-300 hover:border-white/30'
                            }`}
                          >
                            {count}
                          </button>
                        ))}
                      </div>

                      <div className="pt-0.5">
                        <input
                          type="range"
                          min={0}
                          max={14}
                          value={hostBotCount}
                          onChange={(e) => setHostBotCount(Math.max(0, Math.min(14, Number(e.target.value) || 0)))}
                          className="w-full accent-sky-400 cursor-pointer h-2"
                        />
                        <div className="flex justify-between text-[10px] font-mono text-neutral-500 mt-0.5">
                          <span>0 (Humans Only)</span>
                          <span>7</span>
                          <span>14 (Max AI)</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-[10.5px] font-mono text-neutral-400 bg-black/40 border border-white/5 rounded-xl p-2">
                      Capacity is 15 operators. Joining humans automatically replace excess bots.
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer CTA */}
              <div className="flex items-center justify-between border-t border-white/10 pt-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    setStep('home');
                  }}
                  className="min-h-[40px] px-5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-bold text-neutral-200 transition active:scale-95 touch-manipulation"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    void preloadMatchAssets();
                    setStep('host_map');
                  }}
                  className="min-h-[40px] px-6 py-2 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-black font-black text-xs uppercase tracking-wider shadow-[0_0_22px_rgba(245,158,11,0.3)] flex items-center gap-2 transition active:scale-95 touch-manipulation"
                >
                  <MapIcon className="w-4 h-4" />
                  <span>Next: Choose &amp; Vote Map</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* HOST FLOW STEP 2: MAP SELECTION & VOTE */}
          {step === 'host_map' && (
            <div className="flex-1 min-h-0 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-neutral-300 bg-neutral-900/75 border border-white/10 rounded-xl px-3.5 py-1.5 shrink-0">
                <div className="flex items-center gap-2.5">
                  <span className="text-amber-400 font-bold uppercase">HOST VOTE:</span>
                  <span className="text-white font-black uppercase">{MAPS_CATALOG[hostMapVote].name}</span>
                  <span className="text-neutral-500">·</span>
                  <span>{hostDurationMin} MIN</span>
                  <span className="text-neutral-500">·</span>
                  <span>{hostBotCount} AI BOTS</span>
                </div>
                <span className="text-neutral-400">Cast your sector vote before opening the lobby</span>
              </div>

              {renderMapGrid(hostMapVote, setHostMapVote)}

              <div className="flex items-center justify-between border-t border-white/10 pt-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    setStep('host_setup');
                  }}
                  className="min-h-[40px] px-5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-bold text-neutral-200 transition active:scale-95 touch-manipulation"
                >
                  Back to Parameters
                </button>
                <button
                  type="button"
                  disabled={isJoining}
                  onClick={() => {
                    soundEngine.playUIClick();
                    onHostGame({ durationSeconds: hostDurationMin * 60, botCount: hostBotCount }, hostMapVote);
                  }}
                  className="min-h-[40px] px-6 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 disabled:opacity-60 text-black font-black text-xs uppercase tracking-wider shadow-[0_0_22px_rgba(245,158,11,0.3)] flex items-center gap-2 transition active:scale-95 touch-manipulation"
                >
                  <Check className="w-4 h-4" />
                  <span>{isJoining ? 'Creating Room...' : 'Create Room & Enter Lobby'}</span>
                </button>
              </div>
            </div>
          )}

          {/* JOIN FLOW STEP 1: ENTER ROOM CODE */}
          {step === 'join_code' && (
            <div className="flex flex-col items-center pt-4 [@media(min-height:740px)]:my-auto">
              <form
                onSubmit={handleJoinLookup}
                className="w-full max-w-lg rounded-3xl bg-neutral-900/90 border border-white/15 p-5 shadow-2xl flex flex-col gap-3.5"
              >
                <div className="flex items-center gap-3 border-b border-white/10 pb-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-400 shrink-0">
                    <LogIn className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-black uppercase tracking-wide text-white">
                      Enter Room Access Code
                    </h2>
                    <p className="text-xs font-mono text-neutral-400">
                      Next, pick your preferred map before joining the squad lobby
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <input
                    type="text"
                    autoFocus
                    value={roomCode}
                    onChange={(e) => {
                      setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                      if (joinError) setJoinError(null);
                    }}
                    placeholder="ROOM CODE (E.G. X7K2P)"
                    maxLength={6}
                    className="w-full min-h-[50px] bg-black/75 border border-white/20 rounded-2xl px-4 py-2 text-center font-mono font-black text-2xl text-amber-400 tracking-[0.25em] placeholder:text-neutral-600 placeholder:text-sm placeholder:tracking-wider focus:outline-none focus:border-amber-400"
                  />
                  {joinError && (
                    <span className="text-xs font-mono text-red-400 text-center">{joinError}</span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUIClick();
                      setStep('home');
                    }}
                    className="min-h-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-bold text-neutral-200 transition active:scale-95 touch-manipulation"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isCheckingRoom || isJoining}
                    className="min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition active:scale-95 shadow-lg touch-manipulation"
                  >
                    <span>{isCheckingRoom ? 'Checking...' : 'Next: Select Map'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* JOIN FLOW STEP 2: GUEST MAP SELECTION + CONFIRM */}
          {step === 'join_map' && (
            <div className="flex-1 min-h-0 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-neutral-300 bg-neutral-900/75 border border-white/10 rounded-xl px-3.5 py-1.5 shrink-0">
                <div className="flex items-center gap-2.5">
                  <span className="text-amber-400 font-black">ROOM {verifiedRoom?.roomCode}</span>
                  <span className="text-neutral-500">·</span>
                  <span className="text-emerald-400 font-bold">
                    {verifiedRoom?.humanCount ?? 1} / {verifiedRoom?.maxPlayers ?? 15} PLAYERS
                  </span>
                  <span className="text-neutral-500">·</span>
                  <span className="text-sky-400 font-bold">{verifiedRoom?.botCount ?? 0} BOTS</span>
                </div>
                <span>
                  Your Map Vote: <strong className="text-amber-300 uppercase">{MAPS_CATALOG[guestMapVote].name}</strong>
                </span>
              </div>

              {renderMapGrid(guestMapVote, setGuestMapVote)}

              <div className="flex items-center justify-between border-t border-white/10 pt-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    setStep('join_code');
                  }}
                  className="min-h-[40px] px-5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-bold text-neutral-200 transition active:scale-95 touch-manipulation"
                >
                  Change Room Code
                </button>
                <button
                  type="button"
                  disabled={isJoining || !verifiedRoom}
                  onClick={() => {
                    if (!verifiedRoom) return;
                    soundEngine.playUIClick();
                    onJoinGame(verifiedRoom.roomCode, guestMapVote);
                  }}
                  className="min-h-[40px] px-6 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 disabled:opacity-60 text-black font-black text-xs uppercase tracking-wider shadow-[0_0_22px_rgba(245,158,11,0.3)] flex items-center gap-2 transition active:scale-95 touch-manipulation"
                >
                  <Check className="w-4 h-4" />
                  <span>{isJoining ? 'Joining Lobby...' : 'Confirm & Join Lobby'}</span>
                </button>
              </div>
            </div>
          )}

          {/* OFFLINE PRACTICE MAP SELECTION */}
          {step === 'practice_map' && (
            <div className="flex-1 min-h-0 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-neutral-300 bg-neutral-900/75 border border-white/10 rounded-xl px-3.5 py-1.5 shrink-0">
                <div className="flex items-center gap-2.5">
                  <span className="text-emerald-400 font-bold uppercase">OFFLINE SOLO PRACTICE:</span>
                  <span className="text-white font-black uppercase">{MAPS_CATALOG[practiceMapId].name}</span>
                  <span className="text-neutral-500">·</span>
                  <span>5 AI COMBAT BOTS · 5 MIN</span>
                </div>
                <span className="text-neutral-400">Select the map you want to deploy on</span>
              </div>

              {renderMapGrid(practiceMapId, setPracticeMapId)}

              <div className="flex items-center justify-between border-t border-white/10 pt-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    setStep('home');
                  }}
                  className="min-h-[40px] px-5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-bold text-neutral-200 transition active:scale-95 touch-manipulation"
                >
                  Back to Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onStartPractice(practiceMapId);
                  }}
                  className="min-h-[40px] px-6 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs uppercase tracking-wider shadow-[0_0_22px_rgba(16,185,129,0.3)] flex items-center gap-2 transition active:scale-95 touch-manipulation"
                >
                  <Play className="w-4 h-4 fill-black" />
                  <span>Confirm &amp; Deploy Solo</span>
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </LandscapeFitContainer>
  );
};
