import React, { useState, useEffect } from 'react';
import { X, Lock, Unlock, KeyRound, CreditCard } from 'lucide-react';
import { soundEngine } from '../audio/SoundSystem.ts';
import { LandscapeFitContainer } from './LandscapeFitContainer.tsx';

interface KeypadModalProps {
  onClose: () => void;
  onSubmitCode: (code: string) => void;
  bunkerName?: string;
  hasKeycard?: boolean;
  discoveredCode?: string;
  bunkerResult?: { success: boolean; message: string } | null;
}

export const KeypadModal: React.FC<KeypadModalProps> = ({
  onClose,
  onSubmitCode,
  bunkerName = 'SECTOR B-3 VAULT ACCESS TERMINAL',
  hasKeycard = false,
  discoveredCode,
  bunkerResult,
}) => {
  const [digits, setDigits] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('ENTER 4-DIGIT SECURITY CIPHER');
  const [isError, setIsError] = useState<boolean>(false);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);

  useEffect(() => {
    if (!bunkerResult) return;
    if (bunkerResult.success) {
      setIsError(false);
      setIsSuccess(true);
      setStatusMessage(bunkerResult.message || 'ACCESS GRANTED: BLAST DOORS OPENING');
      const timer = setTimeout(() => {
        onClose();
      }, 1200);
      return () => clearTimeout(timer);
    } else {
      setIsError(true);
      setStatusMessage(bunkerResult.message || 'ACCESS DENIED: INVALID CIPHER');
      setDigits('');
    }
  }, [bunkerResult, onClose]);

  const handleDigit = (num: number) => {
    if (digits.length >= 4 || isSuccess) return;
    soundEngine.playKeypadBeep(num);
    setDigits((prev) => prev + num.toString());
    setIsError(false);
  };

  const handleClear = () => {
    soundEngine.playUIClick();
    setDigits('');
    setIsError(false);
    setStatusMessage('ENTER 4-DIGIT SECURITY CIPHER');
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (digits.length < 4) {
      soundEngine.playKeypadError();
      setIsError(true);
      setStatusMessage('ERROR: 4 DIGITS REQUIRED');
      return;
    }
    setStatusMessage('VERIFYING CIPHER...');
    onSubmitCode(digits);
  };

  const clueText = discoveredCode
    ? `DECRYPTED INTEL: Vault Cipher ${discoveredCode.split('').join('-')}`
    : hasKeycard
    ? 'KEYCARD DETECTED: Swipe keycard above or enter 4-digit cipher'
    : 'ENCRYPTED: Search Recon Supply Boxes for cipher intel or Security Keycard';

  return (
    <LandscapeFitContainer minWidth={820} minHeight={560} className="z-50 bg-black/85 backdrop-blur-md">
      <div className="w-full h-full flex items-center justify-center p-4 animate-fade-in">
        <div className="bg-neutral-900 border-2 border-neutral-700 rounded-3xl max-w-sm w-full p-5 shadow-2xl flex flex-col gap-3.5 text-white">
          {/* Terminal Header */}
          <div className="flex items-center justify-between border-b border-neutral-800 pb-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                {isSuccess ? <Unlock className="w-4 h-4 text-emerald-400" /> : <Lock className="w-4 h-4" />}
              </div>
              <div>
                <h2 className="text-xs font-black tracking-widest uppercase font-mono">{bunkerName}</h2>
                <span className="text-[10px] text-neutral-400 font-mono">MIL-STD 810G SECURE INTERFACE</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                onClose();
              }}
              className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white transition touch-manipulation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* LCD Phosphor Display Screen */}
          <div className="bg-black/90 border-2 border-neutral-700 rounded-2xl p-3 flex flex-col items-center justify-center shadow-inner">
            <span
              className={`text-[10px] font-mono tracking-wider uppercase mb-1 text-center ${
                isSuccess ? 'text-emerald-400' : isError ? 'text-red-400' : 'text-neutral-400'
              }`}
            >
              {statusMessage}
            </span>

            {/* 4 Digit Readout */}
            <div className="flex items-center gap-3 my-1">
              {[0, 1, 2, 3].map((idx) => {
                const char = digits[idx];
                return (
                  <div
                    key={idx}
                    className={`w-10 h-12 rounded-xl border-2 flex items-center justify-center text-xl font-black font-mono transition ${
                      isSuccess
                        ? 'border-emerald-400 text-emerald-400 bg-emerald-950/40 shadow-[0_0_12px_rgba(52,211,153,0.5)]'
                        : isError
                        ? 'border-red-500 text-red-500 bg-red-950/40 shadow-[0_0_12px_rgba(239,68,68,0.5)]'
                        : char
                        ? 'border-amber-400 text-amber-400 bg-amber-950/20 shadow-[0_0_8px_rgba(245,158,11,0.3)]'
                        : 'border-neutral-800 text-neutral-600 bg-neutral-950'
                    }`}
                  >
                    {char || '•'}
                  </div>
                );
              })}
            </div>
          </div>

          {hasKeycard && !isSuccess && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                setStatusMessage('SWIPING SECURITY KEYCARD...');
                onSubmitCode('KEYCARD');
              }}
              className="w-full py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/60 text-emerald-300 font-mono font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition active:scale-95"
            >
              <CreditCard className="w-4 h-4" />
              SWIPE SECURITY KEYCARD
            </button>
          )}

          {/* Tactical Keypad Matrix (3x4) */}
          <div className="grid grid-cols-3 gap-2">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
              <button
                type="button"
                key={num}
                onClick={() => handleDigit(num)}
                className="py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 active:bg-amber-500 active:text-black border border-neutral-700 font-mono font-black text-lg transition active:scale-95 shadow touch-manipulation"
              >
                {num}
              </button>
            ))}

            <button
              type="button"
              onClick={handleClear}
              className="py-2.5 rounded-xl bg-neutral-850 hover:bg-neutral-800 text-red-400 font-mono font-bold text-xs uppercase border border-neutral-700 transition active:scale-95 shadow touch-manipulation"
            >
              CLR
            </button>

            <button
              type="button"
              onClick={() => handleDigit(0)}
              className="py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 active:bg-amber-500 active:text-black border border-neutral-700 font-mono font-black text-lg transition active:scale-95 shadow touch-manipulation"
            >
              0
            </button>

            <button
              type="button"
              onClick={() => handleSubmit()}
              className="py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:bg-emerald-500 text-black font-mono font-black text-xs uppercase border border-amber-400 transition active:scale-95 shadow touch-manipulation"
            >
              ENT
            </button>
          </div>

          {/* Radio Intercept Intel Clue */}
          <div className="p-2 rounded-xl bg-neutral-950 border border-neutral-800 flex items-start gap-2 text-[10px] font-mono text-amber-400/90">
            <KeyRound className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
            <span>{clueText}</span>
          </div>
        </div>
      </div>
    </LandscapeFitContainer>
  );
};
