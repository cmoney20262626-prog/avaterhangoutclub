import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AccountStatus,
  ActivityChannelType,
  ActivityLogEntry,
  AdminUserRecord,
  AuthUser,
  AvatarConfig,
  CBucksTransaction,
  ConsumableItem,
  FriendRecord,
  FriendSearchUser,
  GiftCardRecord,
  GiftCardRewardType,
  HouseAccessMode,
  HouseListing,
  InventoryEntry,
  SkinAssetType,
  SkinItem,
  UserRole,
} from '../shared/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'pulsecity.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  skinTone: '#e0ac69',
  hairStyle: 'fade',
  hairColor: '#1f2937',
  outfitColor: '#0ea5e9',
  accentColor: '#f59e0b',
  accessory: 'headphones',
};

export function initDatabase(): void {
  db.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('owner', 'player')),
      cbucks INTEGER NOT NULL DEFAULT 250,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'banned')),
      ban_reason TEXT,
      equipped_skin_id TEXT,
      avatar_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      last_seen INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cbucks_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      amount INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      reason TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS skins (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price_cbucks INTEGER NOT NULL DEFAULT 0,
      owner_only INTEGER NOT NULL DEFAULT 0,
      asset_type TEXT NOT NULL CHECK (asset_type IN ('glb', 'gltf', 'obj', 'fbx', 'stl', 'ply', 'texture', 'preset')),
      file_url TEXT,
      texture_url TEXT,
      preset_style TEXT,
      preview_color TEXT NOT NULL,
      rotation_offset_deg REAL NOT NULL DEFAULT 0,
      published INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_unlocked_skins (
      user_id TEXT NOT NULL,
      skin_id TEXT NOT NULL,
      unlocked_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, skin_id)
    );

    CREATE TABLE IF NOT EXISTS message_logs (
      id TEXT PRIMARY KEY,
      channel_type TEXT NOT NULL CHECK (channel_type IN ('public_chat', 'dm', 'video_comment')),
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      recipient_id TEXT,
      recipient_name TEXT,
      context_label TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS houses (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      district TEXT NOT NULL,
      description TEXT NOT NULL,
      price_cbucks INTEGER NOT NULL,
      x REAL NOT NULL,
      y REAL NOT NULL,
      z REAL NOT NULL,
      door_x REAL NOT NULL,
      door_z REAL NOT NULL,
      facing_yaw REAL NOT NULL,
      accent_color TEXT NOT NULL,
      owner_id TEXT,
      owner_name TEXT,
      access_mode TEXT NOT NULL DEFAULT 'public' CHECK (access_mode IN ('public', 'friends', 'locked')),
      purchased_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS friendships (
      id TEXT PRIMARY KEY,
      user_a TEXT NOT NULL,
      user_b TEXT NOT NULL,
      requester_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
      created_at INTEGER NOT NULL,
      UNIQUE (user_a, user_b)
    );

    CREATE TABLE IF NOT EXISTS user_inventory (
      user_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, item_id)
    );

    CREATE TABLE IF NOT EXISTS gift_cards (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      creator_id TEXT NOT NULL,
      creator_name TEXT NOT NULL,
      recipient_username TEXT,
      reward_type TEXT NOT NULL CHECK (reward_type IN ('cbucks', 'skin', 'vip_perk')),
      cbucks_amount INTEGER NOT NULL DEFAULT 0,
      skin_id TEXT,
      skin_name TEXT,
      perk_label TEXT,
      cost_paid INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'redeemed', 'revoked')),
      redeemed_by TEXT,
      redeemed_by_name TEXT,
      redeemed_at INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pending_chest_gifts (
      id TEXT PRIMARY KEY,
      target_username TEXT NOT NULL,
      gift_type TEXT NOT NULL CHECK (gift_type IN ('item', 'skin', 'cbucks')),
      gift_ref TEXT NOT NULL,
      gift_label TEXT NOT NULL,
      amount INTEGER NOT NULL DEFAULT 1,
      granted_by TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_message_logs_created ON message_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tx_user ON cbucks_transactions(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_gift_cards_code ON gift_cards(code);
    CREATE INDEX IF NOT EXISTS idx_pending_gifts_target ON pending_chest_gifts(LOWER(target_username));
  `);

  // Safe column migrations for Battle Royale XP & match stats
  const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  const colNames = new Set(userCols.map((c) => c.name));
  if (!colNames.has('xp')) {
    db.exec('ALTER TABLE users ADD COLUMN xp INTEGER NOT NULL DEFAULT 0');
  }
  if (!colNames.has('br_wins')) {
    db.exec('ALTER TABLE users ADD COLUMN br_wins INTEGER NOT NULL DEFAULT 0');
  }
  if (!colNames.has('br_kills')) {
    db.exec('ALTER TABLE users ADD COLUMN br_kills INTEGER NOT NULL DEFAULT 0');
  }

  // Safe migration for skins table (expand asset_type CHECK & add texture_url / rotation_offset_deg)
  const skinSchemaRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'skins'")
    .get() as { sql?: string } | undefined;
  if (skinSchemaRow?.sql && !skinSchemaRow.sql.includes("'obj'")) {
    db.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE skins_new (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        price_cbucks INTEGER NOT NULL DEFAULT 0,
        owner_only INTEGER NOT NULL DEFAULT 0,
        asset_type TEXT NOT NULL CHECK (asset_type IN ('glb', 'gltf', 'obj', 'fbx', 'stl', 'ply', 'texture', 'preset')),
        file_url TEXT,
        texture_url TEXT,
        preset_style TEXT,
        preview_color TEXT NOT NULL,
        rotation_offset_deg REAL NOT NULL DEFAULT 0,
        published INTEGER NOT NULL DEFAULT 1,
        created_by TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      INSERT INTO skins_new (id, name, description, price_cbucks, owner_only, asset_type, file_url, preset_style, preview_color, published, created_by, created_at)
      SELECT id, name, description, price_cbucks, owner_only, asset_type, file_url, preset_style, preview_color, published, created_by, created_at FROM skins;
      DROP TABLE skins;
      ALTER TABLE skins_new RENAME TO skins;
      COMMIT;
    `);
  } else {
    const skinCols = db.prepare('PRAGMA table_info(skins)').all() as Array<{ name: string }>;
    const skinColNames = new Set(skinCols.map((c) => c.name));
    if (!skinColNames.has('texture_url')) {
      db.exec('ALTER TABLE skins ADD COLUMN texture_url TEXT');
    }
    if (!skinColNames.has('rotation_offset_deg')) {
      db.exec('ALTER TABLE skins ADD COLUMN rotation_offset_deg REAL NOT NULL DEFAULT 0');
    }
  }

  seedStarterSkins();
  seedStarterHouses();
  ensureOwnerGoldSkinEquipped();
}

function ensureOwnerGoldSkinEquipped(): void {
  const owners = db
    .prepare("SELECT id, equipped_skin_id FROM users WHERE role = 'owner'")
    .all() as Array<{ id: string; equipped_skin_id: string | null }>;
  const now = Date.now();
  for (const owner of owners) {
    db.prepare(`
      INSERT OR IGNORE INTO user_unlocked_skins (user_id, skin_id, unlocked_at)
      VALUES (?, 'skin-golden-sovereign', ?)
    `).run(owner.id, now);
    if (!owner.equipped_skin_id) {
      db.prepare("UPDATE users SET equipped_skin_id = 'skin-golden-sovereign' WHERE id = ?").run(owner.id);
    }
  }
}

