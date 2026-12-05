import React from 'react';
import { Trophy, RotateCcw, Home } from 'lucide-react';
import { MatchRankingRow } from '../../shared/types.ts';
import { soundEngine } from '../audio/SoundSystem.ts';
import { useMatchViewport } from './LandscapeFitContainer.tsx';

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
  const matchViewport = useMatchViewport();

  return (
    <div
      className={`fixed top-0 left-0 right-0 ${
        matchViewport.clampedHeight ? '' : 'bottom-0'
      } z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-5 animate-fade-in`}
      style={{
        height: matchViewport.clampedHeight ? `${matchViewport.clampedHeight}px` : undefined,
        paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0px))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right, 0px))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left, 0px))',
      }}
    >
      <div className="bg-neutral-900 border border-neutral-700 rounded-2xl sm:rounded-3xl max-w-2xl w-full max-h-[96%] p-3 sm:p-5 shadow-2xl flex flex-col gap-2.5 sm:gap-4 text-white overflow-hidden">
        {/* Header */}
        <div className="text-center flex flex-col items-center gap-0.5 border-b border-neutral-800 pb-2.5 shrink-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-0.5">
            <Trophy className="w-5 h-5" />
          </div>
          <h2 className="text-lg sm:text-2xl font-black tracking-widest uppercase bg-gradient-to-r from-white via-neutral-200 to-amber-400 bg-clip-text text-transparent">
            Match Complete
          </h2>
          <p className="text-[11px] sm:text-xs font-mono text-neutral-400 uppercase tracking-widest">
            Combat Rankings &amp; After-Action Report
          </p>
        </div>

        {/* Table of Ranks */}
        <div className="flex-1 flex flex-col gap-2.5 overflow-y-auto touch-pan-y pr-1 min-h-0">
          {rankings.map((row) => (
            <div
              key={row.id}
              className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 p-3 sm:p-3.5 rounded-2xl border transition ${
                row.rank === 1
                  ? 'bg-amber-500/15 border-amber-400/60 shadow-[0_0_15px_rgba(245,158,11,0.2)]'
                  : row.rank === 2
                  ? 'bg-neutral-800/80 border-neutral-600'
                  : row.rank === 3
                  ? 'bg-neutral-850 border-neutral-700'
                  : 'bg-neutral-950/70 border-neutral-800/80'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center font-mono font-black text-xs shrink-0 ${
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
                <div className="min-w-0">
                  <div className="font-bold text-sm flex items-center gap-2 truncate">
                    <span className="truncate">{row.nickname}</span>
                    {row.isBot && <span className="text-[11px] text-neutral-400 font-mono">BOT</span>}
                    {row.departed && <span className="text-[11px] text-red-400 font-mono uppercase">DEPARTED</span>}
                  </div>
                  <div className="text-xs text-neutral-400 font-mono tabular-nums">
                    Score: {row.score} pts
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3.5 sm:gap-4 text-xs font-mono tabular-nums shrink-0">
                <div className="flex flex-col items-center">
                  <span className="text-[10px] text-neutral-500 uppercase">Kills</span>
                  <span className="font-black text-emerald-400 text-sm">{row.kills}</span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-[10px] text-neutral-500 uppercase">Deaths</span>
                  <span className="font-black text-red-400 text-sm">{row.deaths}</span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-[10px] text-neutral-500 uppercase">K/D</span>
                  <span className="font-bold text-amber-400">{Number(row.kd).toFixed(2)}</span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-[10px] text-neutral-500 uppercase">Acc</span>
                  <span className="font-bold text-sky-400">{Math.round(row.accuracy ?? 0)}%</span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-[10px] text-neutral-500 uppercase">HS</span>
                  <span className="font-bold text-neutral-300">{row.headshots}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-neutral-800 shrink-0">
          {isPracticeMode ? (
            <span className="text-xs font-mono text-emerald-400">Offline Practice Range Complete</span>
          ) : isQuickMatch ? (
            <span className="text-xs font-mono text-emerald-400">Next Sector Rotating Automatically…</span>
          ) : (
            <span className="text-xs font-mono text-neutral-400">Private Squad Match</span>
          )}

          <div className="flex items-center gap-3 ml-auto">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                onReturnToMenu();
              }}
              className="min-h-[46px] flex items-center gap-2 py-2.5 px-5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs sm:text-sm uppercase tracking-wider transition touch-manipulation"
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
                className="min-h-[46px] flex items-center gap-2 py-2.5 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs sm:text-sm uppercase tracking-wider transition shadow active:scale-95 touch-manipulation"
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
                className="min-h-[46px] flex items-center gap-2 py-2.5 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs sm:text-sm uppercase tracking-wider transition shadow active:scale-95 touch-manipulation"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Return to Lobby</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
