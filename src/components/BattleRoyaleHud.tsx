import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Coins,
  Crosshair,
  Crown,
  Flame,
  Gamepad2,
  Heart,
  LogOut,
  MessageSquare,
  PackageOpen,
  Play,
  Send,
  Shield,
  Shirt,
  Skull,
  Smartphone,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Wind,
  Zap,
} from 'lucide-react';
import type {
  AuthUser,
  BrLootChest,
  BrLootDrop,
  BrMatchState,
  BrRarity,
  ChatMessage,
  EmoteType,
  PlayerState,
} from '../../shared/types';
import type { TouchInputState } from './CityCanvas';

interface BrRewardSummary {
  cbucks: number;
  xp: number;
  placement: number;
  kills: number;
  isVictory: boolean;
}

interface BattleRoyaleHudProps {
  selfId: string | null;
  selfPlayer: PlayerState | null;
  players: Record<string, PlayerState>;
  authUser: AuthUser | null;
  brState: BrMatchState | null;
  brRewardSummary: BrRewardSummary | null;
  nearBrChest: BrLootChest | null;
  nearBrLoot: BrLootDrop | null;
  chatMessages: ChatMessage[];
  phoneOpen: boolean;
  anyModalOpen: boolean;
  touchInputRef: React.MutableRefObject<TouchInputState>;
  onJoinQueue: () => void;
  onLeaveQueue: () => void;
  onStartNow: () => void;
  onOpenBrChest: (chestId: string) => void;
  onPickupBrLoot: (lootId: string) => void;
  onSelectWeapon: (slotIdx: number) => void;
  onUseMed: (medId: string) => void;
  onTriggerEmote: (emote: EmoteType) => void;
  onSendChat: (text: string) => void;
  onOpenWardrobe: () => void;
  onOpenPhone: () => void;
  onExitToCity: () => void;
  onDismissReward: () => void;
}

const RARITY_STYLES: Record<
  BrRarity,
  { border: string; badge: string; text: string; hex: string }
> = {
  common: {
    border: 'border-slate-400/50',
    badge: 'bg-slate-600 text-slate-100',
    text: 'text-slate-300',
    hex: '#94a3b8',
  },
  rare: {
    border: 'border-sky-400/70',
    badge: 'bg-sky-500 text-slate-950',
    text: 'text-sky-300',
    hex: '#38bdf8',
  },
  epic: {
    border: 'border-violet-400/80',
    badge: 'bg-violet-500 text-white',
    text: 'text-violet-300',
    hex: '#a855f7',
  },
  legendary: {
    border: 'border-amber-400/90',
    badge: 'bg-amber-400 text-slate-950',
    text: 'text-amber-300',
    hex: '#fbbf24',
  },
};

const EMOTES: Array<{ id: EmoteType; label: string }> = [
  { id: 'wave', label: 'Wave' },
  { id: 'dance', label: 'Dance' },
  { id: 'flip', label: 'Flip' },
  { id: 'cheer', label: 'Cheer' },
];

const MAP_SIZE = 168;
const WORLD_EXTENT = 100;

function toRadarCoord(val: number): number {
  return ((val + WORLD_EXTENT) / (WORLD_EXTENT * 2)) * MAP_SIZE;
}

function toRadarRadius(r: number): number {
  return (r / (WORLD_EXTENT * 2)) * MAP_SIZE;
}