function seedStarterSkins(): void {
  const insert = db.prepare(`
    INSERT OR IGNORE INTO skins (id, name, description, price_cbucks, owner_only, asset_type, file_url, preset_style, preview_color, published, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const now = Date.now();
  insert.run(
    'skin-cyber-knight',
    'Cyber Sentinel',
    'Armored neon exo-suit with glowing cyan visor and chrome pauldrons.',
    150,
    0,
    'preset',
    null,
    'cyber_sentinel',
    '#06b6d4',
    1,
    'system',
    now - 4000,
  );
  insert.run(
    'skin-holo-dj',
    'Prism DJ Rig',
    'Iridescent magenta stage jacket with dual neon halo emitter.',
    300,
    0,
    'preset',
    null,
    'prism_dj',
    '#ec4899',
    1,
    'system',
    now - 3000,
  );
  insert.run(
    'skin-chrome-silver',
    'Chrome Silver',
    'All-silver liquid-metal skin with mirror-polished armor from head to toe. (10% Chest Drop)',
    1000,
    0,
    'preset',
    null,
    'all_silver',
    '#e2e8f0',
    1,
    'system',
    now - 2000,
  );
  insert.run(
    'skin-golden-sovereign',
    'Golden Sovereign',
    'Owner-exclusive all-gold angel skin with golden angel wings, golden halo, and royal crown.',
    0,
    1,
    'preset',
    null,
    'golden_sovereign',
    '#fbbf24',
    1,
    'system',
    now - 1000,
  );
  db.prepare(
    `UPDATE skins SET description = ? WHERE id = 'skin-golden-sovereign'`,
  ).run('Owner-exclusive all-gold angel skin with golden angel wings, golden halo, and royal crown.');
}

interface RawUserRow {
  id: string;
  username: string;
  password_hash: string;
  role: UserRole;
  cbucks: number;
  xp: number;
  br_wins: number;
  br_kills: number;
  status: AccountStatus;
  ban_reason: string | null;
  equipped_skin_id: string | null;
  avatar_json: string;
  created_at: number;
  last_seen: number;
}

interface RawSkinRow {
  id: string;
  name: string;
  description: string;
  price_cbucks: number;
  owner_only: number;
  asset_type: SkinAssetType;
  file_url: string | null;
  texture_url?: string | null;
  preset_style: string | null;
  preview_color: string;
  rotation_offset_deg?: number;
  published: number;
  created_by: string;
  created_at: number;
}

function mapSkin(row: RawSkinRow): SkinItem {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    priceCbucks: row.price_cbucks,
    ownerOnly: row.owner_only === 1,
    assetType: row.asset_type,
    fileUrl: row.file_url,
    textureUrl: row.texture_url ?? null,
    presetStyle: row.preset_style,
    previewColor: row.preview_color,
    rotationOffsetDeg: Number(row.rotation_offset_deg ?? 0),
    published: row.published === 1,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

export function getUnlockedSkinIds(userId: string): string[] {
  const rows = db
    .prepare('SELECT skin_id FROM user_unlocked_skins WHERE user_id = ?')
    .all(userId) as Array<{ skin_id: string }>;
  return rows.map((r) => r.skin_id);
}

export function toAuthUser(row: RawUserRow): AuthUser {
  let avatar = DEFAULT_AVATAR_CONFIG;
  try {
    avatar = JSON.parse(row.avatar_json) as AvatarConfig;
  } catch {
    avatar = DEFAULT_AVATAR_CONFIG;
  }
  const xp = Number(row.xp ?? 0);
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    cbucks: row.cbucks,
    xp,
    level: Math.floor(xp / 250) + 1,
    brWins: Number(row.br_wins ?? 0),
    brKills: Number(row.br_kills ?? 0),
    status: row.status,
    equippedSkinId: row.equipped_skin_id,
    unlockedSkinIds: getUnlockedSkinIds(row.id),
    avatar,
  };
}

export function hasOwnerAccount(): boolean {
  const row = db
    .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'owner'")
    .get() as { cnt: number };
  return row.cnt > 0;
}

export function findUserById(id: string): RawUserRow | null {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as
    | RawUserRow
    | undefined;
  return row ?? null;
}

export function findUserByUsername(username: string): RawUserRow | null {
  const row = db
    .prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)')
    .get(username) as RawUserRow | undefined;
  return row ?? null;
}

export function createUserAccount(params: {
  username: string;
  passwordHash: string;
  role: UserRole;
  avatar?: AvatarConfig;
}): AuthUser {
  const id = `usr_${crypto.randomUUID().slice(0, 10)}`;
  const now = Date.now();
  const initialCbucks = params.role === 'owner' ? 5000 : 250;
  const avatarJson = JSON.stringify(params.avatar ?? DEFAULT_AVATAR_CONFIG);

  const initialEquippedSkin = params.role === 'owner' ? 'skin-golden-sovereign' : null;

  db.prepare(`
    INSERT INTO users (id, username, password_hash, role, cbucks, status, ban_reason, equipped_skin_id, avatar_json, created_at, last_seen)
    VALUES (?, ?, ?, ?, ?, 'active', NULL, ?, ?, ?, ?)
  `).run(id, params.username, params.passwordHash, params.role, initialCbucks, initialEquippedSkin, avatarJson, now, now);

  if (params.role === 'owner') {
    db.prepare(`
      INSERT OR IGNORE INTO user_unlocked_skins (user_id, skin_id, unlocked_at)
      VALUES (?, 'skin-golden-sovereign', ?)
    `).run(id, now);
  }

  const row = findUserById(id)!;
  return toAuthUser(row);
}

export function updateUserLastSeen(userId: string): void {
  db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(Date.now(), userId);
}

export function updateUserAvatarInDb(userId: string, avatar: AvatarConfig): void {
  db.prepare('UPDATE users SET avatar_json = ? WHERE id = ?').run(
    JSON.stringify(avatar),
    userId,
  );
}

export function searchUsersAdmin(
  query: string,
  onlineUserIds: ReadonlySet<string>,
): AdminUserRecord[] {
  const trimmed = query.trim();
  const rows = trimmed
    ? (db
        .prepare(
          `SELECT * FROM users WHERE LOWER(username) LIKE LOWER(?) OR LOWER(id) LIKE LOWER(?) ORDER BY last_seen DESC LIMIT 100`,
        )
        .all(`%${trimmed}%`, `%${trimmed}%`) as unknown as RawUserRow[])
    : (db
        .prepare('SELECT * FROM users ORDER BY last_seen DESC LIMIT 100')
        .all() as unknown as RawUserRow[]);

  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    role: r.role,
    cbucks: r.cbucks,
    status: r.status,
    banReason: r.ban_reason,
    equippedSkinId: r.equipped_skin_id,
    createdAt: r.created_at,
    lastSeen: r.last_seen,
    isOnline: onlineUserIds.has(r.id),
  }));
}

export function setUserBanStatus(
  userId: string,
  status: AccountStatus,
  banReason: string | null,
): RawUserRow | null {
  db.prepare('UPDATE users SET status = ?, ban_reason = ? WHERE id = ?').run(
    status,
    status === 'banned' ? banReason || 'Violated community guidelines' : null,
    userId,
  );
  return findUserById(userId);
}

export function resetUserAccountStatus(userId: string): RawUserRow | null {
  db.prepare(`
    UPDATE users
    SET status = 'active', ban_reason = NULL, cbucks = 250, equipped_skin_id = NULL, avatar_json = ?
    WHERE id = ?
  `).run(JSON.stringify(DEFAULT_AVATAR_CONFIG), userId);
  return findUserById(userId);
}

export function adjustUserCbucks(params: {
  userId: string;
  delta: number;
  reason: string;
  actorId: string;
}): { user: RawUserRow; tx: CBucksTransaction } | null {
  const existing = findUserById(params.userId);
  if (!existing) return null;

  const nextBalance = Math.max(0, existing.cbucks + Math.trunc(params.delta));
  const actualDelta = nextBalance - existing.cbucks;
  const txId = `tx_${crypto.randomUUID().slice(0, 10)}`;
  const now = Date.now();

  db.prepare('UPDATE users SET cbucks = ? WHERE id = ?').run(nextBalance, params.userId);
  db.prepare(`
    INSERT INTO cbucks_transactions (id, user_id, username, amount, balance_after, reason, actor_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(txId, existing.id, existing.username, actualDelta, nextBalance, params.reason, params.actorId, now);

  const updated = findUserById(params.userId)!;
  return {
    user: updated,
    tx: {
      id: txId,
      userId: existing.id,
      username: existing.username,
      amount: actualDelta,
      balanceAfter: nextBalance,
      reason: params.reason,
      actorId: params.actorId,
      createdAt: now,
    },
  };
}

export function getRecentCbucksTransactions(limit = 50): CBucksTransaction[] {
  const rows = db
    .prepare('SELECT * FROM cbucks_transactions ORDER BY created_at DESC LIMIT ?')
    .all(limit) as Array<{
    id: string;
    user_id: string;
    username: string;
    amount: number;
    balance_after: number;
    reason: string;
    actor_id: string;
    created_at: number;
  }>;
  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    username: r.username,
    amount: r.amount,
    balanceAfter: r.balance_after,
    reason: r.reason,
    actorId: r.actor_id,
    createdAt: r.created_at,
  }));
}

