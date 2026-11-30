import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  hashPassword,
  requireAuth,
  requireOwner,
  signSessionToken,
  verifyOwnerPasscode,
  verifyPassword,
  verifySessionToken,
  type AuthedRequest,
} from './server/auth.ts';
import {
  CONSUMABLE_CATALOG,
  adjustUserCbucks,
  areUsersFriends,
  awardBattleRoyaleRewards,
  buyConsumableForUser,
  buyHouseForUser,
  claimPendingChestGifts,
  consumeInventoryItem,
  createGiftCard,
  createSkinRecord,
  createUserAccount,
  deleteSkinRecord,
  equipSkinForUser,
  findUserById,
  findUserByUsername,
  getActivityLogs,
  getHouseById,
  getRecentCbucksTransactions,
  getSkinById,
  getUserInventory,
  grantConsumableToUser,
  grantSkinToUserFree,
  hasOwnerAccount,
  initDatabase,
  insertActivityLog,
  listAllGiftCardsOwner,
  listAllSkins,
  listFriendsForUser,
  listGiftCardsForUser,
  listHouses,
  listSkinsForUser,
  queuePendingChestGift,
  redeemGiftCardForUser,
  removeFriend,
  resetUserAccountStatus,
  resolveAdminGiveItem,
  respondFriendRequest,
  searchUsersAdmin,
  searchUsersForFriends,
  sellHouseForUser,
  sendFriendRequest,
  setUserBanStatus,
  toAuthUser,
  unlockSkinForUser,
  unlockSkinWithTokenForUser,
  updateHouseAccessMode,
  updateUserAvatarInDb,
  updateUserLastSeen,
} from './server/db.ts';
import { BattleRoyaleManager } from './server/battleRoyale.ts';
import type {
  AccessoryType,
  AnimState,
  AvatarConfig,
  ChatMessage,
  ChestSpawn,
  ChestTier,
  ClientWsMessage,
  EmoteType,
  GiftCardRewardType,
  HairStyle,
  HouseAccessMode,
  PlayerState,
  ServerWsMessage,
  SkinAssetType,
  VehicleState,
  VideoItem,
  WatchTogetherState,
} from './shared/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const SKINS_UPLOAD_DIR = path.resolve(__dirname, 'uploads', 'skins');
fs.mkdirSync(SKINS_UPLOAD_DIR, { recursive: true });

initDatabase();

const VALID_HAIR_STYLES: ReadonlySet<HairStyle> = new Set([
  'fade',
  'bob',
  'spiky',
  'bun',
  'waves',
]);
const VALID_ACCESSORIES: ReadonlySet<AccessoryType> = new Set([
  'none',
  'shades',
  'headphones',
  'cap',
]);
const VALID_ANIM_STATES: ReadonlySet<AnimState> = new Set([
  'idle',
  'walk',
  'run',
  'jump',
  'drive',
]);
const VALID_EMOTES: ReadonlySet<EmoteType> = new Set([
  'none',
  'wave',
  'dance',
  'flip',
  'cheer',
  'chill',
  'eat',
  'drink',
]);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizeText(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[\r\n\t]+/g, ' ').trim();
  return cleaned.slice(0, maxLen) || fallback;
}

function sanitizeHex(value: unknown, fallback: string): string {
  if (typeof value === 'string' && HEX_COLOR_RE.test(value)) {
    return value;
  }
  return fallback;
}

function sanitizeAvatar(raw: unknown): AvatarConfig {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  const hairStyle = VALID_HAIR_STYLES.has(input.hairStyle as HairStyle)
    ? (input.hairStyle as HairStyle)
    : 'fade';
  const accessory = VALID_ACCESSORIES.has(input.accessory as AccessoryType)
    ? (input.accessory as AccessoryType)
    : 'none';

  return {
    skinTone: sanitizeHex(input.skinTone, '#e0ac69'),
    hairStyle,
    hairColor: sanitizeHex(input.hairColor, '#1f2937'),
    outfitColor: sanitizeHex(input.outfitColor, '#0ea5e9'),
    accentColor: sanitizeHex(input.accentColor, '#f59e0b'),
    accessory,
  };
}

function clampNum(value: unknown, min: number, max: number, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

const initialVideos: VideoItem[] = [
  {
    id: 'vid-midnight-drift',
    title: 'Midnight Drift Synth',
    creator: 'Kai Vance',
    handle: '@kaivance',
    caption: 'Cruising past the Plaza towers after sunset. Turn the speakers up.',
    trackName: 'Kai Vance — Velvet Highway (118 BPM)',
    theme: 'midnight_drift',
    accentHex: '#06b6d4',
    secondaryHex: '#f59e0b',
    likes: 1428,
    shares: 184,
    durationSec: 18,
    comments: [
      {
        id: 'c1',
        author: 'MayaLin',
        text: 'This hits differently on the giant plaza screen!',
        timestamp: Date.now() - 420_000,
      },
      {
        id: 'c2',
        author: 'Devon_K',
        text: 'Wait for the bass drop at the midpoint.',
        timestamp: Date.now() - 180_000,
      },
    ],
  },
  {
    id: 'vid-plaza-shuffle',
    title: 'Plaza Fountain Cypher',
    creator: 'Sora Takahashi',
    handle: '@soradances',
    caption: 'Meet by the central fountain at nightfall for the group shuffle!',
    trackName: 'Sora — Kinetic Pulse (124 BPM)',
    theme: 'plaza_shuffle',
    accentHex: '#f97316',
    secondaryHex: '#22d3ee',
    likes: 2390,
    shares: 312,
    durationSec: 16,
    comments: [
      {
        id: 'c3',
        author: 'TobyV',
        text: 'Learning this emote combo right now.',
        timestamp: Date.now() - 290_000,
      },
    ],
  },
  {
    id: 'vid-espresso-pour',
    title: 'Roast & Reverb Latte Art',
    creator: 'Nora Barista',
    handle: '@roastandreverb',
    caption: 'Fresh oat rosettas downstairs in the Coffee Shop before the rooftop set.',
    trackName: 'Warm Roast — Morning Vinyl',
    theme: 'espresso_pour',
    accentHex: '#f59e0b',
    secondaryHex: '#fde68a',
    likes: 984,
    shares: 96,
    durationSec: 15,
    comments: [
      {
        id: 'c4',
        author: 'Jules',
        text: 'Best corner booth in the city.',
        timestamp: Date.now() - 150_000,
      },
    ],
  },
  {
    id: 'vid-rooftop-skyline',
    title: 'Skyline Deck Sunset Set',
    creator: 'Elena Solis',
    handle: '@elenasky',
    caption: 'Head up the plaza stairs to the Rooftop Lounge for the golden hour view.',
    trackName: 'Elena Solis — Horizon Gold (110 BPM)',
    theme: 'rooftop_skyline',
    accentHex: '#ec4899',
    secondaryHex: '#f59e0b',
    likes: 3105,
    shares: 421,
    durationSec: 20,
    comments: [
      {
        id: 'c5',
        author: 'Marcus',
        text: 'You can see the whole city from up here!',
        timestamp: Date.now() - 95_000,
      },
    ],
  },
  {
    id: 'vid-skate-prism',
    title: 'Neon Promenade Lines',
    creator: 'Leo Reyes',
    handle: '@leoskates',
    caption: 'Carving down the plaza tiles between the billboard towers.',
    trackName: 'Prism — Chrome Wheels (128 BPM)',
    theme: 'skate_prism',
    accentHex: '#10b981',
    secondaryHex: '#38bdf8',
    likes: 1762,
    shares: 209,
    durationSec: 16,
    comments: [],
  },
  {
    id: 'vid-rain-lofi',
    title: 'City Rain Lo-Fi Study',
    creator: 'Aoi Sato',
    handle: '@aoibeats',
    caption: 'Late night rain reflections over the avenue. Chill vibes only.',
    trackName: 'Aoi — Glass Raindrops (84 BPM)',
    theme: 'rain_lofi',
    accentHex: '#6366f1',
    secondaryHex: '#38bdf8',
    likes: 2640,
    shares: 350,
    durationSec: 22,
    comments: [
      {
        id: 'c6',
        author: 'Kira',
        text: 'Put this on the coffee shop TV please!',
        timestamp: Date.now() - 60_000,
      },
    ],
  },
];

const videos: VideoItem[] = initialVideos.map((v) => ({
  ...v,
  comments: v.comments.map((c) => ({ ...c })),
}));

const watchTogether: WatchTogetherState = {
  videoId: videos[0].id,
  isPlaying: true,
  startedAt: Date.now(),
  djName: 'City Broadcast',
};

const chatHistory: ChatMessage[] = [
  {
    id: 'welcome-1',
    playerId: 'system',
    playerName: 'PulseCity',
    text: 'Welcome to the Plaza! Walk inside Roast & Reverb or take the stairs up to Skyline Deck.',
    timestamp: Date.now() - 60_000,
  },
];

const players = new Map<string, PlayerState>();
const sockets = new Map<string, WebSocket>();

// ============================================================================
// REAL-TIME CHEST SPAWNER (14 City Locations, 8 Active Rotating Chests)
// ============================================================================
const CHEST_LOCATIONS: Array<{
  id: string;
  x: number;
  y: number;
  z: number;
  zone: string;
  tier: ChestTier;
}> = [
  { id: 'chest-plaza-1', x: 10.5, y: 0, z: -11.5, zone: 'Central Plaza', tier: 'common' },
  { id: 'chest-coffee-1', x: -25.8, y: 0, z: 5.2, zone: 'Coffee Shop', tier: 'rare' },
  { id: 'chest-rooftop-1', x: 28.0, y: 4.22, z: -7.5, zone: 'Rooftop Lounge', tier: 'epic' },
  { id: 'chest-park-1', x: -68.0, y: 0, z: -48.0, zone: 'Emerald Park', tier: 'rare' },
  { id: 'chest-park-2', x: -84.0, y: 0, z: -60.0, zone: 'Emerald Park', tier: 'epic' },
  { id: 'chest-park-3', x: -50.0, y: 0, z: -34.0, zone: 'Emerald Park', tier: 'common' },
  { id: 'chest-gas-1', x: 80.5, y: 0, z: -64.0, zone: 'Pulse Fuel Station', tier: 'rare' },
  { id: 'chest-gas-2', x: 56.0, y: 0, z: -38.0, zone: 'Pulse Fuel Station', tier: 'common' },
  { id: 'chest-house-1', x: -66.0, y: 0, z: 72.0, zone: 'Sunset Hills', tier: 'common' },
  { id: 'chest-house-2', x: -24.0, y: 0, z: 72.0, zone: 'Sunset Hills', tier: 'rare' },
  { id: 'chest-house-3', x: 24.0, y: 0, z: 72.0, zone: 'Sunset Hills', tier: 'epic' },
  { id: 'chest-house-4', x: 66.0, y: 0, z: 72.0, zone: 'Sunset Hills', tier: 'rare' },
  { id: 'chest-ave-1', x: -45.0, y: 0, z: 36.0, zone: 'Sunset Avenue', tier: 'common' },
  { id: 'chest-ave-2', x: 45.0, y: 0, z: -16.0, zone: 'East Avenue', tier: 'rare' },
];

const chests: ChestSpawn[] = CHEST_LOCATIONS.map((loc, idx) => ({
  ...loc,
  active: idx < 9,
  respawnAt: idx < 9 ? null : Date.now() + 20_000 + idx * 3000,
  lastOpenedBy: null,
}));

// ============================================================================
// REAL-TIME DRIVABLE VEHICLES
// ============================================================================
const vehicles = new Map<string, VehicleState>([
  [
    'veh-1',
    {
      id: 'veh-1',
      name: 'Cyan GT Coupe',
      type: 'coupe',
      color: '#06b6d4',
      x: 8,
      y: 0,
      z: 27,
      rotationY: Math.PI / 2,
      speed: 0,
      fuel: 95,
      driverId: null,
      driverName: null,
    },
  ],
  [
    'veh-2',
    {
      id: 'veh-2',
      name: 'Emerald Cruiser',
      type: 'sedan',
      color: '#10b981',
      x: -44,
      y: 0,
      z: -24,
      rotationY: 0,
      speed: 0,
      fuel: 88,
      driverId: null,
      driverName: null,
    },
  ],
  [
    'veh-3',
    {
      id: 'veh-3',
      name: 'Pink Horizon Roadster',
      type: 'roadster',
      color: '#ec4899',
      x: 52,
      y: 0,
      z: -48,
      rotationY: Math.PI / 2,
      speed: 0,
      fuel: 100,
      driverId: null,
      driverName: null,
    },
  ],
  [
    'veh-4',
    {
      id: 'veh-4',
      name: 'Amber Street Pickup',
      type: 'pickup',
      color: '#f59e0b',
      x: 78,
      y: 0,
      z: -42,
      rotationY: -Math.PI / 2,
      speed: 0,
      fuel: 82,
      driverId: null,
      driverName: null,
    },
  ],
  [
    'veh-5',
    {
      id: 'veh-5',
      name: 'Violet Volt Van',
      type: 'van',
      color: '#8b5cf6',
      x: -14,
      y: 0,
      z: 45,
      rotationY: Math.PI / 2,
      speed: 0,
      fuel: 90,
      driverId: null,
      driverName: null,
    },
  ],
  [
    'veh-6',
    {
      id: 'veh-6',
      name: 'Skyline Sport Coupe',
      type: 'coupe',
      color: '#38bdf8',
      x: 34,
      y: 0,
      z: 45,
      rotationY: -Math.PI / 2,
      speed: 0,
      fuel: 92,
      driverId: null,
      driverName: null,
    },
  ],
  [
    'veh-7',
    {
      id: 'veh-7',
      name: 'Sunset Sedan',
      type: 'sedan',
      color: '#fb923c',
      x: -74,
      y: 0,
      z: 45,
      rotationY: 0,
      speed: 0,
      fuel: 78,
      driverId: null,
      driverName: null,
    },
  ],
  [
    'veh-8',
    {
      id: 'veh-8',
      name: 'Midnight Roadster',
      type: 'roadster',
      color: '#22d3ee',
      x: -12,
      y: 0,
      z: -27,
      rotationY: Math.PI / 2,
      speed: 0,
      fuel: 86,
      driverId: null,
      driverName: null,
    },
  ],
]);

function broadcast(msg: ServerWsMessage, excludeId?: string): void {
  const encoded = JSON.stringify(msg);
  for (const [id, ws] of sockets.entries()) {
    if (excludeId && id === excludeId) continue;
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(encoded);
    }
  }
}

