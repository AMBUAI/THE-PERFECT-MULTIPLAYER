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
} from 'lucide-react';
import { PlayerProfile, CamoPattern, MapId } from '../../shared/types.ts';
import { ALL_MAP_IDS, MAPS_CATALOG } from '../../shared/maps.ts';
import { soundEngine } from '../audio/SoundSystem.ts';
import { PWAInstallButton } from './PWAControls.tsx';

interface MainMenuProps {
  profile: PlayerProfile;
  ping: number;
  isConnected: boolean;
  onQuickMatch: () => void;
  onHostGame: () => void;
  onJoinGame: (code: string) => void;
  onStartPractice: (mapId: MapId) => void;
  onOpenProfile: () => void;
  onOpenOutfit: () => void;
  onOpenSettings: () => void;
  isJoining?: boolean;
}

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
  const [showJoinInput, setShowJoinInput] = useState(false);
  const [showPracticePicker, setShowPracticePicker] = useState(false);
  const [practiceMapId, setPracticeMapId] = useState<MapId>('training_ground');
  const [roomCode, setRoomCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,6}$/.test(cleaned)) {
      setJoinError('Enter 4–6 alphanumeric characters (e.g. X7K2P).');
      return;
    }
    setJoinError(null);
    soundEngine.playUIClick();
    onJoinGame(cleaned);
  };

  const kdRatio =
    profile.stats.totalDeaths === 0
      ? profile.stats.totalKills
      : Math.round((profile.stats.totalKills / profile.stats.totalDeaths) * 100) / 100;

  const activeCamo = CAMO_META[profile.outfit] || CAMO_META.woodland;

  return (
    <div
      className="fixed inset-0 w-[100dvw] h-[100dvh] flex flex-col bg-neutral-950 text-white overflow-hidden select-none font-sans"
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
      }}
    >
      {/* Background Subtle Atmosphere */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(245,158,11,0.09),rgba(255,255,255,0))] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:32px_32px] opacity-[0.03] pointer-events-none" />

      {/* TOP BAR (1:1 NATIVE MOBILE & DESKTOP SCALE) */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-4 sm:px-7 py-2.5 sm:py-3.5 border-b border-white/10 bg-neutral-950/90 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0">
            <Crosshair className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-xl font-black tracking-wide uppercase truncate">
              The Perfect Multiplayer
            </h1>
            <div className="hidden md:flex items-center gap-2 text-xs text-neutral-400 font-mono">
              <span>Tactical 3D FPS</span>
              <span aria-hidden="true" className="text-neutral-600">·</span>
              <span className={isConnected ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
                {isConnected ? `Server ${ping}ms` : 'Offline'}
              </span>
            </div>
          </div>
        </div>

        {/* Right Controls: PWA Install, Profile & Settings */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <div className="hidden sm:flex md:hidden items-center text-xs font-mono text-neutral-400 whitespace-nowrap">
            <span className={isConnected ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
              {isConnected ? `${ping}ms` : 'Offline'}
            </span>
          </div>

          <PWAInstallButton />

          <button
            type="button"
            onClick={() => {
              soundEngine.playUIClick();
              onOpenProfile();
            }}
            className="min-h-[44px] flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 hover:border-amber-400/50 transition text-xs sm:text-sm font-bold text-white active:scale-95 touch-manipulation whitespace-nowrap shrink-0"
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
            className="min-h-[44px] flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 hover:border-amber-400/50 transition text-xs sm:text-sm font-bold text-white active:scale-95 touch-manipulation whitespace-nowrap shrink-0"
          >
            <Settings className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Settings</span>
          </button>
        </div>
      </header>

      {/* SCROLLABLE MAIN DASHBOARD (SPACIOUS PADDING & LARGE TOUCH BUTTONS) */}
      <main className="relative z-10 flex-1 overflow-y-auto touch-pan-y px-4 sm:px-7 lg:px-10 py-5 sm:py-7">
        <div className="max-w-6xl mx-auto w-full min-h-full flex flex-col justify-center gap-5 sm:gap-6">
          {/* Two-Column Dashboard Grid */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-stretch">
            {/* Hero Combat Deployment Card (7 cols on tablet/large-phone landscape, 8 cols on desktop) */}
            <div className="md:col-span-7 lg:col-span-8 rounded-3xl bg-neutral-900/85 border border-white/10 p-5 sm:p-7 shadow-2xl backdrop-blur-xl flex flex-col justify-between gap-5">
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-neutral-400">
                  <span className="text-amber-400 font-bold tracking-wider uppercase">Combat Deployment</span>
                  <span aria-hidden="true" className="text-neutral-600">·</span>
                  <span>15-Player Free-For-All</span>
                  <span aria-hidden="true" className="text-neutral-600">·</span>
                  <span>0ms Instant Respawn</span>
                </div>

                <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white">
                  Free-For-All Deathmatch
                </h2>
                <p className="text-sm text-neutral-300 leading-relaxed max-w-xl">
                  Deploy across 10 tactical 3D battlegrounds with fortified Vault-07 bunkers, destructible cover, and 80 randomized armaments.
                </p>
              </div>

              {/* Primary Play CTAs (Large >=54px Thumb Targets) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <button
                  type="button"
                  disabled={isJoining}
                  onClick={() => {
                    soundEngine.playUIClick();
                    onQuickMatch();
                  }}
                  className="min-h-[56px] px-6 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 disabled:opacity-60 disabled:cursor-wait text-black font-black text-sm sm:text-base tracking-wide uppercase transition shadow-[0_0_28px_rgba(245,158,11,0.3)] flex items-center justify-center gap-3 active:scale-[0.98] touch-manipulation whitespace-nowrap"
                >
                  <Play className="w-5 h-5 fill-black shrink-0" />
                  <span>{isJoining ? 'Deploying...' : 'Instant Quick Match'}</span>
                </button>

                <button
                  type="button"
                  disabled={isJoining}
                  onClick={() => {
                    soundEngine.playUIClick();
                    onHostGame();
                  }}
                  className="min-h-[56px] px-6 py-3.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.11] disabled:opacity-60 border border-white/15 hover:border-amber-400/50 text-white font-bold text-sm sm:text-base tracking-wide transition flex items-center justify-center gap-2.5 active:scale-[0.98] touch-manipulation whitespace-nowrap"
                >
                  <PlusCircle className="w-5 h-5 text-amber-400 shrink-0" />
                  <span>Host Custom Room</span>
                </button>
              </div>

              {/* Secondary Deployment Actions (Large >=48px Buttons) */}
              <div className="pt-4 border-t border-white/10">
                {!showJoinInput && !showPracticePicker ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUIClick();
                        setShowJoinInput(true);
                      }}
                      className="min-h-[48px] px-5 py-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 hover:border-amber-400/40 text-neutral-100 text-sm font-semibold transition flex items-center justify-center gap-2.5 touch-manipulation whitespace-nowrap"
                    >
                      <LogIn className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Join Private Room</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUIClick();
                        setShowPracticePicker(true);
                      }}
                      className="min-h-[48px] px-5 py-3 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/35 hover:border-emerald-400/60 text-emerald-300 text-sm font-semibold transition flex items-center justify-center gap-2.5 touch-manipulation whitespace-nowrap"
                    >
                      <Target className="w-4 h-4 shrink-0" />
                      <span>Offline Practice Range</span>
                    </button>
                  </div>
                ) : showPracticePicker ? (
                  <div className="flex flex-col gap-3 animate-fade-in">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-emerald-400 font-bold uppercase tracking-wider">
                        Offline Practice Range · Select Sector
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowPracticePicker(false)}
                        className="min-h-[36px] px-3 rounded-lg bg-white/[0.05] text-neutral-300 hover:text-white touch-manipulation"
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <select
                        value={practiceMapId}
                        onChange={(e) => setPracticeMapId(e.target.value as MapId)}
                        className="flex-1 min-h-[48px] bg-black/75 border border-white/15 rounded-xl px-4 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-400"
                      >
                        {ALL_MAP_IDS.map((mId) => (
                          <option key={mId} value={mId}>
                            {MAPS_CATALOG[mId].name} ({MAPS_CATALOG[mId].size.toUpperCase()})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUIClick();
                          onStartPractice(practiceMapId);
                        }}
                        className="min-h-[48px] px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-sm uppercase tracking-wider transition active:scale-95 shadow whitespace-nowrap shrink-0 touch-manipulation"
                      >
                        Deploy Solo
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5 w-full animate-fade-in">
                    <form onSubmit={handleJoinSubmit} className="flex flex-col sm:flex-row gap-2.5 w-full">
                      <input
                        type="text"
                        value={roomCode}
                        onChange={(e) => {
                          setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                          if (joinError) setJoinError(null);
                        }}
                        placeholder="ENTER ROOM CODE (e.g. X7K2P)"
                        maxLength={6}
                        className="flex-1 min-h-[48px] bg-black/70 border border-white/15 rounded-xl px-4 py-2.5 text-center font-mono font-bold text-white tracking-widest placeholder:text-neutral-500 placeholder:text-xs focus:outline-none focus:border-amber-400 text-base"
                      />
                      <div className="flex gap-2.5">
                        <button
                          type="submit"
                          disabled={isJoining}
                          className="flex-1 sm:flex-none min-h-[48px] bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-black font-black text-sm px-6 py-2.5 rounded-xl uppercase tracking-wider transition active:scale-95 shadow touch-manipulation"
                        >
                          {isJoining ? '...' : 'Join'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowJoinInput(false);
                            setJoinError(null);
                          }}
                          className="min-h-[48px] px-4 rounded-xl bg-white/[0.05] text-sm text-neutral-300 hover:text-white touch-manipulation"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                    {joinError && (
                      <span className="text-xs font-mono text-red-400">{joinError}</span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Operator & Customization Hub (5 cols tablet/landscape, 4 cols desktop, zero 3D model) */}
            <div className="md:col-span-5 lg:col-span-4 rounded-3xl bg-neutral-900/85 border border-white/10 p-5 sm:p-6 shadow-2xl backdrop-blur-xl flex flex-col justify-between gap-4">
              <div className="flex items-center gap-3 pb-4 border-b border-white/10">
                <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                  <Shield className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-base font-black text-white truncate">{profile.nickname}</div>
                  <div className="flex items-center gap-2 text-xs text-neutral-400 mt-0.5">
                    <span
                      className="w-3 h-3 rounded-sm border border-white/30 shrink-0 inline-block"
                      style={{ backgroundColor: activeCamo.swatch }}
                    />
                    <span className="truncate">{activeCamo.label}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                {/* Dedicated Page Button: Outfit for the Battle */}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onOpenOutfit();
                  }}
                  className="min-h-[54px] w-full px-4 py-3 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 font-bold text-sm transition flex items-center justify-between gap-3 active:scale-[0.98] touch-manipulation"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Shirt className="w-5 h-5 text-amber-400 shrink-0" />
                    <span className="truncate">Outfit for the Battle</span>
                  </span>
                  <ChevronRight className="w-5 h-5 text-amber-400 shrink-0" />
                </button>

                {/* Simple Profile Button -> Customize Outfit & Friend List */}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onOpenProfile();
                  }}
                  className="min-h-[52px] w-full px-4 py-3 rounded-2xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 hover:border-sky-400/40 text-left flex items-center justify-between gap-3 transition active:scale-[0.98] touch-manipulation"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Users className="w-5 h-5 text-sky-400 shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-white leading-tight">Profile</span>
                      <span className="block text-xs text-neutral-400 truncate">Outfit &amp; Friend List</span>
                    </span>
                  </span>
                  <ChevronRight className="w-5 h-5 text-neutral-500 shrink-0" />
                </button>

                {/* Settings Button -> Controls, Audio, Graphics & Field Manual */}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onOpenSettings();
                  }}
                  className="min-h-[52px] w-full px-4 py-3 rounded-2xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 hover:border-amber-400/40 text-left flex items-center justify-between gap-3 transition active:scale-[0.98] touch-manipulation"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Settings className="w-5 h-5 text-neutral-300 shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-white leading-tight">Settings</span>
                      <span className="block text-xs text-neutral-400 truncate">Controls &amp; Field Manual</span>
                    </span>
                  </span>
                  <ChevronRight className="w-5 h-5 text-neutral-500 shrink-0" />
                </button>
              </div>
            </div>
          </div>

          {/* Full-Width Career Combat Stats Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
            {[
              { label: 'K/D Ratio', val: kdRatio.toFixed(2), color: 'text-amber-400' },
              { label: 'Total Kills', val: profile.stats.totalKills, color: 'text-emerald-400' },
              { label: 'Headshots', val: profile.stats.headshots, color: 'text-yellow-300' },
              { label: 'Matches', val: profile.stats.matchesPlayed, color: 'text-white' },
            ].map((stat, i) => (
              <div
                key={i}
                className="bg-neutral-900/65 border border-white/10 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-lg"
              >
                <span className="text-xs font-mono uppercase text-neutral-400 tracking-wider mb-1">
                  {stat.label}
                </span>
                <span className={`text-2xl font-black font-mono tabular-nums ${stat.color}`}>
                  {stat.val}
                </span>
              </div>
            ))}
          </div>

          {/* Clean Quiet Footer Text Only (ZERO BUTTONS IN DOWN BAR) */}
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3.5 text-xs font-mono text-neutral-500">
            <span>Thumbstick or WASD Move · Touch or Mouse Aim · Hold ADS Scope · Vault-07 Interact</span>
            <span>Standard Issue: M4A1 5.56 · G17 9mm</span>
          </footer>
        </div>
      </main>
    </div>
  );
};
