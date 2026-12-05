import React, { useState, useEffect } from 'react';
import { X, Users, UserPlus, Share2, Circle, Trash2, Ban, Flag } from 'lucide-react';
import { soundEngine } from '../audio/SoundSystem.ts';
import { getBackendHttpBase } from '../game/backendConfig.ts';

interface Friend {
  code: string;
  name: string;
  status: 'online' | 'in_match' | 'offline';
}

interface FriendsModalProps {
  myPublicCode?: string;
  sessionToken?: string;
  activeRoomCode?: string;
  onClose: () => void;
  onInviteFriend?: (code: string) => void;
}

export const FriendsModal: React.FC<FriendsModalProps> = ({
  myPublicCode,
  sessionToken,
  activeRoomCode,
  onClose,
  onInviteFriend,
}) => {
  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [friends, setFriends] = useState<Friend[]>(() => {
    try {
      const saved = localStorage.getItem('tpm_friends_list');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });
  const [blockedCodes, setBlockedCodes] = useState<string[]>([]);
  const [blockingConfirmCode, setBlockingConfirmCode] = useState<string | null>(null);
  const [reportingCode, setReportingCode] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('Cheating / Exploit');
  const [reportDetails, setReportDetails] = useState('');
  const [addedNotice, setAddedNotice] = useState('');

  const buildAuthHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sessionToken) {
      headers['Authorization'] = `Bearer ${sessionToken}`;
    }
    return headers;
  };

  useEffect(() => {
    if (!myPublicCode) return;
    let cancelled = false;
    const apiBase = getBackendHttpBase();

    const refreshSocial = async () => {
      try {
        const [fRes, bRes] = await Promise.all([
          fetch(`${apiBase}/api/friends/${encodeURIComponent(myPublicCode)}`),
          fetch(`${apiBase}/api/players/blocked/${encodeURIComponent(myPublicCode)}`),
        ]);
        if (!cancelled && fRes.ok) {
          const data = await fRes.json();
          if (Array.isArray(data?.friends)) {
            setFriends(data.friends);
            try {
              localStorage.setItem('tpm_friends_list', JSON.stringify(data.friends));
            } catch {}
          }
        }
        if (!cancelled && bRes.ok) {
          const bData = await bRes.json();
          if (Array.isArray(bData?.blocked)) {
            setBlockedCodes(bData.blocked);
          }
        }
      } catch {
        // Offline / fallback to cached list
      }
    };

    refreshSocial();
    return () => {
      cancelled = true;
    };
  }, [myPublicCode]);

  const showNotice = (msg: string) => {
    setAddedNotice(msg);
    setTimeout(() => setAddedNotice(''), 3000);
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = friendCodeInput.trim();
    if (clean.length < 10) return;
    soundEngine.playUIClick();
    const apiBase = getBackendHttpBase();
    let lookup: { nickname?: string; status?: Friend['status'] } | null = null;

    try {
      const res = await fetch(`${apiBase}/api/players/${encodeURIComponent(clean)}`);
      if (res.ok) {
        const data = await res.json();
        lookup = data?.player || null;
      }
    } catch {}

    const newFriend: Friend = {
      code: clean,
      name: lookup?.nickname || `Operator_${clean.substring(0, 4)}`,
      status: lookup?.status || 'offline',
    };

    const updated = [newFriend, ...friends.filter((f) => f.code !== clean)];
    setFriends(updated);
    try {
      localStorage.setItem('tpm_friends_list', JSON.stringify(updated));
    } catch {}

    if (myPublicCode) {
      fetch(`${apiBase}/api/friends`, {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({ myPublicCode, friendCode: clean }),
      }).catch(() => {});
    }

    setFriendCodeInput('');
    showNotice(`Operator ${newFriend.name} saved to squad roster.`);
  };

  const handleRemoveFriend = async (code: string) => {
    soundEngine.playUIClick();
    const updated = friends.filter((f) => f.code !== code);
    setFriends(updated);
    try {
      localStorage.setItem('tpm_friends_list', JSON.stringify(updated));
    } catch {}
    if (myPublicCode) {
      fetch(`${getBackendHttpBase()}/api/friends`, {
        method: 'DELETE',
        headers: buildAuthHeaders(),
        body: JSON.stringify({ myPublicCode, friendCode: code }),
      }).catch(() => {});
    }
    showNotice('Operator removed from friends list.');
  };

  const handleToggleBlock = async (code: string) => {
    if (!myPublicCode) return;
    soundEngine.playUIClick();
    const isBlocked = blockedCodes.includes(code);
    try {
      const res = await fetch(`${getBackendHttpBase()}/api/players/block`, {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({ myPublicCode, targetCode: code, unblock: isBlocked }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.blocked)) setBlockedCodes(data.blocked);
        if (!isBlocked) {
          setFriends((prev) => prev.filter((f) => f.code !== code));
        }
        showNotice(isBlocked ? 'Operator unblocked.' : 'Operator blocked — invites and radio chat hidden.');
      }
    } catch {}
    setBlockingConfirmCode(null);
  };

  const handleSubmitReport = async (targetCode: string) => {
    if (!myPublicCode) return;
    soundEngine.playUIClick();
    try {
      const details = reportDetails.trim();
      const res = await fetch(`${getBackendHttpBase()}/api/players/report`, {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          reporterCode: myPublicCode,
          targetCode,
          category: reportReason,
          reason: details || reportReason,
        }),
      });
      if (res.status === 429) {
        showNotice('Report already logged recently — 5-minute cooldown active.');
      } else if (res.ok) {
        showNotice('Safety report submitted to moderation log.');
      }
    } catch {}
    setReportDetails('');
    setReportingCode(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-5 animate-fade-in"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0px))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right, 0px))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left, 0px))',
      }}
    >
      <div className="bg-neutral-900 border border-neutral-700 rounded-2xl sm:rounded-3xl max-w-2xl w-full max-h-[96dvh] flex flex-col overflow-hidden shadow-2xl text-white">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-2.5 sm:py-3.5 border-b border-neutral-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black tracking-wider uppercase truncate">Squad Friend List</h2>
              <p className="text-[11px] sm:text-xs font-mono text-neutral-400 truncate">
                15-Digit Network {activeRoomCode ? `· Room ${activeRoomCode}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUIClick();
              onClose();
            }}
            aria-label="Close Friend List"
            className="min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white transition flex items-center justify-center touch-manipulation shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto touch-pan-y p-3.5 sm:p-5 flex flex-col gap-3.5">
          {/* Add Friend Form */}
          <form onSubmit={handleAddFriend} className="flex flex-col gap-2">
            <label className="text-xs font-mono text-neutral-400 uppercase">
              Add Friend via 15-Digit Code
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={friendCodeInput}
                onChange={(e) => setFriendCodeInput(e.target.value)}
                placeholder="e.g. 9482-1049-5832-114"
                className="flex-1 min-h-[46px] bg-neutral-950 border border-neutral-700 rounded-xl px-4 py-2 text-sm text-white font-mono focus:outline-none focus:border-amber-400"
              />
              <button
                type="submit"
                className="min-h-[46px] bg-amber-500 hover:bg-amber-400 text-black font-black text-xs px-5 py-2.5 rounded-xl uppercase tracking-wider transition flex items-center justify-center gap-2 shadow touch-manipulation whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Friend</span>
              </button>
            </div>
            {addedNotice && (
              <span className="text-xs text-emerald-400 font-bold">{addedNotice}</span>
            )}
          </form>

          {/* Friends List */}
          <div className="flex flex-col gap-2">
            <div className="text-xs font-mono text-neutral-400 uppercase flex items-center justify-between">
              <span>SAVED SQUAD OPERATORS ({friends.length})</span>
              <span className="text-[10px] text-neutral-500">BLOCKED: {blockedCodes.length}</span>
            </div>

            <div className="flex flex-col gap-2 max-h-56 overflow-y-auto">
              {friends.length === 0 ? (
                <div className="p-4 rounded-2xl bg-neutral-950/60 border border-neutral-800 text-center text-xs font-mono text-neutral-500">
                  No saved operators yet. Share your 15-digit code or enter a friend's code above.
                </div>
              ) : (
                friends.map((f) => (
                  <div key={f.code} className="flex flex-col gap-2 p-3 rounded-2xl bg-neutral-950/70 border border-neutral-800">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <Circle
                          className={`w-2.5 h-2.5 fill-current shrink-0 ${
                            f.status === 'online'
                              ? 'text-emerald-400'
                              : f.status === 'in_match'
                              ? 'text-amber-400'
                              : 'text-neutral-600'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-white truncate">{f.name}</div>
                          <div className="text-[10px] text-neutral-500 font-mono truncate">{f.code}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-xs font-mono uppercase whitespace-nowrap ${
                            f.status === 'online'
                              ? 'text-emerald-400 font-bold'
                              : f.status === 'in_match'
                              ? 'text-amber-400 font-bold'
                              : 'text-neutral-400'
                          }`}
                        >
                          {f.status.replace('_', ' ')}
                        </span>

                        {onInviteFriend && activeRoomCode && (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playUIClick();
                              onInviteFriend(f.code);
                              showNotice(`Room invite sent to ${f.name}`);
                            }}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-400 transition touch-manipulation"
                            title="Invite to Active Room"
                          >
                            <Share2 className="w-4 h-4" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setReportingCode(reportingCode === f.code ? null : f.code)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-amber-300 transition touch-manipulation"
                          title="Report Player"
                        >
                          <Flag className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setReportingCode(null);
                            setBlockingConfirmCode(blockingConfirmCode === f.code ? null : f.code);
                          }}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-neutral-800 hover:bg-red-950/60 text-neutral-300 hover:text-red-400 transition touch-manipulation"
                          title="Block Operator"
                        >
                          <Ban className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveFriend(f.code)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white transition touch-manipulation"
                          title="Remove Friend"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {blockingConfirmCode === f.code && (
                      <div className="flex flex-col gap-2 pt-2 border-t border-red-900/50 bg-red-950/30 p-3 rounded-xl text-xs font-mono">
                        <div className="text-red-200">
                          Block <span className="font-bold text-white">{f.name}</span>? This hides their Radio Chat messages and blocks room invites in both directions.
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setBlockingConfirmCode(null)}
                            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleBlock(f.code)}
                            className="min-h-[40px] px-4 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold uppercase"
                          >
                            Confirm Block
                          </button>
                        </div>
                      </div>
                    )}

                    {reportingCode === f.code && (
                      <div className="flex flex-col gap-2 pt-2 border-t border-neutral-800">
                        <div className="flex items-center gap-2">
                          <select
                            value={reportReason}
                            onChange={(e) => setReportReason(e.target.value)}
                            className="flex-1 min-h-[40px] bg-black border border-neutral-700 rounded-xl px-3 py-1.5 text-xs font-mono text-white"
                          >
                            <option value="Cheating / Exploit">Cheating / Exploit</option>
                            <option value="Abusive Language">Abusive Language</option>
                            <option value="Griefing / Harassment">Griefing / Harassment</option>
                            <option value="Impersonation / Spam">Impersonation / Spam</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleSubmitReport(f.code)}
                            className="min-h-[40px] px-4 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-mono font-bold uppercase whitespace-nowrap shrink-0"
                          >
                            Submit
                          </button>
                        </div>
                        <input
                          type="text"
                          value={reportDetails}
                          onChange={(e) => setReportDetails(e.target.value)}
                          maxLength={140}
                          placeholder="Optional details (time, behavior)..."
                          className="min-h-[40px] bg-black border border-neutral-700 rounded-xl px-3 py-1.5 text-xs font-mono text-white placeholder:text-neutral-600"
                        />
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {blockedCodes.length > 0 && (
              <div className="pt-2 border-t border-neutral-800 flex flex-wrap gap-2 items-center">
                <span className="text-xs font-mono text-neutral-500 uppercase">Blocked:</span>
                {blockedCodes.map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleToggleBlock(code)}
                    className="min-h-[36px] text-xs font-mono px-3 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300"
                    title="Click to Unblock"
                  >
                    {code} ×
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

