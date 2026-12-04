import React from 'react';
import { Trophy, RotateCcw, Home } from 'lucide-react';
import { MatchRankingRow } from '../../shared/types.ts';
import { soundEngine } from '../audio/SoundSystem.ts';
import { LandscapeFitContainer } from './LandscapeFitContainer.tsx';

interface ScoreboardModalProps {
  rankings: MatchRankingRow[];
  isQuickMatch?: boolean;
  isPracticeMode?: boolean;
  onPlayAgain?: () => void;
  onReturnToLobby: () => void;
  onReturnToMenu: () => void;
}

export const ScoreboardModal: React.FC<ScoreboardModalProps> = ({
  rankings,
  isQuickMatch = false,
  isPracticeMode = false,
  onPlayAgain,
  onReturnToLobby,
  onReturnToMenu,
}) => {
  return (
    <LandscapeFitContainer minWidth={920} minHeight={620} className="z-50 bg-black/85 backdrop-blur-md">
      <div className="w-full h-full flex items-center justify-center p-4 animate-fade-in">
        <div className="bg-neutral-900 border border-neutral-700 rounded-3xl max-w-2xl w-full p-6 shadow-2xl flex flex-col gap-5 text-white">
          {/* Header */}
          <div className="text-center flex flex-col items-center gap-1 border-b border-neutral-800 pb-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-1">
              <Trophy className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-black tracking-widest uppercase bg-gradient-to-r from-white via-neutral-200 to-amber-400 bg-clip-text text-transparent">
              MATCH COMPLETE
            </h2>
            <p className="text-xs font-mono text-neutral-400 uppercase tracking-widest">
              Combat Rankings &amp; After-Action Report
            </p>
          </div>

          {/* Table of Ranks */}
          <div className="flex flex-col gap-2 overflow-y-auto max-h-72 pr-1">
            {rankings.map((row) => (
              <div
                key={row.id}
                className={`flex items-center justify-between p-3 rounded-2xl border transition ${
                  row.rank === 1
                    ? 'bg-amber-500/15 border-amber-400/60 shadow-[0_0_15px_rgba(245,158,11,0.2)]'
                    : row.rank === 2
                    ? 'bg-neutral-800/80 border-neutral-600'
                    : row.rank === 3
                    ? 'bg-neutral-850 border-neutral-700'
                    : 'bg-neutral-950/70 border-neutral-800/80'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-7 h-7 rounded-xl flex items-center justify-center font-mono font-black text-xs ${
                      row.rank === 1
                        ? 'bg-amber-500 text-black shadow'
                        : row.rank === 2
                        ? 'bg-neutral-300 text-black'
                        : row.rank === 3
                        ? 'bg-amber-700 text-white'
                        : 'bg-neutral-800 text-neutral-400'
                    }`}
                  >
                    #{row.rank}
                  </div>
                  <div>
                    <div className="font-bold text-sm flex items-center gap-2">
                      <span>{row.nickname}</span>
                      {row.isBot && (
                        <span className="text-[9px] bg-neutral-800 border border-neutral-700 px-1 rounded text-neutral-400 font-mono">
                          BOT
                        </span>
                      )}
                      {row.departed && (
                        <span className="text-[9px] bg-red-950/80 border border-red-500/40 px-1 rounded text-red-300 font-mono uppercase">
                          DEPARTED
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-neutral-500 font-mono">
                      SCORE: {row.score} PTS
                    </div>
                  </div>
                </div>

                {/* Stats column */}
                <div className="flex items-center gap-3.5 text-xs font-mono tabular-nums">
                  <div className="flex flex-col items-center">
                    <span className="text-[9px] text-neutral-500 uppercase">KILLS</span>
                    <span className="font-black text-emerald-400 text-sm">{row.kills}</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-[9px] text-neutral-500 uppercase">DEATHS</span>
                    <span className="font-black text-red-400 text-sm">{row.deaths}</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-[9px] text-neutral-500 uppercase">K/D</span>
                    <span className="font-bold text-amber-400">{Number(row.kd).toFixed(2)}</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-[9px] text-neutral-500 uppercase">ACC</span>
                    <span className="font-bold text-sky-400">{Math.round(row.accuracy ?? 0)}%</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-[9px] text-neutral-500 uppercase">HS</span>
                    <span className="font-bold text-neutral-300">{row.headshots}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-between gap-3 pt-3 border-t border-neutral-800">
            {isPracticeMode ? (
              <span className="text-[11px] font-mono text-emerald-400">Offline Practice Range Complete</span>
            ) : isQuickMatch ? (
              <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>Next Sector Rotating Automatically…</span>
              </div>
            ) : (
              <span className="text-[11px] font-mono text-neutral-500">Private Squad Match</span>
            )}

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUIClick();
                  onReturnToMenu();
                }}
                className="flex items-center gap-2 py-3 px-5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs uppercase tracking-wider transition touch-manipulation"
              >
                <Home className="w-4 h-4" />
                <span>Main Menu</span>
              </button>

              {isPracticeMode && onPlayAgain && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onPlayAgain();
                  }}
                  className="flex items-center gap-2 py-3 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs uppercase tracking-wider transition shadow active:scale-95 touch-manipulation"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Play Again</span>
                </button>
              )}

              {!isQuickMatch && !isPracticeMode && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onReturnToLobby();
                  }}
                  className="flex items-center gap-2 py-3 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs uppercase tracking-wider transition shadow active:scale-95 touch-manipulation"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Return to Lobby</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </LandscapeFitContainer>
  );
};
