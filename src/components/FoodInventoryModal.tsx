import { useState } from 'react';
import { Coffee, Coins, CupSoda, Shirt, Sparkles, Utensils, X, Zap } from 'lucide-react';
import type { AuthUser, ConsumableItem, InventoryEntry, PlayerBuff } from '../../shared/types';

interface FoodInventoryModalProps {
  open: boolean;
  onClose: () => void;
  authUser: AuthUser | null;
  authToken: string | null;
  consumables: ConsumableItem[];
  inventory: InventoryEntry[];
  energy: number;
  hunger: number;
  activeBuff: PlayerBuff | null;
  onOpenAuth: () => void;
  onOpenWardrobe: () => void;
  onUserUpdated: (user: AuthUser) => void;
  onInventoryUpdated: (inv: InventoryEntry[]) => void;
  onConsumeItem: (itemId: string) => Promise<{ ok: boolean; error?: string }>;
  onToast: (text: string, kind?: 'info' | 'success' | 'warn') => void;
}

export function FoodInventoryModal({
  open,
  onClose,
  authUser,
  authToken,
  consumables,
  inventory,
  energy,
  hunger,
  activeBuff,
  onOpenAuth,
  onOpenWardrobe,
  onUserUpdated,
  onInventoryUpdated,
  onConsumeItem,
  onToast,
}: FoodInventoryModalProps) {
  const [tab, setTab] = useState<'shop' | 'bag'>('shop');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const shopItems = consumables.filter((c) => c.kind !== 'token');

  const handleBuy = async (item: ConsumableItem) => {
    if (!authToken) {
      onOpenAuth();
      return;
    }
    setBusyId(item.id);
    setError(null);
    try {
      const res = await fetch('/api/inventory/buy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ itemId: item.id }),
      });
      const data = (await res.json()) as {
        inventory?: InventoryEntry[];
        user?: AuthUser;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setError(data.error || 'Could not purchase item');
      } else {
        onUserUpdated(data.user);
        if (data.inventory) onInventoryUpdated(data.inventory);
        onToast(`Bought ${item.name}! Check Your Bag to eat or drink it.`, 'success');
      }
    } catch {
      setError('Network error purchasing item');
    } finally {
      setBusyId(null);
    }
  };

  const handleUse = async (entry: InventoryEntry) => {
    if (entry.item.kind === 'token') {
      onClose();
      onOpenWardrobe();
      return;
    }
    setBusyId(entry.itemId);
    setError(null);
    const res = await onConsumeItem(entry.itemId);
    setBusyId(null);
    if (!res.ok) {
      setError(res.error || 'Failed to consume item');
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl max-h-[86vh] rounded-2xl bg-slate-900 border border-white/15 text-white shadow-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center">
              <Utensils className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">Food, Drinks &amp; Bag</h2>
              <p className="text-xs text-slate-400">
                Buy snacks &amp; boosts, replenish Energy/Hunger, or use Item Shop Tokens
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
                className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Close food and inventory"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Energy & Hunger Status Strip */}
        <div className="px-6 py-3 bg-slate-950 border-b border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-cyan-300 font-medium">Energy</span>
              <span className="font-mono-tabular text-slate-300">{Math.round(energy)}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-all"
                style={{ width: `${Math.max(0, Math.min(100, energy))}%` }}
              />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-amber-300 font-medium">Hunger</span>
              <span className="font-mono-tabular text-slate-300">{Math.round(hunger)}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all"
                style={{ width: `${Math.max(0, Math.min(100, hunger))}%` }}
              />
            </div>
          </div>
          {activeBuff && activeBuff.expiresAt > Date.now() && (
            <div className="sm:col-span-2 flex items-center gap-2 text-xs text-emerald-300">
              <Zap className="w-3.5 h-3.5" />
              <span>Active Boost: {activeBuff.label}</span>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 flex items-center gap-2 border-b border-white/10">
          <button
            type="button"
            onClick={() => setTab('shop')}
            className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${
              tab === 'shop'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            City Food &amp; Drink Vendors
          </button>
          <button
            type="button"
            onClick={() => setTab('bag')}
            className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${
              tab === 'bag'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            My Bag ({inventory.reduce((acc, e) => acc + e.quantity, 0)})
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 rounded-lg bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'shop' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {shopItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-slate-950 border border-white/10 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="w-10 h-10 rounded-lg border border-white/15 flex items-center justify-center shrink-0"
                      style={{ backgroundColor: item.color }}
                    >
                      {item.kind === 'drink' ? (
                        <CupSoda className="w-5 h-5 text-white" />
                      ) : (
                        <Coffee className="w-5 h-5 text-slate-950" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-white">{item.name}</h3>
                      <span className="text-[11px] text-cyan-300">{item.vendor}</span>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-white/10">
                    <span className="text-xs font-semibold font-mono-tabular text-amber-300">
                      {item.priceCbucks} CBucks
                    </span>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleBuy(item)}
                      className="px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold"
                    >
                      {busyId === item.id ? 'Buying...' : 'Buy'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : !authUser ? (
            <div className="text-center py-8 space-y-3">
              <p className="text-xs text-slate-400">Sign in to keep food, drinks, and rare tokens in your bag.</p>
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold"
              >
                Sign In
              </button>
            </div>
          ) : inventory.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400">
              Your bag is empty. Buy food/drinks from the shop or open Loot Chests around the city!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {inventory.map((entry) => (
                <div
                  key={entry.itemId}
                  className="rounded-xl bg-slate-950 border border-white/10 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="w-10 h-10 rounded-lg border border-white/15 flex items-center justify-center shrink-0"
                      style={{ backgroundColor: entry.item.color }}
                    >
                      {entry.item.kind === 'token' ? (
                        <Sparkles className="w-5 h-5 text-slate-950" />
                      ) : entry.item.kind === 'drink' ? (
                        <CupSoda className="w-5 h-5 text-white" />
                      ) : (
                        <Utensils className="w-5 h-5 text-slate-950" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-white">{entry.item.name}</h3>
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[11px] font-mono-tabular text-cyan-300">
                          x{entry.quantity}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{entry.item.description}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-end pt-2 border-t border-white/10">
                    <button
                      type="button"
                      disabled={busyId === entry.itemId}
                      onClick={() => handleUse(entry)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                        entry.item.kind === 'token'
                          ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                          : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                      }`}
                    >
                      {entry.item.kind === 'token' ? (
                        <>
                          <Shirt className="w-3.5 h-3.5" />
                          <span>Redeem in Skin Shop</span>
                        </>
                      ) : (
                        <span>
                          {busyId === entry.itemId
                            ? 'Using...'
                            : entry.item.kind === 'drink'
                              ? 'Drink Now'
                              : 'Eat Now'}
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
