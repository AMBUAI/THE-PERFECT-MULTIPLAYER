import React, { useEffect, useState } from 'react';
import { Copy, Check, Users, Play, ArrowLeft, Bot, MessageSquare, UserPlus } from 'lucide-react';
import { RoomState, MapId, PlayerProfile } from '../../shared/types.ts';
import { ALL_MAP_IDS, MAPS_CATALOG, resolveWinningMap } from '../../shared/maps.ts';
import { soundEngine } from '../audio/SoundSystem.ts';
import { LandscapeFitContainer } from './LandscapeFitContainer.tsx';
import { MapPreviewThumbnail } from './MapPreviewThumbnail.tsx';

interface LobbyScreenProps {
  room: RoomState;
  myProfile: PlayerProfile;
  onVoteMap: (mapId: MapId) => void;
  onUpdateSettings: (settings: any) => void;
  onToggleReady?: () => void;
  onOpenInviteFriends?: () => void;
  onStartMatch: () => void;
  onLeaveLobby: () => void;
  onSendChat: (text: string) => void;
  chatMessages: Array<{ sender: string; text: string; time: number }>;
}

const LOBBY_DURATION_CHIPS_MIN = [1, 2, 3, 4, 5, 7, 10, 15, 20, 30];

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  room,
  myProfile,
  onVoteMap,
  onUpdateSettings,
  onToggleReady,
  onOpenInviteFriends,
  onStartMatch,
  onLeaveLobby,
  onSendChat,
  chatMessages,
}) => {
  const [copied, setCopied] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!room.countdownEndsAt) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 100);
    return () => clearInterval(id);
  }, [room.countdownEndsAt]);

  const isHost = room.hostId === myProfile.id;
  const playersList = Object.values(room.players);
  const humanPlayers = playersList.filter((p) => !p.isBot);
  const botPlayers = playersList.filter((p) => p.isBot);
  const orderedPlayers = [...humanPlayers, ...botPlayers];

  const humanParticipants = humanPlayers.filter((p) => !p.isHost);
  const readyHumans = humanParticipants.filter((p) => p.ready).length;
  const unreadyCount = humanParticipants.length - readyHumans;
  const isPrivateReadyBlocked = room.roomMode !== 'quick' && unreadyCount > 0;
  const myNetPlayer = room.players[myProfile.id];
  const isMyReady = !!myNetPlayer?.ready;
  const currentDurationMin = Math.max(1, Math.min(30, Math.round((room.settings.durationSeconds || 300) / 60)));

  const countdownRemainingMs = room.countdownEndsAt ? Math.max(0, room.countdownEndsAt - nowMs) : 0;
  const isCountdownActive = !!room.countdownEndsAt && countdownRemainingMs > 0;
  const countdownSecDisplay = Math.max(1, Math.ceil(countdownRemainingMs / 1000));
  const countdownProgressPct = Math.min(100, Math.max(0, ((5000 - countdownRemainingMs) / 5000) * 100));

  const maxBotsAllowed = Math.max(0, (room.settings.maxPlayers || 15) - humanPlayers.length);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(room.roomCode);
    setCopied(true);
    soundEngine.playUIClick();
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDurationChange = (seconds: number) => {
    if (!isHost || isCountdownActive) return;
    soundEngine.playUIClick();
    onUpdateSettings({ durationSeconds: seconds });
  };

  const handleBotChange = (count: number) => {
    if (!isHost || isCountdownActive) return;
    onUpdateSettings({ botCount: count });
  };

  // Map votes tally & live leading sector resolution
  const mapVotes = room.mapVotes || {};
  const voteCounts: Record<string, number> = {};
  for (const m of Object.values(mapVotes)) {
    voteCounts[m] = (voteCounts[m] || 0) + 1;
  }
  const leadingMapId = resolveWinningMap(mapVotes, room.selectedMap);
  const leadingMapMeta = MAPS_CATALOG[leadingMapId];
  const leadingVoteCount = voteCounts[leadingMapId] || 0;

  return (
    <LandscapeFitContainer minWidth={1060} minHeight={470} className="bg-neutral-950">
      <div className="relative w-full h-full flex flex-col justify-between px-5 py-2 select-none bg-neutral-950 text-white overflow-hidden font-sans">
        {/* Background Subtle Atmosphere */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(245,158,11,0.06),rgba(255,255,255,0))] pointer-events-none" />
        <div className="absolute inset-0 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:32px_32px] opacity-[0.03] pointer-events-none" />

        {/* HEADER BAR */}
        <header className="relative z-10 flex items-center justify-between border-b border-white/5 pb-1.5 shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                onLeaveLobby();
              }}
              className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-neutral-300 hover:text-white transition active:scale-95 touch-manipulation"
              title="Leave Lobby"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h2 className="text-base font-black tracking-wider uppercase text-white leading-tight">
                TACTICAL OPERATIONS LOBBY
              </h2>
              <div className="flex items-center gap-2 text-[11px] font-mono text-neutral-400">
                <span className="text-emerald-400 font-semibold">
                  {humanPlayers.length} {humanPlayers.length === 1 ? 'PLAYER' : 'PLAYERS'}
                </span>
                <span aria-hidden="true" className="text-neutral-600">·</span>
                <span className="text-sky-400 font-semibold">{botPlayers.length} BOTS</span>
                <span aria-hidden="true" className="text-neutral-600">·</span>
                <span>{playersList.length} / {room.settings.maxPlayers} SLOTS</span>
                <span aria-hidden="true" className="text-neutral-600">·</span>
                <span className="text-sky-400 font-semibold">
                  {room.roomMode === 'quick' ? 'QUICK MATCH' : 'PRIVATE ROOM'}
                </span>
                <span aria-hidden="true" className="text-neutral-600">·</span>
                <span className={isHost ? 'text-amber-400 font-semibold' : 'text-neutral-400'}>
                  {isHost ? 'YOU ARE SQUAD LEADER' : 'AWAITING SQUAD LEADER'}
                </span>
              </div>
            </div>
          </div>

          {/* Room Code Lockup & Invite */}
          <div className="flex items-center gap-2.5">
            {onOpenInviteFriends && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUIClick();
                  onOpenInviteFriends();
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-amber-400/50 text-xs font-mono font-bold text-amber-400 transition active:scale-95 whitespace-nowrap shrink-0 touch-manipulation"
              >
                <UserPlus className="w-4 h-4" />
                <span>Invite Friends</span>
              </button>
            )}
            <div className="flex items-center gap-2.5 bg-neutral-900/60 backdrop-blur-md border border-white/10 rounded-xl px-3.5 py-1 shadow-xl">
              <div className="flex flex-col">
                <span className="text-[9px] font-mono text-neutral-400 uppercase tracking-wider">ROOM CODE</span>
                <span className="text-base font-black font-mono tracking-widest text-amber-400 leading-tight">
                  {room.roomCode}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white transition active:scale-95 touch-manipulation"
                title="Copy room code"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* MAIN TWO-COLUMN GRID (FIXED SIDE-BY-SIDE FOR LANDSCAPE MOBILE + DESKTOP) */}
        <main className="relative z-10 flex-1 grid grid-cols-12 gap-3 my-1.5 min-h-0 overflow-hidden">
          {/* Left Column: Player Roster & Radio Chat (5 cols) */}
          <div className="col-span-5 flex flex-col gap-2 min-h-0">
            {/* Roster Card */}
            <div className="bg-neutral-900/40 backdrop-blur-xl border border-white/10 rounded-2xl p-2.5 shadow-2xl flex-1 flex flex-col min-h-0">
              <div className="flex items-center justify-between pb-2 border-b border-white/5 text-xs font-mono font-bold tracking-wider text-neutral-400 shrink-0">
                <span className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-amber-400" />
                  <span>SQUAD ROSTER ({humanPlayers.length} PLAYERS · {botPlayers.length} BOTS)</span>
                </span>
                <span className={unreadyCount > 0 && room.roomMode !== 'quick' ? 'text-amber-400' : 'text-emerald-400'}>
                  {humanParticipants.length > 0 ? `${readyHumans}/${humanParticipants.length} READY` : 'READY'}
                </span>
              </div>

              {/* Explicit Named Bot Squad Summary */}
              <div className="mt-2 px-2.5 py-1.5 rounded-xl bg-sky-500/10 border border-sky-500/25 text-[11px] font-mono text-sky-200 flex items-center gap-2 shrink-0">
                <Bot className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="truncate">
                  {botPlayers.length > 0
                    ? `${botPlayers.length} Active Bots: ${botPlayers.map((b) => b.nickname).join(', ')}`
                    : '0 Active Bots (Humans Only)'}
                </span>
              </div>

              {/* Players & Bots List */}
              <div className="flex-1 overflow-y-auto py-2 flex flex-col gap-1.5 min-h-0">
                {orderedPlayers.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between p-2.5 rounded-2xl bg-black/40 border border-white/5 text-sm shrink-0"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center font-mono font-bold text-amber-400 text-xs uppercase">
                        {p.isBot ? <Bot className="w-3.5 h-3.5 text-sky-400" /> : p.nickname.substring(0, 2)}
                      </div>
                      <div>
                        <div className="font-semibold text-white flex items-center gap-2 text-xs">
                          <span>{p.nickname}</span>
                          {p.isHost && (
                            <span className="text-[10px] text-amber-400 font-mono font-bold uppercase tracking-wider">
                              LEADER
                            </span>
                          )}
                          {p.isBot && (
                            <span className="text-[10px] text-sky-400 font-mono uppercase tracking-wider">
                              AI BOT
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-neutral-500 uppercase font-mono">
                          Camo: {p.outfit}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-mono font-bold uppercase whitespace-nowrap shrink-0 ${
                        p.isHost || p.isBot || p.ready ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {p.isHost ? 'HOST' : p.isBot ? 'READY' : p.ready ? 'READY' : 'JOINING'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Lobby Text Chat */}
            <div className="bg-neutral-900/40 backdrop-blur-xl border border-white/10 rounded-2xl p-2.5 shadow-2xl h-28 shrink-0 flex flex-col justify-between">
              <div className="text-xs font-mono font-bold tracking-wider text-neutral-400 pb-1 border-b border-white/5 flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                  <span>SQUAD RADIO CHANNEL</span>
                </span>
                <span className="text-[10px] font-normal text-neutral-500">Text Radio · [T] in-match</span>
              </div>
              <div className="flex-1 overflow-y-auto py-1 flex flex-col gap-1 text-xs font-mono">
                {chatMessages.map((msg, idx) => (
                  <div key={idx} className="text-neutral-300">
                    <span className="text-amber-400 font-bold">{msg.sender}:</span> {msg.text}
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (chatInput.trim()) {
                    onSendChat(chatInput);
                    setChatInput('');
                  }
                }}
                className="flex gap-2 pt-1.5 border-t border-white/5"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Radio message to squad..."
                  className="flex-1 bg-black/60 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400 font-mono"
                />
                <button
                  type="submit"
                  className="bg-amber-500 hover:bg-amber-400 text-black font-bold font-mono text-xs px-3 py-1.5 rounded-xl transition touch-manipulation"
                >
                  Send
                </button>
              </form>
            </div>
          </div>

          {/* Right Column: Map Voting & Match Parameters (7 cols) */}
          <div className="col-span-7 flex flex-col gap-2 min-h-0">
            {/* Map Voting Cards */}
            <div className="bg-neutral-900/40 backdrop-blur-xl border border-white/10 rounded-2xl p-2.5 shadow-2xl flex-1 flex flex-col min-h-0">
              <div className="flex items-center justify-between pb-1 border-b border-white/5 text-xs font-mono font-bold tracking-wider text-neutral-400 shrink-0">
                <span>TACTICAL SECTOR VOTING</span>
                <span className="text-amber-400 font-semibold">CAST VOTE</span>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 pb-1 pr-1 overflow-y-auto flex-1 min-h-0">
                {ALL_MAP_IDS.map((mId) => {
                  const meta = MAPS_CATALOG[mId];
                  const votes = voteCounts[mId] || 0;
                  const isSelected = mapVotes[myProfile.id] === mId;
                  const isLeading = leadingMapId === mId;

                  return (
                    <button
                      type="button"
                      key={mId}
                      title={meta.description}
                      onClick={() => {
                        soundEngine.playUIClick();
                        onVoteMap(mId);
                      }}
                      className={`relative text-left p-1.5 rounded-xl border transition flex flex-col justify-between touch-manipulation active:scale-[0.98] ${
                        isSelected
                          ? 'bg-amber-500/15 border-amber-400/80 shadow-[0_0_15px_rgba(245,158,11,0.2)]'
                          : isLeading
                          ? 'bg-emerald-500/[0.06] border-emerald-400/45 hover:border-emerald-300/70'
                          : 'bg-black/40 border-white/5 hover:border-white/20'
                      }`}
                    >
                      <div className="w-full">
                        <MapPreviewThumbnail
                          mapId={mId}
                          isSelected={isSelected}
                          isLeading={isLeading}
                          compact
                        />
                        <div className="text-[11px] font-black text-white truncate">{meta.name}</div>
                        <div className="text-[10px] text-neutral-400 line-clamp-1 mt-0.5 leading-tight">
                          {meta.description}
                        </div>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10px] font-mono">
                        <span className="text-neutral-500 uppercase">{meta.size}</span>
                        <span className={`font-bold tabular-nums ${isLeading ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {votes} {votes === 1 ? 'VOTE' : 'VOTES'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Host Match Settings */}
            <div className="bg-neutral-900/40 backdrop-blur-xl border border-white/10 rounded-2xl p-2.5 shadow-2xl flex flex-col gap-1 shrink-0">
              <div className="text-xs font-mono font-bold tracking-wider text-neutral-400 pb-1 border-b border-white/5 flex items-center justify-between">
                <span>MATCH PARAMETERS</span>
                {!isHost && <span className="text-neutral-500 text-[10px]">CONFIGURED BY SQUAD LEADER</span>}
              </div>

              {/* Match Duration Scrollable Bar */}
              <div>
                <div className="flex items-center justify-between text-xs font-mono text-neutral-400 uppercase mb-1.5">
                  <span>OPERATION DURATION (1–30 MIN)</span>
                  <span className="text-amber-400 font-bold">{currentDurationMin} MIN</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 overflow-x-auto touch-pan-x snap-x flex items-center gap-1.5 pb-1">
                    {LOBBY_DURATION_CHIPS_MIN.map((min) => (
                      <button
                        type="button"
                        key={min}
                        disabled={!isHost || isCountdownActive}
                        onClick={() => handleDurationChange(min * 60)}
                        className={`snap-start shrink-0 px-3 py-1.5 rounded-xl text-xs font-mono font-bold border transition touch-manipulation ${
                          currentDurationMin === min
                            ? 'bg-amber-500 text-black border-amber-400 shadow'
                            : 'bg-black/40 border-white/5 text-neutral-300 hover:border-white/20'
                        }`}
                      >
                        {min}M
                      </button>
                    ))}
                  </div>
                  <div className="w-16 shrink-0 flex items-center gap-1 bg-black/50 border border-white/10 rounded-xl px-2 py-1.5">
                    <input
                      type="number"
                      min={1}
                      max={30}
                      disabled={!isHost || isCountdownActive}
                      value={currentDurationMin}
                      onChange={(e) => {
                        const mins = Math.max(1, Math.min(30, parseInt(e.target.value || '5', 10) || 1));
                        handleDurationChange(mins * 60);
                      }}
                      title="Custom match duration (1-30 minutes)"
                      className="w-full bg-transparent text-center text-xs font-mono font-bold text-white focus:outline-none"
                    />
                    <span className="text-[10px] font-mono text-neutral-500">m</span>
                  </div>
                </div>
              </div>

              {/* Bot Count Slider */}
              <div>
                <div className="flex items-center justify-between text-xs font-mono text-neutral-400 uppercase mb-1">
                  <span>AI OPPONENTS (BOTS)</span>
                  <span className="text-sky-400 font-bold">{room.settings.botCount} BOTS</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max={maxBotsAllowed}
                  value={Math.min(room.settings.botCount, maxBotsAllowed)}
                  disabled={!isHost || isCountdownActive}
                  onChange={(e) => handleBotChange(parseInt(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer"
                />
                <span className="text-[10px] text-neutral-500 font-mono mt-0.5 block">
                  Fills unassigned slots up to {room.settings.maxPlayers || 15} total active operators
                </span>
              </div>
            </div>
          </div>
        </main>

        {/* 5-SECOND BACKGROUND ASSET PRELOAD COUNTDOWN BAR */}
        {isCountdownActive && (
          <div className="relative z-10 mb-1.5 px-3.5 py-1.5 rounded-2xl bg-amber-500/15 border border-amber-400/50 flex items-center gap-3.5 shrink-0">
            <div className="w-4 h-4 rounded-full border-2 border-amber-400 border-t-transparent animate-spin shrink-0" />
            <div className="flex-1 flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs font-mono font-bold text-amber-200">
                <span>PRELOADING 3D ARENA &amp; SOLDIER MODELS IN BACKGROUND...</span>
                <span className="text-amber-400 tabular-nums">DEPLOYING IN {countdownSecDisplay}S</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-black/60 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-[width] duration-100"
                  style={{ width: `${countdownProgressPct}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* BOTTOM ACTION BAR */}
        <footer className="relative z-10 flex items-center justify-between border-t border-white/5 pt-1.5 shrink-0">
          <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
            <span>DESIGNATED SECTOR:</span>
            <span className="text-amber-400 font-bold uppercase tracking-wide">
              {(leadingMapMeta?.name || leadingMapId.replace(/_/g, ' ')).toUpperCase()}
            </span>
            {leadingVoteCount > 0 && (
              <>
                <span aria-hidden="true" className="text-neutral-600">·</span>
                <span className="text-neutral-300 tabular-nums">
                  {leadingVoteCount} {leadingVoteCount === 1 ? 'VOTE' : 'VOTES'}
                </span>
              </>
            )}
          </div>

          {isHost ? (
            <div className="flex items-center gap-3">
              {isPrivateReadyBlocked && !isCountdownActive && (
                <span className="text-[11px] font-mono text-amber-300">
                  Waiting on {unreadyCount} unready {unreadyCount === 1 ? 'operator' : 'operators'}
                </span>
              )}
              <button
                type="button"
                disabled={isPrivateReadyBlocked || isCountdownActive}
                onClick={() => {
                  soundEngine.playUIClick();
                  onStartMatch();
                }}
                className={`py-2 px-6 rounded-xl font-black text-xs tracking-wider uppercase transition flex items-center gap-2 active:scale-95 touch-manipulation whitespace-nowrap ${
                  isPrivateReadyBlocked || isCountdownActive
                    ? 'bg-neutral-800 text-neutral-400 cursor-not-allowed border border-white/10'
                    : 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-black shadow-[0_0_25px_rgba(245,158,11,0.35)]'
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{isCountdownActive ? `PREPARING FIELD (${countdownSecDisplay}s)...` : 'COMMENCE OPERATION'}</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              {onToggleReady && (
                <button
                  type="button"
                  disabled={isCountdownActive}
                  onClick={() => {
                    soundEngine.playUIClick();
                    onToggleReady();
                  }}
                  className={`py-2 px-5 rounded-2xl font-black text-xs font-mono uppercase tracking-wider border transition active:scale-95 whitespace-nowrap touch-manipulation ${
                    isMyReady
                      ? 'bg-emerald-500 text-black border-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.3)]'
                      : 'bg-white/[0.06] hover:bg-white/[0.1] text-white border-white/15'
                  }`}
                >
                  {isMyReady ? 'READY FOR DEPLOY' : 'MARK READY'}
                </button>
              )}
              <div className="py-2 px-4 rounded-2xl bg-white/[0.04] text-neutral-300 font-bold text-xs font-mono uppercase tracking-widest border border-white/5 whitespace-nowrap">
                {isCountdownActive ? `DEPLOYING IN ${countdownSecDisplay}S...` : 'AWAITING SQUAD LEADER...'}
              </div>
            </div>
          )}
        </footer>
      </div>
    </LandscapeFitContainer>
  );
};