export function listAllSkins(includeUnpublished = false): SkinItem[] {
  const rows = (
    includeUnpublished
      ? db.prepare('SELECT * FROM skins ORDER BY created_at DESC').all()
      : db.prepare('SELECT * FROM skins WHERE published = 1 ORDER BY created_at DESC').all()
  ) as unknown as RawSkinRow[];
  return rows.map(mapSkin);
}

export function listSkinsForUser(userId?: string | null): SkinItem[] {
  if (!userId) return listAllSkins(false);
  const rows = db
    .prepare('SELECT * FROM skins WHERE published = 1 OR created_by = ? ORDER BY created_at DESC')
    .all(userId) as unknown as RawSkinRow[];
  return rows.map(mapSkin);
}

export function getSkinById(skinId: string): SkinItem | null {
  const row = db.prepare('SELECT * FROM skins WHERE id = ?').get(skinId) as
    | RawSkinRow
    | undefined;
  return row ? mapSkin(row) : null;
}

export function createSkinRecord(params: {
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
  published?: boolean;
  createdBy: string;
}): SkinItem {
  const id = `skin_${crypto.randomUUID().slice(0, 10)}`;
  const now = Date.now();
  const isPublished = params.published !== false ? 1 : 0;
  const rot = Number.isFinite(params.rotationOffsetDeg) ? Number(params.rotationOffsetDeg) : 0;
  db.prepare(`
    INSERT INTO skins (id, name, description, price_cbucks, owner_only, asset_type, file_url, texture_url, preset_style, preview_color, rotation_offset_deg, published, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.name,
    params.description,
    Math.max(0, Math.trunc(params.priceCbucks)),
    params.ownerOnly ? 1 : 0,
    params.assetType,
    params.fileUrl,
    params.textureUrl ?? null,
    params.presetStyle,
    params.previewColor,
    rot,
    isPublished,
    params.createdBy,
    now,
  );
  return getSkinById(id)!;
}

export function deleteSkinRecord(
  skinId: string,
  requesterId: string,
  requesterRole: UserRole,
): { ok: true; deleted: SkinItem } | { ok: false; error: string } {
  const skin = getSkinById(skinId);
  if (!skin) return { ok: false, error: 'Skin not found' };
  if (skin.createdBy === 'system') {
    return { ok: false, error: 'Starter city skins cannot be deleted' };
  }
  if (skin.createdBy !== requesterId && requesterRole !== 'owner') {
    return { ok: false, error: 'Only the uploader or Owner can delete this skin' };
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('UPDATE users SET equipped_skin_id = NULL WHERE equipped_skin_id = ?').run(skinId);
    db.prepare('DELETE FROM user_unlocked_skins WHERE skin_id = ?').run(skinId);
    db.prepare('DELETE FROM skins WHERE id = ?').run(skinId);
    db.exec('COMMIT');
    return { ok: true, deleted: skin };
  } catch {
    db.exec('ROLLBACK');
    return { ok: false, error: 'Failed to delete skin' };
  }
}

export function unlockSkinForUser(
  userId: string,
  skinId: string,
): { ok: true; user: AuthUser } | { ok: false; error: string } {
  const user = findUserById(userId);
  const skin = getSkinById(skinId);
  if (!user || !skin || !skin.published) {
    return { ok: false, error: 'Skin not found' };
  }
  if (skin.ownerOnly && user.role !== 'owner') {
    return { ok: false, error: 'This skin is Owner-exclusive' };
  }

  const unlocked = getUnlockedSkinIds(userId);
  if (unlocked.includes(skinId)) {
    return { ok: true, user: toAuthUser(user) };
  }

  if (skin.priceCbucks > 0 && user.role !== 'owner') {
    if (user.cbucks < skin.priceCbucks) {
      return { ok: false, error: `Requires ${skin.priceCbucks} CBucks` };
    }
    const res = adjustUserCbucks({
      userId,
      delta: -skin.priceCbucks,
      reason: `Unlocked skin: ${skin.name}`,
      actorId: userId,
    });
    if (!res) return { ok: false, error: 'Failed to deduct CBucks' };
  }

  db.prepare(`
    INSERT OR IGNORE INTO user_unlocked_skins (user_id, skin_id, unlocked_at)
    VALUES (?, ?, ?)
  `).run(userId, skinId, Date.now());

  return { ok: true, user: toAuthUser(findUserById(userId)!) };
}

export function grantSkinToUserFree(userId: string, skinId: string): boolean {
  const user = findUserById(userId);
  const skin = getSkinById(skinId);
  if (!user || !skin) return false;
  if (skin.ownerOnly && user.role !== 'owner') return false;
  db.prepare(`
    INSERT OR IGNORE INTO user_unlocked_skins (user_id, skin_id, unlocked_at)
    VALUES (?, ?, ?)
  `).run(userId, skinId, Date.now());
  return true;
}

export function unlockSkinWithTokenForUser(
  userId: string,
  skinId: string,
): { ok: true; user: AuthUser; inventory: InventoryEntry[] } | { ok: false; error: string } {
  const user = findUserById(userId);
  const skin = getSkinById(skinId);
  if (!user || !skin || !skin.published) {
    return { ok: false, error: 'Skin not found' };
  }
  if (skin.ownerOnly && user.role !== 'owner') {
    return { ok: false, error: 'This skin is Owner-exclusive' };
  }
  const unlocked = getUnlockedSkinIds(userId);
  if (unlocked.includes(skinId)) {
    return { ok: false, error: 'You already own this skin' };
  }

  const row = db
    .prepare("SELECT quantity FROM user_inventory WHERE user_id = ? AND item_id = 'item-shop-token'")
    .get(userId) as { quantity: number } | undefined;
  if (!row || row.quantity < 1) {
    return { ok: false, error: 'You need an Item Shop Token (1% drop from chests)' };
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      "UPDATE user_inventory SET quantity = MAX(0, quantity - 1) WHERE user_id = ? AND item_id = 'item-shop-token'",
    ).run(userId);
    db.prepare(`
      INSERT OR IGNORE INTO user_unlocked_skins (user_id, skin_id, unlocked_at)
      VALUES (?, ?, ?)
    `).run(userId, skinId, Date.now());
    db.exec('COMMIT');
    return {
      ok: true,
      user: toAuthUser(findUserById(userId)!),
      inventory: getUserInventory(userId),
    };
  } catch {
    db.exec('ROLLBACK');
    return { ok: false, error: 'Failed to redeem Item Shop Token' };
  }
}

export function equipSkinForUser(
  userId: string,
  skinId: string | null,
): { ok: true; user: AuthUser; skin: SkinItem | null } | { ok: false; error: string } {
  const user = findUserById(userId);
  if (!user) return { ok: false, error: 'User not found' };

  if (skinId === null) {
    db.prepare('UPDATE users SET equipped_skin_id = NULL WHERE id = ?').run(userId);
    return { ok: true, user: toAuthUser(findUserById(userId)!), skin: null };
  }

  const skin = getSkinById(skinId);
  if (!skin || (!skin.published && skin.createdBy !== userId && user.role !== 'owner')) {
    return { ok: false, error: 'Skin not found' };
  }
  if (skin.ownerOnly && user.role !== 'owner') {
    return { ok: false, error: 'Owner-exclusive skin' };
  }

  const unlocked = getUnlockedSkinIds(userId);
  const canUse =
    user.role === 'owner' ||
    skin.createdBy === userId ||
    skin.priceCbucks === 0 ||
    unlocked.includes(skinId);
  if (!canUse) {
    return { ok: false, error: 'Unlock this skin in the Wardrobe first' };
  }

  if (!unlocked.includes(skinId)) {
    db.prepare(`
      INSERT OR IGNORE INTO user_unlocked_skins (user_id, skin_id, unlocked_at)
      VALUES (?, ?, ?)
    `).run(userId, skinId, Date.now());
  }

  db.prepare('UPDATE users SET equipped_skin_id = ? WHERE id = ?').run(skinId, userId);
  return { ok: true, user: toAuthUser(findUserById(userId)!), skin };
}

export function insertActivityLog(params: {
  channelType: ActivityChannelType;
  senderId: string;
  senderName: string;
  recipientId?: string | null;
  recipientName?: string | null;
  contextLabel: string;
  content: string;
}): ActivityLogEntry {
  const id = `log_${crypto.randomUUID().slice(0, 10)}`;
  const now = Date.now();
  db.prepare(`
    INSERT INTO message_logs (id, channel_type, sender_id, sender_name, recipient_id, recipient_name, context_label, content, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.channelType,
    params.senderId,
    params.senderName,
    params.recipientId ?? null,
    params.recipientName ?? null,
    params.contextLabel,
    params.content,
    now,
  );
  return {
    id,
    channelType: params.channelType,
    senderId: params.senderId,
    senderName: params.senderName,
    recipientId: params.recipientId ?? null,
    recipientName: params.recipientName ?? null,
    contextLabel: params.contextLabel,
    content: params.content,
    createdAt: now,
  };
}

export function getActivityLogs(params: {
  channelType?: string;
  search?: string;
  limit?: number;
}): ActivityLogEntry[] {
  const limit = Math.min(200, Math.max(1, params.limit ?? 100));
  const conditions: string[] = [];
  const args: Array<string | number> = [];

  if (
    params.channelType &&
    ['public_chat', 'dm', 'video_comment'].includes(params.channelType)
  ) {
    conditions.push('channel_type = ?');
    args.push(params.channelType);
  }
  if (params.search && params.search.trim()) {
    const q = `%${params.search.trim()}%`;
    conditions.push(
      '(LOWER(sender_name) LIKE LOWER(?) OR LOWER(content) LIKE LOWER(?) OR LOWER(context_label) LIKE LOWER(?))',
    );
    args.push(q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  args.push(limit);

  const rows = db
    .prepare(`SELECT * FROM message_logs ${whereClause} ORDER BY created_at DESC LIMIT ?`)
    .all(...args) as Array<{
    id: string;
    channel_type: ActivityChannelType;
    sender_id: string;
    sender_name: string;
    recipient_id: string | null;
    recipient_name: string | null;
    context_label: string;
    content: string;
    created_at: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    channelType: r.channel_type,
    senderId: r.sender_id,
    senderName: r.sender_name,
    recipientId: r.recipient_id,
    recipientName: r.recipient_name,
    contextLabel: r.context_label,
    content: r.content,
    createdAt: r.created_at,
  }));
}

// ============================================================================
// BUYABLE HOUSES & PROPERTIES
// ============================================================================

function seedStarterHouses(): void {
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM houses').get() as { cnt: number };
  if (countRow.cnt > 0) return;

  const insert = db.prepare(`
    INSERT INTO houses (id, name, district, description, price_cbucks, x, y, z, door_x, door_z, facing_yaw, accent_color, owner_id, owner_name, access_mode, purchased_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 'public', NULL)
  `);

  const listings: Array<
    [string, string, string, string, number, number, number, number, number, number, number, string]
  > = [
    [
      'house-cottage',
      'Oakridge Cottage',
      'Sunset Hills',
      'Warm timber & brick starter home with open-plan lounge and front porch.',
      400,
      -66,
      0,
      68,
      -66,
      58,
      Math.PI,
      '#f59e0b',
    ],
    [
      'house-loft',
      'Neon Loft Townhouse',
      'Sunset Hills',
      'Sleek urban townhouse with cyan glass fascia and indoor hangout sofa.',
      850,
      -24,
      0,
      68,
      -24,
      58,
      Math.PI,
      '#06b6d4',
    ],
    [
      'house-villa',
      'Palm Villa',
      'Sunset Hills',
      'Spacious modern villa with pink neon patio trim and wide living room.',
      1500,
      24,
      0,
      68,
      24,
      58,
      Math.PI,
      '#ec4899',
    ],
    [
      'house-estate',
      'Skyline Estate',
      'Sunset Hills',
      'Prestige luxury residence overlooking East Avenue with violet accent lighting.',
      2800,
      66,
      0,
      68,
      66,
      58,
      Math.PI,
      '#a855f7',
    ],
    [
      'house-parkview',
      'Parkview Studio',
      'Emerald Park',
      'Cozy studio home steps away from the Emerald Park pond and gazebo.',
      600,
      -68,
      0,
      20,
      -68,
      10,
      Math.PI,
      '#10b981',
    ],
    [
      'house-station',
      'Avenue Residence',
      'Fuel District',
      'Convenient corner loft near Pulse Fuel Gas Station and the Rooftop Deck.',
      750,
      68,
      0,
      20,
      68,
      10,
      Math.PI,
      '#38bdf8',
    ],
  ];

  for (const h of listings) {
    insert.run(...h);
  }
}

interface RawHouseRow {
  id: string;
  name: string;
  district: string;
  description: string;
  price_cbucks: number;
  x: number;
  y: number;
  z: number;
  door_x: number;
  door_z: number;
  facing_yaw: number;
  accent_color: string;
  owner_id: string | null;
  owner_name: string | null;
  access_mode: HouseAccessMode;
  purchased_at: number | null;
}

function mapHouse(r: RawHouseRow): HouseListing {
  return {
    id: r.id,
    name: r.name,
    district: r.district,
    description: r.description,
    priceCbucks: r.price_cbucks,
    x: r.x,
    y: r.y,
    z: r.z,
    doorX: r.door_x,
    doorZ: r.door_z,
    facingYaw: r.facing_yaw,
    accentColor: r.accent_color,
    ownerId: r.owner_id,
    ownerName: r.owner_name,
    accessMode: r.access_mode,
    purchasedAt: r.purchased_at,
  };
}

export function listHouses(): HouseListing[] {
  const rows = db
    .prepare('SELECT * FROM houses ORDER BY price_cbucks ASC')
    .all() as unknown as RawHouseRow[];
  return rows.map(mapHouse);
}

export function getHouseById(houseId: string): HouseListing | null {
  const row = db
    .prepare('SELECT * FROM houses WHERE id = ?')
    .get(houseId) as RawHouseRow | undefined;
  return row ? mapHouse(row) : null;
}

export function buyHouseForUser(
  userId: string,
  houseId: string,
): { ok: true; house: HouseListing; user: AuthUser } | { ok: false; error: string } {
  db.exec('BEGIN IMMEDIATE');
  try {
    const user = findUserById(userId);
    const house = getHouseById(houseId);
    if (!user || !house) {
      db.exec('ROLLBACK');
      return { ok: false, error: 'House or account not found' };
    }
    if (house.ownerId && house.ownerId !== userId) {
      db.exec('ROLLBACK');
      return { ok: false, error: `Already owned by ${house.ownerName}` };
    }
    if (house.ownerId === userId) {
      db.exec('ROLLBACK');
      return { ok: false, error: 'You already own this property' };
    }
    if (user.role !== 'owner' && user.cbucks < house.priceCbucks) {
      db.exec('ROLLBACK');
      return { ok: false, error: `Need ${house.priceCbucks} CBucks to buy ${house.name}` };
    }

    if (user.role !== 'owner' && house.priceCbucks > 0) {
      adjustUserCbucks({
        userId,
        delta: -house.priceCbucks,
        reason: `Purchased house: ${house.name}`,
        actorId: userId,
      });
    }

    const now = Date.now();
    db.prepare(`
      UPDATE houses
      SET owner_id = ?, owner_name = ?, access_mode = 'friends', purchased_at = ?
      WHERE id = ?
    `).run(user.id, user.username, now, houseId);

    db.exec('COMMIT');
    return {
      ok: true,
      house: getHouseById(houseId)!,
      user: toAuthUser(findUserById(userId)!),
    };
  } catch (err) {
    db.exec('ROLLBACK');
    return { ok: false, error: err instanceof Error ? err.message : 'Purchase failed' };
  }
}

export function sellHouseForUser(
  userId: string,
  houseId: string,
): { ok: true; house: HouseListing; user: AuthUser; refund: number } | { ok: false; error: string } {
  db.exec('BEGIN IMMEDIATE');
  try {
    const user = findUserById(userId);
    const house = getHouseById(houseId);
    if (!user || !house) {
      db.exec('ROLLBACK');
      return { ok: false, error: 'House not found' };
    }
    if (house.ownerId !== userId && user.role !== 'owner') {
      db.exec('ROLLBACK');
      return { ok: false, error: 'You do not own this property' };
    }
    const refund = Math.round(house.priceCbucks * 0.75);
    if (house.ownerId && refund > 0) {
      adjustUserCbucks({
        userId: house.ownerId,
        delta: refund,
        reason: `Sold property: ${house.name}`,
        actorId: userId,
      });
    }
    db.prepare(`
      UPDATE houses
      SET owner_id = NULL, owner_name = NULL, access_mode = 'public', purchased_at = NULL
      WHERE id = ?
    `).run(houseId);
    db.exec('COMMIT');
    return {
      ok: true,
      house: getHouseById(houseId)!,
      user: toAuthUser(findUserById(userId)!),
      refund,
    };
  } catch {
    db.exec('ROLLBACK');
    return { ok: false, error: 'Failed to sell property' };
  }
}

export function updateHouseAccessMode(
  userId: string,
  houseId: string,
  accessMode: HouseAccessMode,
): { ok: true; house: HouseListing } | { ok: false; error: string } {
  const house = getHouseById(houseId);
  const user = findUserById(userId);
  if (!house || !user) return { ok: false, error: 'House not found' };
  if (house.ownerId !== userId && user.role !== 'owner') {
    return { ok: false, error: 'Only the homeowner can change door access' };
  }
  db.prepare('UPDATE houses SET access_mode = ? WHERE id = ?').run(accessMode, houseId);
  return { ok: true, house: getHouseById(houseId)! };
}

// ============================================================================
// FRIENDS SYSTEM
// ============================================================================

function orderedPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

export function areUsersFriends(userA: string, userB: string): boolean {
  const [a, b] = orderedPair(userA, userB);
  const row = db
    .prepare("SELECT status FROM friendships WHERE user_a = ? AND user_b = ? AND status = 'accepted'")
    .get(a, b) as { status: string } | undefined;
  return Boolean(row);
}

export function listFriendsForUser(
  userId: string,
  onlineMap: Map<string, { playerId: string; zone: string; x: number; y: number; z: number }>,
): FriendRecord[] {
  const rows = db
    .prepare(
      `SELECT * FROM friendships WHERE user_a = ? OR user_b = ? ORDER BY created_at DESC`,
    )
    .all(userId, userId) as Array<{
    id: string;
    user_a: string;
    user_b: string;
    requester_id: string;
    status: 'pending' | 'accepted';
    created_at: number;
  }>;

  const results: FriendRecord[] = [];
  for (const r of rows) {
    const otherId = r.user_a === userId ? r.user_b : r.user_a;
    const other = findUserById(otherId);
    if (!other) continue;
    const online = onlineMap.get(otherId);
    const derivedStatus: FriendRecord['status'] =
      r.status === 'accepted'
        ? 'accepted'
        : r.requester_id === userId
          ? 'pending_outgoing'
          : 'pending_incoming';
    results.push({
      id: r.id,
      userId: other.id,
      username: other.username,
      status: derivedStatus,
      isOnline: Boolean(online),
      playerId: online?.playerId ?? null,
      zone: online?.zone ?? null,
      x: online?.x,
      y: online?.y,
      z: online?.z,
      createdAt: r.created_at,
    });
  }
  return results;
}

export function searchUsersForFriends(
  currentUserId: string,
  query: string,
  onlineMap: Map<string, { playerId: string; zone: string }>,
): FriendSearchUser[] {
  const trimmed = query.trim();
  const rows = trimmed
    ? (db
        .prepare(
          `SELECT * FROM users WHERE id != ? AND status = 'active' AND LOWER(username) LIKE LOWER(?) ORDER BY last_seen DESC LIMIT 25`,
        )
        .all(currentUserId, `%${trimmed}%`) as unknown as RawUserRow[])
    : (db
        .prepare(
          `SELECT * FROM users WHERE id != ? AND status = 'active' ORDER BY last_seen DESC LIMIT 25`,
        )
        .all(currentUserId) as unknown as RawUserRow[]);

  return rows.map((u) => {
    const [a, b] = orderedPair(currentUserId, u.id);
    const fr = db
      .prepare('SELECT requester_id, status FROM friendships WHERE user_a = ? AND user_b = ?')
      .get(a, b) as { requester_id: string; status: 'pending' | 'accepted' } | undefined;

    let friendshipStatus: FriendSearchUser['friendshipStatus'] = 'none';
    if (fr) {
      if (fr.status === 'accepted') friendshipStatus = 'accepted';
      else if (fr.requester_id === currentUserId) friendshipStatus = 'pending_outgoing';
      else friendshipStatus = 'pending_incoming';
    }
    const online = onlineMap.get(u.id);
    return {
      id: u.id,
      username: u.username,
      role: u.role,
      isOnline: Boolean(online),
      zone: online?.zone ?? null,
      friendshipStatus,
    };
  });
}

export function sendFriendRequest(
  requesterId: string,
  targetUserId: string,
): { ok: true; autoAccepted: boolean; targetUsername: string } | { ok: false; error: string } {
  if (requesterId === targetUserId) {
    return { ok: false, error: 'Cannot add yourself as a friend' };
  }
  const target = findUserById(targetUserId);
  if (!target || target.status === 'banned') {
    return { ok: false, error: 'Player account not found' };
  }
  const [a, b] = orderedPair(requesterId, targetUserId);
  const existing = db
    .prepare('SELECT id, requester_id, status FROM friendships WHERE user_a = ? AND user_b = ?')
    .get(a, b) as { id: string; requester_id: string; status: string } | undefined;

  if (existing) {
    if (existing.status === 'accepted') {
      return { ok: false, error: `Already friends with ${target.username}` };
    }
    if (existing.requester_id !== requesterId) {
      db.prepare("UPDATE friendships SET status = 'accepted' WHERE id = ?").run(existing.id);
      return { ok: true, autoAccepted: true, targetUsername: target.username };
    }
    return { ok: false, error: `Friend request already sent to ${target.username}` };
  }

  const id = `fr_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(`
    INSERT INTO friendships (id, user_a, user_b, requester_id, status, created_at)
    VALUES (?, ?, ?, ?, 'pending', ?)
  `).run(id, a, b, requesterId, Date.now());
  return { ok: true, autoAccepted: false, targetUsername: target.username };
}

export function respondFriendRequest(
  currentUserId: string,
  otherUserId: string,
  accept: boolean,
): { ok: true } | { ok: false; error: string } {
  const [a, b] = orderedPair(currentUserId, otherUserId);
  const existing = db
    .prepare('SELECT id, requester_id, status FROM friendships WHERE user_a = ? AND user_b = ?')
    .get(a, b) as { id: string; requester_id: string; status: string } | undefined;
  if (!existing) return { ok: false, error: 'Friend request not found' };

  if (accept) {
    if (existing.requester_id === currentUserId) {
      return { ok: false, error: 'Waiting for recipient to accept' };
    }
    db.prepare("UPDATE friendships SET status = 'accepted' WHERE id = ?").run(existing.id);
  } else {
    db.prepare('DELETE FROM friendships WHERE id = ?').run(existing.id);
  }
  return { ok: true };
}

export function removeFriend(currentUserId: string, otherUserId: string): void {
  const [a, b] = orderedPair(currentUserId, otherUserId);
  db.prepare('DELETE FROM friendships WHERE user_a = ? AND user_b = ?').run(a, b);
}

// ============================================================================
// EAT & DRINK INVENTORY SYSTEM
// ============================================================================

export const CONSUMABLE_CATALOG: ConsumableItem[] = [
  {
    id: 'item-espresso',
    name: 'Roast Espresso',
    kind: 'drink',
    description: 'Double-shot craft espresso. Restores +30 Energy and boosts speed +35% for 20s.',
    priceCbucks: 25,
    energyRestore: 30,
    hungerRestore: 5,
    speedMultiplier: 1.35,
    jumpMultiplier: 1.0,
    durationSec: 20,
    color: '#78350f',
    vendor: 'Roast & Reverb Café',
  },
  {
    id: 'item-nitro-fizz',
    name: 'Nitro Energy Fizz',
    kind: 'drink',
    description: 'Supercharged neon citrus drink. +45 Energy, +55% Speed & +25% Jump for 25s.',
    priceCbucks: 45,
    energyRestore: 45,
    hungerRestore: 10,
    speedMultiplier: 1.55,
    jumpMultiplier: 1.25,
    durationSec: 25,
    color: '#22d3ee',
    vendor: 'Pulse Fuel 24/7 Mart',
  },
  {
    id: 'item-donut',
    name: 'Glazed City Donut',
    kind: 'food',
    description: 'Warm frosted ring donut. Restores +35 Hunger and +15 Energy.',
    priceCbucks: 20,
    energyRestore: 15,
    hungerRestore: 35,
    speedMultiplier: 1.1,
    jumpMultiplier: 1.0,
    durationSec: 12,
    color: '#f472b6',
    vendor: 'Pulse Fuel 24/7 Mart',
  },
  {
    id: 'item-ramen',
    name: 'Neon Ramen Bowl',
    kind: 'food',
    description: 'Steaming broth & noodles. Full +75 Hunger and +30 Energy boost.',
    priceCbucks: 55,
    energyRestore: 30,
    hungerRestore: 75,
    speedMultiplier: 1.2,
    jumpMultiplier: 1.1,
    durationSec: 25,
    color: '#f59e0b',
    vendor: 'Plaza Street Kitchen',
  },
  {
    id: 'item-mocktail',
    name: 'Skyline Berry Fizz',
    kind: 'drink',
    description: 'Rooftop lounge signature sparkling berry cooler. +40 Energy & +25 Hunger.',
    priceCbucks: 40,
    energyRestore: 40,
    hungerRestore: 25,
    speedMultiplier: 1.28,
    jumpMultiplier: 1.15,
    durationSec: 20,
    color: '#ec4899',
    vendor: 'Skyline Deck Bar',
  },
  {
    id: 'item-burger',
    name: 'Avenue Double Burger',
    kind: 'food',
    description: 'Grilled burger combo from the Fuel District diner. +85 Hunger & +20 Energy.',
    priceCbucks: 60,
    energyRestore: 20,
    hungerRestore: 85,
    speedMultiplier: 1.12,
    jumpMultiplier: 1.0,
    durationSec: 18,
    color: '#fb923c',
    vendor: 'Pulse Fuel 24/7 Mart',
  },
  {
    id: 'item-shop-token',
    name: 'Item Shop Token',
    kind: 'token',
    description: 'Ultra-rare 1% chest drop! Redeem in the Skin Shop to unlock any shop skin for free.',
    priceCbucks: 0,
    energyRestore: 0,
    hungerRestore: 0,
    speedMultiplier: 1.0,
    jumpMultiplier: 1.0,
    durationSec: 0,
    color: '#facc15',
    vendor: 'Chest Rare Drop (1%)',
  },
];

export function getConsumableById(itemId: string): ConsumableItem | null {
  return CONSUMABLE_CATALOG.find((c) => c.id === itemId) ?? null;
}

export function getUserInventory(userId: string): InventoryEntry[] {
  const rows = db
    .prepare('SELECT item_id, quantity FROM user_inventory WHERE user_id = ? AND quantity > 0')
    .all(userId) as Array<{ item_id: string; quantity: number }>;
  const list: InventoryEntry[] = [];
  for (const r of rows) {
    const item = getConsumableById(r.item_id);
    if (item) {
      list.push({ itemId: r.item_id, quantity: r.quantity, item });
    }
  }
  return list;
}

export function grantConsumableToUser(userId: string, itemId: string, qty = 1): void {
  db.prepare(`
    INSERT INTO user_inventory (user_id, item_id, quantity)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id, item_id) DO UPDATE SET quantity = quantity + excluded.quantity
  `).run(userId, itemId, Math.max(1, Math.trunc(qty)));
}

export function buyConsumableForUser(
  userId: string,
  itemId: string,
): { ok: true; inventory: InventoryEntry[]; user: AuthUser } | { ok: false; error: string } {
  const user = findUserById(userId);
  const item = getConsumableById(itemId);
  if (!user || !item) return { ok: false, error: 'Item not found' };
  if (item.kind === 'token') {
    return { ok: false, error: 'Item Shop Tokens can only be found in chests (1% chance) or gifted by an Admin.' };
  }

  if (user.role !== 'owner' && user.cbucks < item.priceCbucks) {
    return { ok: false, error: `Requires ${item.priceCbucks} CBucks` };
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    if (user.role !== 'owner' && item.priceCbucks > 0) {
      adjustUserCbucks({
        userId,
        delta: -item.priceCbucks,
        reason: `Bought ${item.name}`,
        actorId: userId,
      });
    }
    grantConsumableToUser(userId, itemId, 1);
    db.exec('COMMIT');
    return {
      ok: true,
      inventory: getUserInventory(userId),
      user: toAuthUser(findUserById(userId)!),
    };
  } catch {
    db.exec('ROLLBACK');
    return { ok: false, error: 'Purchase failed' };
  }
}

export function consumeInventoryItem(
  userId: string,
  itemId: string,
): { ok: true; item: ConsumableItem; inventory: InventoryEntry[] } | { ok: false; error: string } {
  const item = getConsumableById(itemId);
  if (!item) return { ok: false, error: 'Item not found' };
  if (item.kind === 'token') {
    return { ok: false, error: 'Open the Skin Shop to redeem your Item Shop Token!' };
  }

  const row = db
    .prepare('SELECT quantity FROM user_inventory WHERE user_id = ? AND item_id = ?')
    .get(userId, itemId) as { quantity: number } | undefined;

  if (!row || row.quantity < 1) {
    return { ok: false, error: 'None left in inventory' };
  }

  db.prepare(
    'UPDATE user_inventory SET quantity = MAX(0, quantity - 1) WHERE user_id = ? AND item_id = ?',
  ).run(userId, itemId);

  return { ok: true, item, inventory: getUserInventory(userId) };
}

// ============================================================================
// ADMIN /GIVE QUEUED NEXT-CHEST REWARDS
// ============================================================================

export interface PendingChestGift {
  id: string;
  targetUsername: string;
  giftType: 'item' | 'skin' | 'cbucks';
  giftRef: string;
  giftLabel: string;
  amount: number;
  grantedBy: string;
  createdAt: number;
}

export function resolveAdminGiveItem(rawInput: string): {
  giftType: 'item' | 'skin' | 'cbucks';
  giftRef: string;
  giftLabel: string;
  amount: number;
} | null {
  const norm = rawInput.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!norm) return null;

  if (norm === 'itemshoptoken' || norm === 'shoptoken' || norm === 'token') {
    return {
      giftType: 'item',
      giftRef: 'item-shop-token',
      giftLabel: 'Item Shop Token',
      amount: 1,
    };
  }

  if (norm === 'silverskin' || norm === 'allsilver' || norm === 'silver' || norm === 'chromesilver') {
    return {
      giftType: 'skin',
      giftRef: 'skin-chrome-silver',
      giftLabel: 'Chrome Silver',
      amount: 1,
    };
  }

  if (norm === 'goldskin' || norm === 'goldensovereign' || norm === 'gold') {
    return {
      giftType: 'skin',
      giftRef: 'skin-golden-sovereign',
      giftLabel: 'Golden Sovereign',
      amount: 1,
    };
  }

  const matchedItem = CONSUMABLE_CATALOG.find(
    (c) =>
      c.id.toLowerCase().replace(/[^a-z0-9]/g, '') === norm ||
      c.name.toLowerCase().replace(/[^a-z0-9]/g, '') === norm ||
      c.name.toLowerCase().replace(/[^a-z0-9]/g, '').includes(norm),
  );
  if (matchedItem) {
    return {
      giftType: 'item',
      giftRef: matchedItem.id,
      giftLabel: matchedItem.name,
      amount: 1,
    };
  }

  const allSkins = listAllSkins(true);
  const matchedSkin = allSkins.find(
    (s) =>
      s.id.toLowerCase().replace(/[^a-z0-9]/g, '') === norm ||
      s.name.toLowerCase().replace(/[^a-z0-9]/g, '') === norm ||
      s.name.toLowerCase().replace(/[^a-z0-9]/g, '').includes(norm),
  );
  if (matchedSkin) {
    return {
      giftType: 'skin',
      giftRef: matchedSkin.id,
      giftLabel: matchedSkin.name,
      amount: 1,
    };
  }

  const cbMatch = /^(\d+)(cbucks|cb)?$/.exec(norm);
  if (cbMatch) {
    const amt = Math.max(1, Math.min(100000, Number(cbMatch[1])));
    return {
      giftType: 'cbucks',
      giftRef: 'cbucks',
      giftLabel: `${amt} CBucks`,
      amount: amt,
    };
  }

  return null;
}

export function queuePendingChestGift(params: {
  targetUsername: string;
  giftType: 'item' | 'skin' | 'cbucks';
  giftRef: string;
  giftLabel: string;
  amount: number;
  grantedBy: string;
}): PendingChestGift {
  const id = `pcg_${crypto.randomUUID().slice(0, 10)}`;
  const createdAt = Date.now();
  db.prepare(`
    INSERT INTO pending_chest_gifts (id, target_username, gift_type, gift_ref, gift_label, amount, granted_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.targetUsername,
    params.giftType,
    params.giftRef,
    params.giftLabel,
    params.amount,
    params.grantedBy,
    createdAt,
  );
  return {
    id,
    targetUsername: params.targetUsername,
    giftType: params.giftType,
    giftRef: params.giftRef,
    giftLabel: params.giftLabel,
    amount: params.amount,
    grantedBy: params.grantedBy,
    createdAt,
  };
}

