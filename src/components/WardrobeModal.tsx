import { useState } from 'react';
import {
  Check,
  Coins,
  Lock,
  Sparkles,
  Ticket,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { AuthUser, InventoryEntry, SkinItem } from '../../shared/types';
import { SkinUploaderPanel } from './SkinUploaderPanel';

interface WardrobeModalProps {
  open: boolean;
  onClose: () => void;
  authUser: AuthUser | null;
  authToken: string | null;
  skins: SkinItem[];
  inventory: InventoryEntry[];
  onOpenAuth: () => void;
  onUserUpdated: (user: AuthUser) => void;
  onInventoryUpdated: (inventory: InventoryEntry[]) => void;
  onSkinsRefresh: () => Promise<void> | void;
}

export function WardrobeModal({
  open,
  onClose,
  authUser,
  authToken,
  skins,
  inventory,
  onOpenAuth,
  onUserUpdated,
  onInventoryUpdated,
  onSkinsRefresh,
}: WardrobeModalProps) {
  const [tab, setTab] = useState<'browse' | 'upload'>('browse');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!open) return null;

  const tokenCount =
    inventory.find((entry) => entry.itemId === 'item-shop-token')?.quantity ?? 0;

  const handleEquip = async (skinId: string) => {
    if (!authToken) {
      onOpenAuth();
      return;
    }
    setBusyId(skinId);
    setError(null);
    try {
      const res = await fetch(`/api/skins/${encodeURIComponent(skinId)}/equip`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || 'Could not equip skin');
      } else {
        onUserUpdated(data.user);
      }
    } catch {
      setError('Network error equipping skin');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnlock = async (skinId: string) => {
    if (!authToken) {
      onOpenAuth();
      return;
    }
    setBusyId(skinId);
    setError(null);
    try {
      const res = await fetch(`/api/skins/${encodeURIComponent(skinId)}/unlock`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || 'Could not unlock skin');
      } else {
        onUserUpdated(data.user);
      }
    } catch {
      setError('Network error unlocking skin');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnlockWithToken = async (skinId: string) => {
    if (!authToken) {
      onOpenAuth();
      return;
    }
    setBusyId(skinId);
    setError(null);
    try {
      const res = await fetch(
        `/api/skins/${encodeURIComponent(skinId)}/unlock-with-token`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        },
      );
      const data = (await res.json()) as {
        user?: AuthUser;
        inventory?: InventoryEntry[];
        error?: string;
      };
      if (!res.ok || !data.user) {
        setError(data.error || 'Could not redeem Item Shop Token');
      } else {
        onUserUpdated(data.user);
        if (data.inventory) onInventoryUpdated(data.inventory);
      }
    } catch {
      setError('Network error redeeming token');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSkin = async (skin: SkinItem) => {
    if (!authToken) return;
    setBusyId(skin.id);
    setError(null);
    try {
      const res = await fetch(`/api/skins/${encodeURIComponent(skin.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not delete skin');
      } else {
        if (authUser && authUser.equippedSkinId === skin.id) {
          onUserUpdated({ ...authUser, equippedSkinId: null });
        }
        await onSkinsRefresh();
        setSuccessMsg(`Deleted "${skin.name}"`);
      }
    } catch {
      setError('Network error deleting skin');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-3xl max-h-[88vh] rounded-2xl bg-slate-900 border border-white/15 text-white shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">3D Skin Shop &amp; Wardrobe</h2>
            <p className="text-xs text-slate-400">
              Wear shop skins or upload any 3D model / Meshy character directly into PulseCity
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            {authUser ? (
              <>
                <div className="flex items-center gap-1.5 rounded-lg bg-slate-950 border border-yellow-400/30 px-2.5 py-1.5 text-xs font-semibold text-yellow-300 font-mono-tabular">
                  <Ticket className="w-3.5 h-3.5" />
                  <span>{tokenCount} Tokens</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-slate-950 border border-amber-400/30 px-3 py-1.5 text-xs font-semibold text-amber-300 font-mono-tabular">
                  <Coins className="w-3.5 h-3.5" />
                  <span>{authUser.cbucks.toLocaleString()} CBucks</span>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400"
              >
                Sign In to Equip
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Close wardrobe"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-nav Tabs */}
        <div className="px-6 py-2.5 border-b border-white/10 bg-slate-950/60 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('browse')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                tab === 'browse'
                  ? 'bg-slate-800 text-white border border-white/15'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Wardrobe &amp; Shop ({skins.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setSuccessMsg(null);
                setTab('upload');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                tab === 'upload'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload 3D / Meshy Skin</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-4 rounded-lg bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="mx-6 mt-4 rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-3 py-2 text-xs text-emerald-200">
            {successMsg}
          </div>
        )}

        {tab === 'upload' ? (
          <div className="flex-1 overflow-y-auto p-6">
            {!authUser ? (
              <div className="rounded-xl bg-slate-950 border border-white/10 p-6 text-center space-y-3">
                <p className="text-sm text-slate-200">
                  Sign in to upload and wear your own 3D model or Meshy character skin!
                </p>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold"
                >
                  Sign In / Create Account
                </button>
              </div>
            ) : (
              <SkinUploaderPanel
                mode="player"
                authToken={authToken}
                onRequireAuth={onOpenAuth}
                onSuccess={async ({ skin, user }) => {
                  if (user) onUserUpdated(user);
                  await onSkinsRefresh();
                  setSuccessMsg(`Uploaded "${skin.name}" (${skin.assetType.toUpperCase()})!`);
                  setTab('browse');
                }}
              />
            )}
          </div>
        ) : (
          /* Skins Grid */
          <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Default Customizable Avatar Card */}
            <div className="rounded-xl bg-slate-950 border border-white/10 p-4 flex flex-col justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-lg bg-slate-800 border border-white/10 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5 text-cyan-400" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-white">Classic Citizen</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Your standard customizable 3D avatar look
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-white/5">
                <span className="text-xs text-slate-400">Default · Unlocked</span>
                <button
                  type="button"
                  disabled={busyId === 'default' || !authUser}
                  onClick={() => handleEquip('default')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    authUser && !authUser.equippedSkinId
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                      : 'bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-40'
                  }`}
                >
                  {authUser && !authUser.equippedSkinId ? 'Equipped' : 'Equip'}
                </button>
              </div>
            </div>

            {skins.map((skin) => {
              const isOwner = authUser?.role === 'owner';
              const isMine = Boolean(authUser && skin.createdBy === authUser.id);
              const isUnlocked = Boolean(
                authUser &&
                  (isOwner ||
                    isMine ||
                    skin.priceCbucks === 0 ||
                    authUser.unlockedSkinIds.includes(skin.id)),
              );
              const isEquipped = authUser?.equippedSkinId === skin.id;
              const lockedForNonOwner = skin.ownerOnly && !isOwner;
              const canDelete =
                Boolean(authUser && skin.createdBy !== 'system' && (isMine || isOwner));

              const badgeText =
                skin.assetType === 'preset'
                  ? 'PRO'
                  : skin.assetType === 'texture'
                    ? 'TEX'
                    : skin.assetType.toUpperCase();

              return (
                <div
                  key={skin.id}
                  className="rounded-xl bg-slate-950 border border-white/10 p-4 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        style={{ backgroundColor: skin.previewColor }}
                        className="w-11 h-11 rounded-lg border border-white/20 shrink-0 flex items-center justify-center text-slate-950 font-bold text-[11px] uppercase"
                      >
                        {badgeText}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="text-sm font-semibold text-white truncate">{skin.name}</h3>
                          {isMine && (
                            <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[10px] font-semibold">
                              {skin.published ? 'Yours' : 'Private'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">
                          {skin.description}
                        </p>
                      </div>
                    </div>

                    {canDelete && (
                      <button
                        type="button"
                        disabled={busyId === skin.id}
                        onClick={() => handleDeleteSkin(skin)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-900 shrink-0"
                        title="Delete custom skin"
                        aria-label={`Delete ${skin.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5">
                    <div className="text-xs font-mono-tabular">
                      {skin.ownerOnly ? (
                        <span className="text-amber-300 font-medium">Owner Exclusive</span>
                      ) : isUnlocked ? (
                        <span className="text-emerald-400">Unlocked</span>
                      ) : (
                        <span className="text-amber-300">
                          {skin.priceCbucks.toLocaleString()} CBucks
                        </span>
                      )}
                    </div>

                    {!authUser ? (
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
                      >
                        Sign In
                      </button>
                    ) : lockedForNonOwner ? (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Restricted</span>
                      </span>
                    ) : isEquipped ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-semibold">
                        <Check className="w-3.5 h-3.5" />
                        <span>Equipped</span>
                      </span>
                    ) : isUnlocked ? (
                      <button
                        type="button"
                        disabled={busyId === skin.id}
                        onClick={() => handleEquip(skin.id)}
                        className="px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold transition-colors"
                      >
                        {busyId === skin.id ? 'Equipping...' : 'Equip'}
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        {tokenCount > 0 && (
                          <button
                            type="button"
                            disabled={busyId === skin.id}
                            onClick={() => handleUnlockWithToken(skin.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-slate-950 text-xs font-semibold transition-colors flex items-center gap-1"
                          >
                            <Ticket className="w-3 h-3" />
                            <span>Use Token</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === skin.id || authUser.cbucks < skin.priceCbucks}
                          onClick={() => handleUnlock(skin.id)}
                          className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 text-xs font-semibold transition-colors"
                        >
                          {busyId === skin.id ? 'Unlocking...' : `Unlock (${skin.priceCbucks})`}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
