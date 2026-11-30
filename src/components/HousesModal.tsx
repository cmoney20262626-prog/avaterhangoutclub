import { useState } from 'react';
import { Coins, DoorOpen, Home, Lock, Navigation, Send, Users, X } from 'lucide-react';
import type { AuthUser, HouseAccessMode, HouseListing } from '../../shared/types';

interface HousesModalProps {
  open: boolean;
  onClose: () => void;
  houses: HouseListing[];
  authUser: AuthUser | null;
  authToken: string | null;
  onOpenAuth: () => void;
  onUserUpdated: (user: AuthUser) => void;
  onHousesUpdated: (houses: HouseListing[]) => void;
  onTeleport: (x: number, y: number, z: number, yaw?: number) => void;
  onToast: (text: string, kind?: 'info' | 'success' | 'warn') => void;
}

export function HousesModal({
  open,
  onClose,
  houses,
  authUser,
  authToken,
  onOpenAuth,
  onUserUpdated,
  onHousesUpdated,
  onTeleport,
  onToast,
}: HousesModalProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const refreshAllHouses = async () => {
    const res = await fetch('/api/houses');
    if (res.ok) {
      const data = (await res.json()) as { houses?: HouseListing[] };
      if (data.houses) onHousesUpdated(data.houses);
    }
  };

  const handleBuy = async (house: HouseListing) => {
    if (!authToken) {
      onOpenAuth();
      return;
    }
    setBusyId(house.id);
    setError(null);
    try {
      const res = await fetch(`/api/houses/${encodeURIComponent(house.id)}/buy`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as { house?: HouseListing; user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || 'Could not purchase house');
      } else {
        onUserUpdated(data.user);
        await refreshAllHouses();
        onToast(`Purchased ${house.name}!`, 'success');
      }
    } catch {
      setError('Network error purchasing property');
    } finally {
      setBusyId(null);
    }
  };

  const handleSell = async (house: HouseListing) => {
    if (!authToken) return;
    setBusyId(house.id);
    setError(null);
    try {
      const res = await fetch(`/api/houses/${encodeURIComponent(house.id)}/sell`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as { user?: AuthUser; refund?: number; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || 'Could not sell property');
      } else {
        onUserUpdated(data.user);
        await refreshAllHouses();
        onToast(`Sold ${house.name} (+${data.refund ?? 0} CBucks)`, 'info');
      }
    } catch {
      setError('Network error selling property');
    } finally {
      setBusyId(null);
    }
  };

  const handleAccessChange = async (house: HouseListing, accessMode: HouseAccessMode) => {
    if (!authToken) return;
    setBusyId(house.id);
    setError(null);
    try {
      const res = await fetch(`/api/houses/${encodeURIComponent(house.id)}/access`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ accessMode }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Failed to update door access');
      } else {
        await refreshAllHouses();
        onToast(`${house.name} door set to ${accessMode.toUpperCase()}`, 'info');
      }
    } catch {
      setError('Network error updating door access');
    } finally {
      setBusyId(null);
    }
  };

  const handleInviteFriends = async (house: HouseListing) => {
    if (!authToken) return;
    setBusyId(house.id);
    setError(null);
    try {
      const res = await fetch(`/api/houses/${encodeURIComponent(house.id)}/invite`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as { sent?: number; error?: string };
      if (!res.ok) {
        setError(data.error || 'Failed to invite friends');
      } else {
        onToast(
          data.sent && data.sent > 0
            ? `Sent house invite to ${data.sent} online friend(s)!`
            : 'No online friends to invite right now.',
          data.sent ? 'success' : 'info',
        );
      }
    } catch {
      setError('Network error sending invite');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-3xl max-h-[86vh] rounded-2xl bg-slate-900 border border-white/15 text-white shadow-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center">
              <Home className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">PulseCity Real Estate</h2>
              <p className="text-xs text-slate-400">
                Buy houses, set door access, walk inside, and invite friends over
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {authUser ? (
              <div className="flex items-center gap-1.5 rounded-lg bg-slate-950 border border-amber-400/30 px-3 py-1.5 text-xs font-semibold text-amber-300 font-mono-tabular">
                <Coins className="w-3.5 h-3.5" />
                <span>{authUser.cbucks.toLocaleString()} CB</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400"
              >
                Sign In to Buy
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Close houses modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-4 rounded-lg bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {houses.map((house) => {
            const isMine = Boolean(authUser && house.ownerId === authUser.id);
            const isOwnedByOther = Boolean(house.ownerId && !isMine);
            const canManage = isMine || authUser?.role === 'owner';

            return (
              <div
                key={house.id}
                className="rounded-xl bg-slate-950 border border-white/10 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: house.accentColor }}
                        />
                        <h3 className="text-sm font-semibold text-white">{house.name}</h3>
                      </div>
                      <span className="text-[11px] text-slate-400">{house.district}</span>
                    </div>
                    <span className="text-xs font-semibold font-mono-tabular text-amber-300 whitespace-nowrap">
                      {house.priceCbucks.toLocaleString()} CB
                    </span>
                  </div>

                  <p className="text-xs text-slate-400 leading-relaxed">{house.description}</p>

                  <div className="flex items-center gap-2 text-[11px]">
                    {isMine ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-medium">
                        Your Home
                      </span>
                    ) : house.ownerName ? (
                      <span className="px-2 py-0.5 rounded bg-slate-800 border border-white/10 text-slate-300">
                        Owner: {house.ownerName}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 font-medium">
                        Available
                      </span>
                    )}

                    <span className="px-2 py-0.5 rounded bg-slate-900 border border-white/10 text-slate-300 inline-flex items-center gap-1 capitalize">
                      {house.accessMode === 'locked' ? (
                        <Lock className="w-3 h-3 text-rose-400" />
                      ) : house.accessMode === 'friends' ? (
                        <Users className="w-3 h-3 text-cyan-400" />
                      ) : (
                        <DoorOpen className="w-3 h-3 text-emerald-400" />
                      )}
                      {house.accessMode}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-white/10 space-y-2">
                  {canManage && house.ownerId && (
                    <div className="flex items-center gap-1.5">
                      {(['public', 'friends', 'locked'] as HouseAccessMode[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          disabled={busyId === house.id}
                          onClick={() => handleAccessChange(house, mode)}
                          className={`flex-1 py-1 rounded text-[11px] font-medium capitalize transition-colors ${
                            house.accessMode === mode
                              ? 'bg-cyan-500 text-slate-950 font-semibold'
                              : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-white/10'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onTeleport(house.x, 0, house.z + 1.5, 0);
                        onClose();
                      }}
                      className="flex-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white flex items-center justify-center gap-1.5"
                    >
                      <Navigation className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Go Inside</span>
                    </button>

                    {!house.ownerId && (
                      <button
                        type="button"
                        disabled={busyId === house.id}
                        onClick={() => handleBuy(house)}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-semibold"
                      >
                        {busyId === house.id ? 'Buying...' : 'Buy Home'}
                      </button>
                    )}

                    {isMine && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === house.id}
                          onClick={() => handleInviteFriends(house)}
                          className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold flex items-center gap-1"
                        >
                          <Send className="w-3 h-3" />
                          <span>Invite Friends</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === house.id}
                          onClick={() => handleSell(house)}
                          className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-xs font-medium"
                        >
                          Sell (75%)
                        </button>
                      </>
                    )}

                    {isOwnedByOther && authUser?.role === 'owner' && (
                      <button
                        type="button"
                        disabled={busyId === house.id}
                        onClick={() => handleSell(house)}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-medium"
                      >
                        Evict
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