export function claimPendingChestGifts(targetUsername: string): PendingChestGift[] {
  const rows = db
    .prepare('SELECT * FROM pending_chest_gifts WHERE LOWER(target_username) = LOWER(?) ORDER BY created_at ASC')
    .all(targetUsername) as Array<{
    id: string;
    target_username: string;
    gift_type: 'item' | 'skin' | 'cbucks';
    gift_ref: string;
    gift_label: string;
    amount: number;
    granted_by: string;
    created_at: number;
  }>;

  if (rows.length > 0) {
    db.prepare('DELETE FROM pending_chest_gifts WHERE LOWER(target_username) = LOWER(?)').run(
      targetUsername,
    );
  }

  return rows.map((r) => ({
    id: r.id,
    targetUsername: r.target_username,
    giftType: r.gift_type,
    giftRef: r.gift_ref,
    giftLabel: r.gift_label,
    amount: r.amount,
    grantedBy: r.granted_by,
    createdAt: r.created_at,
  }));
}

// ============================================================================
// GIFT CARDS SYSTEM
// ============================================================================

interface RawGiftCardRow {
  id: string;
  code: string;
  creator_id: string;
  creator_name: string;
  recipient_username: string | null;
  reward_type: GiftCardRewardType;
  cbucks_amount: number;
  skin_id: string | null;
  skin_name: string | null;
  perk_label: string | null;
  cost_paid: number;
  status: 'active' | 'redeemed' | 'revoked';
  redeemed_by: string | null;
  redeemed_by_name: string | null;
  redeemed_at: number | null;
  created_at: number;
}