function sendTo(id: string, msg: ServerWsMessage): void {
  const ws = sockets.get(id);
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastToOwners(msg: ServerWsMessage): void {
  const encoded = JSON.stringify(msg);
  for (const [socketId, player] of players.entries()) {
    if (player.role !== 'owner') continue;
    const ws = sockets.get(socketId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(encoded);
    }
  }
}

function getOnlineUserIds(): Set<string> {
  const ids = new Set<string>();
  for (const p of players.values()) {
    if (p.userId) ids.add(p.userId);
  }
  return ids;
}

function getOnlineUserLocations(): Map<
  string,
  { playerId: string; zone: string; x: number; y: number; z: number }
> {
  const map = new Map<
    string,
    { playerId: string; zone: string; x: number; y: number; z: number }
  >();
  for (const p of players.values()) {
    if (p.userId) {
      map.set(p.userId, {
        playerId: p.id,
        zone: p.zone,
        x: p.x,
        y: p.y,
        z: p.z,
      });
    }
  }
  return map;
}

function releaseDriverVehicle(socketId: string): void {
  for (const v of vehicles.values()) {
    if (v.driverId === socketId) {
      v.driverId = null;
      v.driverName = null;
      v.speed = 0;
      broadcast({ type: 'vehicle:updated', vehicle: v });
    }
  }
}

function kickUserSockets(userId: string, reason: string, banned: boolean): number {
  let kickedCount = 0;
  for (const [socketId, player] of Array.from(players.entries())) {
    if (player.userId === userId || socketId === userId) {
      releaseDriverVehicle(socketId);
      const ws = sockets.get(socketId);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'session:kicked', reason, banned } satisfies ServerWsMessage));
        ws.close(4003, reason);
      }
      sockets.delete(socketId);
      players.delete(socketId);
      broadcast({ type: 'player:left', id: socketId });
      kickedCount++;
    }
  }
  return kickedCount;
}

// Periodically respawn opened chests when their timers expire
setInterval(() => {
  const now = Date.now();
  let changed = false;
  for (const c of chests) {
    if (!c.active && c.respawnAt && now >= c.respawnAt) {
      const tiers: ChestTier[] = ['common', 'common', 'rare', 'rare', 'epic'];
      c.tier = tiers[Math.floor(Math.random() * tiers.length)];
      c.active = true;
      c.respawnAt = null;
      changed = true;
    }
  }
  if (changed) {
    broadcast({ type: 'chests:sync', chests });
  }
}, 4000);

const MAX_SKIN_BYTES = 32 * 1024 * 1024;

const ALLOWED_SKIN_EXTS: Record<string, SkinAssetType> = {
  '.glb': 'glb',
  '.gltf': 'gltf',
  '.obj': 'obj',
  '.fbx': 'fbx',
  '.stl': 'stl',
  '.ply': 'ply',
  '.png': 'texture',
  '.jpg': 'texture',
  '.jpeg': 'texture',
  '.webp': 'texture',
};

function validateAndSaveSkinBuffer(params: {
  ext: string;
  buf: Buffer;
  allowedTypes?: ReadonlySet<SkinAssetType>;
}): { assetType: SkinAssetType; fileUrl: string } | { error: string } {
  const ext = params.ext.toLowerCase();
  const assetType = ALLOWED_SKIN_EXTS[ext];
  if (!assetType) {
    return {
      error:
        'Unsupported file type. Upload .glb, .gltf, .obj, .fbx, .stl, .ply, .png, .jpg, or .webp',
    };
  }
  if (params.allowedTypes && !params.allowedTypes.has(assetType)) {
    return { error: 'Unsupported texture format. Upload .png, .jpg, or .webp' };
  }

  const { buf } = params;
  if (buf.length === 0 || buf.length > MAX_SKIN_BYTES) {
    return { error: 'File must be between 1 byte and 32 MB' };
  }

  if (ext === '.glb') {
    if (buf.length < 12 || buf.toString('ascii', 0, 4) !== 'glTF') {
      return { error: 'Invalid .glb binary header' };
    }
  } else if (ext === '.gltf') {
    try {
      const parsed = JSON.parse(buf.toString('utf8')) as { asset?: { version?: string } };
      if (!parsed || typeof parsed !== 'object' || !parsed.asset) {
        return { error: 'Invalid .gltf JSON structure (missing asset metadata)' };
      }
    } catch {
      return { error: 'Invalid .gltf JSON file' };
    }
  } else if (ext === '.obj') {
    const sample = buf.subarray(0, 65536).toString('utf8');
    if (!/(^|\n)\s*(v|vn|vt|f|o|g|mtllib|#)\s/m.test(sample)) {
      return { error: 'Invalid .obj 3D model file' };
    }
  } else if (ext === '.fbx') {
    const isBinaryFbx = buf.length >= 21 && buf.subarray(0, 18).toString('ascii') === 'Kaydara FBX Binary';
    const sample = buf.subarray(0, 8192).toString('utf8');
    const isAsciiFbx = sample.includes('FBXHeaderExtension') || sample.includes('Objects:');
    if (!isBinaryFbx && !isAsciiFbx) {
      return { error: 'Invalid .fbx 3D model file' };
    }
  } else if (ext === '.stl') {
    const asciiHead = buf.subarray(0, 64).toString('utf8').trimStart();
    const isAsciiStl = asciiHead.startsWith('solid ') && buf.toString('utf8').includes('facet');
    const isBinaryStl = buf.length >= 84;
    if (!isAsciiStl && !isBinaryStl) {
      return { error: 'Invalid .stl 3D model file' };
    }
  } else if (ext === '.ply') {
    const head = buf.subarray(0, 16).toString('ascii').trimStart();
    if (!head.startsWith('ply')) {
      return { error: 'Invalid .ply 3D model file' };
    }
  } else if (ext === '.png') {
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    if (buf.length < 8 || !buf.subarray(0, 4).equals(pngSig)) {
      return { error: 'Invalid PNG image signature' };
    }
  } else if (ext === '.webp') {
    if (
      buf.length < 12 ||
      buf.subarray(0, 4).toString('ascii') !== 'RIFF' ||
      buf.subarray(8, 12).toString('ascii') !== 'WEBP'
    ) {
      return { error: 'Invalid WebP image signature' };
    }
  } else {
    if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
      return { error: 'Invalid JPEG image signature' };
    }
  }

  const safeFilename = `skin_${crypto.randomUUID().slice(0, 12)}${ext}`;
  const destPath = path.resolve(SKINS_UPLOAD_DIR, safeFilename);
  if (!destPath.startsWith(SKINS_UPLOAD_DIR + path.sep)) {
    return { error: 'Invalid destination path' };
  }

  fs.writeFileSync(destPath, buf);
  return { assetType, fileUrl: `/uploads/skins/${safeFilename}` };
}

