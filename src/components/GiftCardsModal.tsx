import { useEffect, useState } from 'react';
import { Check, Copy, Gift, Sparkles, Ticket, X } from 'lucide-react';
import type { AuthUser, GiftCardRecord, GiftCardRewardType, SkinItem } from '../../shared/types';

interface GiftCardsModalProps {
  open: boolean;
  onClose: () => void;
  authUser: AuthUser | null;
  authToken: string | null;
  skins: SkinItem[];
  giftCards: GiftCardRecord[];
  onRefreshGiftCards: () => Promise<void>;
  onRefreshInventory: () => Promise<void>;
  onUserUpdated: (user: AuthUser) => void;
  onOpenAuth: () => void;
  onToast: (text: string, kind?: 'info' | 'success' | 'warn') => void;
}

export function GiftCardsModal({
  open,
  onClose,
  authUser,
  authToken,
  skins,
  giftCards,
  onRefreshGiftCards,
  onRefreshInventory,
  onUserUpdated,
  onOpenAuth,
  onToast,
}: GiftCardsModalProps) {
  const [tab, setTab] = useState<'redeem' | 'create' | 'history'>('redeem');
  const [redeemCode, setRedeemCode] = useState('');
  const [rewardType, setRewardType] = useState<GiftCardRewardType>('cbucks');
  const [cbucksAmount, setCbucksAmount] = useState('100');
  const [skinId, setSkinId] = useState('');
  const [perkLabel, setPerkLabel] = useState('City Explorer Starter Pack');
  const [recipientUsername, setRecipientUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    if (open && authToken) {
      onRefreshGiftCards();
    }
    if (skins.length > 0 && !skinId) {
      const firstPublic = skins.find((s) => !s.ownerOnly) ?? skins[0];
      setSkinId(firstPublic.id);
    }
  }, [open, authToken, skins, skinId, onRefreshGiftCards]);

  if (!open) return null;

  const isOwner = authUser?.role === 'owner';

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      onOpenAuth();
      return;
    }
    setBusy(true);
    setError(null);
    setResultMsg(null);
    try {
      const res = await fetch('/api/giftcards/redeem', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ code: redeemCode.trim() }),
      });
      const data = (await res.json()) as {
        user?: AuthUser;
        summary?: string;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setError(data.error || 'Could not redeem gift card');
      } else {
        onUserUpdated(data.user);
        await onRefreshGiftCards();
        await onRefreshInventory();
        setRedeemCode('');
        setResultMsg(data.summary || 'Gift card redeemed!');
        onToast(data.summary || 'Gift card redeemed!', 'success');
      }
    } catch {
      setError('Network error redeeming code');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      onOpenAuth();
      return;
    }
    setBusy(true);
    setError(null);
    setResultMsg(null);
    try {
      const res = await fetch('/api/giftcards/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          rewardType: isOwner ? rewardType : 'cbucks',
          cbucksAmount: Number(cbucksAmount) || 0,
          skinId: rewardType === 'skin' ? skinId : null,
          perkLabel: rewardType === 'vip_perk' ? perkLabel : null,
          recipientUsername: recipientUsername.trim() || null,
        }),
      });
      const data = (await res.json()) as {
        card?: GiftCardRecord;
        user?: AuthUser;
        error?: string;
      };
      if (!res.ok || !data.card || !data.user) {
        setError(data.error || 'Could not create gift card');
      } else {
        onUserUpdated(data.user);
        await onRefreshGiftCards();
        setResultMsg(`Created Gift Card: ${data.card.code}`);
        onToast(`Gift card created: ${data.card.code}`, 'success');
        setRecipientUsername('');
      }
    } catch {
      setError('Network error creating gift card');
    } finally {
      setBusy(false);
    }
  };

  const copyCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(null), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl max-h-[86vh] rounded-2xl bg-slate-900 border border-white/15 text-white shadow-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-pink-500/20 border border-pink-400/40 text-pink-300 flex items-center justify-center">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">PulseCity Gift Cards</h2>
              <p className="text-xs text-slate-400">
                Redeem codes for CBucks, skins &amp; VIP perks, or send gift cards to friends
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Close gift cards"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-3 flex items-center gap-2 border-b border-white/10">
          {(['redeem', 'create', 'history'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTab(t);
                setError(null);
                setResultMsg(null);
              }}
              className={`px-4 py-2 text-xs font-semibold capitalize border-b-2 transition-colors ${
                tab === t
                  ? 'border-pink-400 text-pink-300'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              {t === 'redeem' ? 'Redeem Code' : t === 'create' ? 'Generate / Send' : `History (${giftCards.length})`}
            </button>
          ))}
        </div>

        {!authUser ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-slate-300">
              Sign in to redeem gift card codes or send CBucks gift cards to friends.
            </p>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold"
            >
              Sign In
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {error && (
              <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200">
                {error}
              </div>
            )}
            {resultMsg && (
              <div className="rounded-lg bg-emerald-500/15 border border-emerald-400/40 px-3 py-2 text-xs text-emerald-200 font-medium">
                {resultMsg}
              </div>
            )}

            {tab === 'redeem' && (
              <form onSubmit={handleRedeem} className="space-y-4">
                <div className="rounded-xl bg-slate-950 border border-white/10 p-5 space-y-3">
                  <label className="block text-xs font-medium text-slate-300">
                    Enter Gift Card Code
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Ticket className="w-4 h-4 text-pink-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={redeemCode}
                        onChange={(e) => setRedeemCode(e.target.value.toUpperCase())}
                        placeholder="PULSE-XXXX-XXXX"
                        className="w-full rounded-lg bg-slate-900 border border-white/15 pl-10 pr-3 py-2.5 text-sm font-mono-tabular text-white tracking-wider focus:outline-none focus:border-pink-400"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy || !redeemCode.trim()}
                      className="px-5 py-2.5 rounded-lg bg-pink-500 hover:bg-pink-400 disabled:opacity-40 text-white text-xs font-semibold"
                    >
                      {busy ? 'Redeeming...' : 'Redeem'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {tab === 'create' && (
              <form onSubmit={handleCreate} className="space-y-4 rounded-xl bg-slate-950 border border-white/10 p-5">
                {isOwner && (
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Reward Type (Owner Minting)
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {([
                        { id: 'cbucks', label: 'CBucks' },
                        { id: 'skin', label: '3D Skin' },
                        { id: 'vip_perk', label: 'VIP Perk Pack' },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setRewardType(opt.id)}
                          className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                            rewardType === opt.id
                              ? 'bg-amber-400 text-slate-950 border-amber-300'
                              : 'bg-slate-900 text-slate-300 border-white/10'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {(rewardType === 'cbucks' || rewardType === 'vip_perk' || !isOwner) && (
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      CBucks Value {!isOwner && `(Your balance: ${authUser.cbucks.toLocaleString()} CB)`}
                    </label>
                    <input
                      type="number"
                      min={25}
                      max={50000}
                      value={cbucksAmount}
                      onChange={(e) => setCbucksAmount(e.target.value)}
                      className="w-full rounded-lg bg-slate-900 border border-white/15 px-3 py-2 text-sm font-mono-tabular text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                )}

                {isOwner && rewardType === 'skin' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Select Skin to Gift
                    </label>
                    <select
                      value={skinId}
                      onChange={(e) => setSkinId(e.target.value)}
                      className="w-full rounded-lg bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                    >
                      {skins.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.priceCbucks} CB)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {isOwner && rewardType === 'vip_perk' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      VIP Perk Pack Label
                    </label>
                    <input
                      type="text"
                      value={perkLabel}
                      onChange={(e) => setPerkLabel(e.target.value)}
                      maxLength={60}
                      className="w-full rounded-lg bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Send to Specific Username (Optional — leave blank for shareable code)
                  </label>
                  <input
                    type="text"
                    value={recipientUsername}
                    onChange={(e) => setRecipientUsername(e.target.value)}
                    placeholder="e.g. MayaLin"
                    className="w-full rounded-lg bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{busy ? 'Generating...' : 'Generate Gift Card'}</span>
                </button>
              </form>
            )}

            {tab === 'history' && (
              <div className="space-y-2.5">
                {giftCards.length === 0 ? (
                  <div className="rounded-xl bg-slate-950 border border-white/10 p-6 text-center text-xs text-slate-400">
                    No gift cards created or redeemed yet.
                  </div>
                ) : (
                  giftCards.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl bg-slate-950 border border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular text-xs font-bold text-pink-300">
                            {c.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyCode(c.code)}
                            className="p-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white"
                            title="Copy code"
                          >
                            {copiedCode === c.code ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                              c.status === 'active'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {c.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {c.rewardType === 'skin'
                            ? `Skin: ${c.skinName}`
                            : c.rewardType === 'vip_perk'
                              ? `Perk: ${c.perkLabel} (+${c.cbucksAmount} CB)`
                              : `${c.cbucksAmount} CBucks`}
                          {c.recipientUsername ? ` · For ${c.recipientUsername}` : ''}
                          {c.redeemedByName ? ` · Redeemed by ${c.redeemedByName}` : ''}
                        </div>
                      </div>
                      {c.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => {
                            setRedeemCode(c.code);
                            setTab('redeem');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-white"
                        >
                          Use Code
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
