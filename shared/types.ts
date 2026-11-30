export type HairStyle = 'fade' | 'bob' | 'spiky' | 'bun' | 'waves';
export type AccessoryType = 'none' | 'shades' | 'headphones' | 'cap';
export type AnimState = 'idle' | 'walk' | 'run' | 'jump' | 'drive';
export type EmoteType =
  | 'none'
  | 'wave'
  | 'dance'
  | 'flip'
  | 'cheer'
  | 'chill'
  | 'eat'
  | 'drink';
export type TimeOfDay = 'day' | 'sunset' | 'night';

export type GameMode = 'city' | 'br';
export type UserRole = 'owner' | 'player';
export type AccountStatus = 'active' | 'banned';
export type SkinAssetType =
  | 'glb'
  | 'gltf'
  | 'obj'
  | 'fbx'
  | 'stl'
  | 'ply'
  | 'texture'
  | 'preset';
export type ActivityChannelType = 'public_chat' | 'dm' | 'video_comment';

export interface AvatarConfig {
  skinTone: string;
  hairStyle: HairStyle;
  hairColor: string;
  outfitColor: string;
  accentColor: string;
  accessory: AccessoryType;
}

export interface SkinItem {
  id: string;
  name: string;
  description: string;
  priceCbucks: number;
  ownerOnly: boolean;
  assetType: SkinAssetType;
  fileUrl: string | null;
  textureUrl?: string | null;
  presetStyle: string | null;
  previewColor: string;
  rotationOffsetDeg?: number;
  published: boolean;
  createdBy?: string;
  createdAt: number;
}

export interface AuthUser {
  id: string;
  username: string;
  role: UserRole;
  cbucks: number;
  xp: number;
  level: number;
  brWins: number;
  brKills: number;
  status: AccountStatus;
  equippedSkinId: string | null;
  unlockedSkinIds: string[];
  avatar: AvatarConfig;
}

export interface AdminUserRecord {
  id: string;
  username: string;
  role: UserRole;
  cbucks: number;
  status: AccountStatus;
  banReason: string | null;
  equippedSkinId: string | null;
  createdAt: number;
  lastSeen: number;
  isOnline: boolean;
}

export interface CBucksTransaction {
  id: string;
  userId: string;
  username: string;
  amount: number;
  balanceAfter: number;
  reason: string;
  actorId: string;
  createdAt: number;
}

export interface ActivityLogEntry {
  id: string;
  channelType: ActivityChannelType;
  senderId: string;
  senderName: string;
  recipientId?: string | null;
  recipientName?: string | null;
  contextLabel: string;
  content: string;
  createdAt: number;
}

export interface PlayerState {
  id: string;
  userId?: string;
  role: UserRole;
  name: string;
  mode: GameMode;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  animState: AnimState;
  emote: EmoteType;
  emoteTimestamp: number;
  avatar: AvatarConfig;
  equippedSkinId: string | null;
  equippedSkin?: SkinItem | null;
  vehicleId?: string | null;
  heldItem?: {
    name: string;
    kind: 'food' | 'drink';
    color: string;
    until: number;
  } | null;
  brWeaponColor?: string | null;
  brGliding?: boolean;
  micEnabled: boolean;
  isSpeaking: boolean;
  zone: string;
}

export type HouseAccessMode = 'public' | 'friends' | 'locked';

export interface HouseListing {
  id: string;
  name: string;
  district: string;
  description: string;
  priceCbucks: number;
  x: number;
  y: number;
  z: number;
  doorX: number;
  doorZ: number;
  facingYaw: number;
  accentColor: string;
  ownerId: string | null;
  ownerName: string | null;
  accessMode: HouseAccessMode;
  purchasedAt: number | null;
}

export interface FriendRecord {
  id: string;
  userId: string;
  username: string;
  status: 'pending_incoming' | 'pending_outgoing' | 'accepted';
  isOnline: boolean;
  playerId: string | null;
  zone: string | null;
  x?: number;
  y?: number;
  z?: number;
  createdAt: number;
}

export interface FriendSearchUser {
  id: string;
  username: string;
  role: UserRole;
  isOnline: boolean;
  zone: string | null;
  friendshipStatus: 'none' | 'pending_incoming' | 'pending_outgoing' | 'accepted';
}

export type ChestTier = 'common' | 'rare' | 'epic';

export interface ChestSpawn {
  id: string;
  x: number;
  y: number;
  z: number;
  zone: string;
  tier: ChestTier;
  active: boolean;
  respawnAt: number | null;
  lastOpenedBy: string | null;
}

export type VehicleType = 'coupe' | 'sedan' | 'roadster' | 'pickup' | 'van';

export interface VehicleState {
  id: string;
  name: string;
  type: VehicleType;
  color: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  speed: number;
  fuel: number;
  driverId: string | null;
  driverName: string | null;
}

