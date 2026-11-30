import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Car,
  ChevronDown,
  ChevronUp,
  Coins,
  Copy,
  Fuel,
  Gamepad2,
  Gift,
  Home,
  LogIn,
  LogOut,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  PackageOpen,
  Send,
  Shield,
  Shirt,
  Smartphone,
  Sparkles,
  Sun,
  Sunrise,
  Swords,
  Tv,
  UserCog,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type {
  AuthUser,
  ChatMessage,
  ChestSpawn,
  EmoteType,
  HouseListing,
  PlayerBuff,
  PlayerState,
  TimeOfDay,
  VehicleState,
  VideoItem,
  WatchTogetherState,
} from '../../shared/types';
import type { TouchInputState } from './CityCanvas';

interface HudOverlayProps {
  connected: boolean;
  selfId: string | null;
  players: Record<string, PlayerState>;
  playerCount: number;
  zone: string;
  timeOfDay: TimeOfDay;
  onChangeTimeOfDay: (mode: TimeOfDay) => void;
  onTeleport: (x: number, y: number, z: number, yaw?: number) => void;
  onOpenAvatarModal: () => void;
  onOpenWardrobe: () => void;
  onOpenHouses: () => void;
  onOpenFriends: () => void;
  onOpenFood: () => void;
  onOpenGiftCards: () => void;
  authUser: AuthUser | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenOwnerDashboard: () => void;
  micEnabled: boolean;
  isSpeaking: boolean;
  voiceNotice: string | null;
  onToggleMic: () => void;
  onTriggerEmote: (emote: EmoteType) => void;
  chatMessages: ChatMessage[];
  onSendChat: (text: string, recipientPlayerId?: string) => void;
  onOpenPhoneWithVideo: (videoId?: string) => void;
  phoneOpen: boolean;
  nearScreenLabel: string | null;
  nearLiftDir: 'up' | 'down' | null;
  nearChest: ChestSpawn | null;
  nearVehicle: VehicleState | null;
  nearGasPump: boolean;
  nearHouse: HouseListing | null;
  nearVendor: string | null;
  activeVehicle: VehicleState | null;
  energy: number;
  hunger: number;
  activeBuff: PlayerBuff | null;
  inventoryCount: number;
  pendingFriendCount: number;
  onOpenChest: (chestId: string) => void;
  onEnterVehicle: (vehicleId: string) => void;
  onExitVehicle: () => void;
  onRefuelVehicle: (vehicleId: string) => void;
  nearPortal: boolean;
  onSwitchToBr: () => void;
  watchTogether: WatchTogetherState;
  activeWatchVideo?: VideoItem;
  screenAudioOn: boolean;
  onToggleScreenAudio: () => void;
  touchInputRef: React.MutableRefObject<TouchInputState>;
}

const EMOTES: Array<{ id: EmoteType; label: string }> = [
  { id: 'wave', label: 'Wave' },
  { id: 'dance', label: 'Dance' },
  { id: 'flip', label: 'Backflip' },
  { id: 'cheer', label: 'Cheer' },
  { id: 'chill', label: 'Sit / Chill' },
];

