import React, { useState } from 'react';
import {
  BookOpen,
  Gamepad2,
  KeyRound,
  Users,
  ShieldCheck,
  Crosshair,
  X,
  CheckCircle2,
} from 'lucide-react';

type HelpTab = 'controls' | 'identity' | 'rooms' | 'combat' | 'safety';

interface HelpModalProps {
  isOpen: boolean;
  isFirstRun?: boolean;
  onClose: () => void;
  onCompleteOnboarding?: () => void;
}

const TABS: Array<{ id: HelpTab; label: string; icon: React.ReactNode }> = [
  { id: 'controls', label: 'Controls', icon: <Gamepad2 className="w-3.5 h-3.5" /> },
  { id: 'identity', label: 'ID & Keys', icon: <KeyRound className="w-3.5 h-3.5" /> },
  { id: 'rooms', label: 'Rooms & Vote', icon: <Users className="w-3.5 h-3.5" /> },
  { id: 'combat', label: 'Vault & Loot', icon: <Crosshair className="w-3.5 h-3.5" /> },
  { id: 'safety', label: 'Privacy & Safety', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
];

export const HelpModal: React.FC<HelpModalProps> = ({
  isOpen,
  isFirstRun = false,
  onClose,
  onCompleteOnboarding,
}) => {
  const [tab, setTab] = useState<HelpTab>('controls');

  if (!isOpen) return null;

  const handleDismiss = () => {
    onCompleteOnboarding?.();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-5"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0px))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right, 0px))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left, 0px))',
      }}
    >
      <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl w-full max-w-3xl max-h-[96dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 bg-neutral-950/90 border-b border-neutral-800 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-black uppercase tracking-wider text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-amber-400" />
              {isFirstRun ? 'Operator Field Briefing' : 'Operator Field Manual'}
            </h2>
            <p className="text-[11px] text-neutral-400">
              Operational reference for combat, identity recovery, lobbies, and HUD customization.
            </p>
          </div>
          <button
            onClick={handleDismiss}
            aria-label="Close Field Manual"
            className="w-9 h-9 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-3.5 sm:px-4 py-2 bg-neutral-950/50 border-b border-neutral-800 flex flex-wrap gap-1.5 shrink-0">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 border transition cursor-pointer ${
                tab === t.id
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto touch-pan-y p-3.5 sm:p-5 space-y-3 text-xs text-neutral-300 leading-relaxed">
          {tab === 'controls' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-neutral-950/70 border border-neutral-800 rounded-xl p-3.5 space-y-2">
                <div className="text-amber-400 font-black uppercase tracking-wider text-[11px]">
                  Desktop Keyboard & Mouse
                </div>
                <ul className="space-y-1 text-neutral-300">
                  <li><strong className="text-white">WASD / Arrows</strong> — Tactical movement</li>
                  <li><strong className="text-white">Shift (or hold W)</strong> — Sprint / Tactical Slide (<strong className="text-white">C</strong> while sprinting)</li>
                  <li><strong className="text-white">Space</strong> — Jump & Mantle low cover walls</li>
                  <li><strong className="text-white">C / Z</strong> — Crouch / Prone stance</li>
                  <li><strong className="text-white">Left Click / Right Click</strong> — Fire / Aim Down Sights (ADS)</li>
                  <li><strong className="text-white">1 / 2 / 3 / 4 or Scroll</strong> — Switch weapon slots</li>
                  <li><strong className="text-white">R / F / G / Q / X</strong> — Reload / Interact / Throw / Melee / Consume Ration</li>
                  <li><strong className="text-white">I / V / Tab / T</strong> — Backpack & Attachments / FPP-TPP / Scoreboard / Radio Chat</li>
                </ul>
              </div>
              <div className="bg-neutral-950/70 border border-neutral-800 rounded-xl p-3.5 space-y-2">
                <div className="text-emerald-400 font-black uppercase tracking-wider text-[11px]">
                  Touchscreen & HUD Layout
                </div>
                <p>
                  Mobile devices display a dynamic left movement thumbstick (push above 85% for auto-sprint)
                  plus ergonomic right-side Fire, ADS, Jump, Crouch, Reload, and Context Interact controls.
                </p>
                <p className="text-neutral-400">
                  Open <strong className="text-white">Settings &rarr; Customize HUD Layout</strong> anytime to drag control clusters,
                  resize individual buttons, or adjust HUD opacity and high-contrast outlines.
                </p>
              </div>
            </div>
          )}

          {tab === 'identity' && (
            <div className="space-y-3">
              <div className="bg-neutral-950/70 border border-neutral-800 rounded-xl p-4 space-y-2">
                <div className="text-amber-400 font-black uppercase tracking-wider text-[11px]">
                  Your 15-Digit Operator ID & Recovery Key
                </div>
                <p>
                  Each browser profile receives a permanent <strong className="text-white">15-digit Operator ID</strong> and a private{' '}
                  <strong className="text-white">Recovery Key</strong> stored locally and verified via cryptographic token on the server.
                </p>
                <ul className="list-disc pl-4 space-y-1 text-neutral-300">
                  <li>Never share your Recovery Key in screenshots or streams — anyone holding both your Operator ID and Recovery Key can restore your profile.</li>
                  <li>Use <strong className="text-white">Profile &rarr; Restore Account</strong> to recover callsign, outfit, and stats on another browser or device.</li>
                  <li>Callsigns must be <strong className="text-white">4 to 24 characters</strong> and can be edited anytime in Profile.</li>
                </ul>
              </div>
            </div>
          )}

          {tab === 'rooms' && (
            <div className="space-y-3">
              <div className="bg-neutral-950/70 border border-neutral-800 rounded-xl p-4 space-y-2">
                <div className="text-amber-400 font-black uppercase tracking-wider text-[11px]">
                  Quick Match vs Private Rooms
                </div>
                <ul className="list-disc pl-4 space-y-1.5">
                  <li>
                    <strong className="text-white">Public Quick Match:</strong> Instant drop-in to an active 10-slot arena with dynamic AI scaling and automatic rotation across all 10 maps when each round ends.
                  </li>
                  <li>
                    <strong className="text-white">Private Tactical Room:</strong> Share your 5-character Room Code or invite online Friends directly. All joined operators must toggle <strong className="text-white">Ready</strong> before the Squad Leader deploys.
                  </li>
                  <li>
                    <strong className="text-white">Map Voting & Tie-Breaks:</strong> Every operator in lobby casts 1 map vote; ties break deterministically so all clients stay synchronized.
                  </li>
                  <li>
                    <strong className="text-white">Host Migration:</strong> If a Squad Leader disconnects or leaves, leadership promotes automatically to the next active operator.
                  </li>
                </ul>
              </div>
            </div>
          )}

          {tab === 'combat' && (
            <div className="space-y-3">
              <div className="bg-neutral-950/70 border border-neutral-800 rounded-xl p-4 space-y-2">
                <div className="text-amber-400 font-black uppercase tracking-wider text-[11px]">
                  Instant Respawn, Loadouts, Attachments & Vault-07
                </div>
                <ul className="list-disc pl-4 space-y-1.5">
                  <li>
                    <strong className="text-white">0ms Instant Respawn:</strong> Eliminations immediately redeploy you to a line-of-sight occluded safe zone with a freshly randomized 4-slot loadout (Primary, Secondary, Sidearm, Melee).
                  </li>
                  <li>
                    <strong className="text-white">Weapon Attachments:</strong> Loot Suppressors, Extended Mags, Holo Sights, and Tactical Grips from crates or the ground, then toggle them anytime in <strong className="text-white">Backpack [I]</strong>.
                  </li>
                  <li>
                    <strong className="text-white">Fortified Bunker Vault:</strong> Search Recon Supply Boxes for a <strong className="text-white">Security Keycard</strong> or <strong className="text-white">4-Digit Cipher Paper</strong> to breach the sealed vault armory and claim Legendary hardware.
                  </li>
                </ul>
              </div>
            </div>
          )}

          {tab === 'safety' && (
            <div className="space-y-3">
              <div className="bg-neutral-950/70 border border-neutral-800 rounded-xl p-4 space-y-2">
                <div className="text-emerald-400 font-black uppercase tracking-wider text-[11px]">
                  Squad Moderation, Blocking & Comms
                </div>
                <ul className="list-disc pl-4 space-y-1.5">
                  <li>
                    <strong className="text-white">Blocking Operators:</strong> Blocking an operator immediately hides their radio messages and blocks squad invites in both directions (matchmaking remains uninterrupted).
                  </li>
                  <li>
                    <strong className="text-white">In-Match Radio Muting:</strong> Click the mute icon next to any sender inside Squad Radio [T] to silence them locally for the current session.
                  </li>
                  <li>
                    <strong className="text-white">Voice Chat Status:</strong> Live microphone voice chat is not enabled; Squad Radio chat and 1-tap tactical quick messages provide zero-permission squad comms.
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-2.5 sm:py-3 bg-neutral-950/90 border-t border-neutral-800 flex items-center justify-between gap-3 shrink-0">
          {isFirstRun ? (
            <>
              <button
                type="button"
                onClick={handleDismiss}
                className="px-4 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-bold uppercase tracking-wider text-neutral-300 cursor-pointer"
              >
                Skip Onboarding
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-black uppercase tracking-wider text-black flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" /> Got It — Deploy
              </button>
            </>
          ) : (
            <div className="w-full flex justify-end">
              <button
                type="button"
                onClick={handleDismiss}
                className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-black uppercase tracking-wider text-black cursor-pointer"
              >
                Close Manual
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