export interface ConsumableItem {
  id: string;
  name: string;
  kind: 'food' | 'drink' | 'token';
  description: string;
  priceCbucks: number;
  energyRestore: number;
  hungerRestore: number;
  speedMultiplier: number;
  jumpMultiplier: number;
  durationSec: number;
  color: string;
  vendor: string;
}

export interface InventoryEntry {
  itemId: string;
  quantity: number;
  item: ConsumableItem;
}

export interface PlayerBuff {
  label: string;
  speedMultiplier: number;
  jumpMultiplier: number;
  expiresAt: number;
}

export type GiftCardRewardType = 'cbucks' | 'skin' | 'vip_perk';

export interface GiftCardRecord {
  id: string;
  code: string;
  creatorId: string;
  creatorName: string;
  recipientUsername: string | null;
  rewardType: GiftCardRewardType;
  cbucksAmount: number;
  skinId: string | null;
  skinName: string | null;
  perkLabel: string | null;
  status: 'active' | 'redeemed' | 'revoked';
  redeemedBy: string | null;
  redeemedByName: string | null;
  redeemedAt: number | null;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  text: string;
  timestamp: number;
  sharedVideoId?: string;
  sharedVideoTitle?: string;
  isDm?: boolean;
  recipientId?: string;
  recipientName?: string;
}

export interface VideoComment {
  id: string;
  author: string;
  text: string;
  timestamp: number;
}

export type VideoVisualTheme =
  | 'midnight_drift'
  | 'plaza_shuffle'
  | 'espresso_pour'
  | 'rooftop_skyline'
  | 'skate_prism'
  | 'rain_lofi';

export interface VideoItem {
  id: string;
  title: string;
  creator: string;
  handle: string;
  caption: string;
  trackName: string;
  theme: VideoVisualTheme;
  accentHex: string;
  secondaryHex: string;
  likes: number;
  shares: number;
  durationSec: number;
  comments: VideoComment[];
}

export interface WatchTogetherState {
  videoId: string;
  isPlaying: boolean;
  startedAt: number;
  djName: string;
}

export type BrRarity = 'common' | 'rare' | 'epic' | 'legendary';
export type BrMatchPhase = 'lobby' | 'dropping' | 'active' | 'victory';

export interface BrWeaponSpec {
  id: string;
  name: string;
  rarity: BrRarity;
  damage: number;
  fireRateMs: number;
  range: number;
  spread: number;
  pellets: number;
  magSize: number;
  color: string;
}

export interface BrMedSpec {
  id: string;
  name: string;
  rarity: BrRarity;
  kind: 'heal' | 'shield' | 'slurp';
  healthRestore: number;
  shieldRestore: number;
  color: string;
}

export interface BrLootDrop {
  id: string;
  x: number;
  y: number;
  z: number;
  kind: 'weapon' | 'med';
  weapon?: BrWeaponSpec;
  med?: BrMedSpec;
  rarity: BrRarity;
  color: string;
  label: string;
}

export interface BrLootChest {
  id: string;
  x: number;
  y: number;
  z: number;
  zone: string;
  rarity: BrRarity;
  opened: boolean;
}

export interface BrStormState {
  phase: number;
  status: 'waiting' | 'shrinking' | 'final';
  centerX: number;
  centerZ: number;
  currentRadius: number;
  targetCenterX: number;
  targetCenterZ: number;
  targetRadius: number;
  damagePerSec: number;
  secondsRemaining: number;
}

export interface BrMedSlot {
  spec: BrMedSpec;
  count: number;
}

export interface BrCombatantState {
  id: string;
  name: string;
  isBot: boolean;
  alive: boolean;
  health: number;
  maxHealth: number;
  shield: number;
  maxShield: number;
  kills: number;
  damageDealt: number;
  placement: number | null;
  weapons: BrWeaponSpec[];
  activeWeaponIdx: number;
  meds: BrMedSlot[];
  x: number;
  y: number;
  z: number;
  rotationY: number;
  equippedSkin?: SkinItem | null;
  avatar: AvatarConfig;
  emote: EmoteType;
  emoteTimestamp: number;
  gliding: boolean;
}

export interface BrKillFeedEntry {
  id: string;
  killerName: string;
  victimName: string;
  weaponName: string;
  isStorm: boolean;
  timestamp: number;
}

export interface BrVictorySummary {
  matchId: string;
  winnerId: string | null;
  winnerName: string;
  winnerIsBot: boolean;
  standings: Array<{
    id: string;
    name: string;
    isBot: boolean;
    placement: number;
    kills: number;
    cbucksEarned: number;
    xpEarned: number;
  }>;
}

