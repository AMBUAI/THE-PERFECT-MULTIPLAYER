import React from 'react';
import { Users, X, Clock } from 'lucide-react';
import { PlayerNetworkState, MapId } from '../../shared/types.ts';
import { MAPS_CATALOG } from '../../shared/maps.ts';
import { LandscapeFitContainer } from './LandscapeFitContainer.tsx';

interface LiveScoreboardOverlayProps {
  players: PlayerNetworkState[];
  myPlayerId: string;
  mapId: MapId;
  remainingSeconds: number;
  onClose: () => void;
}

export const LiveScoreboardOverlay: React.FC<LiveScoreboardOverlayProps> = ({
  players,
  myPlayerId,
  mapId,
  remainingSeconds,
  onClose,
}) => {
  // Sort players by kills (descending), then score, then fewest deaths
  const sorted = [...players].sort((a, b) => {
    if (b.kills !== a.kills) return b.kills - a.kills;
    if (b.score !== a.score) return b.score - a.score;
    return a.deaths - b.deaths;
  });

  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const timeFormatted = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  const mapData = MAPS_CATALOG[mapId] || MAPS_CATALOG['military_base'];

  return (
    <LandscapeFitContainer minWidth={960} minHeight={600} className="z-40 bg-neutral-950/70 backdrop-blur-sm">
      <div
        onClick={onClose}
        className="w-full h-full flex items-center justify-center p-3 animate-fade-in"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-neutral-950/90 border border-white/15 rounded-3xl max-w-3xl w-full p-5 shadow-2xl flex flex-col gap-3.5 text-white max-h-[88%] overflow-hidden"
        >
        {/* Header Bar */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-widest uppercase font-mono text-white">
                  LIVE BATTLE SCOREBOARD
                </h2>
                <span className="bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-[10px] font-mono px-2 py-0.5 rounded-md font-bold uppercase tracking-wider">
                  LIVE
                </span>
              </div>
              <p className="text-[11px] font-mono text-neutral-400">
                SECTOR: <span className="text-amber-400 font-semibold">{mapData.name}</span> · {sorted.length} OPERATORS IN FIELD
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Live Timer */}
            <div className="flex items-center gap-1.5 bg-neutral-900 border border-white/10 px-3 py-1.5 rounded-xl font-mono text-xs">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span className={`font-black tabular-nums ${remainingSeconds < 30 ? 'text-red-400 animate-pulse' : 'text-white'}`}>
                {timeFormatted}
              </span>
            </div>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 hover:border-white/30 text-neutral-300 hover:text-white transition active:scale-95"
              title="Close Scoreboard (Tab / ESC)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Column Headers */}
        <div className="grid grid-cols-12 gap-2 text-[10px] font-mono uppercase tracking-wider text-neutral-400 px-3 py-1.5 bg-neutral-900/60 rounded-xl border border-white/5">
          <div className="col-span-1 text-center font-bold">#</div>
          <div className="col-span-4 font-bold">OPERATOR</div>
          <div className="col-span-1 text-center font-bold text-emerald-400">KILLS</div>
          <div className="col-span-1 text-center font-bold text-red-400">DEATHS</div>
          <div className="col-span-1 text-center font-bold text-amber-400">K/D</div>
          <div className="col-span-1 text-center font-bold text-sky-400">ACC</div>
          <div className="col-span-1 text-center font-bold">HS</div>
          <div className="col-span-1 text-center font-bold text-neutral-300">PING</div>
          <div className="col-span-1 text-right font-bold text-amber-300">SCORE</div>
        </div>

        {/* Players List */}
        <div className="flex flex-col gap-1.5 overflow-y-auto max-h-[50vh] pr-1">
          {sorted.map((p, idx) => {
            const isMe = p.id === myPlayerId;
            const kd = p.deaths === 0 ? p.kills : Math.round((p.kills / p.deaths) * 100) / 100;
            const acc =
              p.shotsFired && p.shotsFired > 0
                ? Math.min(100, Math.round(((p.shotsHit || 0) / p.shotsFired) * 100))
                : 0;
            const rank = idx + 1;

            return (
              <div
                key={p.id}
                className={`grid grid-cols-12 gap-2 items-center p-2.5 rounded-2xl border transition ${
                  isMe
                    ? 'bg-amber-500/15 border-amber-400/70 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                    : rank === 1
                    ? 'bg-neutral-900/90 border-neutral-700'
                    : 'bg-neutral-900/50 border-neutral-800/80 hover:bg-neutral-850'
                }`}
              >
                {/* Rank */}
                <div className="col-span-1 flex justify-center">
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center font-mono font-black text-[11px] ${
                      rank === 1
                        ? 'bg-amber-500 text-black shadow'
                        : rank === 2
                        ? 'bg-neutral-300 text-black'
                        : rank === 3
                        ? 'bg-amber-700 text-white'
                        : 'bg-neutral-800 text-neutral-400'
                    }`}
                  >
                    {rank}
                  </div>
                </div>

                {/* Operator Name */}
                <div className="col-span-4 flex items-center gap-2 truncate">
                  <div className="flex flex-col truncate">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className={`text-xs font-bold truncate ${isMe ? 'text-amber-300' : 'text-white'}`}>
                        {p.nickname}
                      </span>
                      {isMe && (
                        <span className="bg-amber-400 text-black font-black text-[9px] px-1.5 py-0.2 rounded font-mono">
                          YOU
                        </span>
                      )}
                      {p.isHost && (
                        <span className="bg-blue-500/20 border border-blue-500/40 text-blue-400 text-[9px] px-1 rounded font-mono font-bold">
                          HOST
                        </span>
                      )}
                      {p.isBot && (
                        <span className="bg-neutral-800 text-neutral-400 text-[9px] px-1 rounded font-mono">
                          BOT
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-mono text-neutral-400">
                      <span className={p.isDead ? 'text-red-400 font-semibold' : 'text-emerald-400'}>
                        {p.isDead ? 'RESPAWN' : `HP: ${p.health}`}
                      </span>
                      <span>·</span>
                      <span className="capitalize text-neutral-500">{p.outfit}</span>
                    </div>
                  </div>
                </div>

                {/* Kills */}
                <div className="col-span-1 text-center font-mono font-black text-emerald-400 text-xs tabular-nums">
                  {p.kills}
                </div>

                {/* Deaths */}
                <div className="col-span-1 text-center font-mono font-black text-red-400 text-xs tabular-nums">
                  {p.deaths}
                </div>

                {/* K/D */}
                <div className="col-span-1 text-center font-mono font-bold text-amber-400 text-xs tabular-nums">
                  {kd.toFixed(1)}
                </div>

                {/* Accuracy */}
                <div className="col-span-1 text-center font-mono font-bold text-sky-400 text-xs tabular-nums">
                  {acc}%
                </div>

                {/* Headshots */}
                <div className="col-span-1 text-center font-mono text-neutral-300 text-xs tabular-nums">
                  {p.headshots}
                </div>

                {/* Ping */}
                <div className="col-span-1 text-center font-mono text-[11px] tabular-nums text-neutral-400">
                  {p.isBot ? '4ms' : `${p.ping || 24}ms`}
                </div>

                {/* Score */}
                <div className="col-span-1 text-right font-mono font-black text-amber-300 text-xs tabular-nums">
                  {p.score}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer info */}
        <div className="flex items-center justify-between pt-2 border-t border-white/10 text-[11px] font-mono text-neutral-400">
          <span>Press <kbd className="bg-neutral-800 px-1.5 py-0.5 rounded text-amber-400 font-bold border border-white/10">TAB</kbd> or <kbd className="bg-neutral-800 px-1.5 py-0.5 rounded text-amber-400 font-bold border border-white/10">ESC</kbd> to return to combat</span>
          <button
            onClick={onClose}
            className="px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-[11px] font-mono transition active:scale-95"
          >
            RESUME COMBAT
          </button>
        </div>
        </div>
      </div>
    </LandscapeFitContainer>
  );
};
