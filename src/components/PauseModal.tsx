import React, { useState } from 'react';
import { Play, Settings, Users, LogOut, ShieldAlert, HelpCircle, AlertTriangle } from 'lucide-react';
import { soundEngine } from '../audio/SoundSystem.ts';
import { useMatchViewport } from './LandscapeFitContainer.tsx';

interface PauseModalProps {
  onResume: () => void;
  onOpenSettings: () => void;
  onOpenScoreboard: () => void;
  onOpenHelp?: () => void;
  onLeaveMatch: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onOpenSettings,
  onOpenScoreboard,
  onOpenHelp,
  onLeaveMatch,
}) => {
  const [confirmLeave, setConfirmLeave] = useState(false);
  const matchViewport = useMatchViewport();

  return (
    <div
      className={`fixed top-0 left-0 right-0 ${
        matchViewport.clampedHeight ? '' : 'bottom-0'
      } z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-2 sm:p-5 animate-fade-in font-sans`}
      style={{
        height: matchViewport.clampedHeight ? `${matchViewport.clampedHeight}px` : undefined,
        paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0px))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right, 0px))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left, 0px))',
      }}
    >
      <div className="bg-neutral-950/95 border border-white/10 rounded-2xl sm:rounded-3xl max-w-md w-full max-h-[96%] overflow-y-auto touch-pan-y p-3.5 sm:p-6 shadow-2xl flex flex-col gap-2.5 sm:gap-4 text-white">
        <div className="flex items-center gap-3 border-b border-white/10 pb-2.5">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black tracking-wider uppercase">Tactical Pause</h2>
            <p className="text-[11px] sm:text-xs font-mono text-neutral-400">Match runs in live real-time</p>
          </div>
        </div>

        {confirmLeave ? (
          <div className="flex flex-col gap-3.5 bg-red-950/35 border border-red-500/35 rounded-2xl p-3.5">
            <div className="flex items-start gap-3 text-red-200">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-red-300">Confirm Withdrawal?</h3>
                <p className="text-xs font-mono text-neutral-300 leading-relaxed mt-1">
                  You will exit this match immediately and your kills/deaths will be marked as departed on the final scoreboard.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUIClick();
                  setConfirmLeave(false);
                }}
                className="min-h-[44px] py-2 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs sm:text-sm uppercase tracking-wider transition active:scale-95 touch-manipulation"
              >
                Stay in Match
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUIClick();
                  onLeaveMatch();
                }}
                className="min-h-[44px] py-2 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs sm:text-sm uppercase tracking-wider transition active:scale-95 touch-manipulation"
              >
                Confirm Leave
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                onResume();
              }}
              className="min-h-[46px] sm:min-h-[50px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-black font-black text-xs sm:text-sm uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-lg active:scale-95 touch-manipulation"
            >
              <Play className="w-4 h-4 fill-black" />
              <span>Resume Combat</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                onOpenScoreboard();
              }}
              className="min-h-[44px] py-2.5 px-4 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-white font-bold text-xs sm:text-sm uppercase tracking-wider transition flex items-center justify-center gap-2 border border-white/10 active:scale-95 touch-manipulation"
            >
              <Users className="w-4 h-4 text-amber-400" />
              <span>Scoreboard</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                onOpenSettings();
              }}
              className="min-h-[44px] py-2.5 px-4 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-white font-bold text-xs sm:text-sm uppercase tracking-wider transition flex items-center justify-center gap-2 border border-white/10 active:scale-95 touch-manipulation"
            >
              <Settings className="w-4 h-4 text-neutral-300" />
              <span>Settings</span>
            </button>

            {onOpenHelp && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUIClick();
                  onOpenHelp();
                }}
                className="min-h-[44px] py-2.5 px-4 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-white font-bold text-xs sm:text-sm uppercase tracking-wider transition flex items-center justify-center gap-2 border border-white/10 active:scale-95 touch-manipulation"
              >
                <HelpCircle className="w-4 h-4 text-sky-400" />
                <span>Field Manual &amp; Controls</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                setConfirmLeave(true);
              }}
              className="min-h-[44px] py-2.5 px-4 rounded-xl bg-red-950/40 hover:bg-red-900/60 text-red-300 border border-red-500/25 font-bold text-xs sm:text-sm uppercase tracking-wider transition flex items-center justify-center gap-2 mt-0.5 active:scale-95 touch-manipulation"
            >
              <LogOut className="w-4 h-4" />
              <span>Leave Match</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