export interface BrMatchState {
  matchId: string;
  phase: BrMatchPhase;
  phaseSecondsRemaining: number;
  queuePlayerIds: string[];
  combatants: Record<string, BrCombatantState>;
  chests: BrLootChest[];
  floorLoot: BrLootDrop[];
  storm: BrStormState;
  killFeed: BrKillFeedEntry[];
  aliveCount: number;
  totalCount: number;
  victory: BrVictorySummary | null;
}

export interface BrShotVfx {
  id: string;
  shooterId: string;
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  color: string;
  hitPlayerId: string | null;
  damage: number;
}

export type ClientWsMessage =
  | { type: 'auth:bind'; token: string }
  | { type: 'player:join'; name: string; avatar: AvatarConfig }
  | {
      type: 'player:move';
      x: number;
      y: number;
      z: number;
      rotationY: number;
      animState: AnimState;
      zone: string;
    }
  | { type: 'player:avatar'; name: string; avatar: AvatarConfig }
  | { type: 'player:emote'; emote: EmoteType }
  | { type: 'player:voice_status'; micEnabled: boolean; isSpeaking: boolean }
  | { type: 'chat:send'; text: string; sharedVideoId?: string; recipientPlayerId?: string }
  | { type: 'video:like'; videoId: string }
  | { type: 'video:comment'; videoId: string; text: string }
  | { type: 'video:share'; videoId: string }
  | { type: 'watch:select'; videoId: string }
  | { type: 'watch:toggle'; isPlaying: boolean }
  | { type: 'chest:open'; chestId: string }
  | { type: 'vehicle:enter'; vehicleId: string }
  | { type: 'vehicle:exit' }
  | {
      type: 'vehicle:move';
      vehicleId: string;
      x: number;
      y: number;
      z: number;
      rotationY: number;
      speed: number;
      fuel: number;
    }
  | { type: 'vehicle:refuel'; vehicleId: string }
  | { type: 'mode:switch'; mode: GameMode }
  | { type: 'br:queue_join' }
  | { type: 'br:queue_leave' }
  | { type: 'br:start_now' }
  | { type: 'br:chest_open'; chestId: string }
  | { type: 'br:loot_pickup'; lootId: string }
  | { type: 'br:select_weapon'; slotIdx: number }
  | { type: 'br:use_med'; medId: string }
  | {
      type: 'br:shoot';
      originX: number;
      originY: number;
      originZ: number;
      dirX: number;
      dirY: number;
      dirZ: number;
    }
  | { type: 'rtc:signal'; targetId: string; payload: unknown };

export type ServerWsMessage =
  | {
      type: 'init';
      selfId: string;
      players: PlayerState[];
      chatHistory: ChatMessage[];
      videos: VideoItem[];
      watchTogether: WatchTogetherState;
      skins: SkinItem[];
      houses: HouseListing[];
      chests: ChestSpawn[];
      vehicles: VehicleState[];
      consumables: ConsumableItem[];
      brState: BrMatchState;
    }
  | { type: 'player:joined'; player: PlayerState }
  | { type: 'player:updated'; player: PlayerState }
  | { type: 'player:left'; id: string }
  | { type: 'chat:message'; message: ChatMessage }
  | { type: 'video:updated'; video: VideoItem }
  | { type: 'watch:updated'; watchTogether: WatchTogetherState }
  | { type: 'skins:updated'; skins: SkinItem[] }
  | { type: 'houses:updated'; houses: HouseListing[] }
  | { type: 'house:invite'; houseId: string; houseName: string; fromName: string; x: number; y: number; z: number }
  | { type: 'chests:sync'; chests: ChestSpawn[] }
  | {
      type: 'chest:reward';
      chestId: string;
      tier: ChestTier;
      cbucks: number;
      skinName?: string;
      itemName?: string;
      bonusNote?: string;
      openerName: string;
    }
  | { type: 'vehicles:sync'; vehicles: VehicleState[] }
  | { type: 'vehicle:updated'; vehicle: VehicleState }
  | { type: 'wallet:updated'; userId: string; cbucks: number }
  | { type: 'user:synced'; user: AuthUser }
  | { type: 'friends:updated' }
  | { type: 'giftcard:received'; card: GiftCardRecord }
  | { type: 'br:state'; state: BrMatchState }
  | { type: 'br:shot_vfx'; shot: BrShotVfx }
  | { type: 'br:reward_granted'; cbucks: number; xp: number; placement: number; kills: number; isVictory: boolean }
  | { type: 'session:kicked'; reason: string; banned?: boolean }
  | { type: 'system:toast'; text: string; kind?: 'info' | 'success' | 'warn' }
  | { type: 'owner:activity_log'; entry: ActivityLogEntry }
  | { type: 'rtc:signal'; fromId: string; payload: unknown };
