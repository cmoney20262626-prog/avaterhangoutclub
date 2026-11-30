import { useEffect, useState } from 'react';
import { Lock, Shield, UserPlus, X } from 'lucide-react';
import type { AuthUser } from '../../shared/types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (token: string, user: AuthUser) => void;
}

type AuthTab = 'login' | 'register' | 'claim_owner';

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const [tab, setTab] = useState<AuthTab>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [hasOwner, setHasOwner] = useState(true);
  const [requiresPasscode, setRequiresPasscode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    fetch('/api/auth/bootstrap-status')
      .then((r) => r.json())
      .then((data: { hasOwner: boolean; requiresPasscode: boolean }) => {
        const ownerExists = Boolean(data.hasOwner);
        setHasOwner(ownerExists);
        setRequiresPasscode(Boolean(data.requiresPasscode));
        if (!ownerExists) {
          setTab('claim_owner');
        }
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const endpoint =
        tab === 'login'
          ? '/api/auth/login'
          : tab === 'register'
            ? '/api/auth/register'
            : '/api/auth/claim-owner';

      const body =
        tab === 'claim_owner'
          ? { username, password, passcode }
          : { username, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: AuthUser;
        error?: string;
      };

      if (!res.ok || !data.token || !data.user) {
        setError(data.error || 'Authentication failed');
        setSubmitting(false);
        return;
      }

      onAuthenticated(data.token, data.user);
      setUsername('');
      setPassword('');
      setPasscode('');
      onClose();
    } catch {
      setError('Network error while contacting server');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-white/15 p-6 text-white shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">PulseCity Account</h2>
            <p className="text-xs text-slate-400">
              Save your CBucks wallet, unlocked 3D skins, and profile
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Close account modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950 border border-white/10">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError(null);
            }}
            className={`flex-1 py-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
              tab === 'login' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError(null);
            }}
            className={`flex-1 py-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
              tab === 'register' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Create Account</span>
          </button>
          {!hasOwner && (
            <button
              type="button"
              onClick={() => {
                setTab('claim_owner');
                setError(null);
              }}
              className={`flex-1 py-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'claim_owner'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-amber-300 hover:text-amber-200'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Claim Owner</span>
            </button>
          )}
        </div>

        {tab === 'claim_owner' && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 p-3 text-xs text-amber-200 leading-relaxed">
            First-run setup: claim the sole Owner account in the database. Once claimed, this
            bootstrap locks permanently.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Username</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={20}
              pattern="[a-zA-Z0-9_]+"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Letters, numbers, underscores"
              className="w-full rounded-lg bg-slate-950 border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-lg bg-slate-950 border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          {tab === 'claim_owner' && requiresPasscode && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-amber-300">
                Owner Passcode (from server secrets)
              </label>
              <input
                type="password"
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter OWNER_PASSCODE"
                className="w-full rounded-lg bg-slate-950 border border-amber-400/40 px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition-colors"
          >
            {submitting
              ? 'Processing...'
              : tab === 'login'
                ? 'Sign In'
                : tab === 'register'
                  ? 'Create Account (250 CBucks Bonus)'
                  : 'Claim Owner Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
