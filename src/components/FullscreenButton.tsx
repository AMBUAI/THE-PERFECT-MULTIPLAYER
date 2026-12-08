import React, { useEffect, useState } from 'react';
import { Maximize2, Minimize2, WifiOff } from 'lucide-react';
import { soundEngine } from '../audio/SoundSystem.ts';

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

function getIsFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export const FullscreenButton: React.FC = () => {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(getIsFullscreen);

  useEffect(() => {
    const syncState = () => setIsFullscreen(getIsFullscreen());
    document.addEventListener('fullscreenchange', syncState);
    document.addEventListener('webkitfullscreenchange', syncState);
    return () => {
      document.removeEventListener('fullscreenchange', syncState);
      document.removeEventListener('webkitfullscreenchange', syncState);
    };
  }, []);

  const toggleFullscreen = async () => {
    soundEngine.playUIClick();
    const doc = document as FullscreenDocument;
    const rootEl = document.documentElement as FullscreenElement;

    try {
      if (getIsFullscreen()) {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } else {
        if (rootEl.requestFullscreen) {
          await rootEl.requestFullscreen();
        } else if (rootEl.webkitRequestFullscreen) {
          await rootEl.webkitRequestFullscreen();
        }
        const orient = screen.orientation as { lock?: (mode: string) => Promise<void> } | undefined;
        orient?.lock?.('landscape')?.catch(() => {});
      }
    } catch {
      // Ignore fullscreen denial in restricted iframe or browser contexts
    } finally {
      setIsFullscreen(getIsFullscreen());
    }
  };

  return (
    <button
      type="button"
      onClick={() => void toggleFullscreen()}
      className="min-h-[40px] flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-300 font-mono font-bold text-xs transition active:scale-95 shadow-sm touch-manipulation whitespace-nowrap shrink-0"
      title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
      aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
    >
      {isFullscreen ? (
        <Minimize2 className="w-4 h-4 text-amber-400 shrink-0" />
      ) : (
        <Maximize2 className="w-4 h-4 text-amber-400 shrink-0" />
      )}
      <span className="hidden sm:inline">{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
    </button>
  );
};

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[9990] flex items-center gap-2 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-mono font-bold text-black shadow-xl pointer-events-none">
      <WifiOff className="w-3.5 h-3.5" />
      <span>OFFLINE — RECONNECTING MULTIPLAYER</span>
    </div>
  );
};