export function HudOverlay({
  connected,
  selfId,
  players,
  playerCount,
  zone,
  timeOfDay,
  onChangeTimeOfDay,
  onTeleport,
  onOpenAvatarModal,
  onOpenWardrobe,
  onOpenHouses,
  onOpenFriends,
  onOpenFood,
  onOpenGiftCards,
  authUser,
  onOpenAuth,
  onLogout,
  onOpenOwnerDashboard,
  micEnabled,
  isSpeaking,
  voiceNotice,
  onToggleMic,
  onTriggerEmote,
  chatMessages,
  onSendChat,
  onOpenPhoneWithVideo,
  phoneOpen,
  nearScreenLabel,
  nearLiftDir,
  nearChest,
  nearVehicle,
  nearGasPump,
  nearHouse,
  nearVendor,
  activeVehicle,
  energy,
  hunger,
  activeBuff,
  inventoryCount,
  pendingFriendCount,
  onOpenChest,
  onEnterVehicle,
  onExitVehicle,
  onRefuelVehicle,
  nearPortal,
  onSwitchToBr,
  activeWatchVideo,
  screenAudioOn,
  onToggleScreenAudio,
  touchInputRef,
}: HudOverlayProps) {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [chatText, setChatText] = useState('');
  const [dmTargetId, setDmTargetId] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState(false);
  const [sprintToggle, setSprintToggle] = useState(false);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const remotePlayers = useMemo(
    () => Object.values(players).filter((p) => p.id !== selfId),
    [players, selfId],
  );

  useEffect(() => {
    if (dmTargetId && !players[dmTargetId]) {
      setDmTargetId('');
    }
  }, [dmTargetId, players]);

  useEffect(() => {
    const isTouchDevice =
      'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 768;
    if (isTouchDevice) setShowTouchPad(true);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (chatScrollRef.current && chatDrawerOpen) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, chatDrawerOpen]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText.trim(), dmTargetId || undefined);
    setChatText('');
  };

  const handleCopyInvite = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2200);
  };

  // Virtual Joystick pointer handling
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

  const activeBuffSeconds =
    activeBuff && activeBuff.expiresAt > Date.now()
      ? Math.max(1, Math.ceil((activeBuff.expiresAt - Date.now()) / 1000))
      : 0;

  return (
    <>
      {/* Top Bar: Brand + Location + Landmarks (Left) and Environment/Social Controls (Right) */}
      <header className="pointer-events-none fixed top-0 inset-x-0 z-20 p-2.5 sm:p-3.5 flex flex-wrap items-start justify-between gap-2.5">
        {/* Left Zone */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl bg-slate-950/92 border border-white/10 px-3 py-1.5 shadow-lg">
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            PulseCity
          </span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <div className="flex items-center gap-1.5 text-xs text-slate-300 whitespace-nowrap shrink-0">
            <MapPin className="w-3.5 h-3.5 text-cyan-400" />
            <span>{zone}</span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-tabular text-slate-400">
              {connected ? `${playerCount} online` : 'Reconnecting'}
            </span>
          </div>

          <div className="hidden lg:flex flex-wrap items-center gap-1 pl-2 border-l border-white/10">
            <button
              type="button"
              onClick={() => onTeleport(0, 0, 7.5, 0)}
              className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                zone === 'Central Plaza'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Plaza
            </button>
            <button
              type="button"
              onClick={() => onTeleport(-22.5, 0, 1.0, Math.PI * 0.5)}
              className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                zone === 'Coffee Shop'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Coffee
            </button>
            <button
              type="button"
              onClick={() => onTeleport(24.0, 4.22, 1.5, 0)}
              className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                zone === 'Rooftop Lounge'
                  ? 'bg-pink-500 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Rooftop
            </button>
            <button
              type="button"
              onClick={() => onTeleport(-72, 0, -52, 0)}
              className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                zone === 'Emerald Park'
                  ? 'bg-emerald-400 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Park
            </button>
            <button
              type="button"
              onClick={() => onTeleport(65, 0, -40, 0)}
              className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                zone === 'Pulse Fuel Station'
                  ? 'bg-orange-400 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Gas Station
            </button>
            <button
              type="button"
              onClick={() => onTeleport(0, 0, 45, 0)}
              className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                zone === 'Sunset Hills'
                  ? 'bg-violet-400 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Homes
            </button>
          </div>
        </div>

        {/* Right Zone */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 max-w-full rounded-xl bg-slate-950/92 border border-white/10 p-1.5 shadow-lg">
          {/* Day / Sunset / Night Switcher */}
          <div className="flex items-center gap-0.5 bg-slate-900 rounded-lg p-0.5 border border-white/5">
            <button
              type="button"
              onClick={() => onChangeTimeOfDay('day')}
              className={`px-2 py-1.5 rounded-md text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                timeOfDay === 'day'
                  ? 'bg-sky-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
              title="Daytime lighting"
            >
              <Sun className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Day</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTimeOfDay('sunset')}
              className={`px-2 py-1.5 rounded-md text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                timeOfDay === 'sunset'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
              title="Golden hour sunset"
            >
              <Sunrise className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Sunset</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTimeOfDay('night')}
              className={`px-2 py-1.5 rounded-md text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                timeOfDay === 'night'
                  ? 'bg-indigo-500 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
              title="Night neon city"
            >
              <Moon className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Night</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenAvatarModal}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <UserCog className="w-3.5 h-3.5 text-cyan-400" />
            <span>Avatar</span>
          </button>

          <button
            type="button"
            onClick={onOpenWardrobe}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-pink-400/30 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            title="Open 3D Skin Shop & Wardrobe"
          >
            <Shirt className="w-3.5 h-3.5 text-pink-400" />
            <span>Skin Shop</span>
          </button>

          <button
            type="button"
            onClick={onOpenHouses}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-emerald-400/30 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            title="Browse & manage city houses"
          >
            <Home className="w-3.5 h-3.5 text-emerald-400" />
            <span>Houses</span>
          </button>

          <button
            type="button"
            onClick={onOpenFriends}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-sky-400/30 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            title="Friends & city directory"
          >
            <Users className="w-3.5 h-3.5 text-sky-400" />
            <span>Friends</span>
            {pendingFriendCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[10px] font-bold font-mono-tabular">
                {pendingFriendCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenFood}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-amber-400/30 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            title="Food, Drinks & Inventory Bag"
          >
            <Utensils className="w-3.5 h-3.5 text-amber-400" />
            <span>Food/Bag</span>
            {inventoryCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[10px] font-bold font-mono-tabular">
                {inventoryCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenGiftCards}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-violet-400/30 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            title="Redeem & send Gift Cards"
          >
            <Gift className="w-3.5 h-3.5 text-violet-400" />
            <span>Gift Cards</span>
          </button>

          <button
            type="button"
            onClick={onSwitchToBr}
            className="px-2.5 py-1.5 rounded-lg bg-fuchsia-500 hover:bg-fuchsia-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            title="Switch to Battle Royale Mode"
          >
            <Swords className="w-3.5 h-3.5" />
            <span>Battle Royale</span>
          </button>

          {authUser ? (
            <>
              <button
                type="button"
                onClick={onOpenWardrobe}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-amber-400/30 text-xs font-semibold text-amber-300 flex items-center gap-1.5 whitespace-nowrap shrink-0 font-mono-tabular transition-colors"
                title={`Signed in as ${authUser.username} (Lv.${authUser.level})`}
              >
                <Coins className="w-3.5 h-3.5" />
                <span>{authUser.cbucks.toLocaleString()}</span>
                <span className="hidden md:inline font-sans text-slate-300 font-normal">
                  · {authUser.username} · Lv.{authUser.level}
                </span>
              </button>

              {authUser.role === 'owner' && (
                <button
                  type="button"
                  onClick={onOpenOwnerDashboard}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  title="Open Owner Console (Ctrl+Shift+O)"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Owner Console</span>
                </button>
              )}

              <button
                type="button"
                onClick={onLogout}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 hover:text-white transition-colors shrink-0"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMic}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              micEnabled
                ? isSpeaking
                  ? 'bg-cyan-500 border-cyan-300 text-slate-950'
                  : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                : 'bg-slate-900 hover:bg-slate-800 border-white/10 text-slate-300'
            }`}
            title="Toggle proximity voice chat"
          >
            {micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
            <span>{micEnabled ? (isSpeaking ? 'Speaking' : 'Voice On') : 'Voice'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTouchPad((s) => !s)}
            className={`p-1.5 rounded-lg border text-xs whitespace-nowrap shrink-0 transition-colors ${
              showTouchPad
                ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                : 'bg-slate-900 hover:bg-slate-800 border-white/10 text-slate-300'
            }`}
            title="Toggle on-screen touch controls"
            aria-label="Toggle on-screen touch controls"
          >
            <Gamepad2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleCopyInvite}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            title="Copy multiplayer room link"
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{copiedLink ? 'Copied' : 'Invite'}</span>
          </button>
        </div>
      </header>

      {/* Left Vital & Vehicle Telemetry Card */}
      <div className="pointer-events-none fixed top-20 sm:top-16 left-3 z-20 flex flex-col gap-2">
        <div className="pointer-events-auto rounded-xl bg-slate-950/90 border border-white/10 px-3 py-2 shadow-lg space-y-1.5 w-48">
          <div className="flex items-center justify-between text-[11px] text-slate-300">
            <span className="flex items-center gap-1">
              <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
              Energy
            </span>
            <span className="font-mono-tabular font-semibold text-white">
              {Math.round(energy)}%
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all"
              style={{ width: `${Math.max(0, Math.min(100, energy))}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-300 pt-0.5">
            <span className="flex items-center gap-1">
              <Utensils className="w-3.5 h-3.5 text-amber-400" />
              Hunger
            </span>
            <span className="font-mono-tabular font-semibold text-white">
              {Math.round(hunger)}%
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all"
              style={{ width: `${Math.max(0, Math.min(100, hunger))}%` }}
            />
          </div>

          {activeBuff && activeBuffSeconds > 0 && (
            <div className="pt-1 flex items-center gap-1.5 text-[11px] text-cyan-300 font-medium">
              <Zap className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{activeBuff.label}</span>
              <span className="font-mono-tabular text-cyan-200 ml-auto">{activeBuffSeconds}s</span>
            </div>
          )}
        </div>

        {activeVehicle && (
          <div className="pointer-events-auto rounded-xl bg-slate-950/92 border border-amber-400/35 px-3 py-2 shadow-lg space-y-1.5 w-48">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5 truncate">
                <Car className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                {activeVehicle.name}
              </span>
              <button
                type="button"
                onClick={onExitVehicle}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-200"
              >
                Exit (F)
              </button>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span>Speed</span>
              <span className="font-mono-tabular font-bold text-cyan-300">
                {Math.round(Math.abs(activeVehicle.speed) * 4.2)} km/h
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span className="flex items-center gap-1">
                <Fuel className="w-3 h-3 text-orange-400" />
                Fuel
              </span>
              <span className="font-mono-tabular font-semibold text-orange-300">
                {Math.round(activeVehicle.fuel)}%
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-orange-400 transition-all"
                style={{ width: `${Math.max(0, Math.min(100, activeVehicle.fuel))}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Non-blocking Voice Notice */}
      {voiceNotice && (
        <div className="fixed top-20 right-4 z-30 max-w-xs rounded-xl bg-slate-900 border border-amber-400/40 px-3.5 py-2.5 text-xs text-amber-200 shadow-xl">
          {voiceNotice}
        </div>
      )}

      {/* Contextual Proximity Prompts (Portal / Chest / Car / Pump / Vendor / House / Lift / Watch Screen) */}
      <div className="pointer-events-none fixed top-20 sm:top-16 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2">
        {nearPortal && (
          <button
            type="button"
            onClick={onSwitchToBr}
            className="pointer-events-auto px-4 py-2 rounded-xl bg-fuchsia-500 hover:bg-fuchsia-400 text-slate-950 text-xs font-bold shadow-xl flex items-center gap-2 whitespace-nowrap transition-colors"
          >
            <Swords className="w-4 h-4" />
            <span>Battle Royale Portal: Press E or Click to Enter Arena</span>
          </button>
        )}

        {nearChest && (
          <button
            type="button"
            onClick={() => onOpenChest(nearChest.id)}
            className="pointer-events-auto px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold shadow-xl flex items-center gap-2 whitespace-nowrap transition-colors"
          >
            <PackageOpen className="w-4 h-4" />
            <span>Open {nearChest.tier.toUpperCase()} Chest (E)</span>
          </button>
        )}

        {activeVehicle && nearGasPump && (
          <button
            type="button"
            onClick={() => onRefuelVehicle(activeVehicle.id)}
            className="pointer-events-auto px-4 py-2 rounded-xl bg-orange-400 hover:bg-orange-300 text-slate-950 text-xs font-bold shadow-xl flex items-center gap-2 whitespace-nowrap transition-colors"
          >
            <Fuel className="w-4 h-4" />
            <span>Refuel {activeVehicle.name} · 20 CB (E)</span>
          </button>
        )}

        {!activeVehicle && nearVehicle && (
          <button
            type="button"
            onClick={() => onEnterVehicle(nearVehicle.id)}
            className="pointer-events-auto px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold shadow-xl flex items-center gap-2 whitespace-nowrap transition-colors"
          >
            <Car className="w-4 h-4" />
            <span>
              Drive {nearVehicle.name} · Fuel {Math.round(nearVehicle.fuel)}% (F)
            </span>
          </button>
        )}

        {nearVendor && (
          <button
            type="button"
            onClick={onOpenFood}
            className="pointer-events-auto px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold shadow-xl flex items-center gap-2 whitespace-nowrap transition-colors"
          >
            <Utensils className="w-4 h-4" />
            <span>Buy Food & Drinks at {nearVendor} (E)</span>
          </button>
        )}

        {nearHouse && (
          <button
            type="button"
            onClick={onOpenHouses}
            className="pointer-events-auto px-4 py-2 rounded-xl bg-slate-950/95 hover:bg-slate-900 border border-emerald-400/50 text-white text-xs font-semibold shadow-xl flex items-center gap-2 whitespace-nowrap transition-colors"
          >
            <Home className="w-4 h-4 text-emerald-400" />
            <span>
              {nearHouse.name} (
              {nearHouse.ownerName
                ? `Owner: ${nearHouse.ownerName}`
                : `${nearHouse.priceCbucks.toLocaleString()} CB`}
              ) — Press E
            </span>
          </button>
        )}

        {nearLiftDir && (
          <button
            type="button"
            onClick={() => {
              if (nearLiftDir === 'up') onTeleport(18.5, 4.22, 5.5, 0);
              else onTeleport(14.5, 0, 5.5, 0);
            }}
            className="pointer-events-auto px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-semibold shadow-lg hover:bg-cyan-400 transition-colors whitespace-nowrap"
          >
            {nearLiftDir === 'up'
              ? 'Express Lift: Press E or Click to Ride to Rooftop Lounge'
              : 'Express Lift: Press E or Click to Return to Plaza'}
          </button>
        )}

        {nearScreenLabel && activeWatchVideo && (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl bg-slate-950/92 border border-cyan-500/30 px-3.5 py-2 text-xs text-white shadow-xl">
            <Tv className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className="text-slate-300 whitespace-nowrap">{nearScreenLabel}:</span>
            <span className="font-semibold text-white truncate max-w-[160px]">
              {activeWatchVideo.title}
            </span>
            <button
              type="button"
              onClick={onToggleScreenAudio}
              className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200"
              title={screenAudioOn ? 'Mute city screen audio' : 'Listen to city screen audio'}
              aria-label="Toggle city screen audio"
            >
              {screenAudioOn ? (
                <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onOpenPhoneWithVideo(activeWatchVideo.id)}
              className="px-2.5 py-1 rounded-md bg-cyan-500 text-slate-950 font-semibold hover:bg-cyan-400 whitespace-nowrap shrink-0"
            >
              Open Feed
            </button>
          </div>
        )}
      </div>

      {/* Collapsible Bottom Control Dock (Emotes + Chat + Controls Hint) */}
      <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-[min(700px,92vw)]">
        {/* Expandable Chat History Drawer */}
        {chatDrawerOpen && !dockCollapsed && (
          <div className="pointer-events-auto w-full mb-2 rounded-2xl bg-slate-950/95 border border-white/10 p-3 shadow-2xl">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
              <span className="text-xs font-semibold text-slate-200">
                City Chat
                {authUser?.role === 'owner' && (
                  <span className="ml-2 text-[11px] font-normal text-amber-300">
                    Owner command: /give &lt;username&gt; &lt;item&gt;
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={() => setChatDrawerOpen(false)}
                className="text-[11px] text-slate-400 hover:text-white"
              >
                Minimize
              </button>
            </div>
            <div ref={chatScrollRef} className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
              {chatMessages.map((m) => (
                <div key={m.id} className="text-xs leading-relaxed">
                  {m.isDm && (
                    <span className="text-pink-400 font-semibold mr-1.5">
                      [DM{m.recipientName ? ` → ${m.recipientName}` : ''}]
                    </span>
                  )}
                  <span
                    className={`font-semibold mr-1.5 ${
                      m.isDm ? 'text-pink-300' : 'text-cyan-300'
                    }`}
                  >
                    {m.playerName}:
                  </span>
                  <span className="text-slate-200">{m.text}</span>
                  {m.sharedVideoId && (
                    <button
                      type="button"
                      onClick={() => onOpenPhoneWithVideo(m.sharedVideoId)}
                      className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[11px] font-medium hover:bg-cyan-500/30"
                    >
                      Watch Clip
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Collapse / Expand Handle */}
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="pointer-events-auto mb-1.5 px-3 py-1 rounded-t-lg bg-slate-950/90 border border-b-0 border-white/10 text-[11px] font-medium text-slate-300 hover:text-white flex items-center gap-1"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Controls (H)</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls (H)</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full rounded-2xl bg-slate-950/92 border border-white/10 p-2.5 shadow-2xl space-y-2">
            {/* Emotes + Chat Input */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0 mr-0.5" />
                {EMOTES.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    onClick={() => onTriggerEmote(em.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 transition-colors"
                  >
                    {em.label}
                  </button>
                ))}
              </div>

              <form
                onSubmit={handleChatSubmit}
                className="flex-1 min-w-[240px] flex items-center gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => setChatDrawerOpen((o) => !o)}
                  className={`p-2 rounded-lg border transition-colors shrink-0 ${
                    chatDrawerOpen
                      ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                      : 'bg-slate-900 text-slate-300 border-white/10 hover:bg-slate-800'
                  }`}
                  title="Toggle chat history"
                  aria-label="Toggle chat history"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                </button>
                <select
                  value={dmTargetId}
                  onChange={(e) => setDmTargetId(e.target.value)}
                  aria-label="Chat recipient"
                  className="max-w-[110px] rounded-lg bg-slate-900 border border-white/10 px-2 py-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-cyan-400 shrink-0"
                >
                  <option value="">Public</option>
                  {remotePlayers.map((p) => (
                    <option key={p.id} value={p.id}>
                      DM: {p.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  maxLength={180}
                  placeholder={
                    dmTargetId && players[dmTargetId]
                      ? `DM to ${players[dmTargetId].name}...`
                      : authUser?.role === 'owner'
                        ? 'Chat or /give <name> <item>...'
                        : 'Say something above your avatar...'
                  }
                  className="flex-1 min-w-0 rounded-lg bg-slate-900 border border-white/10 px-3 py-1.5 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 transition-colors shrink-0"
                  aria-label="Send chat message"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>

            {/* Subtle Controls Hint */}
            <div className="hidden sm:flex items-center justify-between text-[11px] text-slate-400 px-1">
              <span>WASD Walk · Shift Run · F Drive Car · E Open Chest / Shop / Refuel</span>
              <span>Click players to Add Friend · Open chests across Park, Gas & City</span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom-Left Virtual Touch Controls (Mobile or Toggled On) */}
      {showTouchPad && (
        <div className="fixed bottom-24 left-4 z-20 flex items-end gap-3 select-none">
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
            className="relative w-28 h-28 rounded-full bg-slate-950/85 border border-white/15 touch-none flex items-center justify-center shadow-xl"
          >
            <div
              style={{
                transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
              }}
              className="w-11 h-11 rounded-full bg-cyan-400/90 border-2 border-white shadow-md"
            />
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !sprintToggle;
                setSprintToggle(next);
                touchInputRef.current.sprint = next;
              }}
              className={`w-14 h-11 rounded-xl border text-xs font-semibold ${
                sprintToggle
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-slate-950/90 text-white border-white/15'
              }`}
            >
              Run
            </button>
            <button
              type="button"
              onPointerDown={() => {
                touchInputRef.current.jumpRequested = true;
              }}
              className="w-14 h-14 rounded-full bg-cyan-500 text-slate-950 text-xs font-bold border-2 border-cyan-300 shadow-lg active:scale-95"
            >
              Jump
            </button>
          </div>
        </div>
      )}

      {/* Bottom-Right Sleek "Virtual Smartphone" Corner Launcher */}
      {!phoneOpen && (
        <button
          type="button"
          onClick={() => onOpenPhoneWithVideo()}
          className="fixed bottom-4 right-4 z-30 flex items-center gap-3 rounded-2xl bg-slate-950/95 hover:bg-slate-900 border border-cyan-400/40 px-4 py-3 text-left shadow-2xl transition-transform hover:-translate-y-0.5 active:scale-95"
        >
          <span className="w-10 h-10 rounded-xl bg-cyan-500 text-slate-950 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </span>
          <span className="pr-1">
            <span className="block text-xs font-bold text-white whitespace-nowrap">
              Virtual Smartphone
            </span>
            <span className="block text-[11px] text-cyan-300 whitespace-nowrap">
              Watch Video Feed
            </span>
          </span>
        </button>
      )}
    </>
  );
}