function mapGiftCard(r: RawGiftCardRow): GiftCardRecord {
  return {
    id: r.id,
    code: r.code,
    creatorId: r.creator_id,
    creatorName: r.creator_name,
    recipientUsername: r.recipient_username,
    rewardType: r.reward_type,
    cbucksAmount: r.cbucks_amount,
    skinId: r.skin_id,
    skinName: r.skin_name,
    perkLabel: r.perk_label,
    status: r.status,
    redeemedBy: r.redeemed_by,
    redeemedByName: r.redeemed_by_name,
    redeemedAt: r.redeemed_at,
    createdAt: r.created_at,
  };
}

function generateGiftCardCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i++) part1 += chars[bytes[i] % chars.length];
  for (let i = 4; i < 8; i++) part2 += chars[bytes[i] % chars.length];
  return `PULSE-${part1}-${part2}`;
}

export function createGiftCard(params: {
  creatorId: string;
  rewardType: GiftCardRewardType;
  cbucksAmount?: number;
  skinId?: string | null;
  perkLabel?: string | null;
  recipientUsername?: string | null;
}):
  | { ok: true; card: GiftCardRecord; creatorUser: AuthUser }
  | { ok: false; error: string } {
  const creator = findUserById(params.creatorId);
  if (!creator) return { ok: false, error: 'Creator account not found' };

  const isOwner = creator.role === 'owner';
  if (!isOwner && params.rewardType !== 'cbucks') {
    return { ok: false, error: 'Only the Owner can mint Skin or VIP Perk gift cards' };
  }

  let cbucksAmount = Math.max(0, Math.min(50000, Math.trunc(params.cbucksAmount ?? 0)));
  let skinId: string | null = null;
  let skinName: string | null = null;
  let perkLabel: string | null = null;

  if (params.rewardType === 'cbucks') {
    if (cbucksAmount < 25) {
      return { ok: false, error: 'Minimum CBucks gift card value is 25 CBucks' };
    }
  } else if (params.rewardType === 'skin') {
    const skin = params.skinId ? getSkinById(params.skinId) : null;
    if (!skin) return { ok: false, error: 'Selected skin not found' };
    skinId = skin.id;
    skinName = skin.name;
  } else if (params.rewardType === 'vip_perk') {
    perkLabel = (params.perkLabel || 'City Explorer Starter Pack').slice(0, 60);
    if (cbucksAmount === 0) cbucksAmount = 150;
  }

  const recipientTrim = params.recipientUsername?.trim() || null;
  if (recipientTrim) {
    const rec = findUserByUsername(recipientTrim);
    if (!rec) return { ok: false, error: `Recipient "${recipientTrim}" not found` };
  }

  const costPaid = isOwner ? 0 : cbucksAmount;
  if (!isOwner && creator.cbucks < costPaid) {
    return { ok: false, error: `Insufficient CBucks (requires ${costPaid})` };
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    if (costPaid > 0) {
      adjustUserCbucks({
        userId: creator.id,
        delta: -costPaid,
        reason: `Created gift card (${cbucksAmount} CBucks)`,
        actorId: creator.id,
      });
    }

    const id = `gc_${crypto.randomUUID().slice(0, 10)}`;
    const code = generateGiftCardCode();
    const now = Date.now();

    db.prepare(`
      INSERT INTO gift_cards (id, code, creator_id, creator_name, recipient_username, reward_type, cbucks_amount, skin_id, skin_name, perk_label, cost_paid, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
    `).run(
      id,
      code,
      creator.id,
      creator.username,
      recipientTrim,
      params.rewardType,
      cbucksAmount,
      skinId,
      skinName,
      perkLabel,
      costPaid,
      now,
    );

    db.exec('COMMIT');
    const row = db.prepare('SELECT * FROM gift_cards WHERE id = ?').get(id) as unknown as RawGiftCardRow;
    return {
      ok: true,
      card: mapGiftCard(row),
      creatorUser: toAuthUser(findUserById(creator.id)!),
    };
  } catch (err) {
    db.exec('ROLLBACK');
    return { ok: false, error: err instanceof Error ? err.message : 'Gift card creation failed' };
  }
}

