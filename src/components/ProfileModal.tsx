import React, { useState } from 'react';
import { X, Copy, Check, Shield, Key, RotateCcw, Shirt, Users, ChevronRight } from 'lucide-react';
import { PlayerProfile, CamoPattern } from '../../shared/types.ts';
import { soundEngine } from '../audio/SoundSystem.ts';
import { getBackendHttpBase } from '../game/backendConfig.ts';
import { LandscapeFitContainer } from './LandscapeFitContainer.tsx';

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
    <LandscapeFitContainer minWidth={1020} minHeight={640} className="z-50 bg-black/80 backdrop-blur-sm">
      <div className="w-full h-full flex items-center justify-center p-5 animate-fade-in">
        <div className="bg-neutral-900 border border-neutral-700 rounded-3xl max-w-4xl w-full p-6 shadow-2xl flex flex-col gap-4 text-white">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-black tracking-wider uppercase">PROFILE</h2>
                <p className="text-[11px] font-mono text-neutral-400">
                  Operator Identity, Outfit for the Battle &amp; Squad Friend List
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUIClick();
                onClose();
              }}
              className="p-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white transition touch-manipulation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-12 gap-5 items-start">
            {/* Left Column: Identity, Nickname, Stats, Recovery Key */}
            <div className="col-span-6 flex flex-col gap-3.5">
              {/* 15-Digit Anonymous Player Code */}
              <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-3.5 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-mono text-neutral-500 uppercase tracking-widest block">
                    PUBLIC 15-DIGIT PLAYER CODE
                  </span>
                  <span className="text-sm font-mono font-bold tracking-widest text-amber-400">
                    {profile.publicCode}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-bold transition text-white touch-manipulation whitespace-nowrap shrink-0"
                >
                  {copiedId ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedId ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              {/* Nickname Editor */}
              <form onSubmit={handleSaveNickname} className="flex flex-col gap-1.5">
                <label className="text-xs font-mono text-neutral-400 uppercase">
                  CALLSIGN / NICKNAME (4-24 CHARS)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => {
                      setNickname(e.target.value);
                      if (nicknameError) setNicknameError(null);
                    }}
                    maxLength={24}
                    className="flex-1 bg-neutral-950 border border-neutral-700 rounded-xl px-4 py-2 text-sm text-white font-bold focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    className="bg-amber-500 hover:bg-amber-400 text-black font-black text-xs px-5 py-2 rounded-xl uppercase tracking-wider transition touch-manipulation whitespace-nowrap shrink-0"
                  >
                    Update
                  </button>
                </div>
                {nicknameError && (
                  <span className="text-[11px] font-mono text-red-400">{nicknameError}</span>
                )}
              </form>

              {/* Lifetime Stats */}
              <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-3.5 grid grid-cols-4 gap-2 text-center font-mono">
                <div>
                  <div className="text-[10px] text-neutral-500 uppercase">KILLS</div>
                  <div className="text-base font-black text-emerald-400 tabular-nums">{profile.stats.totalKills}</div>
                </div>
                <div>
                  <div className="text-[10px] text-neutral-500 uppercase">DEATHS</div>
                  <div className="text-base font-black text-red-400 tabular-nums">{profile.stats.totalDeaths}</div>
                </div>
                <div>
                  <div className="text-[10px] text-neutral-500 uppercase">MATCHES</div>
                  <div className="text-base font-black text-neutral-300 tabular-nums">{profile.stats.matchesPlayed}</div>
                </div>
                <div>
                  <div className="text-[10px] text-neutral-500 uppercase">HEADSHOTS</div>
                  <div className="text-base font-black text-amber-400 tabular-nums">{profile.stats.headshots}</div>
                </div>
              </div>

              {/* Private Recovery Credential Key + Account Restore */}
              <div className="border border-neutral-800 rounded-2xl p-3 bg-neutral-950/60 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-neutral-400 flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>PRIVATE RECOVERY KEY</span>
                  </span>
                  <div className="flex items-center gap-3">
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
                      className="text-[11px] font-mono text-amber-400 hover:underline touch-manipulation whitespace-nowrap"
                    >
                      {showRecoveryKey ? 'Hide Key' : 'Reveal Key'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRestoreForm((prev) => !prev)}
                      className="text-[11px] font-mono text-sky-400 hover:underline flex items-center gap-1 touch-manipulation whitespace-nowrap"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{showRestoreForm ? 'Close Restore' : 'Restore Profile'}</span>
                    </button>
                  </div>
                </div>

                {showRecoveryKey && !confirmNotStreaming && (
                  <div className="bg-amber-950/35 border border-amber-500/40 rounded-xl p-2.5 flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="text-amber-200">
                      Confirm you are not screen-sharing or streaming before revealing your private Recovery Key.
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmNotStreaming(true)}
                      className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-[10px] uppercase whitespace-nowrap shrink-0"
                    >
                      Reveal Now
                    </button>
                  </div>
                )}

                {showRecoveryKey && confirmNotStreaming && (
                  <div className="bg-black/80 border border-neutral-800 rounded-xl p-2 font-mono text-xs text-amber-300 flex items-center justify-between gap-2">
                    <span className="select-all truncate">
                      {serverRecoveryKey || 'Connect to server once to issue a recovery key'}
                    </span>
                    {serverRecoveryKey && (
                      <button
                        type="button"
                        onClick={handleCopyRecoveryKey}
                        className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[10px] text-white whitespace-nowrap shrink-0"
                      >
                        {copiedKey ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>
                )}

                {showRestoreForm && (
                  <form onSubmit={handleRestoreAccount} className="flex flex-col gap-1.5 pt-1 border-t border-neutral-800">
                    <input
                      type="text"
                      value={restoreCode}
                      onChange={(e) => setRestoreCode(e.target.value)}
                      placeholder="15-digit Operator Code (e.g. 1234-5678-9012-345)"
                      className="bg-black/80 border border-neutral-700 rounded-xl px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
                    />
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={restoreKey}
                        onChange={(e) => setRestoreKey(e.target.value)}
                        placeholder="Recovery Key (RCV-...)"
                        className="flex-1 bg-black/80 border border-neutral-700 rounded-xl px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
                      />
                      <button
                        type="submit"
                        disabled={isRestoring}
                        className="px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-black font-black text-[11px] font-mono uppercase whitespace-nowrap shrink-0"
                      >
                        {isRestoring ? '...' : 'Restore'}
                      </button>
                    </div>
                  </form>
                )}

                {restoreStatus && (
                  <span className={`text-[11px] font-mono ${restoreStatus.ok ? 'text-emerald-400' : 'text-red-400'}`}>
                    {restoreStatus.msg}
                  </span>
                )}

                <span className="text-[10px] text-neutral-500">
                  Keep this key secret to restore your operator identity and lifetime stats across devices.
                </span>
              </div>
            </div>

            {/* Right Column: Outfit Customization Page Link + Friend List Manager */}
            <div className="col-span-6 flex flex-col gap-4">
              {/* Customize Outfit -> Outfit for the Battle Page */}
              <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-amber-400 font-bold uppercase tracking-wider">
                    BATTLE OUTFIT &amp; CAMOUFLAGE
                  </span>
                  <span className="text-[10px] font-mono text-neutral-400 uppercase">3D ARMORY</span>
                </div>

                <div className="flex items-center gap-3 p-3 rounded-xl bg-black/60 border border-white/5">
                  <div
                    className="w-11 h-11 rounded-xl border border-white/25 shadow-inner shrink-0"
                    style={{ backgroundColor: activeOutfit.hex }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-white truncate">{activeOutfit.name}</div>
                    <div className="text-[11px] text-neutral-400 truncate">{activeOutfit.desc}</div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onOpenOutfit();
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs font-mono uppercase tracking-wider transition flex items-center justify-between shadow active:scale-[0.98] touch-manipulation"
                >
                  <span className="flex items-center gap-2">
                    <Shirt className="w-4 h-4 shrink-0" />
                    <span>Customize in Outfit for the Battle</span>
                  </span>
                  <ChevronRight className="w-4 h-4 shrink-0" />
                </button>
              </div>

              {/* Squad Friend List Section */}
              <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-sky-400 font-bold uppercase tracking-wider">
                    SQUAD FRIEND LIST
                  </span>
                  <span className="text-[10px] font-mono text-neutral-400 uppercase">ADD &amp; INVITE</span>
                </div>

                <p className="text-xs text-neutral-400 leading-relaxed">
                  Add operators by their 15-digit code, view online status, invite friends directly into private lobbies, or manage blocked players.
                </p>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUIClick();
                    onOpenFriends();
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/50 text-sky-300 font-bold text-xs font-mono uppercase tracking-wider transition flex items-center justify-between active:scale-[0.98] touch-manipulation"
                >
                  <span className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-sky-400 shrink-0" />
                    <span>Open Friend List</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-sky-400 shrink-0" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </LandscapeFitContainer>
  );
};