function validateAndSaveSkinUpload(params: {
  fileName: string;
  fileBase64: string;
  allowedTypes?: ReadonlySet<SkinAssetType>;
}): { assetType: SkinAssetType; fileUrl: string } | { error: string } {
  const cleanName = path.basename(params.fileName).toLowerCase();
  const ext = path.extname(cleanName);
  const base64Body = params.fileBase64.includes(',')
    ? params.fileBase64.split(',').pop() || ''
    : params.fileBase64;
  const buf = Buffer.from(base64Body, 'base64');
  return validateAndSaveSkinBuffer({ ext, buf, allowedTypes: params.allowedTypes });
}

function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.toLowerCase();
  if (cleaned.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(cleaned.slice(7));
  }
  if (net.isIPv4(cleaned)) {
    const parts = cleaned.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(cleaned)) {
    if (cleaned === '::' || cleaned === '::1') return true;
    if (cleaned.startsWith('fe80:') || cleaned.startsWith('fc') || cleaned.startsWith('fd')) {
      return true;
    }
    return false;
  }
  return true;
}

async function assertSafeRemoteUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS model URLs are permitted');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not allowed');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Local or internal hostnames are not allowed');
  }
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Private IP addresses are not allowed');
    }
    return parsed;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
    throw new Error('Resolved remote IP address is not publicly routable');
  }
  return parsed;
}

async function safeFetchRemoteBytes(
  rawUrl: string,
  maxBytes: number,
  extraHeaders?: Record<string, string>,
): Promise<{ buffer: Buffer; contentType: string; finalUrl: string }> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop < 4; hop++) {
    const safeUrl = await assertSafeRemoteUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'PulseCity-3DSkinImporter/1.0',
          ...(extraHeaders ?? {}),
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) throw new Error('Redirect missing location header');
        currentUrl = new URL(loc, safeUrl).toString();
        continue;
      }
      if (!res.ok) {
        throw new Error(`Remote server returned HTTP ${res.status}`);
      }
      const lenHeader = Number(res.headers.get('content-length') || 0);
      if (lenHeader > maxBytes) {
        throw new Error(`Remote file exceeds ${Math.round(maxBytes / (1024 * 1024))} MB limit`);
      }
      const reader = res.body?.getReader();
      if (!reader) {
        const arrBuf = await res.arrayBuffer();
        if (arrBuf.byteLength > maxBytes) {
          throw new Error(`Remote file exceeds ${Math.round(maxBytes / (1024 * 1024))} MB limit`);
        }
        return {
          buffer: Buffer.from(arrBuf),
          contentType: (res.headers.get('content-type') || '').toLowerCase(),
          finalUrl: safeUrl.toString(),
        };
      }
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            reader.cancel().catch(() => {});
            throw new Error(`Remote file exceeds ${Math.round(maxBytes / (1024 * 1024))} MB limit`);
          }
          chunks.push(value);
        }
      }
      return {
        buffer: Buffer.concat(chunks),
        contentType: (res.headers.get('content-type') || '').toLowerCase(),
        finalUrl: safeUrl.toString(),
      };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Too many redirects fetching remote 3D model');
}

function inferExtensionFromDownload(
  finalUrl: string,
  contentType: string,
  buf: Buffer,
): string {
  try {
    const pathname = new URL(finalUrl).pathname.toLowerCase();
    const ext = path.extname(pathname);
    if (ALLOWED_SKIN_EXTS[ext]) return ext;
  } catch {
    // ignore
  }
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'glTF') return '.glb';
  if (buf.length >= 21 && buf.subarray(0, 18).toString('ascii') === 'Kaydara FBX Binary') {
    return '.fbx';
  }
  if (buf.subarray(0, 12).toString('ascii').trimStart().startsWith('ply')) return '.ply';
  if (buf.length >= 8 && buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) {
    return '.png';
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) return '.jpg';
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  if (contentType.includes('gltf+json')) return '.gltf';
  if (contentType.includes('gltf-binary')) return '.glb';
  const headText = buf.subarray(0, 4096).toString('utf8').trimStart();
  if (headText.startsWith('{') && headText.includes('"asset"')) return '.gltf';
  if (/(^|\n)\s*(v|vn|vt|f|o|g|mtllib)\s/m.test(headText)) return '.obj';
  if (headText.includes('FBXHeaderExtension')) return '.fbx';
  if (headText.startsWith('solid ')) return '.stl';
  return '';
}