export function redeemGiftCardForUser(
  userId: string,
  rawCode: string,
):
  | { ok: true; card: GiftCardRecord; user: AuthUser; summary: string }
  | { ok: false; error: string } {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { ok: false, error: 'Enter a gift card code' };

  db.exec('BEGIN IMMEDIATE');
  try {
    const user = findUserById(userId);
    if (!user) {
      db.exec('ROLLBACK');
      return { ok: false, error: 'Account not found' };
    }

    const row = db
      .prepare('SELECT * FROM gift_cards WHERE UPPER(code) = ?')
      .get(code) as RawGiftCardRow | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      return { ok: false, error: 'Invalid gift card code' };
    }
    if (row.status === 'redeemed') {
      db.exec('ROLLBACK');
      return { ok: false, error: 'This gift card has already been redeemed' };
    }
    if (row.status === 'revoked') {
      db.exec('ROLLBACK');
      return { ok: false, error: 'This gift card is no longer active' };
    }
    if (
      row.recipient_username &&
      row.recipient_username.toLowerCase() !== user.username.toLowerCase()
    ) {
      db.exec('ROLLBACK');
      return { ok: false, error: `This gift card is reserved for ${row.recipient_username}` };
    }

    const rewardParts: string[] = [];
    if (row.cbucks_amount > 0) {
      adjustUserCbucks({
        userId: user.id,
        delta: row.cbucks_amount,
        reason: `Redeemed gift card ${row.code}`,
        actorId: user.id,
      });
      rewardParts.push(`+${row.cbucks_amount} CBucks`);
    }

    if (row.skin_id) {
      db.prepare(`
        INSERT OR IGNORE INTO user_unlocked_skins (user_id, skin_id, unlocked_at)
        VALUES (?, ?, ?)
      `).run(user.id, row.skin_id, Date.now());
      rewardParts.push(`Unlocked skin "${row.skin_name || row.skin_id}"`);
    }

    if (row.reward_type === 'vip_perk') {
      grantConsumableToUser(user.id, 'item-nitro-fizz', 2);
      grantConsumableToUser(user.id, 'item-ramen', 2);
      rewardParts.push(`${row.perk_label || 'VIP Starter Pack'} (2x Nitro Fizz + 2x Ramen)`);
    }

    const now = Date.now();
    db.prepare(`
      UPDATE gift_cards
      SET status = 'redeemed', redeemed_by = ?, redeemed_by_name = ?, redeemed_at = ?
      WHERE id = ?
    `).run(user.id, user.username, now, row.id);

    db.exec('COMMIT');
    const updatedRow = db
      .prepare('SELECT * FROM gift_cards WHERE id = ?')
      .get(row.id) as unknown as RawGiftCardRow;
    return {
      ok: true,
      card: mapGiftCard(updatedRow),
      user: toAuthUser(findUserById(user.id)!),
      summary: rewardParts.join(' · ') || 'Gift card redeemed!',
    };
  } catch (err) {
    db.exec('ROLLBACK');
    return { ok: false, error: err instanceof Error ? err.message : 'Redemption failed' };
  }
}

