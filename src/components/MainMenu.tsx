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
import { LandscapeFitContainer } from './LandscapeFitContainer.tsx';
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
      setJoinError('Enter 4-6 alphanumeric characters (e.g. X7K2P).');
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
    <LandscapeFitContainer minWidth={1180} minHeight={700} className="bg-neutral-950">
      <div className="relative w-full h-full flex flex-col justify-between px-7 py-5 select-none bg-neutral-950 text-white overflow-hidden font-sans">
        {/* Background Subtle Atmosphere */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(245,158,11,0.08),rgba(255,255,255,0))] pointer-events-none" />
        <div className="absolute inset-0 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:32px_32px] opacity-[0.03] pointer-events-none" />

        {/* TOP HEADER BAR */}
        <header className="relative z-10 flex items-center justify-between border-b border-white/5 pb-3.5 shrink-0">
          {/* Brand Lockup */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.15)]">
              <Crosshair className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-wider uppercase leading-tight">
                The Perfect Multiplayer
              </h1>
              <div className="flex items-center gap-2 text-xs text-neutral-400 font-mono">
                <span>Tactical 3D FPS</span>
                <span aria-hidden="true" className="text-neutral-600">·</span>
                <span className="text-amber-400/90 font-medium">Vault-07 Armed</span>
              </div>
            </div>
          </div>

          {/* Server Status, Profile & Dashboard Settings Controls */}
          <div className="flex items-center gap-2.5">
            <PWAInstallButton />

            {/* Server Connection Status */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs font-mono whitespace-nowrap shrink-0">
              <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-red-400'}`} />
              <span className="text-neutral-400">SERVER</span>
              <span className={isConnected ? 'text-emerald-400 font-semibold' : 'text-red-400'}>
                {isConnected ? `${ping}ms` : 'OFFLINE'}
              </span>
            </div>

            {/* Simple Profile Button (Outfit & Friend List inside Profile) */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                onOpenProfile();
              }}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-amber-400/50 transition text-xs font-medium shadow-sm active:scale-95 touch-manipulation"
            >
              <User className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-white font-bold">Profile</span>
              <span className="text-neutral-400 font-mono truncate max-w-[110px]">· {profile.nickname}</span>
            </button>

            {/* Dashboard Settings Button (includes Controls, Audio, Graphics & Field Manual) */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                onOpenSettings();
              }}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-amber-400/50 transition text-xs font-bold text-neutral-200 hover:text-white active:scale-95 touch-manipulation"
            >
              <Settings className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Settings</span>
            </button>
          </div>
        </header>

        {/* MAIN DASHBOARD (NO 3D MODEL ON DASHBOARD) */}
        <main className="relative z-10 grid grid-cols-12 gap-6 my-auto max-w-6xl mx-auto w-full items-center py-2">
          {/* Left Column: Combat Launch Station & Career Stats (8 cols) */}
          <div className="col-span-8 flex flex-col gap-4">
            {/* Hero Deployment Card */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-neutral-900/90 via-neutral-900/60 to-neutral-950/80 border border-white/10 p-6 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-mono tracking-widest uppercase text-amber-400 font-bold">
                  TACTICAL COMBAT DEPLOYMENT
                </span>
                <span className="text-xs font-mono text-neutral-400">15-PLAYER FFA · 0MS RESPAWN</span>
              </div>

              <h2 className="text-3xl font-black uppercase tracking-tight text-white mb-2">
                Free-For-All Deathmatch
              </h2>
              <p className="text-sm text-neutral-400 mb-5 max-w-xl leading-relaxed">
                Drop into 10 distinct 3D battlegrounds with authoritative hit-reg, interactive fortified bunkers, destructible cover, and 80 authentic military armaments.
              </p>

              {/* Launch CTA */}
              <div className="flex flex-row gap-3">
                <button
                  type="button"
                  disabled={isJoining}
                  onClick={() => {
                    soundEngine.playUIClick();
                    onQuickMatch();
                  }}
                  className="flex-1 py-4 px-5 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 disabled:opacity-60 disabled:cursor-wait text-black font-black text-base tracking-wider uppercase transition shadow-[0_0_30px_rgba(245,158,11,0.35)] flex items-center justify-center gap-3 active:scale-[0.98] touch-manipulation whitespace-nowrap"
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
                  className="py-4 px-5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-60 border border-white/15 hover:border-amber-400/50 text-white font-bold text-sm tracking-wide transition flex items-center justify-center gap-2 active:scale-[0.98] touch-manipulation whitespace-nowrap shrink-0"
                >
                  <PlusCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Host Custom Room</span>
                </button>
              </div>

              {/* Secondary Actions: Join by Code & Offline Practice Range */}
              <div className="mt-4 pt-3.5 border-t border-white/5 flex flex-col gap-2.5">
                {!showJoinInput && !showPracticePicker ? (
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUIClick();
                        setShowJoinInput(true);
                      }}
                      className="text-xs font-mono text-neutral-400 hover:text-amber-400 transition flex items-center gap-1.5 py-1 touch-manipulation whitespace-nowrap"
                    >
                      <LogIn className="w-3.5 h-3.5 shrink-0" />
                      <span>Have a squad code? Join private room</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUIClick();
                        setShowPracticePicker(true);
                      }}
                      className="text-xs font-mono text-emerald-400 hover:text-emerald-300 transition flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 hover:border-emerald-400/50 touch-manipulation whitespace-nowrap shrink-0"
                    >
                      <Target className="w-3.5 h-3.5 shrink-0" />
                      <span>Offline Practice Range</span>
                    </button>
                  </div>
                ) : showPracticePicker ? (
                  <div className="flex flex-col gap-2.5 animate-fade-in">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-emerald-400 font-bold uppercase tracking-wider">
                        OFFLINE PRACTICE RANGE · SELECT SECTOR
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowPracticePicker(false)}
                        className="text-neutral-400 hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={practiceMapId}
                        onChange={(e) => setPracticeMapId(e.target.value as MapId)}
                        className="flex-1 bg-black/70 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-emerald-400"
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
                        className="bg-emerald-500 hover:bg-emerald-400 text-black font-black font-mono text-xs px-5 py-2.5 rounded-xl uppercase tracking-wider transition active:scale-95 shadow whitespace-nowrap shrink-0 touch-manipulation"
                      >
                        Deploy Solo
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5 w-full animate-fade-in">
                    <form onSubmit={handleJoinSubmit} className="flex gap-2 w-full">
                      <input
                        type="text"
                        value={roomCode}
                        onChange={(e) => {
                          setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                          if (joinError) setJoinError(null);
                        }}
                        placeholder="ENTER 5-CHAR CODE (e.g. X7K2P)"
                        maxLength={6}
                        className="flex-1 bg-black/60 border border-white/15 rounded-xl px-4 py-2.5 text-center font-mono font-bold text-white tracking-widest placeholder:text-neutral-500 placeholder:text-xs focus:outline-none focus:border-amber-400 text-sm"
                      />
                      <button
                        type="submit"
                        disabled={isJoining}
                        className="bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-black font-bold font-mono text-xs px-5 py-2.5 rounded-xl uppercase tracking-wider transition active:scale-95 shadow touch-manipulation"
                      >
                        {isJoining ? '...' : 'Join'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowJoinInput(false);
                          setJoinError(null);
                        }}
                        className="px-3 text-xs text-neutral-500 hover:text-white touch-manipulation"
                      >
                        Cancel
                      </button>
                    </form>
                    {joinError && (
                      <span className="text-[11px] font-mono text-red-400">{joinError}</span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Combat Dossier 4-Box Stats Row */}
            <div className="grid grid-cols-4 gap-3">
              {[
                { label: 'K/D Ratio', val: kdRatio.toFixed(2), color: 'text-amber-400' },
                { label: 'Total Kills', val: profile.stats.totalKills, color: 'text-emerald-400' },
                { label: 'Headshots', val: profile.stats.headshots, color: 'text-yellow-300' },
                { label: 'Matches', val: profile.stats.matchesPlayed, color: 'text-white' },
              ].map((stat, i) => (
                <div
                  key={i}
                  className="bg-neutral-900/50 border border-white/5 rounded-2xl p-3 flex flex-col items-center justify-center text-center shadow-lg"
                >
                  <span className="text-[10px] font-mono uppercase text-neutral-400 tracking-wider mb-0.5">
                    {stat.label}
                  </span>
                  <span className={`text-xl font-black font-mono tabular-nums ${stat.color}`}>
                    {stat.val}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Clean Tactical Hub Card (4 cols, ZERO 3D preview) */}
          <div className="col-span-4 flex flex-col gap-3.5">
            {/* Operator & Outfit for the Battle Card */}
            <div className="rounded-3xl bg-gradient-to-b from-neutral-900/85 to-neutral-950 border border-white/10 p-5 shadow-2xl backdrop-blur-xl flex flex-col gap-3.5">
              <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                    <Shield className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono uppercase text-neutral-400 tracking-wider block">
                      ACTIVE OPERATOR
                    </span>
                    <span className="text-sm font-black text-white truncate block">{profile.nickname}</span>
                  </div>
                </div>
              </div>

              {/* Current Outfit Indicator */}
              <div className="rounded-2xl bg-black/50 border border-white/10 p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-8 h-8 rounded-xl border border-white/25 shadow-inner shrink-0"
                    style={{ backgroundColor: activeCamo.swatch }}
                  />
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono text-neutral-500 uppercase block">EQUIPPED UNIFORM</span>
                    <span className="text-xs font-bold text-amber-300 truncate block">{activeCamo.label}</span>
                  </div>
                </div>
              </div>

              {/* Dedicated Page Button: Outfit for the Battle */}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUIClick();
                  onOpenOutfit();
                }}
                className="w-full py-3 px-4 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-300 font-bold text-xs font-mono uppercase tracking-wider transition flex items-center justify-between active:scale-[0.98] touch-manipulation"
              >
                <span className="flex items-center gap-2">
                  <Shirt className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Outfit for the Battle</span>
                </span>
                <ChevronRight className="w-4 h-4 text-amber-400 shrink-0" />
              </button>

              {/* Profile & Settings Dashboard Navigation */}
              <div className="grid grid-cols-1 gap-2 pt-1 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onOpenProfile();
                  }}
                  className="w-full py-2.5 px-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-left flex items-center justify-between transition active:scale-[0.98] touch-manipulation"
                >
                  <span className="flex items-center gap-2 text-xs font-bold text-white">
                    <Users className="w-4 h-4 text-sky-400 shrink-0" />
                    <span>Profile</span>
                    <span className="text-[10px] font-mono text-neutral-400 font-normal">
                      · Outfit &amp; Friend List
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-neutral-500" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onOpenSettings();
                  }}
                  className="w-full py-2.5 px-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-left flex items-center justify-between transition active:scale-[0.98] touch-manipulation"
                >
                  <span className="flex items-center gap-2 text-xs font-bold text-white">
                    <Settings className="w-4 h-4 text-neutral-300 shrink-0" />
                    <span>Settings</span>
                    <span className="text-[10px] font-mono text-neutral-400 font-normal">
                      · Controls &amp; Manual
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-neutral-500" />
                </button>
              </div>
            </div>
          </div>
        </main>

        {/* BOTTOM FOOTER DOCK (ALL BUTTONS REMOVED AS REQUESTED) */}
        <footer className="relative z-10 flex items-center justify-between border-t border-white/5 pt-3.5 text-xs font-mono shrink-0">
          <div className="flex items-center gap-3 text-neutral-500 text-[11px]">
            <span>Thumbstick / WASD Move</span>
            <span>·</span>
            <span>Touch / Mouse Aim</span>
            <span>·</span>
            <span>Hold ADS Scope</span>
            <span>·</span>
            <span>Tap Interact / Vault-07</span>
          </div>
          <div className="text-[11px] text-neutral-500">
            Standard Issue: M4A1 5.56 · G17 9mm
          </div>
        </footer>
      </div>
    </LandscapeFitContainer>
  );
};
