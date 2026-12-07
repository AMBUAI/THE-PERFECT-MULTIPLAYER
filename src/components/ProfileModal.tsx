import React, { useState } from 'react';
import { X, Copy, Check, Shield, Key, RotateCcw, Shirt, Users, ChevronRight } from 'lucide-react';
import { PlayerProfile, CamoPattern } from '../../shared/types.ts';
import { countEquippedCosmetics, sanitizeCosmeticLoadout } from '../../shared/cosmetics.ts';
import { soundEngine } from '../audio/SoundSystem.ts';
import { getBackendHttpBase } from '../game/backendConfig.ts';

interface ProfileModalProps {
  profile: PlayerProfile;
  onUpdateProfile: (updated: Partial<PlayerProfile>) => void;
  onOpenOutfit: () => void;
  onOpenFriends: () => void;
  onClose: () => void;
}

const CAMO_LABELS: Record<CamoPattern, { name: string; hex: string; desc: string }> = {
  woodland: { name: 'Woodland Standard', hex: '#3d4f3b', desc: 'Forest vegetation camo' },
  desert: { name: 'Desert Tan Khaki', hex: '#c2a677', desc: 'Arid sand dune camo' },
  arctic: { name: 'Arctic Snowdrifts', hex: '#dee5eb', desc: 'Sub-zero tundra camo' },
  urban: { name: 'Urban Slate Gray', hex: '#4f5459', desc: 'Concrete rubble camo' },
  black_ops: { name: 'Black Ops Night', hex: '#1c1e21', desc: 'Stealth night operations' },
};