export function listGiftCardsForUser(userId: string, username: string): GiftCardRecord[] {
  const rows = db
    .prepare(
      `SELECT * FROM gift_cards
       WHERE creator_id = ? OR redeemed_by = ? OR LOWER(recipient_username) = LOWER(?)
       ORDER BY created_at DESC LIMIT 60`,
    )
    .all(userId, userId, username) as unknown as RawGiftCardRow[];
  return rows.map(mapGiftCard);
}

export function listAllGiftCardsOwner(): GiftCardRecord[] {
  const rows = db
    .prepare('SELECT * FROM gift_cards ORDER BY created_at DESC LIMIT 100')
    .all() as unknown as RawGiftCardRow[];
  return rows.map(mapGiftCard);
}

export function awardBattleRoyaleRewards(params: {
  userId: string;
  cbucksDelta: number;
  xpDelta: number;
  won: boolean;
  kills: number;
  reason: string;
}): AuthUser | null {
  const user = findUserById(params.userId);
  if (!user) return null;

  const nextBalance = Math.max(0, user.cbucks + params.cbucksDelta);
  const nextXp = Math.max(0, Number(user.xp ?? 0) + Math.max(0, params.xpDelta));
  const nextWins = Number(user.br_wins ?? 0) + (params.won ? 1 : 0);
  const nextKills = Number(user.br_kills ?? 0) + Math.max(0, params.kills);
  const now = Date.now();

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      'UPDATE users SET cbucks = ?, xp = ?, br_wins = ?, br_kills = ? WHERE id = ?',
    ).run(nextBalance, nextXp, nextWins, nextKills, user.id);

    if (params.cbucksDelta !== 0) {
      db.prepare(`
        INSERT INTO cbucks_transactions (id, user_id, username, amount, balance_after, reason, actor_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'battle_royale', ?)
      `).run(
        `tx_${crypto.randomUUID().slice(0, 10)}`,
        user.id,
        user.username,
        params.cbucksDelta,
        nextBalance,
        params.reason,
        now,
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return toAuthUser(findUserById(user.id)!);
}

