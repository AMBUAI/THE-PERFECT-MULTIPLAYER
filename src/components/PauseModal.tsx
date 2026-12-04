import React, { useState } from 'react';
import { Play, Settings, Users, LogOut, ShieldAlert, HelpCircle, AlertTriangle } from 'lucide-react';
import { soundEngine } from '../audio/SoundSystem.ts';
import { LandscapeFitContainer } from './LandscapeFitContainer.tsx';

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

  return (
    <LandscapeFitContainer minWidth={800} minHeight={480} className="z-50 bg-black/75 backdrop-blur-md">
      <div className="w-full h-full flex items-center justify-center p-4 animate-fade-in font-sans">
        <div className="bg-neutral-950/90 border border-white/10 rounded-3xl max-w-sm w-full p-6 shadow-2xl flex flex-col gap-4 text-white">
          <div className="flex items-center gap-3 border-b border-white/5 pb-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black tracking-wider uppercase">TACTICAL PAUSE</h2>
              <p className="text-[10px] font-mono text-neutral-400">Match operates in authoritative real-time</p>
            </div>
          </div>

          {confirmLeave ? (
            <div className="flex flex-col gap-3 bg-red-950/35 border border-red-500/35 rounded-2xl p-4">
              <div className="flex items-start gap-2.5 text-red-200">
                <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-red-300">Confirm Withdrawal?</h3>
                  <p className="text-[11px] font-mono text-neutral-300 leading-relaxed mt-1">
                    You will disconnect from this match immediately. Your current kills/deaths will be marked as DEPARTED on the final scoreboard, and you will exit the room.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    setConfirmLeave(false);
                  }}
                  className="py-2.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs uppercase tracking-wider transition active:scale-95"
                >
                  Stay in Match
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onLeaveMatch();
                  }}
                  className="py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs uppercase tracking-wider transition active:scale-95"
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
                className="py-3.5 px-4 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-black font-black text-xs uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-lg active:scale-95 touch-manipulation"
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
                className="py-2.5 px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-white font-bold text-xs uppercase tracking-wider transition flex items-center justify-center gap-2 border border-white/10 active:scale-95 touch-manipulation"
              >
                <Users className="w-4 h-4 text-amber-400" />
                <span>Operational Scoreboard</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playUIClick();
                  onOpenSettings();
                }}
                className="py-2.5 px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-white font-bold text-xs uppercase tracking-wider transition flex items-center justify-center gap-2 border border-white/10 active:scale-95 touch-manipulation"
              >
                <Settings className="w-4 h-4 text-neutral-400" />
                <span>Combat Settings</span>
              </button>

              {onOpenHelp && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onOpenHelp();
                  }}
                  className="py-2.5 px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-white font-bold text-xs uppercase tracking-wider transition flex items-center justify-center gap-2 border border-white/10 active:scale-95 touch-manipulation"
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
                className="py-2.5 px-4 rounded-xl bg-red-950/40 hover:bg-red-900/60 text-red-400 border border-red-500/20 font-bold text-xs uppercase tracking-wider transition flex items-center justify-center gap-2 mt-1 active:scale-95 touch-manipulation"
              >
                <LogOut className="w-4 h-4" />
                <span>Withdraw From Match</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </LandscapeFitContainer>
  );
};
