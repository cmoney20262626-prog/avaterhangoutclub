import { useState } from 'react';
import { Check, X } from 'lucide-react';
import type { AccessoryType, AvatarConfig, HairStyle } from '../../shared/types';

interface AvatarModalProps {
  open: boolean;
  onClose: () => void;
  currentName: string;
  currentAvatar: AvatarConfig;
  onSave: (name: string, avatar: AvatarConfig) => void;
}

const SKIN_TONES = ['#f5d0b5', '#e0ac69', '#c68642', '#8d5524', '#5c3818'];
const HAIR_COLORS = ['#1f2937', '#78350f', '#fbbf24', '#be185d', '#06b6d4', '#e2e8f0'];
const OUTFIT_COLORS = ['#0ea5e9', '#ec4899', '#10b981', '#f97316', '#6366f1', '#334155'];
const ACCENT_COLORS = ['#f59e0b', '#22d3ee', '#f43f5e', '#a3e635', '#f8fafc'];

const HAIR_STYLES: Array<{ id: HairStyle; label: string }> = [
  { id: 'fade', label: 'Fade' },
  { id: 'bob', label: 'Bob' },
  { id: 'spiky', label: 'Spiky' },
  { id: 'bun', label: 'Bun' },
  { id: 'waves', label: 'Waves' },
];

const ACCESSORIES: Array<{ id: AccessoryType; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'shades', label: 'Shades' },
  { id: 'headphones', label: 'Headphones' },
  { id: 'cap', label: 'Cap' },
];

export function AvatarModal({
  open,
  onClose,
  currentName,
  currentAvatar,
  onSave,
}: AvatarModalProps) {
  const [name, setName] = useState(currentName);
  const [avatar, setAvatar] = useState<AvatarConfig>(currentAvatar);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(name.trim() || currentName, avatar);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-slate-900 border border-white/15 p-6 text-white shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Customize 3D Avatar</h2>
            <p className="text-xs text-slate-400">
              Updates immediately for everyone in the city
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Close avatar customizer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-300">Display Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={20}
            className="w-full rounded-lg bg-slate-950 border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
          />
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-slate-300">Skin Tone</span>
          <div className="flex items-center gap-2.5">
            {SKIN_TONES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setAvatar((a) => ({ ...a, skinTone: hex }))}
                style={{ backgroundColor: hex }}
                className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-transform ${
                  avatar.skinTone === hex ? 'border-cyan-400 scale-110' : 'border-transparent'
                }`}
                aria-label={`Skin tone ${hex}`}
              >
                {avatar.skinTone === hex && <Check className="w-4 h-4 text-slate-950" />}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-slate-300">Hair Style</span>
          <div className="grid grid-cols-5 gap-1.5">
            {HAIR_STYLES.map((hs) => (
              <button
                key={hs.id}
                type="button"
                onClick={() => setAvatar((a) => ({ ...a, hairStyle: hs.id }))}
                className={`py-2 rounded-lg text-xs font-medium border transition-colors ${
                  avatar.hairStyle === hs.id
                    ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                    : 'bg-slate-950 text-slate-300 border-white/10 hover:bg-slate-800'
                }`}
              >
                {hs.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-slate-300">Hair Color</span>
          <div className="flex items-center gap-2.5">
            {HAIR_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setAvatar((a) => ({ ...a, hairColor: hex }))}
                style={{ backgroundColor: hex }}
                className={`w-7 h-7 rounded-full border-2 transition-transform ${
                  avatar.hairColor === hex ? 'border-cyan-400 scale-110' : 'border-white/20'
                }`}
                aria-label={`Hair color ${hex}`}
              />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-300">Jacket</span>
            <div className="flex flex-wrap gap-2">
              {OUTFIT_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setAvatar((a) => ({ ...a, outfitColor: hex }))}
                  style={{ backgroundColor: hex }}
                  className={`w-7 h-7 rounded-lg border-2 ${
                    avatar.outfitColor === hex ? 'border-white scale-105' : 'border-transparent'
                  }`}
                  aria-label={`Outfit color ${hex}`}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-300">Accent Trim</span>
            <div className="flex flex-wrap gap-2">
              {ACCENT_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setAvatar((a) => ({ ...a, accentColor: hex }))}
                  style={{ backgroundColor: hex }}
                  className={`w-7 h-7 rounded-lg border-2 ${
                    avatar.accentColor === hex ? 'border-white scale-105' : 'border-transparent'
                  }`}
                  aria-label={`Accent color ${hex}`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-slate-300">Accessory</span>
          <div className="grid grid-cols-4 gap-2">
            {ACCESSORIES.map((acc) => (
              <button
                key={acc.id}
                type="button"
                onClick={() => setAvatar((a) => ({ ...a, accessory: acc.id }))}
                className={`py-2 rounded-lg text-xs font-medium border transition-colors ${
                  avatar.accessory === acc.id
                    ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                    : 'bg-slate-950 text-slate-300 border-white/10 hover:bg-slate-800'
                }`}
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors"
          >
            Save Avatar
          </button>
        </div>
      </form>
    </div>
  );
}