export function BattleRoyaleHud({
  selfId,
  selfPlayer,
  players,
  authUser,
  brState,
  brRewardSummary,
  nearBrChest,
  nearBrLoot,
  chatMessages,
  phoneOpen,
  anyModalOpen,
  touchInputRef,
  onJoinQueue,
  onLeaveQueue,
  onStartNow,
  onOpenBrChest,
  onPickupBrLoot,
  onSelectWeapon,
  onUseMed,
  onTriggerEmote,
  onSendChat,
  onOpenWardrobe,
  onOpenPhone,
  onExitToCity,
  onDismissReward,
}: BattleRoyaleHudProps) {
  const [chatOpen, setChatOpen] = useState(false);
  const [chatText, setChatText] = useState('');
  const [showTouchPad, setShowTouchPad] = useState(false);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const isTouchDevice =
      'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 768;
    if (isTouchDevice) setShowTouchPad(true);
  }, []);

  useEffect(() => {
    if (chatScrollRef.current && chatOpen) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, chatOpen]);

  const me = selfId && brState ? brState.combatants[selfId] ?? null : null;
  const isQueued = Boolean(selfId && brState?.queuePlayerIds.includes(selfId));
  const phase = brState?.phase ?? 'lobby';
  const isMatchActive = phase === 'dropping' || phase === 'active';

  const selfPos = useMemo(() => {
    const x = selfPlayer?.x ?? me?.x ?? 0;
    const y = selfPlayer?.y ?? me?.y ?? 0;
    const z = selfPlayer?.z ?? me?.z ?? 0;
    return { x, y, z };
  }, [selfPlayer?.x, selfPlayer?.y, selfPlayer?.z, me?.x, me?.y, me?.z]);

  const outsideStorm = useMemo(() => {
    if (!brState || !isMatchActive || !me?.alive) return false;
    const dist = Math.hypot(selfPos.x - brState.storm.centerX, selfPos.z - brState.storm.centerZ);
    return dist > brState.storm.currentRadius;
  }, [brState, isMatchActive, me?.alive, selfPos.x, selfPos.z]);

  const queuedList = useMemo(() => {
    if (!brState) return [];
    return brState.queuePlayerIds.map((id) => {
      const combatant = brState.combatants[id] ?? null;
      const livePlayer = players[id] ?? (id === selfId ? selfPlayer : null);
      return {
        id,
        name: livePlayer?.name ?? combatant?.name ?? 'Player',
        skinName: livePlayer?.equippedSkin?.name ?? combatant?.equippedSkin?.name ?? null,
      };
    });
  }, [brState, players, selfId, selfPlayer]);

  const updateJoystick = (clientX: number, clientY: number) => {
    const base = stickBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobOffset({ x: dx, y: dy });
    touchInputRef.current.moveX = dx / maxR;
    touchInputRef.current.moveY = dy / maxR;
  };

  const resetJoystick = () => {
    setKnobOffset({ x: 0, y: 0 });
    touchInputRef.current.moveX = 0;
    touchInputRef.current.moveY = 0;
  };

  const triggerFireFromButton = () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG' }));
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText.trim());
    setChatText('');
  };

  const storm = brState?.storm;
  const currentCx = storm ? toRadarCoord(storm.centerX) : MAP_SIZE / 2;
  const currentCz = storm ? toRadarCoord(storm.centerZ) : MAP_SIZE / 2;
  const currentR = storm ? toRadarRadius(storm.currentRadius) : MAP_SIZE / 2;
  const targetCx = storm ? toRadarCoord(storm.targetCenterX) : MAP_SIZE / 2;
  const targetCz = storm ? toRadarCoord(storm.targetCenterZ) : MAP_SIZE / 2;
  const targetR = storm ? toRadarRadius(storm.targetRadius) : MAP_SIZE / 2;

  return (
    <>
      {/* TOP BAR (Mode Header + Mini-Map Radar + Match Stats + Kill Feed) */}
      {isMatchActive && brState && (
        <>
          {/* Top-Left Mini-Map Radar */}
          <div className="pointer-events-none fixed top-3 left-3 z-20 flex flex-col gap-2">
            <div className="pointer-events-auto rounded-2xl bg-slate-950/92 border border-white/15 p-2 shadow-2xl">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-300 px-0.5 pb-1.5">
                <span className="flex items-center gap-1 text-fuchsia-300">
                  <Swords className="w-3 h-3" />
                  Storm Radar
                </span>
                <span className="font-mono-tabular text-slate-400">
                  P{brState.storm.phase}
                </span>
              </div>

              <div className="relative w-[168px] h-[168px] rounded-xl overflow-hidden bg-slate-900 border border-white/10">
                <svg
                  width={MAP_SIZE}
                  height={MAP_SIZE}
                  viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`}
                  className="block"
                >
                  <defs>
                    <mask id="br-storm-mask">
                      <rect x="0" y="0" width={MAP_SIZE} height={MAP_SIZE} fill="white" />
                      <circle cx={currentCx} cy={currentCz} r={Math.max(2, currentR)} fill="black" />
                    </mask>
                  </defs>

                  {/* Map Districts */}
                  <rect
                    x={toRadarCoord(-92)}
                    y={toRadarCoord(-82)}
                    width={44}
                    height={40}
                    rx="4"
                    fill="#14532d"
                    opacity="0.65"
                  />
                  <rect
                    x={toRadarCoord(48)}
                    y={toRadarCoord(-76)}
                    width={32}
                    height={30}
                    rx="4"
                    fill="#7c2d12"
                    opacity="0.65"
                  />
                  <rect
                    x={toRadarCoord(-18)}
                    y={toRadarCoord(-18)}
                    width={30}
                    height={30}
                    rx="4"
                    fill="#164e63"
                    opacity="0.7"
                  />
                  <rect
                    x={toRadarCoord(-42)}
                    y={toRadarCoord(36)}
                    width={70}
                    height={26}
                    rx="4"
                    fill="#3b0764"
                    opacity="0.55"
                  />

                  {/* Streets Grid */}
                  <line
                    x1="0"
                    y1={toRadarCoord(0)}
                    x2={MAP_SIZE}
                    y2={toRadarCoord(0)}
                    stroke="#334155"
                    strokeWidth="2"
                  />
                  <line
                    x1={toRadarCoord(0)}
                    y1="0"
                    x2={toRadarCoord(0)}
                    y2={MAP_SIZE}
                    stroke="#334155"
                    strokeWidth="2"
                  />

                  {/* Unopened BR Chests */}
                  {brState.chests
                    .filter((ch) => !ch.opened)
                    .map((ch) => (
                      <circle
                        key={ch.id}
                        cx={toRadarCoord(ch.x)}
                        cy={toRadarCoord(ch.z)}
                        r="2.1"
                        fill={RARITY_STYLES[ch.rarity].hex}
                      />
                    ))}

                  {/* Purple Storm Overlay Outside Current Safe Zone */}
                  <rect
                    x="0"
                    y="0"
                    width={MAP_SIZE}
                    height={MAP_SIZE}
                    fill="#9333ea"
                    opacity="0.34"
                    mask="url(#br-storm-mask)"
                  />

                  {/* Current Safe Zone Circle */}
                  <circle
                    cx={currentCx}
                    cy={currentCz}
                    r={Math.max(2, currentR)}
                    fill="none"
                    stroke="#c084fc"
                    strokeWidth="1.8"
                  />

                  {/* Next Target Safe Zone Circle */}
                  {brState.storm.status !== 'final' && (
                    <circle
                      cx={targetCx}
                      cy={targetCz}
                      r={Math.max(2, targetR)}
                      fill="none"
                      stroke="#f8fafc"
                      strokeWidth="1.2"
                      strokeDasharray="3 3"
                      opacity="0.85"
                    />
                  )}

                  {/* Self Marker */}
                  <circle
                    cx={toRadarCoord(selfPos.x)}
                    cy={toRadarCoord(selfPos.z)}
                    r="4"
                    fill="#22d3ee"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                </svg>

                {/* Landmark Mini Labels */}
                <span className="pointer-events-none absolute top-2 left-2 text-[8px] font-semibold text-emerald-300/90">
                  Park
                </span>
                <span className="pointer-events-none absolute top-2 right-2 text-[8px] font-semibold text-orange-300/90">
                  Gas
                </span>
                <span className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[8px] font-semibold text-cyan-200/80">
                  Plaza
                </span>
                <span className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[8px] font-semibold text-violet-300/90">
                  Homes
                </span>
              </div>
            </div>

            {outsideStorm && (
              <div className="pointer-events-auto w-[186px] rounded-xl bg-fuchsia-950/95 border border-fuchsia-400 px-3 py-2 text-xs font-semibold text-fuchsia-100 shadow-xl flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-fuchsia-300 shrink-0" />
                <span className="leading-tight">
                  In Storm! -{brState.storm.damagePerSec} HP/s
                </span>
              </div>
            )}
          </div>

          {/* Top-Right Match Telemetry, Profile & Kill Feed */}
          <div className="pointer-events-none fixed top-3 right-3 z-20 flex flex-col items-end gap-2 max-w-[360px]">
            <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 rounded-2xl bg-slate-950/92 border border-white/15 px-3 py-2 shadow-2xl">
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-900 border border-white/10 text-xs">
                <Users className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-slate-400">Alive</span>
                <span className="font-mono-tabular font-bold text-white">
                  {brState.aliveCount}/{brState.totalCount}
                </span>
              </div>

              <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-900 border border-white/10 text-xs">
                <Skull className="w-3.5 h-3.5 text-rose-400" />
                <span className="text-slate-400">Elims</span>
                <span className="font-mono-tabular font-bold text-white">{me?.kills ?? 0}</span>
              </div>

              <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-fuchsia-950/80 border border-fuchsia-400/40 text-xs">
                <Zap className="w-3.5 h-3.5 text-fuchsia-300" />
                <span className="text-fuchsia-200">
                  {brState.storm.status === 'shrinking'
                    ? 'Closing'
                    : brState.storm.status === 'final'
                      ? 'Final Zone'
                      : 'Storm in'}
                </span>
                {brState.storm.status !== 'final' && (
                  <span className="font-mono-tabular font-bold text-white">
                    {Math.max(0, Math.ceil(brState.storm.secondsRemaining))}s
                  </span>
                )}
              </div>

              {authUser && (
                <div className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-900 border border-amber-400/30 text-xs font-mono-tabular text-amber-300">
                  <Coins className="w-3.5 h-3.5" />
                  <span>{authUser.cbucks.toLocaleString()}</span>
                  <span className="text-slate-400">Lv.{authUser.level}</span>
                </div>
              )}

              <button
                type="button"
                onClick={onOpenWardrobe}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-pink-400/30 text-xs font-medium text-white flex items-center gap-1"
                title="Equip Skins"
              >
                <Shirt className="w-3.5 h-3.5 text-pink-400" />
                <span className="hidden sm:inline">Skins</span>
              </button>

              <button
                type="button"
                onClick={() => setShowTouchPad((s) => !s)}
                className={`p-1.5 rounded-lg border text-xs ${
                  showTouchPad
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                    : 'bg-slate-900 hover:bg-slate-800 border-white/10 text-slate-300'
                }`}
                title="Toggle on-screen touch controls"
                aria-label="Toggle on-screen touch controls"
              >
                <Gamepad2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={onExitToCity}
                className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-xs font-semibold text-rose-200 flex items-center gap-1"
                title="Return to Social City"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>City</span>
              </button>
            </div>

            {/* Live Elimination Feed */}
            {brState.killFeed.length > 0 && (
              <div className="pointer-events-none flex flex-col items-end gap-1 w-full">
                {brState.killFeed.slice(-4).map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg bg-slate-950/90 border border-white/10 px-2.5 py-1 text-[11px] text-slate-200 shadow-md flex items-center gap-1.5"
                  >
                    {entry.isStorm ? (
                      <>
                        <Zap className="w-3 h-3 text-fuchsia-400 shrink-0" />
                        <span className="font-semibold text-white">{entry.victimName}</span>
                        <span className="text-fuchsia-300">lost to the Storm</span>
                      </>
                    ) : (
                      <>
                        <span className="font-semibold text-cyan-300">{entry.killerName}</span>
                        <span className="text-slate-400">[{entry.weaponName}]</span>
                        <span className="font-semibold text-rose-300">{entry.victimName}</span>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* CENTER RETICLE (Active Combat Only) */}
      {isMatchActive && me?.alive && !me.gliding && !phoneOpen && !anyModalOpen && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div className="relative w-6 h-6 flex items-center justify-center">
            <span className="absolute w-1.5 h-1.5 rounded-full bg-cyan-300 shadow" />
            <span className="absolute top-0 w-0.5 h-1.5 bg-white/90" />
            <span className="absolute bottom-0 w-0.5 h-1.5 bg-white/90" />
            <span className="absolute left-0 h-0.5 w-1.5 bg-white/90" />
            <span className="absolute right-0 h-0.5 w-1.5 bg-white/90" />
          </div>
        </div>
      )}

      {/* SKY DROP BANNER + PROXIMITY LOOT PROMPTS */}
      {isMatchActive && (
        <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2">
          {phase === 'dropping' && me?.gliding && (
            <div className="rounded-xl bg-slate-950/92 border border-cyan-400/50 px-4 py-2 text-xs text-cyan-100 shadow-2xl flex items-center gap-2 whitespace-nowrap">
              <Wind className="w-4 h-4 text-cyan-300" />
              <span>
                Sky Drop — <strong className="text-white">WASD</strong> Steer · Hold{' '}
                <strong className="text-white">Space</strong> Dive · Alt{' '}
                <span className="font-mono-tabular text-cyan-300">{Math.round(selfPos.y)}m</span>
              </span>
            </div>
          )}

          {nearBrChest && !nearBrChest.opened && (
            <button
              type="button"
              onClick={() => onOpenBrChest(nearBrChest.id)}
              className={`pointer-events-auto px-4 py-2 rounded-xl bg-slate-950/95 hover:bg-slate-900 border-2 ${
                RARITY_STYLES[nearBrChest.rarity].border
              } text-xs font-bold text-white shadow-2xl flex items-center gap-2 whitespace-nowrap`}
            >
              <PackageOpen className="w-4 h-4 text-amber-300" />
              <span>
                Open {nearBrChest.rarity.toUpperCase()} Supply Chest (E)
              </span>
            </button>
          )}

          {nearBrLoot && (
            <button
              type="button"
              onClick={() => onPickupBrLoot(nearBrLoot.id)}
              className={`pointer-events-auto px-4 py-2 rounded-xl bg-slate-950/95 hover:bg-slate-900 border-2 ${
                RARITY_STYLES[nearBrLoot.rarity].border
              } text-xs font-bold text-white shadow-2xl flex items-center gap-2 whitespace-nowrap`}
            >
              <Sparkles className="w-4 h-4 text-cyan-300" />
              <span>Pick Up {nearBrLoot.label} (E)</span>
            </button>
          )}
        </div>
      )}

      {/* ELIMINATED / SPECTATING BANNER */}
      {isMatchActive && me && !me.alive && (
        <div className="pointer-events-none fixed top-1/3 left-1/2 -translate-x-1/2 z-30 w-[min(420px,92vw)]">
          <div className="pointer-events-auto rounded-2xl bg-slate-950/95 border border-rose-500/50 p-5 text-center text-white shadow-2xl space-y-3">
            <div className="w-11 h-11 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-300 flex items-center justify-center mx-auto">
              <Skull className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Eliminated · #{me.placement ?? '?'}</h2>
              <p className="text-xs text-slate-300 mt-1">
                Eliminations:{' '}
                <span className="font-mono-tabular font-bold text-amber-300">{me.kills}</span> ·
                Damage:{' '}
                <span className="font-mono-tabular font-bold text-cyan-300">
                  {Math.round(me.damageDealt)}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onJoinQueue}
                className="flex-1 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold"
              >
                Re-Queue Next Match
              </button>
              <button
                type="button"
                onClick={onExitToCity}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
              >
                Back to City
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRE-GAME MATCH LOBBY OVERLAY */}
      {phase === 'lobby' && !brRewardSummary && brState && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center p-4">
          <div className="pointer-events-auto w-full max-w-xl rounded-2xl bg-slate-950/95 border border-cyan-400/35 p-6 text-white shadow-2xl space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
                  <Swords className="w-4 h-4" />
                  <span>PulseCity Battle Royale</span>
                </div>
                <h1 className="font-display text-2xl font-bold text-white mt-1">
                  Drop-In Match Lobby
                </h1>
                <p className="text-xs text-slate-300 mt-1">
                  Drop into the Battle Royale city, loot weapons &amp; shields, outrun the storm,
                  and earn CBucks + XP.
                </p>
              </div>
              <div className="rounded-xl bg-slate-900 border border-white/10 px-3 py-2 text-right">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Launch In</div>
                <div className="font-mono-tabular text-lg font-bold text-cyan-300">
                  {brState.queuePlayerIds.length > 0
                    ? `${Math.max(1, Math.ceil(brState.phaseSecondsRemaining))}s`
                    : 'Ready'}
                </div>
              </div>
            </div>

            {/* Player Profile Snapshot */}
            {authUser && (
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-slate-900 border border-white/10 px-3 py-2">
                  <div className="text-[10px] text-slate-400">CBucks</div>
                  <div className="font-mono-tabular text-sm font-bold text-amber-300">
                    {authUser.cbucks.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900 border border-white/10 px-3 py-2">
                  <div className="text-[10px] text-slate-400">Level &amp; XP</div>
                  <div className="font-mono-tabular text-sm font-bold text-cyan-300">
                    Lv.{authUser.level} · {authUser.xp} XP
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900 border border-white/10 px-3 py-2">
                  <div className="text-[10px] text-slate-400">BR Record</div>
                  <div className="font-mono-tabular text-sm font-bold text-emerald-300">
                    {authUser.brWins}W / {authUser.brKills}K
                  </div>
                </div>
              </div>
            )}

            {/* Queued Players List */}
            <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">
                  Squad / Solo Queue ({queuedList.length} players · bots fill to 6)
                </span>
                <span className="text-[11px] text-amber-300">
                  {selfPlayer?.equippedSkin ? `Skin: ${selfPlayer.equippedSkin.name}` : 'All 3D Skins Active'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
                {queuedList.length === 0 ? (
                  <span className="text-xs text-slate-400">
                    No players queued yet — click Join Queue or Launch Now.
                  </span>
                ) : (
                  queuedList.map((entry) => (
                    <div
                      key={entry.id}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs flex items-center gap-1.5 ${
                        entry.id === selfId
                          ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-100 font-semibold'
                          : 'bg-slate-950 border-white/10 text-slate-200'
                      }`}
                    >
                      <span>{entry.name}</span>
                      {entry.skinName && (
                        <span className="text-[10px] text-amber-300">
                          · {entry.skinName}
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5">
              {isQueued ? (
                <button
                  type="button"
                  onClick={onStartNow}
                  className="flex-1 min-w-[160px] py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <Play className="w-4 h-4" />
                  <span>Launch Match Now</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onJoinQueue}
                  className="flex-1 min-w-[160px] py-2.5 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <Swords className="w-4 h-4" />
                  <span>Join Match Queue</span>
                </button>
              )}

              {isQueued && (
                <button
                  type="button"
                  onClick={onLeaveQueue}
                  className="py-2.5 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
                >
                  Leave Queue
                </button>
              )}

              <button
                type="button"
                onClick={onOpenWardrobe}
                className="py-2.5 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-pink-400/40 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Shirt className="w-4 h-4 text-pink-400" />
                <span>Skins</span>
              </button>

              <button
                type="button"
                onClick={onExitToCity}
                className="py-2.5 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-semibold text-slate-200 flex items-center gap-1.5"
              >
                <LogOut className="w-4 h-4" />
                <span>Back to City</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY ROYALE / REWARDS SUMMARY SCREEN */}
      {(phase === 'victory' || brRewardSummary !== null) && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center p-4">
          <div className="pointer-events-auto w-full max-w-xl rounded-2xl bg-slate-950/96 border-2 border-amber-400/70 p-6 text-white shadow-2xl space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                  {brRewardSummary?.isVictory ||
                  (brState?.victory && brState.victory.winnerId === selfId) ? (
                    <Crown className="w-7 h-7" />
                  ) : (
                    <Trophy className="w-7 h-7" />
                  )}
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    {brRewardSummary?.isVictory ||
                    (brState?.victory && brState.victory.winnerId === selfId)
                      ? '#1 Victory Royale!'
                      : `Match Complete · #${brRewardSummary?.placement ?? me?.placement ?? '-'}`}
                  </div>
                  <h2 className="font-display text-2xl font-bold text-white">
                    {brState?.victory?.winnerName
                      ? `Champion: ${brState.victory.winnerName}`
                      : 'Battle Royale Results'}
                  </h2>
                </div>
              </div>
            </div>

            {brRewardSummary && (
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-amber-400/15 border border-amber-400/40 px-3 py-2.5">
                  <div className="text-[10px] uppercase text-amber-200">CBucks Earned</div>
                  <div className="font-mono-tabular text-lg font-bold text-amber-300">
                    +{brRewardSummary.cbucks} CB
                  </div>
                </div>
                <div className="rounded-xl bg-cyan-400/15 border border-cyan-400/40 px-3 py-2.5">
                  <div className="text-[10px] uppercase text-cyan-200">XP Earned</div>
                  <div className="font-mono-tabular text-lg font-bold text-cyan-300">
                    +{brRewardSummary.xp} XP
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-400/15 border border-emerald-400/40 px-3 py-2.5">
                  <div className="text-[10px] uppercase text-emerald-200">Eliminations</div>
                  <div className="font-mono-tabular text-lg font-bold text-emerald-300">
                    {brRewardSummary.kills}
                  </div>
                </div>
              </div>
            )}

            {brState?.victory && brState.victory.standings.length > 0 && (
              <div className="rounded-xl bg-slate-900 border border-white/10 overflow-hidden">
                <div className="px-3 py-2 border-b border-white/10 text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-amber-300" />
                  <span>Final Standings</span>
                </div>
                <div className="max-h-44 overflow-y-auto divide-y divide-white/5">
                  {brState.victory.standings.map((row) => (
                    <div
                      key={row.id}
                      className={`px-3 py-2 text-xs flex items-center justify-between gap-2 ${
                        row.id === selfId ? 'bg-cyan-500/15 text-cyan-100 font-semibold' : 'text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono-tabular text-amber-300 w-6">
                          #{row.placement}
                        </span>
                        <span className="truncate">{row.name}</span>
                      </div>
                      <div className="flex items-center gap-3 font-mono-tabular text-[11px] shrink-0">
                        <span className="text-rose-300">{row.kills}K</span>
                        {!row.isBot && (
                          <>
                            <span className="text-amber-300">+{row.cbucksEarned} CB</span>
                            <span className="text-cyan-300">+{row.xpEarned} XP</span>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onDismissReward();
                  onJoinQueue();
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center justify-center gap-2"
              >
                <Swords className="w-4 h-4" />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onDismissReward();
                  onExitToCity();
                }}
                className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <LogOut className="w-4 h-4" />
                <span>Return to Social City</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM-CENTER COMBAT HUD (Health, Shield, 5-Slot Weapon/Med Hotbar, Emotes, Chat) */}
      {isMatchActive && me && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 w-[min(760px,94vw)]">
          {chatOpen && (
            <div className="pointer-events-auto w-full rounded-2xl bg-slate-950/95 border border-white/15 p-3 shadow-2xl space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-200 border-b border-white/10 pb-1.5">
                <span>Match Chat</span>
                <button
                  type="button"
                  onClick={() => setChatOpen(false)}
                  className="text-[11px] text-slate-400 hover:text-white"
                >
                  Close
                </button>
              </div>
              <div ref={chatScrollRef} className="max-h-32 overflow-y-auto space-y-1 pr-1">
                {chatMessages.slice(-20).map((m) => (
                  <div key={m.id} className="text-xs">
                    <span className="font-semibold text-cyan-300 mr-1.5">{m.playerName}:</span>
                    <span className="text-slate-200">{m.text}</span>
                  </div>
                ))}
              </div>
              <form onSubmit={handleChatSubmit} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  maxLength={140}
                  placeholder="Message squad or arena..."
                  className="flex-1 rounded-lg bg-slate-900 border border-white/10 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold"
                  aria-label="Send chat"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}

          <div className="pointer-events-auto w-full rounded-2xl bg-slate-950/92 border border-white/15 p-3 shadow-2xl space-y-2.5">
            {/* Shield & Health Bars + Quick Emotes / Fire */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[220px] grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1 text-sky-300 font-medium">
                      <Shield className="w-3.5 h-3.5" />
                      Shield
                    </span>
                    <span className="font-mono-tabular font-bold text-white">
                      {Math.ceil(me.shield)} / {me.maxShield}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-sky-400 transition-all"
                      style={{ width: `${Math.max(0, Math.min(100, (me.shield / me.maxShield) * 100))}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1 text-emerald-300 font-medium">
                      <Heart className="w-3.5 h-3.5" />
                      Health
                    </span>
                    <span className="font-mono-tabular font-bold text-white">
                      {Math.ceil(me.health)} / {me.maxHealth}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all"
                      style={{ width: `${Math.max(0, Math.min(100, (me.health / me.maxHealth) * 100))}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Emotes + Chat + Fire Button */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {EMOTES.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    onClick={() => onTriggerEmote(em.id)}
                    className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-[11px] font-medium text-slate-200"
                  >
                    {em.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setChatOpen((o) => !o)}
                  className={`p-1.5 rounded-lg border ${
                    chatOpen
                      ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                      : 'bg-slate-900 text-slate-300 border-white/10 hover:bg-slate-800'
                  }`}
                  title="Toggle Match Chat"
                  aria-label="Toggle Match Chat"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={triggerFireFromButton}
                  disabled={!me.alive || me.gliding}
                  className="px-3 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1"
                  title="Fire Weapon (Left Click or G)"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>Fire</span>
                </button>
              </div>
            </div>

            {/* 5-Slot Weapon (1-3) & Meds (4-5) Hotbar */}
            <div className="grid grid-cols-5 gap-2">
              {[0, 1, 2].map((slotIdx) => {
                const wpn = me.weapons[slotIdx];
                const active = me.activeWeaponIdx === slotIdx && Boolean(wpn);
                const rStyle = wpn ? RARITY_STYLES[wpn.rarity] : null;
                return (
                  <button
                    key={`wpn-${slotIdx}`}
                    type="button"
                    disabled={!wpn}
                    onClick={() => onSelectWeapon(slotIdx)}
                    className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                      wpn
                        ? active
                          ? `bg-slate-800 ${rStyle!.border} ring-2 ring-cyan-400/70`
                          : `bg-slate-900/90 hover:bg-slate-800 ${rStyle!.border}`
                        : 'bg-slate-900/50 border-white/5 opacity-55'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-mono-tabular font-bold text-slate-400">
                        [{slotIdx + 1}]
                      </span>
                      {wpn && (
                        <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${rStyle!.badge}`}>
                          {wpn.rarity}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-white truncate mt-0.5">
                      {wpn ? wpn.name : 'Empty Slot'}
                    </div>
                    {wpn && (
                      <div className="text-[10px] font-mono-tabular text-slate-400">
                        {wpn.damage * wpn.pellets} DMG · {wpn.range}m
                      </div>
                    )}
                  </button>
                );
              })}

              {[0, 1].map((medIdx) => {
                const med = me.meds[medIdx];
                const rStyle = med ? RARITY_STYLES[med.spec.rarity] : null;
                return (
                  <button
                    key={`med-${medIdx}`}
                    type="button"
                    disabled={!med || med.count <= 0}
                    onClick={() => med && onUseMed(med.spec.id)}
                    className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                      med
                        ? `bg-slate-900/90 hover:bg-slate-800 ${rStyle!.border}`
                        : 'bg-slate-900/50 border-white/5 opacity-55'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-mono-tabular font-bold text-slate-400">
                        [{medIdx + 4}]
                      </span>
                      {med && (
                        <span className="font-mono-tabular font-bold text-cyan-300">
                          x{med.count}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-white truncate mt-0.5 flex items-center gap-1">
                      {med ? (
                        <>
                          <Flame className="w-3 h-3 text-emerald-300 shrink-0" />
                          <span className="truncate">{med.spec.name}</span>
                        </>
                      ) : (
                        'Med / Shield'
                      )}
                    </div>
                    {med && (
                      <div className="text-[10px] font-mono-tabular text-slate-400">
                        +{med.spec.healthRestore} HP / +{med.spec.shieldRestore} SH
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="hidden sm:flex items-center justify-between text-[11px] text-slate-400 px-0.5">
              <span>Left Click or G Shoot · Right Click Aim Zoom · 1-3 Weapons · 4-5 Heal/Shield</span>
              <span>E Open Chest / Loot · WASD Move · Shift Sprint · Space Jump/Dive</span>
            </div>
          </div>
        </div>
      )}

      {/* TOUCH CONTROLS FOR BATTLE ROYALE */}
      {isMatchActive && showTouchPad && (
        <div className="fixed bottom-32 left-4 z-20 flex items-end gap-3 select-none">
          <div
            ref={stickBaseRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              updateJoystick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (e.buttons > 0 || e.pointerType === 'touch') {
                updateJoystick(e.clientX, e.clientY);
              }
            }}
            onPointerUp={resetJoystick}
            onPointerCancel={resetJoystick}
            className="relative w-24 h-24 rounded-full bg-slate-950/85 border border-white/15 touch-none flex items-center justify-center shadow-xl"
          >
            <div
              style={{
                transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
              }}
              className="w-10 h-10 rounded-full bg-cyan-400/90 border-2 border-white shadow-md"
            />
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={triggerFireFromButton}
              className="w-14 h-11 rounded-xl bg-rose-500 text-white text-xs font-bold border border-rose-300 shadow-lg"
            >
              Fire
            </button>
            <button
              type="button"
              onPointerDown={() => {
                touchInputRef.current.jumpRequested = true;
              }}
              className="w-14 h-12 rounded-full bg-cyan-500 text-slate-950 text-xs font-bold border-2 border-cyan-300 shadow-lg"
            >
              Jump
            </button>
          </div>
        </div>
      )}

      {/* Virtual Smartphone launcher stays accessible in bottom-right */}
      {!phoneOpen && (
        <button
          type="button"
          onClick={onOpenPhone}
          className="fixed bottom-4 right-4 z-30 flex items-center gap-2.5 rounded-2xl bg-slate-950/95 hover:bg-slate-900 border border-cyan-400/40 px-3.5 py-2.5 text-left shadow-2xl transition-transform hover:-translate-y-0.5 active:scale-95"
        >
          <span className="w-9 h-9 rounded-xl bg-cyan-500 text-slate-950 flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4" />
          </span>
          <span className="hidden sm:block pr-1">
            <span className="block text-xs font-bold text-white whitespace-nowrap">
              Phone Feed
            </span>
            <span className="block text-[10px] text-cyan-300 whitespace-nowrap">
              Short Videos
            </span>
          </span>
        </button>
      )}
    </>
  );
}
