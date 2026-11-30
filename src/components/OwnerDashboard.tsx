import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Ban,
  CheckCircle2,
  Coins,
  LogOut,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  Trash2,
  UserX,
  Users,
  X,
} from 'lucide-react';
import type {
  ActivityChannelType,
  ActivityLogEntry,
  AdminUserRecord,
  AuthUser,
  CBucksTransaction,
  SkinItem,
} from '../../shared/types';
import { SkinUploaderPanel } from './SkinUploaderPanel';

interface OwnerDashboardProps {
  open: boolean;
  onClose: () => void;
  authUser: AuthUser | null;
  authToken: string | null;
  skins: SkinItem[];
  liveActivityFeed: ActivityLogEntry[];
  onSetActivityFeed: (entries: ActivityLogEntry[]) => void;
  onUserUpdated?: (user: AuthUser) => void;
}

type OwnerSection = 'accounts' | 'cbucks' | 'skins' | 'monitor';

export function OwnerDashboard({
  open,
  onClose,
  authUser,
  authToken,
  skins,
  liveActivityFeed,
  onSetActivityFeed,
  onUserUpdated,
}: OwnerDashboardProps) {
  const [section, setSection] = useState<OwnerSection>('accounts');
  const [userSearch, setUserSearch] = useState('');
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // CBucks manager state
  const [cbucksTarget, setCbucksTarget] = useState<string>('all_online');
  const [cbucksAmount, setCbucksAmount] = useState<string>('250');
  const [cbucksReason, setCbucksReason] = useState<string>('Owner reward');
  const [transactions, setTransactions] = useState<CBucksTransaction[]>([]);

  // Message Notifier state
  const [channelFilter, setChannelFilter] = useState<'all' | ActivityChannelType>('all');
  const [logSearch, setLogSearch] = useState('');

  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const showNotice = useCallback((kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => setNotice(null), 3500);
  }, []);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken || ''}`,
    }),
    [authToken],
  );

  const fetchUsers = useCallback(
    async (query = userSearch) => {
      if (!authToken) return;
      setLoadingUsers(true);
      try {
        const res = await fetch(`/api/owner/users?q=${encodeURIComponent(query)}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok) {
          const data = (await res.json()) as { users: AdminUserRecord[] };
          setUsers(data.users);
        }
      } finally {
        setLoadingUsers(false);
      }
    },
    [authToken, userSearch],
  );

  const fetchTransactions = useCallback(async () => {
    if (!authToken) return;
    const res = await fetch('/api/owner/cbucks/transactions', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const data = (await res.json()) as { transactions: CBucksTransaction[] };
      setTransactions(data.transactions);
    }
  }, [authToken]);

  const fetchActivityLogs = useCallback(async () => {
    if (!authToken) return;
    const res = await fetch('/api/owner/activity', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const data = (await res.json()) as { logs: ActivityLogEntry[] };
      onSetActivityFeed(data.logs);
    }
  }, [authToken, onSetActivityFeed]);

  useEffect(() => {
    if (!open || !authToken || authUser?.role !== 'owner') return;
    fetchUsers('');
    fetchTransactions();
    fetchActivityLogs();
  }, [open, authToken, authUser?.role, fetchUsers, fetchTransactions, fetchActivityLogs]);

  // Strict RBAC guard on render
  if (!open || !authUser || authUser.role !== 'owner' || !authToken) {
    return null;
  }

  const handleUserAction = async (
    userId: string,
    action: 'ban' | 'unban' | 'kick' | 'reset',
  ) => {
    try {
      const res = await fetch(`/api/owner/users/${encodeURIComponent(userId)}/${action}`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as { error?: string; kicked?: number };
      if (!res.ok) {
        showNotice('err', data.error || `Failed to ${action} user`);
        return;
      }
      showNotice(
        'ok',
        action === 'kick'
          ? `Kicked ${data.kicked ?? 0} active session(s)`
          : `Action "${action}" applied`,
      );
      fetchUsers(userSearch);
    } catch {
      showNotice('err', 'Server request failed');
    }
  };

  const handleCbucksAdjust = async (multiplier: 1 | -1) => {
    const parsed = Math.abs(Math.trunc(Number(cbucksAmount) || 0));
    if (!parsed) {
      showNotice('err', 'Enter a non-zero CBucks amount');
      return;
    }
    try {
      const res = await fetch('/api/owner/cbucks', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          target: cbucksTarget,
          amount: parsed * multiplier,
          reason: cbucksReason || (multiplier > 0 ? 'Owner grant' : 'Owner deduction'),
        }),
      });
      const data = (await res.json()) as { updatedCount?: number; error?: string };
      if (!res.ok) {
        showNotice('err', data.error || 'Failed to update CBucks');
        return;
      }
      showNotice(
        'ok',
        `Updated CBucks for ${data.updatedCount ?? 0} account(s) in real time`,
      );
      fetchUsers(userSearch);
      fetchTransactions();
    } catch {
      showNotice('err', 'Network error updating CBucks');
    }
  };

  const handleDeleteSkin = async (skin: SkinItem) => {
    try {
      const res = await fetch(`/api/skins/${encodeURIComponent(skin.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showNotice('err', data.error || 'Failed to delete skin');
        return;
      }
      if (authUser && authUser.equippedSkinId === skin.id) {
        onUserUpdated?.({ ...authUser, equippedSkinId: null });
      }
      showNotice('ok', `Deleted skin "${skin.name}"`);
    } catch {
      showNotice('err', 'Network error deleting skin');
    }
  };

  const handleEquipSkin = async (skin: SkinItem) => {
    try {
      const res = await fetch(`/api/skins/${encodeURIComponent(skin.id)}/equip`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        showNotice('err', data.error || 'Failed to equip skin');
        return;
      }
      onUserUpdated?.(data.user);
      showNotice('ok', `Equipped "${skin.name}" in City & Battle Royale`);
    } catch {
      showNotice('err', 'Network error equipping skin');
    }
  };

  const filteredLogs = liveActivityFeed.filter((entry) => {
    if (channelFilter !== 'all' && entry.channelType !== channelFilter) return false;
    if (logSearch.trim()) {
      const q = logSearch.trim().toLowerCase();
      return (
        entry.senderName.toLowerCase().includes(q) ||
        entry.content.toLowerCase().includes(q) ||
        entry.contextLabel.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/95 flex items-center justify-center p-2 sm:p-6">
      <div className="w-full max-w-6xl h-[90vh] rounded-2xl bg-slate-900 border border-white/15 text-slate-100 shadow-2xl flex overflow-hidden">
        {/* Sidebar Navigation (240px) */}
        <aside className="w-56 sm:w-64 shrink-0 bg-slate-950 border-r border-white/10 flex flex-col justify-between p-4">
          <div className="space-y-6">
            <div className="flex items-center gap-2.5 px-2">
              <span className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center">
                <Shield className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white truncate">Owner Console</div>
                <div className="text-[11px] text-amber-300 truncate">{authUser.username}</div>
              </div>
            </div>

            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => setSection('accounts')}
                className={`w-full px-3 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors ${
                  section === 'accounts'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                <Users className="w-4 h-4 text-cyan-400" />
                <span>Accounts &amp; Bans</span>
              </button>

              <button
                type="button"
                onClick={() => setSection('cbucks')}
                className={`w-full px-3 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors ${
                  section === 'cbucks'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                <Coins className="w-4 h-4 text-amber-400" />
                <span>CBucks Manager</span>
              </button>

              <button
                type="button"
                onClick={() => setSection('skins')}
                className={`w-full px-3 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors ${
                  section === 'skins'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                <Sparkles className="w-4 h-4 text-pink-400" />
                <span>3D Skin Importer</span>
              </button>

              <button
                type="button"
                onClick={() => setSection('monitor')}
                className={`w-full px-3 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between transition-colors ${
                  section === 'monitor'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  <span>Message Notifier</span>
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {liveActivityFeed.length}
                </span>
              </button>
            </nav>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-xs font-medium text-slate-300 flex items-center justify-center gap-2"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Return to City</span>
          </button>
        </aside>

        {/* Main Content Viewport */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Header */}
          <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
            <div className="text-xs text-slate-400">
              <span>Owner Console</span>
              <span className="mx-2">/</span>
              <span className="text-white font-semibold capitalize">
                {section === 'accounts'
                  ? 'Account & Ban Management'
                  : section === 'cbucks'
                    ? 'CBucks Economy Manager'
                    : section === 'skins'
                      ? '3D Skin Importer & Catalog'
                      : 'Global Message & Activity Monitor'}
              </span>
            </div>

            <div className="flex items-center gap-3">
              {notice && (
                <span
                  className={`text-xs font-medium px-3 py-1 rounded-lg border ${
                    notice.kind === 'ok'
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  }`}
                >
                  {notice.text}
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Close Owner Console"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* SECTION 1: ACCOUNTS & BANS */}
            {section === 'accounts' && (
              <div className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    fetchUsers(userSearch);
                  }}
                  className="flex items-center gap-2"
                >
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search by username or user ID..."
                      className="w-full rounded-lg bg-slate-950 border border-white/10 pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400"
                  >
                    Lookup
                  </button>
                </form>

                <div className="rounded-xl border border-white/10 bg-slate-950 overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-slate-400">
                      <tr>
                        <th className="px-4 py-3 font-medium">User</th>
                        <th className="px-4 py-3 font-medium">Role</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium text-right">CBucks</th>
                        <th className="px-4 py-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {loadingUsers ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                            Loading accounts...
                          </td>
                        </tr>
                      ) : users.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                            No matching accounts found.
                          </td>
                        </tr>
                      ) : (
                        users.map((u) => (
                          <tr key={u.id} className="hover:bg-slate-900/60">
                            <td className="px-4 py-3">
                              <div className="font-medium text-white flex items-center gap-2">
                                <span>{u.username}</span>
                                {u.isOnline && (
                                  <span className="text-[11px] text-emerald-400">Online</span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono-tabular">
                                {u.id}
                              </div>
                            </td>
                            <td className="px-4 py-3 capitalize text-slate-300">{u.role}</td>
                            <td className="px-4 py-3">
                              {u.status === 'banned' ? (
                                <span className="text-rose-400 font-medium">Banned</span>
                              ) : (
                                <span className="text-emerald-400 font-medium">Active</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-mono-tabular text-amber-300">
                              {u.cbucks.toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {u.status === 'banned' ? (
                                  <button
                                    type="button"
                                    onClick={() => handleUserAction(u.id, 'unban')}
                                    className="px-2.5 py-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-medium"
                                  >
                                    Unban
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={u.role === 'owner'}
                                    onClick={() => handleUserAction(u.id, 'ban')}
                                    className="px-2.5 py-1 rounded-md bg-rose-500/20 hover:bg-rose-500/30 disabled:opacity-30 border border-rose-500/40 text-rose-300 font-medium inline-flex items-center gap-1"
                                  >
                                    <Ban className="w-3 h-3" />
                                    <span>Ban</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={u.role === 'owner' || !u.isOnline}
                                  onClick={() => handleUserAction(u.id, 'kick')}
                                  className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-30 border border-white/10 text-slate-200 font-medium inline-flex items-center gap-1"
                                >
                                  <UserX className="w-3 h-3" />
                                  <span>Kick</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUserAction(u.id, 'reset')}
                                  className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 font-medium inline-flex items-center gap-1"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Reset</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SECTION 2: CBUCKS MANAGER */}
            {section === 'cbucks' && (
              <div className="space-y-6">
                <div className="rounded-xl border border-white/10 bg-slate-950 p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-white">
                    Adjust Player CBucks Balance
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] text-slate-400">Target Account</label>
                      <select
                        value={cbucksTarget}
                        onChange={(e) => setCbucksTarget(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                      >
                        <option value="all_online">All Online Players</option>
                        {users.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.username} ({u.cbucks} CBucks) {u.isOnline ? '· Online' : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] text-slate-400">CBucks Amount</label>
                      <input
                        type="number"
                        min={1}
                        max={1000000}
                        value={cbucksAmount}
                        onChange={(e) => setCbucksAmount(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 border border-white/10 px-3 py-2 text-xs text-white font-mono-tabular focus:outline-none focus:border-cyan-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] text-slate-400">Transaction Reason</label>
                      <input
                        type="text"
                        maxLength={100}
                        value={cbucksReason}
                        onChange={(e) => setCbucksReason(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      {[100, 500, 1000].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setCbucksAmount(String(preset))}
                          className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-white/10 text-[11px] font-mono-tabular text-slate-300"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCbucksAdjust(-1)}
                        className="px-4 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-xs font-semibold"
                      >
                        Remove CBucks
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCbucksAdjust(1)}
                        className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-semibold"
                      >
                        Grant CBucks
                      </button>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-slate-950 overflow-hidden">
                  <div className="px-4 py-3 border-b border-white/10 text-xs font-semibold text-white">
                    Recent CBucks Transactions
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Player</th>
                        <th className="px-4 py-2.5 font-medium">Reason</th>
                        <th className="px-4 py-2.5 font-medium text-right">Delta</th>
                        <th className="px-4 py-2.5 font-medium text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {transactions.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                            No CBucks transactions logged yet.
                          </td>
                        </tr>
                      ) : (
                        transactions.map((tx) => (
                          <tr key={tx.id}>
                            <td className="px-4 py-2.5 font-medium text-white">{tx.username}</td>
                            <td className="px-4 py-2.5 text-slate-300">{tx.reason}</td>
                            <td
                              className={`px-4 py-2.5 text-right font-mono-tabular font-semibold ${
                                tx.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono-tabular text-amber-300">
                              {tx.balanceAfter.toLocaleString()}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SECTION 3: 3D SKIN IMPORTER */}
            {section === 'skins' && (
              <div className="space-y-6">
                <div className="rounded-xl border border-white/10 bg-slate-950 p-5">
                  <SkinUploaderPanel
                    mode="owner"
                    authToken={authToken}
                    onSuccess={({ skin, user }) => {
                      if (user) onUserUpdated?.(user);
                      showNotice('ok', `Published "${skin.name}" (${skin.assetType.toUpperCase()}) live to City & BR`);
                    }}
                  />
                </div>

                <div className="rounded-xl border border-white/10 bg-slate-950 overflow-hidden flex flex-col">
                  <div className="px-4 py-3 border-b border-white/10 text-xs font-semibold text-white">
                    Published Skins ({skins.length})
                  </div>
                  <div className="divide-y divide-white/5 overflow-y-auto max-h-[380px]">
                    {skins.map((s) => {
                      const isEquipped = authUser?.equippedSkinId === s.id;
                      return (
                        <div key={s.id} className="px-4 py-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              style={{ backgroundColor: s.previewColor }}
                              className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center text-[10px] font-bold text-slate-950 uppercase"
                            >
                              {s.assetType}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">
                                {s.name}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {s.ownerOnly
                                  ? 'Owner-Exclusive'
                                  : `${s.priceCbucks.toLocaleString()} CBucks`}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {isEquipped ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-[11px] font-semibold text-emerald-300">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Equipped</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleEquipSkin(s)}
                                className="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-[11px] font-semibold"
                              >
                                Wear
                              </button>
                            )}
                            {s.createdBy !== 'system' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteSkin(s)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-900"
                                title="Delete skin"
                                aria-label={`Delete ${s.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 4: GLOBAL MESSAGE NOTIFIER */}
            {section === 'monitor' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950 border border-white/10">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'public_chat', label: 'Public Chat' },
                        { id: 'dm', label: 'Direct Messages' },
                        { id: 'video_comment', label: 'Video Comments' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setChannelFilter(tab.id)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                          channelFilter === tab.id
                            ? 'bg-slate-800 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      placeholder="Filter messages or users..."
                      className="w-full rounded-lg bg-slate-950 border border-white/10 pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-slate-950 divide-y divide-white/5">
                  {filteredLogs.length === 0 ? (
                    <div className="px-4 py-10 text-center text-xs text-slate-400">
                      No messages recorded matching the current filter.
                    </div>
                  ) : (
                    filteredLogs.map((entry) => (
                      <div
                        key={entry.id}
                        className="px-4 py-3 flex items-start justify-between gap-4 hover:bg-slate-900/50"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            <span
                              className={`font-semibold ${
                                entry.channelType === 'dm'
                                  ? 'text-pink-400'
                                  : entry.channelType === 'video_comment'
                                    ? 'text-amber-300'
                                    : 'text-cyan-400'
                              }`}
                            >
                              {entry.channelType === 'dm'
                                ? 'DM'
                                : entry.channelType === 'video_comment'
                                  ? 'Comment'
                                  : 'Public'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-white">{entry.senderName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{entry.contextLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">
                              {new Date(entry.createdAt).toLocaleTimeString()}
                            </span>
                          </div>
                          <p className="text-xs text-slate-200 break-words">{entry.content}</p>
                        </div>

                        {entry.senderId !== authUser.id && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleUserAction(entry.senderId, 'kick')}
                              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] text-slate-200"
                            >
                              Kick
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUserAction(entry.senderId, 'ban')}
                              className="px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-[11px] text-rose-300"
                            >
                              Ban
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