export const ProfileModal: React.FC<ProfileModalProps> = ({
  profile,
  onUpdateProfile,
  onOpenOutfit,
  onOpenFriends,
  onClose,
}) => {
  const [nickname, setNickname] = useState(profile.nickname);
  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [showRecoveryKey, setShowRecoveryKey] = useState(false);
  const [confirmNotStreaming, setConfirmNotStreaming] = useState(false);
  const [showRestoreForm, setShowRestoreForm] = useState(false);
  const [restoreCode, setRestoreCode] = useState('');
  const [restoreKey, setRestoreKey] = useState('');
  const [restoreStatus, setRestoreStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);

  const serverRecoveryKey = profile.recoveryKey;
  const activeOutfit = CAMO_LABELS[profile.outfit] || CAMO_LABELS.woodland;
  const equippedCosmeticCount = countEquippedCosmetics(
    sanitizeCosmeticLoadout(profile.cosmeticLoadout ?? null, !profile.cosmeticLoadout)
  );

  const handleSaveNickname = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nickname.trim().replace(/[<>"'\r\n\t]/g, '');
    if (cleaned.length < 4 || cleaned.length > 24) {
      setNicknameError('Callsign must be 4 to 24 characters.');
      return;
    }
    setNicknameError(null);
    soundEngine.playUIClick();
    onUpdateProfile({ nickname: cleaned });
    setNickname(cleaned);
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(profile.publicCode).catch(() => {});
    setCopiedId(true);
    soundEngine.playUIClick();
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleCopyRecoveryKey = () => {
    if (!serverRecoveryKey) return;
    navigator.clipboard?.writeText(serverRecoveryKey).catch(() => {});
    setCopiedKey(true);
    soundEngine.playUIClick();
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const handleRestoreAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = restoreCode.trim();
    const cleanKey = restoreKey.trim();
    if (!cleanCode || !cleanKey) return;

    setIsRestoring(true);
    setRestoreStatus(null);
    soundEngine.playUIClick();
    try {
      const res = await fetch(`${getBackendHttpBase()}/api/players/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ publicCode: cleanCode, recoveryKey: cleanKey }),
      });
      const data = await res.json();
      if (!res.ok || !data?.player) {
        setRestoreStatus({ ok: false, msg: data?.error || 'Restore failed: check code and key.' });
      } else {
        onUpdateProfile({
          id: data.player.id,
          publicCode: data.player.publicCode,
          nickname: data.player.nickname,
          outfit: data.player.outfit,
          cosmeticLoadout: sanitizeCosmeticLoadout(
            data.player.cosmeticLoadout ?? null,
            !data.player.cosmeticLoadout
          ),
          createdTime: data.player.createdTime,
          stats: data.player.stats,
          sessionToken: data.sessionToken,
          recoveryKey: cleanKey,
        });
        setNickname(data.player.nickname);
        setRestoreStatus({ ok: true, msg: `Restored profile ${data.player.nickname}` });
        setShowRestoreForm(false);
      }
    } catch {
      setRestoreStatus({ ok: false, msg: 'Server unreachable for account restore.' });
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-5 animate-fade-in"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0px))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right, 0px))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left, 0px))',
      }}
    >
      <div className="bg-neutral-900 border border-neutral-700 rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[96dvh] flex flex-col overflow-hidden shadow-2xl text-white">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-2.5 sm:py-3.5 border-b border-neutral-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black tracking-wider uppercase truncate">Profile</h2>
              <p className="text-[11px] sm:text-xs font-mono text-neutral-400 truncate">
                Operator Identity · Outfit &amp; Squad Friend List
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUIClick();
              onClose();
            }}
            aria-label="Close Profile"
            className="min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white transition flex items-center justify-center touch-manipulation shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto touch-pan-y p-3.5 sm:p-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            {/* Left Column: Identity, Nickname, Stats, Recovery Key */}
            <div className="md:col-span-6 flex flex-col gap-3.5">
              {/* 15-Digit Anonymous Player Code */}
              <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[11px] font-mono text-neutral-500 uppercase tracking-wider block">
                    Public 15-Digit Player Code
                  </span>
                  <span className="text-sm sm:text-base font-mono font-bold tracking-widest text-amber-400 break-all">
                    {profile.publicCode}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="min-h-[44px] flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-bold transition text-white touch-manipulation whitespace-nowrap shrink-0"
                >
                  {copiedId ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedId ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              {/* Nickname Editor */}
              <form onSubmit={handleSaveNickname} className="flex flex-col gap-2">
                <label className="text-xs font-mono text-neutral-400 uppercase">
                  Callsign / Nickname (4–24 chars)
                </label>
                <div className="flex gap-2.5">
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => {
                      setNickname(e.target.value);
                      if (nicknameError) setNicknameError(null);
                    }}
                    maxLength={24}
                    className="flex-1 min-h-[46px] bg-neutral-950 border border-neutral-700 rounded-xl px-4 py-2 text-sm text-white font-bold focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    className="min-h-[46px] bg-amber-500 hover:bg-amber-400 text-black font-black text-xs px-5 py-2 rounded-xl uppercase tracking-wider transition touch-manipulation whitespace-nowrap shrink-0"
                  >
                    Save
                  </button>
                </div>
                {nicknameError && (
                  <span className="text-xs font-mono text-red-400">{nicknameError}</span>
                )}
              </form>

              {/* Lifetime Stats */}
              <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-4 grid grid-cols-4 gap-2 text-center font-mono">
                <div>
                  <div className="text-[11px] text-neutral-500 uppercase">Kills</div>
                  <div className="text-lg font-black text-emerald-400 tabular-nums">{profile.stats.totalKills}</div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 uppercase">Deaths</div>
                  <div className="text-lg font-black text-red-400 tabular-nums">{profile.stats.totalDeaths}</div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 uppercase">Matches</div>
                  <div className="text-lg font-black text-neutral-200 tabular-nums">{profile.stats.matchesPlayed}</div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 uppercase">Headshots</div>
                  <div className="text-lg font-black text-amber-400 tabular-nums">{profile.stats.headshots}</div>
                </div>
              </div>

              {/* Private Recovery Credential Key + Account Restore */}
              <div className="border border-neutral-800 rounded-2xl p-4 bg-neutral-950/60 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-mono text-neutral-300 flex items-center gap-1.5">
                    <Key className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Private Recovery Key</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (showRecoveryKey) {
                          setShowRecoveryKey(false);
                          setConfirmNotStreaming(false);
                        } else {
                          setShowRecoveryKey(true);
                        }
                      }}
                      className="min-h-[38px] px-3 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-mono text-amber-400 touch-manipulation whitespace-nowrap"
                    >
                      {showRecoveryKey ? 'Hide Key' : 'Reveal Key'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRestoreForm((prev) => !prev)}
                      className="min-h-[38px] px-3 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-mono text-sky-400 flex items-center gap-1.5 touch-manipulation whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{showRestoreForm ? 'Close Restore' : 'Restore'}</span>
                    </button>
                  </div>
                </div>

                {showRecoveryKey && !confirmNotStreaming && (
                  <div className="bg-amber-950/35 border border-amber-500/40 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs font-mono">
                    <span className="text-amber-200">
                      Confirm you are not screen-sharing before revealing your Recovery Key.
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmNotStreaming(true)}
                      className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs uppercase whitespace-nowrap shrink-0"
                    >
                      Reveal Now
                    </button>
                  </div>
                )}

                {showRecoveryKey && confirmNotStreaming && (
                  <div className="bg-black/80 border border-neutral-800 rounded-xl p-3 font-mono text-xs text-amber-300 flex items-center justify-between gap-2">
                    <span className="select-all truncate">
                      {serverRecoveryKey || 'Connect to server once to issue a recovery key'}
                    </span>
                    {serverRecoveryKey && (
                      <button
                        type="button"
                        onClick={handleCopyRecoveryKey}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs text-white whitespace-nowrap shrink-0"
                      >
                        {copiedKey ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>
                )}

                {showRestoreForm && (
                  <form onSubmit={handleRestoreAccount} className="flex flex-col gap-2 pt-2 border-t border-neutral-800">
                    <input
                      type="text"
                      value={restoreCode}
                      onChange={(e) => setRestoreCode(e.target.value)}
                      placeholder="15-digit Operator Code (e.g. 1234-5678-9012-345)"
                      className="min-h-[44px] bg-black/80 border border-neutral-700 rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={restoreKey}
                        onChange={(e) => setRestoreKey(e.target.value)}
                        placeholder="Recovery Key (RCV-...)"
                        className="flex-1 min-h-[44px] bg-black/80 border border-neutral-700 rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
                      />
                      <button
                        type="submit"
                        disabled={isRestoring}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-black font-black text-xs font-mono uppercase whitespace-nowrap shrink-0"
                      >
                        {isRestoring ? '...' : 'Restore'}
                      </button>
                    </div>
                  </form>
                )}

                {restoreStatus && (
                  <span className={`text-xs font-mono ${restoreStatus.ok ? 'text-emerald-400' : 'text-red-400'}`}>
                    {restoreStatus.msg}
                  </span>
                )}
              </div>
            </div>

            {/* Right Column: Outfit for the Battle + Friend List */}
            <div className="md:col-span-6 flex flex-col gap-4">
              <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-amber-400 font-bold uppercase tracking-wider">
                    Battle Outfit &amp; Camouflage
                  </span>
                  <span className="text-xs font-mono text-neutral-400">3D Armory</span>
                </div>

                <div className="flex items-center gap-3.5 py-1">
                  <div
                    className="w-12 h-12 rounded-xl border border-white/25 shadow-inner shrink-0"
                    style={{ backgroundColor: activeOutfit.hex }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-base font-bold text-white truncate">{activeOutfit.name}</div>
                    <div className="text-xs text-neutral-400 truncate">
                      {equippedCosmeticCount} / 8 Modular Slots · {activeOutfit.desc}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onOpenOutfit();
                  }}
                  className="min-h-[52px] w-full py-3 px-4 rounded-2xl bg-amber-500 hover:bg-amber-400 text-black font-black text-sm uppercase tracking-wider transition flex items-center justify-between shadow active:scale-[0.98] touch-manipulation"
                >
                  <span className="flex items-center gap-2.5">
                    <Shirt className="w-5 h-5 shrink-0" />
                    <span>Outfit for the Battle</span>
                  </span>
                  <ChevronRight className="w-5 h-5 shrink-0" />
                </button>
              </div>

              <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-5 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-sky-400 font-bold uppercase tracking-wider">
                    Squad Friend List
                  </span>
                  <span className="text-xs font-mono text-neutral-400">Add &amp; Invite</span>
                </div>

                <p className="text-sm text-neutral-300 leading-relaxed">
                  Add friends by their 15-digit code, check online status, invite them to private lobbies, or manage blocked operators.
                </p>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onOpenFriends();
                  }}
                  className="min-h-[52px] w-full py-3 px-4 rounded-2xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/50 text-sky-200 font-bold text-sm uppercase tracking-wider transition flex items-center justify-between active:scale-[0.98] touch-manipulation"
                >
                  <span className="flex items-center gap-2.5">
                    <Users className="w-5 h-5 text-sky-400 shrink-0" />
                    <span>Open Friend List</span>
                  </span>
                  <ChevronRight className="w-5 h-5 text-sky-400 shrink-0" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