async function importSkinFromRemoteUrl(
  rawInput: string,
): Promise<{ assetType: SkinAssetType; fileUrl: string } | { error: string }> {
  try {
    let targetUrl = rawInput.trim();
    const meshyApiKey = (process.env.MESHY_API_KEY || '').trim();

    // Support direct "meshy:<taskId>" shorthand when MESHY_API_KEY is configured
    if (targetUrl.toLowerCase().startsWith('meshy:') && meshyApiKey) {
      const taskId = targetUrl.slice(6).trim();
      if (!/^[a-zA-Z0-9_-]{8,80}$/.test(taskId)) {
        return { error: 'Invalid Meshy task ID' };
      }
      for (const endpoint of ['text-to-3d', 'image-to-3d']) {
        const apiRes = await fetch(`https://api.meshy.ai/openapi/v2/${endpoint}/${taskId}`, {
          headers: { Authorization: `Bearer ${meshyApiKey}` },
        });
        if (apiRes.ok) {
          const json = (await apiRes.json()) as { model_urls?: { glb?: string; fbx?: string; obj?: string } };
          const found = json.model_urls?.glb || json.model_urls?.fbx || json.model_urls?.obj;
          if (found) {
            targetUrl = found;
            break;
          }
        }
      }
    }

    const parsed = await assertSafeRemoteUrl(targetUrl);
    const pathnameLower = parsed.pathname.toLowerCase();
    const hasModelExt = Boolean(ALLOWED_SKIN_EXTS[path.extname(pathnameLower)]);

    // If user pasted a meshy.ai page link (not a direct .glb/.fbx/.obj asset), resolve model URL from page or Meshy API
    if (!hasModelExt && (parsed.hostname === 'meshy.ai' || parsed.hostname.endsWith('.meshy.ai'))) {
      let extractedUrl: string | null = null;

      if (meshyApiKey) {
        const idMatch = parsed.pathname.match(/([a-zA-Z0-9]{16,64})\/?$/);
        if (idMatch) {
          for (const endpoint of ['text-to-3d', 'image-to-3d']) {
            const apiRes = await fetch(`https://api.meshy.ai/openapi/v2/${endpoint}/${idMatch[1]}`, {
              headers: { Authorization: `Bearer ${meshyApiKey}` },
            });
            if (apiRes.ok) {
              const json = (await apiRes.json()) as {
                model_urls?: { glb?: string; fbx?: string; obj?: string };
              };
              extractedUrl = json.model_urls?.glb || json.model_urls?.fbx || json.model_urls?.obj || null;
              if (extractedUrl) break;
            }
          }
        }
      }

      if (!extractedUrl) {
        const page = await safeFetchRemoteBytes(targetUrl, 2 * 1024 * 1024);
        const html = page.buffer.toString('utf8');
        const assetMatch =
          html.match(/https:\/\/assets\.meshy\.ai\/[^"'\\\s<>]+\.(?:glb|gltf|fbx|obj)(?:\?[^"'\\\s<>]*)?/i) ||
          html.match(/https:\/\/[^"'\\\s<>]+\.glb(?:\?[^"'\\\s<>]*)?/i);
        if (assetMatch) {
          extractedUrl = assetMatch[0].replace(/\\u002F/g, '/').replace(/\\\//g, '/');
        }
      }

      if (!extractedUrl) {
        return {
          error:
            'Could not auto-extract a public .glb from that Meshy page link. In Meshy, click Download -> GLB (or copy the direct assets.meshy.ai .glb URL) and upload it directly!',
        };
      }
      targetUrl = extractedUrl;
    }

    const download = await safeFetchRemoteBytes(targetUrl, MAX_SKIN_BYTES);
    const ext = inferExtensionFromDownload(download.finalUrl, download.contentType, download.buffer);
    if (!ext) {
      return {
        error:
          'URL did not return a recognized 3D model (.glb, .gltf, .obj, .fbx, .stl, .ply) or image texture (.png, .jpg, .webp).',
      };
    }

    return validateAndSaveSkinBuffer({ ext, buf: download.buffer });
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'Failed to fetch remote 3D model URL',
    };
  }
}

function tryGetAuthUser(req: express.Request) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const user = verifySessionToken(header.slice(7).trim());
  if (!user || user.status === 'banned') return null;
  return user;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '48mb' }));

  const dracoDir = path.resolve(__dirname, 'node_modules', 'three', 'examples', 'jsm', 'libs', 'draco', 'gltf');
  if (fs.existsSync(dracoDir)) {
    app.use('/draco', express.static(dracoDir));
  }

  app.use('/uploads/skins', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  }, express.static(SKINS_UPLOAD_DIR));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      onlinePlayers: players.size,
      videoCount: videos.length,
    });
  });

  app.get('/api/videos', (_req, res) => {
    res.json({ videos, watchTogether });
  });

  // --- Auth & Role Bootstrap Routes ---
  app.get('/api/auth/bootstrap-status', (_req, res) => {
    res.json({
      hasOwner: hasOwnerAccount(),
      requiresPasscode: Boolean((process.env.OWNER_PASSCODE || '').trim()),
    });
  });

  app.post('/api/auth/claim-owner', (req, res) => {
    if (hasOwnerAccount()) {
      res.status(409).json({ error: 'Owner account has already been claimed' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const configuredPasscode = (process.env.OWNER_PASSCODE || '').trim();
    if (configuredPasscode && !verifyOwnerPasscode(passcode)) {
      res.status(403).json({ error: 'Invalid Owner passcode' });
      return;
    }

    const username = sanitizeText(req.body?.username, 20);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || username.length < 3 || !/^[a-zA-Z0-9_]+$/.test(username)) {
      res.status(400).json({ error: 'Username must be 3-20 alphanumeric/underscore characters' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters' });
      return;
    }
    if (findUserByUsername(username)) {
      res.status(409).json({ error: 'Username already exists' });
      return;
    }

    const user = createUserAccount({
      username,
      passwordHash: hashPassword(password),
      role: 'owner',
    });
    const token = signSessionToken(user.id);
    res.status(201).json({ token, user });
  });

  app.post('/api/auth/register', (req, res) => {
    const username = sanitizeText(req.body?.username, 20);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || username.length < 3 || !/^[a-zA-Z0-9_]+$/.test(username)) {
      res.status(400).json({ error: 'Username must be 3-20 alphanumeric/underscore characters' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters' });
      return;
    }
    if (findUserByUsername(username)) {
      res.status(409).json({ error: 'Username already taken' });
      return;
    }

    // Hardcoded 'player' role — prevents privilege escalation
    const user = createUserAccount({
      username,
      passwordHash: hashPassword(password),
      role: 'player',
      avatar: sanitizeAvatar(req.body?.avatar),
    });
    const token = signSessionToken(user.id);
    res.status(201).json({ token, user });
  });

  app.post('/api/auth/login', (req, res) => {
    const username = sanitizeText(req.body?.username, 20);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const row = findUserByUsername(username);
    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid username or password' });
      return;
    }
    if (row.status === 'banned') {
      res.status(403).json({
        error: `Account banned: ${row.ban_reason || 'Violated rules'}`,
      });
      return;
    }
    updateUserLastSeen(row.id);
    const user = toAuthUser(row);
    const token = signSessionToken(user.id);
    res.json({ token, user });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // --- Wardrobe & Skins Public/Player Routes ---
  app.get('/api/skins', (req, res) => {
    const caller = tryGetAuthUser(req);
    res.json({ skins: listSkinsForUser(caller?.id ?? null) });
  });

  app.post('/api/skins/upload', requireAuth, async (req: AuthedRequest, res) => {
    const name = sanitizeText(req.body?.name, 40);
    const description = sanitizeText(
      req.body?.description,
      160,
      'Custom 3D / Meshy avatar model',
    );
    const shareToShop = Boolean(req.body?.shareToShop);
    const priceCbucks = shareToShop
      ? Math.max(0, Math.min(1_000_000, Math.trunc(Number(req.body?.priceCbucks) || 0)))
      : 0;
    const previewColor = sanitizeHex(req.body?.previewColor, '#06b6d4');
    const rotationOffsetDeg = Number.isFinite(Number(req.body?.rotationOffsetDeg))
      ? Number(req.body?.rotationOffsetDeg)
      : 0;
    const autoEquip = req.body?.autoEquip !== false;
    const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName : '';
    const fileBase64 = typeof req.body?.fileBase64 === 'string' ? req.body.fileBase64 : '';
    const sourceUrl = typeof req.body?.sourceUrl === 'string' ? req.body.sourceUrl.trim() : '';
    const textureFileName =
      typeof req.body?.textureFileName === 'string' ? req.body.textureFileName : '';
    const textureFileBase64 =
      typeof req.body?.textureFileBase64 === 'string' ? req.body.textureFileBase64 : '';

    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Skin name must be at least 2 characters' });
      return;
    }

    let saved: { assetType: SkinAssetType; fileUrl: string } | { error: string };
    if (sourceUrl) {
      saved = await importSkinFromRemoteUrl(sourceUrl);
    } else if (fileName && fileBase64) {
      saved = validateAndSaveSkinUpload({ fileName, fileBase64 });
    } else {
      res.status(400).json({
        error: 'Upload a 3D model/texture file or paste a Meshy / 3D model HTTPS URL',
      });
      return;
    }

    if ('error' in saved) {
      res.status(400).json({ error: saved.error });
      return;
    }

    let textureUrl: string | null = null;
    if (textureFileName && textureFileBase64) {
      const texSaved = validateAndSaveSkinUpload({
        fileName: textureFileName,
        fileBase64: textureFileBase64,
        allowedTypes: new Set<SkinAssetType>(['texture']),
      });
      if ('error' in texSaved) {
        res.status(400).json({ error: texSaved.error });
        return;
      }
      textureUrl = texSaved.fileUrl;
    }

    // Regular players cannot create owner-exclusive skins
    const skin = createSkinRecord({
      name,
      description,
      priceCbucks,
      ownerOnly: false,
      assetType: saved.assetType,
      fileUrl: saved.fileUrl,
      textureUrl,
      presetStyle: null,
      previewColor,
      rotationOffsetDeg,
      published: shareToShop,
      createdBy: req.authUser!.id,
    });

    grantSkinToUserFree(req.authUser!.id, skin.id);

    let updatedUser = toAuthUser(findUserById(req.authUser!.id)!);
    if (autoEquip) {
      const equipRes = equipSkinForUser(req.authUser!.id, skin.id);
      if (equipRes.ok) {
        updatedUser = equipRes.user;
        for (const [sid, p] of players.entries()) {
          if (p.userId === updatedUser.id) {
            p.equippedSkinId = updatedUser.equippedSkinId;
            p.equippedSkin = equipRes.skin;
            brManager.syncPlayerCosmetics(p);
            broadcast({ type: 'player:updated', player: p });
            sendTo(sid, { type: 'user:synced', user: updatedUser });
          }
        }
      }
    }

    if (shareToShop) {
      broadcast({ type: 'skins:updated', skins: listAllSkins(false) });
    }
    res.status(201).json({ skin, user: updatedUser });
  });

  app.delete('/api/skins/:id', requireAuth, (req: AuthedRequest, res) => {
    const result = deleteSkinRecord(req.params.id, req.authUser!.id, req.authUser!.role);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    // Update any online players whose equipped skin was deleted
    for (const [sid, p] of players.entries()) {
      if (p.equippedSkinId === result.deleted.id) {
        p.equippedSkinId = null;
        p.equippedSkin = null;
        brManager.syncPlayerCosmetics(p);
        broadcast({ type: 'player:updated', player: p });
        if (p.userId) {
          const fresh = findUserById(p.userId);
          if (fresh) sendTo(sid, { type: 'user:synced', user: toAuthUser(fresh) });
        }
      }
    }

    broadcast({ type: 'skins:updated', skins: listAllSkins(false) });
    res.json({ deletedId: result.deleted.id });
  });

  app.post('/api/skins/:id/unlock', requireAuth, (req: AuthedRequest, res) => {
    const result = unlockSkinForUser(req.authUser!.id, req.params.id);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    for (const [sid, p] of players.entries()) {
      if (p.userId === result.user.id) {
        sendTo(sid, { type: 'wallet:updated', userId: result.user.id, cbucks: result.user.cbucks });
        sendTo(sid, { type: 'user:synced', user: result.user });
      }
    }
    res.json({ user: result.user });
  });

  app.post('/api/skins/:id/equip', requireAuth, (req: AuthedRequest, res) => {
    const skinId = req.params.id === 'default' ? null : req.params.id;
    const result = equipSkinForUser(req.authUser!.id, skinId);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    for (const [sid, p] of players.entries()) {
      if (p.userId === result.user.id) {
        p.equippedSkinId = result.user.equippedSkinId;
        p.equippedSkin = result.skin;
        brManager.syncPlayerCosmetics(p);
        broadcast({ type: 'player:updated', player: p });
        sendTo(sid, { type: 'user:synced', user: result.user });
      }
    }
    res.json({ user: result.user, equippedSkin: result.skin });
  });

  app.post('/api/skins/:id/unlock-with-token', requireAuth, (req: AuthedRequest, res) => {
    const result = unlockSkinWithTokenForUser(req.authUser!.id, req.params.id);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    for (const [sid, p] of players.entries()) {
      if (p.userId === result.user.id) {
        sendTo(sid, { type: 'user:synced', user: result.user });
      }
    }
    res.json({ user: result.user, inventory: result.inventory });
  });

  // --- Hidden Owner & Admin Routes (STRICTLY requireOwner RBAC) ---
  app.get('/api/owner/users', requireOwner, (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    res.json({ users: searchUsersAdmin(q, getOnlineUserIds()) });
  });

  app.post('/api/owner/users/:id/ban', requireOwner, (req: AuthedRequest, res) => {
    const targetId = req.params.id;
    if (targetId === req.authUser!.id) {
      res.status(400).json({ error: 'Cannot ban your own Owner account' });
      return;
    }
    const target = findUserById(targetId);
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    if (target.role === 'owner') {
      res.status(403).json({ error: 'Cannot ban another Owner account' });
      return;
    }
    const reason = sanitizeText(req.body?.reason, 120, 'Banned by Owner');
    const updated = setUserBanStatus(targetId, 'banned', reason);
    kickUserSockets(targetId, `Account banned: ${reason}`, true);
    res.json({ user: updated ? toAuthUser(updated) : null });
  });

  app.post('/api/owner/users/:id/unban', requireOwner, (req, res) => {
    const target = findUserById(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const updated = setUserBanStatus(target.id, 'active', null);
    res.json({ user: updated ? toAuthUser(updated) : null });
  });

  app.post('/api/owner/users/:id/kick', requireOwner, (req: AuthedRequest, res) => {
    const targetId = req.params.id;
    if (targetId === req.authUser!.id) {
      res.status(400).json({ error: 'Cannot kick yourself' });
      return;
    }
    const reason = sanitizeText(req.body?.reason, 120, 'Kicked from the 3D city by Owner');
    const kicked = kickUserSockets(targetId, reason, false);
    res.json({ kicked });
  });

  app.post('/api/owner/users/:id/reset', requireOwner, (req, res) => {
    const target = findUserById(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const updatedRow = resetUserAccountStatus(target.id);
    if (!updatedRow) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const authUser = toAuthUser(updatedRow);
    for (const [sid, p] of players.entries()) {
      if (p.userId === authUser.id) {
        p.equippedSkinId = null;
        p.equippedSkin = null;
        p.avatar = authUser.avatar;
        broadcast({ type: 'player:updated', player: p });
        sendTo(sid, { type: 'wallet:updated', userId: authUser.id, cbucks: authUser.cbucks });
        sendTo(sid, { type: 'user:synced', user: authUser });
      }
    }
    res.json({ user: authUser });
  });

  app.post('/api/owner/cbucks', requireOwner, (req: AuthedRequest, res) => {
    const target = typeof req.body?.target === 'string' ? req.body.target : '';
    const amount = Number(req.body?.amount);
    const reason = sanitizeText(req.body?.reason, 100, 'Owner adjustment');

    if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 1_000_000) {
      res.status(400).json({ error: 'Amount must be a non-zero integer within ±1,000,000' });
      return;
    }

    const updatedUsers: Array<{ userId: string; cbucks: number }> = [];
    const transactions = [];

    if (target === 'all_online') {
      const onlineIds = Array.from(getOnlineUserIds());
      for (const uid of onlineIds) {
        const resAdj = adjustUserCbucks({
          userId: uid,
          delta: amount,
          reason,
          actorId: req.authUser!.id,
        });
        if (resAdj) {
          updatedUsers.push({ userId: uid, cbucks: resAdj.user.cbucks });
          transactions.push(resAdj.tx);
        }
      }
    } else {
      const resAdj = adjustUserCbucks({
        userId: target,
        delta: amount,
        reason,
        actorId: req.authUser!.id,
      });
      if (!resAdj) {
        res.status(404).json({ error: 'Target account not found' });
        return;
      }
      updatedUsers.push({ userId: target, cbucks: resAdj.user.cbucks });
      transactions.push(resAdj.tx);
    }

    for (const item of updatedUsers) {
      const fresh = findUserById(item.userId);
      for (const [sid, p] of players.entries()) {
        if (p.userId === item.userId) {
          sendTo(sid, { type: 'wallet:updated', userId: item.userId, cbucks: item.cbucks });
          if (fresh) sendTo(sid, { type: 'user:synced', user: toAuthUser(fresh) });
        }
      }
    }

    res.json({ updatedCount: updatedUsers.length, transactions });
  });

  app.get('/api/owner/cbucks/transactions', requireOwner, (_req, res) => {
    res.json({ transactions: getRecentCbucksTransactions(60) });
  });

  app.post('/api/owner/skins/upload', requireOwner, async (req: AuthedRequest, res) => {
    const name = sanitizeText(req.body?.name, 40);
    const description = sanitizeText(req.body?.description, 160, 'Custom published 3D character skin');
    const priceCbucks = Math.max(0, Math.min(1_000_000, Math.trunc(Number(req.body?.priceCbucks) || 0)));
    const ownerOnly = Boolean(req.body?.ownerOnly);
    const previewColor = sanitizeHex(req.body?.previewColor, '#06b6d4');
    const rotationOffsetDeg = Number.isFinite(Number(req.body?.rotationOffsetDeg))
      ? Number(req.body?.rotationOffsetDeg)
      : 0;
    const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName : '';
    const fileBase64 = typeof req.body?.fileBase64 === 'string' ? req.body.fileBase64 : '';
    const sourceUrl = typeof req.body?.sourceUrl === 'string' ? req.body.sourceUrl.trim() : '';
    const textureFileName =
      typeof req.body?.textureFileName === 'string' ? req.body.textureFileName : '';
    const textureFileBase64 =
      typeof req.body?.textureFileBase64 === 'string' ? req.body.textureFileBase64 : '';
    const presetStyle = sanitizeText(req.body?.presetStyle, 32, '');

    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Skin name must be at least 2 characters' });
      return;
    }

    let assetType: SkinAssetType = 'preset';
    let fileUrl: string | null = null;
    let textureUrl: string | null = null;

    if (sourceUrl) {
      const imported = await importSkinFromRemoteUrl(sourceUrl);
      if ('error' in imported) {
        res.status(400).json({ error: imported.error });
        return;
      }
      assetType = imported.assetType;
      fileUrl = imported.fileUrl;
    } else if (fileName && fileBase64) {
      const saved = validateAndSaveSkinUpload({ fileName, fileBase64 });
      if ('error' in saved) {
        res.status(400).json({ error: saved.error });
        return;
      }
      assetType = saved.assetType;
      fileUrl = saved.fileUrl;
    } else if (!presetStyle) {
      res.status(400).json({
        error: 'Upload a 3D model/texture file or paste a Meshy / 3D model HTTPS URL',
      });
      return;
    }

    if (textureFileName && textureFileBase64) {
      const texSaved = validateAndSaveSkinUpload({
        fileName: textureFileName,
        fileBase64: textureFileBase64,
        allowedTypes: new Set<SkinAssetType>(['texture']),
      });
      if ('error' in texSaved) {
        res.status(400).json({ error: texSaved.error });
        return;
      }
      textureUrl = texSaved.fileUrl;
    }

    const skin = createSkinRecord({
      name,
      description,
      priceCbucks: ownerOnly ? 0 : priceCbucks,
      ownerOnly,
      assetType,
      fileUrl,
      textureUrl,
      presetStyle: presetStyle || null,
      previewColor,
      rotationOffsetDeg,
      published: true,
      createdBy: req.authUser!.id,
    });

    grantSkinToUserFree(req.authUser!.id, skin.id);

    let updatedUser = toAuthUser(findUserById(req.authUser!.id)!);
    const autoEquip = req.body?.autoEquip !== false;
    if (autoEquip) {
      const equipRes = equipSkinForUser(req.authUser!.id, skin.id);
      if (equipRes.ok) {
        updatedUser = equipRes.user;
        for (const [sid, p] of players.entries()) {
          if (p.userId === updatedUser.id) {
            p.equippedSkinId = updatedUser.equippedSkinId;
            p.equippedSkin = equipRes.skin;
            brManager.syncPlayerCosmetics(p);
            broadcast({ type: 'player:updated', player: p });
            sendTo(sid, { type: 'user:synced', user: updatedUser });
          }
        }
      }
    }

    broadcast({ type: 'skins:updated', skins: listAllSkins(false) });
    res.status(201).json({ skin, user: updatedUser });
  });

  app.get('/api/owner/activity', requireOwner, (req, res) => {
    const channelType = typeof req.query.channel === 'string' ? req.query.channel : undefined;
    const search = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json({ logs: getActivityLogs({ channelType, search, limit: 120 }) });
  });

  // --- Buyable Houses & Real Estate Routes ---
  app.get('/api/houses', (_req, res) => {
    res.json({ houses: listHouses() });
  });

  app.post('/api/houses/:id/buy', requireAuth, (req: AuthedRequest, res) => {
    const result = buyHouseForUser(req.authUser!.id, req.params.id);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    for (const [sid, p] of players.entries()) {
      if (p.userId === result.user.id) {
        sendTo(sid, { type: 'wallet:updated', userId: result.user.id, cbucks: result.user.cbucks });
        sendTo(sid, { type: 'user:synced', user: result.user });
      }
    }
    broadcast({ type: 'houses:updated', houses: listHouses() });
    res.json({ house: result.house, user: result.user });
  });

  app.post('/api/houses/:id/sell', requireAuth, (req: AuthedRequest, res) => {
    const result = sellHouseForUser(req.authUser!.id, req.params.id);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    for (const [sid, p] of players.entries()) {
      if (p.userId === result.user.id) {
        sendTo(sid, { type: 'wallet:updated', userId: result.user.id, cbucks: result.user.cbucks });
        sendTo(sid, { type: 'user:synced', user: result.user });
      }
    }
    broadcast({ type: 'houses:updated', houses: listHouses() });
    res.json({ house: result.house, user: result.user, refund: result.refund });
  });

  app.post('/api/houses/:id/access', requireAuth, (req: AuthedRequest, res) => {
    const mode = req.body?.accessMode as HouseAccessMode;
    if (!['public', 'friends', 'locked'].includes(mode)) {
      res.status(400).json({ error: 'Invalid access mode' });
      return;
    }
    const result = updateHouseAccessMode(req.authUser!.id, req.params.id, mode);
    if (!result.ok) {
      res.status(403).json({ error: result.error });
      return;
    }
    broadcast({ type: 'houses:updated', houses: listHouses() });
    res.json({ house: result.house });
  });

  app.post('/api/houses/:id/invite', requireAuth, (req: AuthedRequest, res) => {
    const house = getHouseById(req.params.id);
    if (!house) {
      res.status(404).json({ error: 'House not found' });
      return;
    }
    if (house.ownerId !== req.authUser!.id && req.authUser!.role !== 'owner') {
      res.status(403).json({ error: 'Only the homeowner can send invites' });
      return;
    }
    const targetUserId = typeof req.body?.targetUserId === 'string' ? req.body.targetUserId : '';
    let sent = 0;
    for (const [sid, p] of players.entries()) {
      if (targetUserId ? p.userId === targetUserId : p.userId && p.userId !== req.authUser!.id) {
        if (!targetUserId && !areUsersFriends(req.authUser!.id, p.userId!)) continue;
        sendTo(sid, {
          type: 'house:invite',
          houseId: house.id,
          houseName: house.name,
          fromName: req.authUser!.username,
          x: house.doorX,
          y: 0,
          z: house.doorZ - 2,
        });
        sent++;
      }
    }
    res.json({ sent });
  });

  // --- Friends System Routes ---
  app.get('/api/friends', requireAuth, (req: AuthedRequest, res) => {
    res.json({ friends: listFriendsForUser(req.authUser!.id, getOnlineUserLocations()) });
  });

  app.get('/api/friends/search', requireAuth, (req: AuthedRequest, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    res.json({
      users: searchUsersForFriends(req.authUser!.id, q, getOnlineUserLocations()),
    });
  });

  app.post('/api/friends/request', requireAuth, (req: AuthedRequest, res) => {
    const targetUserId = typeof req.body?.targetUserId === 'string' ? req.body.targetUserId : '';
    const result = sendFriendRequest(req.authUser!.id, targetUserId);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    for (const [sid, p] of players.entries()) {
      if (p.userId === targetUserId || p.userId === req.authUser!.id) {
        sendTo(sid, { type: 'friends:updated' });
        if (p.userId === targetUserId) {
          sendTo(sid, {
            type: 'system:toast',
            text: result.autoAccepted
              ? `You and ${req.authUser!.username} are now friends!`
              : `${req.authUser!.username} sent you a friend request!`,
            kind: 'info',
          });
        }
      }
    }
    res.json(result);
  });

  app.post('/api/friends/respond', requireAuth, (req: AuthedRequest, res) => {
    const otherUserId = typeof req.body?.otherUserId === 'string' ? req.body.otherUserId : '';
    const accept = Boolean(req.body?.accept);
    const result = respondFriendRequest(req.authUser!.id, otherUserId, accept);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    for (const [sid, p] of players.entries()) {
      if (p.userId === otherUserId || p.userId === req.authUser!.id) {
        sendTo(sid, { type: 'friends:updated' });
        if (accept && p.userId === otherUserId) {
          sendTo(sid, {
            type: 'system:toast',
            text: `${req.authUser!.username} accepted your friend request!`,
            kind: 'success',
          });
        }
      }
    }
    res.json({ ok: true });
  });

  app.delete('/api/friends/:otherUserId', requireAuth, (req: AuthedRequest, res) => {
    removeFriend(req.authUser!.id, req.params.otherUserId);
    for (const [sid, p] of players.entries()) {
      if (p.userId === req.params.otherUserId || p.userId === req.authUser!.id) {
        sendTo(sid, { type: 'friends:updated' });
      }
    }
    res.json({ ok: true });
  });

  // --- Food & Drink Inventory Routes ---
  app.get('/api/inventory', requireAuth, (req: AuthedRequest, res) => {
    res.json({
      catalog: CONSUMABLE_CATALOG,
      inventory: getUserInventory(req.authUser!.id),
    });
  });

  app.post('/api/inventory/buy', requireAuth, (req: AuthedRequest, res) => {
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
    const result = buyConsumableForUser(req.authUser!.id, itemId);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    for (const [sid, p] of players.entries()) {
      if (p.userId === result.user.id) {
        sendTo(sid, { type: 'wallet:updated', userId: result.user.id, cbucks: result.user.cbucks });
        sendTo(sid, { type: 'user:synced', user: result.user });
      }
    }
    res.json({ inventory: result.inventory, user: result.user });
  });

  app.post('/api/inventory/consume', requireAuth, (req: AuthedRequest, res) => {
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
    const result = consumeInventoryItem(req.authUser!.id, itemId);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const now = Date.now();
    for (const [, p] of players.entries()) {
      if (p.userId === req.authUser!.id) {
        p.emote = result.item.kind === 'drink' ? 'drink' : 'eat';
        p.emoteTimestamp = now;
        p.heldItem = {
          name: result.item.name,
          kind: result.item.kind === 'drink' ? 'drink' : 'food',
          color: result.item.color,
          until: now + 3800,
        };
        broadcast({ type: 'player:updated', player: p });
      }
    }
    res.json({ item: result.item, inventory: result.inventory });
  });

  // --- Gift Cards System Routes ---
  app.get('/api/giftcards', requireAuth, (req: AuthedRequest, res) => {
    const cards =
      req.authUser!.role === 'owner'
        ? listAllGiftCardsOwner()
        : listGiftCardsForUser(req.authUser!.id, req.authUser!.username);
    res.json({ cards });
  });

  app.post('/api/giftcards/create', requireAuth, (req: AuthedRequest, res) => {
    const rewardType = (req.body?.rewardType || 'cbucks') as GiftCardRewardType;
    if (!['cbucks', 'skin', 'vip_perk'].includes(rewardType)) {
      res.status(400).json({ error: 'Invalid reward type' });
      return;
    }
    const result = createGiftCard({
      creatorId: req.authUser!.id,
      rewardType,
      cbucksAmount: Number(req.body?.cbucksAmount) || 0,
      skinId: typeof req.body?.skinId === 'string' ? req.body.skinId : null,
      perkLabel: typeof req.body?.perkLabel === 'string' ? req.body.perkLabel : null,
      recipientUsername:
        typeof req.body?.recipientUsername === 'string' ? req.body.recipientUsername : null,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    for (const [sid, p] of players.entries()) {
      if (p.userId === result.creatorUser.id) {
        sendTo(sid, {
          type: 'wallet:updated',
          userId: result.creatorUser.id,
          cbucks: result.creatorUser.cbucks,
        });
        sendTo(sid, { type: 'user:synced', user: result.creatorUser });
      }
      if (
        result.card.recipientUsername &&
        p.name.toLowerCase() === result.card.recipientUsername.toLowerCase()
      ) {
        sendTo(sid, { type: 'giftcard:received', card: result.card });
      }
    }
    res.status(201).json({ card: result.card, user: result.creatorUser });
  });

  app.post('/api/giftcards/redeem', requireAuth, (req: AuthedRequest, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const result = redeemGiftCardForUser(req.authUser!.id, code);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    for (const [sid, p] of players.entries()) {
      if (p.userId === result.user.id) {
        sendTo(sid, {
          type: 'wallet:updated',
          userId: result.user.id,
          cbucks: result.user.cbucks,
        });
        sendTo(sid, { type: 'user:synced', user: result.user });
      }
    }
    res.json({
      card: result.card,
      user: result.user,
      summary: result.summary,
      inventory: getUserInventory(result.user.id),
    });
  });

  // --- WebSocket Multiplayer, DMs, Watch Together & Owner Live Activity Stream ---
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const brManager = new BattleRoyaleManager({
    getOnlinePlayer: (pid) => players.get(pid),
    onBroadcastState: (state) => {
      broadcast({ type: 'br:state', state });
    },
    onBroadcastShot: (shot) => {
      broadcast({ type: 'br:shot_vfx', shot });
    },
    onRewardPlayer: ({ playerId, userId, cbucks, xp, placement, kills, isVictory }) => {
      if (userId) {
        const updatedUser = awardBattleRoyaleRewards({
          userId,
          cbucksDelta: cbucks,
          xpDelta: xp,
          won: isVictory,
          kills,
          reason: isVictory
            ? `Battle Royale Victory Royale (#1 · ${kills} elims)`
            : `Battle Royale #${placement} (${kills} elims)`,
        });
        if (updatedUser) {
          sendTo(playerId, { type: 'wallet:updated', userId: updatedUser.id, cbucks: updatedUser.cbucks });
          sendTo(playerId, { type: 'user:synced', user: updatedUser });
        }
      }
      sendTo(playerId, {
        type: 'br:reward_granted',
        cbucks,
        xp,
        placement,
        kills,
        isVictory,
      });
    },
  });

  wss.on('connection', (ws) => {
    const id = crypto.randomUUID().slice(0, 8);
    sockets.set(id, ws);

    const spawnAngle = Math.random() * Math.PI * 2;
    const spawnDist = 5 + Math.random() * 3;
    const defaultPlayer: PlayerState = {
      id,
      role: 'player',
      name: `Citizen_${id.slice(0, 4)}`,
      mode: 'city',
      x: Number((Math.cos(spawnAngle) * spawnDist).toFixed(2)),
      y: 0,
      z: Number((Math.sin(spawnAngle) * spawnDist + 4).toFixed(2)),
      rotationY: Math.PI,
      animState: 'idle',
      emote: 'none',
      emoteTimestamp: 0,
      avatar: sanitizeAvatar({}),
      equippedSkinId: null,
      equippedSkin: null,
      micEnabled: false,
      isSpeaking: false,
      zone: 'Central Plaza',
    };

    players.set(id, defaultPlayer);

    sendTo(id, {
      type: 'init',
      selfId: id,
      players: Array.from(players.values()),
      chatHistory: chatHistory.slice(-40),
      videos,
      watchTogether,
      skins: listAllSkins(false),
      houses: listHouses(),
      chests,
      vehicles: Array.from(vehicles.values()),
      consumables: CONSUMABLE_CATALOG,
      brState: brManager.getState(),
    });

    broadcast({ type: 'player:joined', player: defaultPlayer }, id);

    ws.on('message', (rawBuffer) => {
      let msg: ClientWsMessage;
      try {
        msg = JSON.parse(rawBuffer.toString()) as ClientWsMessage;
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
        return;
      }

      const player = players.get(id);
      if (!player) return;

      switch (msg.type) {
        case 'auth:bind': {
          const authUser = verifySessionToken(msg.token);
          if (!authUser) return;
          if (authUser.status === 'banned') {
            ws.send(
              JSON.stringify({
                type: 'session:kicked',
                reason: 'Account is banned',
                banned: true,
              } satisfies ServerWsMessage),
            );
            ws.close(4003, 'Account banned');
            return;
          }
          updateUserLastSeen(authUser.id);
          player.userId = authUser.id;
          player.role = authUser.role;
          player.name = authUser.username;
          player.avatar = authUser.avatar;
          player.equippedSkinId = authUser.equippedSkinId;
          player.equippedSkin = authUser.equippedSkinId
            ? getSkinById(authUser.equippedSkinId)
            : null;
          brManager.syncPlayerCosmetics(player);
          broadcast({ type: 'player:updated', player });
          sendTo(id, { type: 'user:synced', user: authUser });
          sendTo(id, { type: 'skins:updated', skins: listSkinsForUser(authUser.id) });
          break;
        }
        case 'player:join': {
          if (!player.userId) {
            player.name = sanitizeText(msg.name, 20, player.name);
          }
          player.avatar = sanitizeAvatar(msg.avatar);
          brManager.syncPlayerCosmetics(player);
          broadcast({ type: 'player:updated', player });
          break;
        }
        case 'player:move': {
          player.x = clampNum(msg.x, -120, 120, player.x);
          player.y = clampNum(msg.y, -1, 45, player.y);
          player.z = clampNum(msg.z, -120, 120, player.z);
          player.rotationY = clampNum(msg.rotationY, -Math.PI * 4, Math.PI * 4, player.rotationY);
          player.animState = VALID_ANIM_STATES.has(msg.animState)
            ? msg.animState
            : 'idle';
          player.zone = sanitizeText(msg.zone, 32, 'Central Plaza');
          if (player.mode === 'br') {
            brManager.syncPlayerPosition(id, player.x, player.y, player.z, player.rotationY);
            const brC = brManager.getState().combatants[id];
            player.brGliding = Boolean(brC?.gliding);
            player.brWeaponColor = brC?.weapons[brC.activeWeaponIdx]?.color ?? null;
          } else {
            player.brGliding = false;
            player.brWeaponColor = null;
          }
          broadcast({ type: 'player:updated', player }, id);
          break;
        }
        case 'player:avatar': {
          if (!player.userId) {
            player.name = sanitizeText(msg.name, 20, player.name);
          }
          player.avatar = sanitizeAvatar(msg.avatar);
          if (player.userId) {
            updateUserAvatarInDb(player.userId, player.avatar);
          }
          brManager.syncPlayerCosmetics(player);
          broadcast({ type: 'player:updated', player });
          break;
        }
        case 'player:emote': {
          const emote = VALID_EMOTES.has(msg.emote) ? msg.emote : 'none';
          player.emote = emote;
          player.emoteTimestamp = Date.now();
          brManager.syncPlayerCosmetics(player);
          broadcast({ type: 'player:updated', player });
          break;
        }
        case 'player:voice_status': {
          player.micEnabled = Boolean(msg.micEnabled);
          player.isSpeaking = Boolean(msg.isSpeaking) && player.micEnabled;
          broadcast({ type: 'player:updated', player }, id);
          break;
        }
        case 'chat:send': {
          const text = sanitizeText(msg.text, 180);
          if (!text && !msg.sharedVideoId) return;

          // Admin /give <username> <item> command for queuing next-chest loot
          if (text.toLowerCase().startsWith('/give')) {
            if (player.role !== 'owner') {
              sendTo(id, {
                type: 'system:toast',
                text: 'Only Admins / Owners can use /give commands.',
                kind: 'warn',
              });
              return;
            }
            const parts = text.trim().split(/\s+/);
            if (parts.length < 3) {
              sendTo(id, {
                type: 'system:toast',
                text: 'Usage: /give <username> <item> (e.g. /give heowner itemshoptoken)',
                kind: 'warn',
              });
              return;
            }
            const targetArg = parts[1];
            const itemArg = parts.slice(2).join(' ');
            const resolved = resolveAdminGiveItem(itemArg);
            if (!resolved) {
              sendTo(id, {
                type: 'system:toast',
                text: `Unknown item "${itemArg}". Try itemshoptoken, silverskin, espresso, ramen, or 500cbucks.`,
                kind: 'warn',
              });
              return;
            }

            const dbUser = findUserByUsername(targetArg);
            const onlineMatch = Array.from(players.values()).find(
              (p) => p.name.toLowerCase() === targetArg.toLowerCase(),
            );
            const canonicalTarget = dbUser?.username || onlineMatch?.name;
            if (!canonicalTarget) {
              sendTo(id, {
                type: 'system:toast',
                text: `Player "${targetArg}" was not found.`,
                kind: 'warn',
              });
              return;
            }

            queuePendingChestGift({
              targetUsername: canonicalTarget,
              giftType: resolved.giftType,
              giftRef: resolved.giftRef,
              giftLabel: resolved.giftLabel,
              amount: resolved.amount,
              grantedBy: player.name,
            });

            sendTo(id, {
              type: 'system:toast',
              text: `Queued ${resolved.giftLabel} on ${canonicalTarget}'s next chest!`,
              kind: 'success',
            });

            for (const [sid, p] of players.entries()) {
              if (p.name.toLowerCase() === canonicalTarget.toLowerCase() && sid !== id) {
                sendTo(sid, {
                  type: 'system:toast',
                  text: `Admin ${player.name} queued ${resolved.giftLabel} inside your next chest!`,
                  kind: 'info',
                });
              }
            }

            const logEntry = insertActivityLog({
              channelType: 'public_chat',
              senderId: player.userId || id,
              senderName: player.name,
              contextLabel: 'Admin /give',
              content: `/give ${canonicalTarget} ${resolved.giftLabel}`,
            });
            broadcastToOwners({ type: 'owner:activity_log', entry: logEntry });
            return;
          }

          const sharedVideo = msg.sharedVideoId
            ? videos.find((v) => v.id === msg.sharedVideoId)
            : undefined;
          const finalContent =
            text || (sharedVideo ? `Shared "${sharedVideo.title}"` : '');

          const recipient = msg.recipientPlayerId
            ? players.get(msg.recipientPlayerId)
            : undefined;

          if (recipient && recipient.id !== id) {
            // Private Direct Message
            const dmMsg: ChatMessage = {
              id: crypto.randomUUID().slice(0, 10),
              playerId: id,
              playerName: player.name,
              text: finalContent,
              timestamp: Date.now(),
              sharedVideoId: sharedVideo?.id,
              sharedVideoTitle: sharedVideo?.title,
              isDm: true,
              recipientId: recipient.id,
              recipientName: recipient.name,
            };
            sendTo(id, { type: 'chat:message', message: dmMsg });
            sendTo(recipient.id, { type: 'chat:message', message: dmMsg });

            const logEntry = insertActivityLog({
              channelType: 'dm',
              senderId: player.userId || id,
              senderName: player.name,
              recipientId: recipient.userId || recipient.id,
              recipientName: recipient.name,
              contextLabel: `DM to ${recipient.name}`,
              content: finalContent,
            });
            broadcastToOwners({ type: 'owner:activity_log', entry: logEntry });
            break;
          }

          const chatMsg: ChatMessage = {
            id: crypto.randomUUID().slice(0, 10),
            playerId: id,
            playerName: player.name,
            text: finalContent,
            timestamp: Date.now(),
            sharedVideoId: sharedVideo?.id,
            sharedVideoTitle: sharedVideo?.title,
          };

          chatHistory.push(chatMsg);
          if (chatHistory.length > 60) {
            chatHistory.splice(0, chatHistory.length - 60);
          }
          broadcast({ type: 'chat:message', message: chatMsg });

          const logEntry = insertActivityLog({
            channelType: 'public_chat',
            senderId: player.userId || id,
            senderName: player.name,
            contextLabel: player.zone || 'Central Plaza',
            content: finalContent,
          });
          broadcastToOwners({ type: 'owner:activity_log', entry: logEntry });
          break;
        }
        case 'video:like': {
          const video = videos.find((v) => v.id === msg.videoId);
          if (!video) return;
          video.likes += 1;
          broadcast({ type: 'video:updated', video });
          break;
        }
        case 'video:comment': {
          const video = videos.find((v) => v.id === msg.videoId);
          const text = sanitizeText(msg.text, 160);
          if (!video || !text) return;
          video.comments.push({
            id: crypto.randomUUID().slice(0, 10),
            author: player.name,
            text,
            timestamp: Date.now(),
          });
          if (video.comments.length > 50) {
            video.comments.splice(0, video.comments.length - 50);
          }
          broadcast({ type: 'video:updated', video });

          const logEntry = insertActivityLog({
            channelType: 'video_comment',
            senderId: player.userId || id,
            senderName: player.name,
            contextLabel: video.title,
            content: text,
          });
          broadcastToOwners({ type: 'owner:activity_log', entry: logEntry });
          break;
        }
        case 'video:share': {
          const video = videos.find((v) => v.id === msg.videoId);
          if (!video) return;
          video.shares += 1;
          broadcast({ type: 'video:updated', video });
          break;
        }
        case 'watch:select': {
          const video = videos.find((v) => v.id === msg.videoId);
          if (!video) return;
          watchTogether.videoId = video.id;
          watchTogether.isPlaying = true;
          watchTogether.startedAt = Date.now();
          watchTogether.djName = player.name;
          broadcast({ type: 'watch:updated', watchTogether });
          break;
        }
        case 'watch:toggle': {
          watchTogether.isPlaying = Boolean(msg.isPlaying);
          if (watchTogether.isPlaying) {
            watchTogether.startedAt = Date.now();
          }
          broadcast({ type: 'watch:updated', watchTogether });
          break;
        }
        case 'chest:open': {
          const chest = chests.find((c) => c.id === msg.chestId);
          if (!chest || !chest.active) return;
          const dist = Math.hypot(player.x - chest.x, player.z - chest.z);
          if (dist > 6.5) return;

          chest.active = false;
          chest.respawnAt = Date.now() + 45_000;
          chest.lastOpenedBy = player.name;

          let totalCbucks =
            chest.tier === 'epic'
              ? 240 + Math.floor(Math.random() * 150)
              : chest.tier === 'rare'
                ? 130 + Math.floor(Math.random() * 80)
                : 65 + Math.floor(Math.random() * 50);

          const droppedSkins: string[] = [];
          const droppedItems: string[] = [];
          const giftNotes: string[] = [];

          // 10% chance for All-Silver Skin ("Chrome Silver")
          const rolledSilverSkin = Math.random() < 0.10;
          // 1% chance for Item Shop Token
          const rolledShopToken = Math.random() < 0.01;
          // Secondary snack drop on rare/epic chests
          const rolledSnack = chest.tier !== 'common' && Math.random() < 0.45;

          const pendingGifts = claimPendingChestGifts(player.name);

          if (player.userId) {
            if (rolledSilverSkin) {
              if (grantSkinToUserFree(player.userId, 'skin-chrome-silver')) {
                droppedSkins.push('Chrome Silver');
              }
            }
            if (rolledShopToken) {
              grantConsumableToUser(player.userId, 'item-shop-token', 1);
              droppedItems.push('Item Shop Token (1% Rare!)');
            } else if (rolledSnack) {
              const snackId = chest.tier === 'epic' ? 'item-nitro-fizz' : 'item-donut';
              const snackName = snackId === 'item-nitro-fizz' ? 'Nitro Energy Fizz' : 'Glazed City Donut';
              grantConsumableToUser(player.userId, snackId, 1);
              droppedItems.push(snackName);
            }

            // Deliver any queued Admin /give gifts on this chest
            for (const g of pendingGifts) {
              if (g.giftType === 'item') {
                grantConsumableToUser(player.userId, g.giftRef, g.amount);
                droppedItems.push(g.giftLabel);
              } else if (g.giftType === 'skin') {
                if (grantSkinToUserFree(player.userId, g.giftRef)) {
                  droppedSkins.push(g.giftLabel);
                }
              } else if (g.giftType === 'cbucks') {
                totalCbucks += g.amount;
              }
              giftNotes.push(`Admin gift: ${g.giftLabel}`);
            }

            const adj = adjustUserCbucks({
              userId: player.userId,
              delta: totalCbucks,
              reason: `Opened ${chest.tier} chest (${chest.zone})`,
              actorId: 'system',
            });
            if (adj) {
              const fresh = findUserById(player.userId);
              if (fresh) {
                const authU = toAuthUser(fresh);
                sendTo(id, { type: 'wallet:updated', userId: authU.id, cbucks: authU.cbucks });
                sendTo(id, { type: 'user:synced', user: authU });
              }
            }
          } else {
            if (rolledSilverSkin) droppedSkins.push('Chrome Silver (Sign in to save)');
            if (rolledShopToken) droppedItems.push('Item Shop Token (Sign in to save)');
            for (const g of pendingGifts) {
              giftNotes.push(`${g.giftLabel} (Sign in to claim)`);
            }
          }

          broadcast({ type: 'chests:sync', chests });
          broadcast({
            type: 'chest:reward',
            chestId: chest.id,
            tier: chest.tier,
            cbucks: totalCbucks,
            skinName: droppedSkins.length > 0 ? droppedSkins.join(', ') : undefined,
            itemName: droppedItems.length > 0 ? droppedItems.join(', ') : undefined,
            bonusNote: giftNotes.length > 0 ? giftNotes.join(' · ') : undefined,
            openerName: player.name,
          });
          break;
        }
        case 'vehicle:enter': {
          const vehicle = vehicles.get(msg.vehicleId);
          if (!vehicle || vehicle.driverId) return;
          releaseDriverVehicle(id);
          vehicle.driverId = id;
          vehicle.driverName = player.name;
          player.vehicleId = vehicle.id;
          player.animState = 'drive';
          broadcast({ type: 'vehicle:updated', vehicle });
          broadcast({ type: 'player:updated', player });
          break;
        }
        case 'vehicle:exit': {
          releaseDriverVehicle(id);
          player.vehicleId = null;
          player.animState = 'idle';
          broadcast({ type: 'player:updated', player });
          break;
        }
        case 'vehicle:move': {
          const vehicle = vehicles.get(msg.vehicleId);
          if (!vehicle || vehicle.driverId !== id) return;
          vehicle.x = clampNum(msg.x, -112, 112, vehicle.x);
          vehicle.y = clampNum(msg.y, 0, 10, vehicle.y);
          vehicle.z = clampNum(msg.z, -112, 112, vehicle.z);
          vehicle.rotationY = clampNum(msg.rotationY, -Math.PI * 4, Math.PI * 4, vehicle.rotationY);
          vehicle.speed = clampNum(msg.speed, -20, 35, 0);
          vehicle.fuel = clampNum(msg.fuel, 0, 100, vehicle.fuel);
          player.x = vehicle.x;
          player.y = vehicle.y + 0.4;
          player.z = vehicle.z;
          player.rotationY = vehicle.rotationY;
          player.animState = 'drive';
          broadcast({ type: 'vehicle:updated', vehicle }, id);
          broadcast({ type: 'player:updated', player }, id);
          break;
        }
        case 'vehicle:refuel': {
          const vehicle = vehicles.get(msg.vehicleId);
          if (!vehicle) return;
          const nearStation = Math.hypot(vehicle.x - 68, vehicle.z - -54) <= 22;
          if (!nearStation) return;

          if (player.userId && player.role !== 'owner') {
            const u = findUserById(player.userId);
            if (!u || u.cbucks < 20) {
              sendTo(id, {
                type: 'system:toast',
                text: 'Need 20 CBucks to refuel at Pulse Fuel Station',
                kind: 'warn',
              });
              return;
            }
            const adj = adjustUserCbucks({
              userId: player.userId,
              delta: -20,
              reason: `Refueled ${vehicle.name}`,
              actorId: player.userId,
            });
            if (adj) {
              const fresh = toAuthUser(adj.user);
              sendTo(id, { type: 'wallet:updated', userId: fresh.id, cbucks: fresh.cbucks });
              sendTo(id, { type: 'user:synced', user: fresh });
            }
          }
          vehicle.fuel = 100;
          broadcast({ type: 'vehicle:updated', vehicle });
          sendTo(id, {
            type: 'system:toast',
            text: `${vehicle.name} refueled to 100%!`,
            kind: 'success',
          });
          break;
        }
        case 'mode:switch': {
          const nextMode = msg.mode === 'br' ? 'br' : 'city';
          if (player.mode !== nextMode) {
            player.mode = nextMode;
            if (nextMode === 'city') {
              brManager.leaveQueue(id);
              player.brGliding = false;
              player.brWeaponColor = null;
              player.x = 0;
              player.y = 0;
              player.z = 7.5;
            } else {
              releaseDriverVehicle(id);
              brManager.joinQueue(id);
            }
            broadcast({ type: 'player:updated', player });
            sendTo(id, { type: 'br:state', state: brManager.getState() });
          }
          break;
        }
        case 'br:queue_join': {
          player.mode = 'br';
          releaseDriverVehicle(id);
          brManager.joinQueue(id);
          broadcast({ type: 'player:updated', player });
          break;
        }
        case 'br:queue_leave': {
          brManager.leaveQueue(id);
          player.mode = 'city';
          player.brGliding = false;
          player.brWeaponColor = null;
          broadcast({ type: 'player:updated', player });
          break;
        }
        case 'br:start_now': {
          player.mode = 'br';
          releaseDriverVehicle(id);
          brManager.startNow(id);
          broadcast({ type: 'player:updated', player });
          break;
        }
        case 'br:chest_open': {
          if (player.mode !== 'br') return;
          const res = brManager.openChest(id, msg.chestId);
          if (!res.ok && res.error) {
            sendTo(id, { type: 'system:toast', text: res.error, kind: 'warn' });
          }
          break;
        }
        case 'br:loot_pickup': {
          if (player.mode !== 'br') return;
          brManager.pickupFloorLoot(id, msg.lootId);
          break;
        }
        case 'br:select_weapon': {
          if (player.mode !== 'br') return;
          brManager.selectWeapon(id, Number(msg.slotIdx));
          break;
        }
        case 'br:use_med': {
          if (player.mode !== 'br') return;
          brManager.useMed(id, msg.medId);
          break;
        }
        case 'br:shoot': {
          if (player.mode !== 'br') return;
          brManager.handleShoot(
            id,
            clampNum(msg.originX, -130, 130, player.x),
            clampNum(msg.originY, -5, 60, player.y + 1.3),
            clampNum(msg.originZ, -130, 130, player.z),
            clampNum(msg.dirX, -10, 10, 0),
            clampNum(msg.dirY, -10, 10, 0),
            clampNum(msg.dirZ, -10, 10, 1),
          );
          break;
        }
        case 'rtc:signal': {
          if (typeof msg.targetId !== 'string' || !sockets.has(msg.targetId)) {
            return;
          }
          sendTo(msg.targetId, {
            type: 'rtc:signal',
            fromId: id,
            payload: msg.payload,
          });
          break;
        }
      }
    });

    ws.on('close', () => {
      brManager.leaveQueue(id);
      releaseDriverVehicle(id);
      sockets.delete(id);
      players.delete(id);
      broadcast({ type: 'player:left', id });
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PulseCity server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PulseCity server:', err);
  process.exit(1);
});
