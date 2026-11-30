import { useEffect, useState } from 'react';
import { Check, MapPin, Navigation, Search, UserMinus, UserPlus, Users, X } from 'lucide-react';
import type { AuthUser, FriendRecord, FriendSearchUser } from '../../shared/types';

interface FriendsModalProps {
  open: boolean;
  onClose: () => void;
  authUser: AuthUser | null;
  authToken: string | null;
  friends: FriendRecord[];
  onRefreshFriends: () => Promise<void>;
  onOpenAuth: () => void;
  onTeleport: (x: number, y: number, z: number, yaw?: number) => void;
  onToast: (text: string, kind?: 'info' | 'success' | 'warn') => void;
}

export function FriendsModal({
  open,
  onClose,
  authUser,
  authToken,
  friends,
  onRefreshFriends,
  onOpenAuth,
  onTeleport,
  onToast,
}: FriendsModalProps) {
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FriendSearchUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runSearch = async (q: string) => {
    if (!authToken) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/friends/search?q=${encodeURIComponent(q)}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { users?: FriendSearchUser[] };
        if (data.users) setSearchResults(data.users);
      }
    } catch {
      // ignore
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (open && authToken) {
      onRefreshFriends();
      runSearch(query);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, authToken]);

  if (!open) return null;

  const handleAddFriend = async (targetUserId: string) => {
    if (!authToken) return;
    setBusyId(targetUserId);
    setError(null);
    try {
      const res = await fetch('/api/friends/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ targetUserId }),
      });
      const data = (await res.json()) as { autoAccepted?: boolean; targetUsername?: string; error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not send request');
      } else {
        onToast(
          data.autoAccepted
            ? `You and ${data.targetUsername} are now friends!`
            : `Friend request sent to ${data.targetUsername}`,
          'success',
        );
        await onRefreshFriends();
        await runSearch(query);
      }
    } catch {
      setError('Network error sending friend request');
    } finally {
      setBusyId(null);
    }
  };

  const handleRespond = async (otherUserId: string, accept: boolean) => {
    if (!authToken) return;
    setBusyId(otherUserId);
    setError(null);
    try {
      const res = await fetch('/api/friends/respond', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ otherUserId, accept }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setError(data.error || 'Failed to respond');
      } else {
        await onRefreshFriends();
        await runSearch(query);
      }
    } catch {
      setError('Network error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (otherUserId: string) => {
    if (!authToken) return;
    setBusyId(otherUserId);
    try {
      await fetch(`/api/friends/${encodeURIComponent(otherUserId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      await onRefreshFriends();
      await runSearch(query);
    } finally {
      setBusyId(null);
    }
  };

  const incoming = friends.filter((f) => f.status === 'pending_incoming');
  const accepted = friends.filter((f) => f.status === 'accepted');
  const outgoing = friends.filter((f) => f.status === 'pending_outgoing');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl max-h-[86vh] rounded-2xl bg-slate-900 border border-white/15 text-white shadow-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">Friends &amp; City Directory</h2>
              <p className="text-xs text-slate-400">
                Add players, accept requests, see who is online, and teleport to friends
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Close friends modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!authUser ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-slate-300">
              Sign in or create an account to add friends and join them anywhere in PulseCity.
            </p>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold"
            >
              Sign In / Create Account
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {error && (
              <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200">
                {error}
              </div>
            )}

            {/* Incoming Friend Requests */}
            {incoming.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                  Incoming Requests ({incoming.length})
                </h3>
                <div className="space-y-2">
                  {incoming.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-xl bg-slate-950 border border-amber-400/30 px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <span className="text-sm font-medium text-white">{req.username}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === req.userId}
                          onClick={() => handleRespond(req.userId, true)}
                          className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.userId}
                          onClick={() => handleRespond(req.userId, false)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Friends List */}
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                My Friends ({accepted.length})
              </h3>
              {accepted.length === 0 ? (
                <div className="rounded-xl bg-slate-950 border border-white/10 p-4 text-xs text-slate-400">
                  No friends yet. Search below or click any player&apos;s 3D avatar in the city!
                </div>
              ) : (
                <div className="space-y-2">
                  {accepted.map((fr) => (
                    <div
                      key={fr.id}
                      className="rounded-xl bg-slate-950 border border-white/10 px-4 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              fr.isOnline ? 'bg-emerald-400' : 'bg-slate-600'
                            }`}
                          />
                          <span className="text-sm font-semibold text-white">{fr.username}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 text-cyan-400" />
                          <span>{fr.isOnline ? fr.zone || 'Central Plaza' : 'Offline'}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {fr.isOnline && typeof fr.x === 'number' && typeof fr.z === 'number' && (
                          <button
                            type="button"
                            onClick={() => {
                              onTeleport(fr.x!, fr.y ?? 0, fr.z! + 2.2, 0);
                              onClose();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold flex items-center gap-1"
                          >
                            <Navigation className="w-3.5 h-3.5" />
                            <span>Join</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === fr.userId}
                          onClick={() => handleRemove(fr.userId)}
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-white/10"
                          title="Remove friend"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {outgoing.length > 0 && (
                <div className="pt-1 flex flex-wrap gap-2">
                  {outgoing.map((o) => (
                    <span
                      key={o.id}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-950 border border-white/10 text-slate-400"
                    >
                      Pending: {o.username}
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Search / Find Citizens */}
            <section className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Find People in PulseCity
              </h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runSearch(query);
                }}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search username..."
                    className="w-full rounded-lg bg-slate-950 border border-white/15 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white"
                >
                  {searching ? '...' : 'Search'}
                </button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {searchResults.map((u) => (
                  <div
                    key={u.id}
                    className="rounded-xl bg-slate-950 border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            u.isOnline ? 'bg-emerald-400' : 'bg-slate-600'
                          }`}
                        />
                        <span className="text-xs font-semibold text-white truncate">
                          {u.username}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {u.isOnline ? u.zone || 'Online' : 'Offline'}
                      </span>
                    </div>

                    {u.friendshipStatus === 'accepted' ? (
                      <span className="text-[11px] text-emerald-400 font-medium">Friends</span>
                    ) : u.friendshipStatus === 'pending_outgoing' ? (
                      <span className="text-[11px] text-slate-400">Requested</span>
                    ) : u.friendshipStatus === 'pending_incoming' ? (
                      <button
                        type="button"
                        disabled={busyId === u.id}
                        onClick={() => handleRespond(u.id, true)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 text-[11px] font-semibold"
                      >
                        Accept
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === u.id}
                        onClick={() => handleAddFriend(u.id)}
                        className="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-[11px] font-semibold flex items-center gap-1"
                      >
                        <UserPlus className="w-3 h-3" />
                        <span>Add</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
