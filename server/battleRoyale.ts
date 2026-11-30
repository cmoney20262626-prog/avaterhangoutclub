import crypto from 'node:crypto';
import type {
  AvatarConfig,
  BrCombatantState,
  BrKillFeedEntry,
  BrLootChest,
  BrLootDrop,
  BrMatchState,
  BrMedSpec,
  BrRarity,
  BrShotVfx,
  BrStormState,
  BrVictorySummary,
  BrWeaponSpec,
  PlayerState,
} from '../shared/types.ts';

export const RARITY_COLORS: Record<BrRarity, string> = {
  common: '#94a3b8',
  rare: '#38bdf8',
  epic: '#a855f7',
  legendary: '#f59e0b',
};

export const BR_WEAPONS: BrWeaponSpec[] = [
  {
    id: 'wpn-pistol-common',
    name: 'Tactical Pistol',
    rarity: 'common',
    damage: 16,
    fireRateMs: 280,
    range: 46,
    spread: 0.025,
    pellets: 1,
    magSize: 12,
    color: RARITY_COLORS.common,
  },
  {
    id: 'wpn-smg-common',
    name: 'Pulse SMG',
    rarity: 'common',
    damage: 12,
    fireRateMs: 135,
    range: 38,
    spread: 0.045,
    pellets: 1,
    magSize: 28,
    color: RARITY_COLORS.common,
  },
  {
    id: 'wpn-ar-rare',
    name: 'Striker Rifle',
    rarity: 'rare',
    damage: 23,
    fireRateMs: 190,
    range: 64,
    spread: 0.022,
    pellets: 1,
    magSize: 30,
    color: RARITY_COLORS.rare,
  },
  {
    id: 'wpn-shotgun-rare',
    name: 'Breach Shotgun',
    rarity: 'rare',
    damage: 13,
    fireRateMs: 740,
    range: 20,
    spread: 0.095,
    pellets: 5,
    magSize: 6,
    color: RARITY_COLORS.rare,
  },
  {
    id: 'wpn-ar-epic',
    name: 'Apex Carbine',
    rarity: 'epic',
    damage: 29,
    fireRateMs: 175,
    range: 72,
    spread: 0.016,
    pellets: 1,
    magSize: 32,
    color: RARITY_COLORS.epic,
  },
  {
    id: 'wpn-sniper-epic',
    name: 'Horizon Sniper',
    rarity: 'epic',
    damage: 68,
    fireRateMs: 1150,
    range: 120,
    spread: 0.004,
    pellets: 1,
    magSize: 5,
    color: RARITY_COLORS.epic,
  },
  {
    id: 'wpn-scar-legendary',
    name: 'Golden Sovereign AR',
    rarity: 'legendary',
    damage: 36,
    fireRateMs: 165,
    range: 82,
    spread: 0.012,
    pellets: 1,
    magSize: 35,
    color: RARITY_COLORS.legendary,
  },
  {
    id: 'wpn-shotgun-legendary',
    name: 'Mythic Plasma Pump',
    rarity: 'legendary',
    damage: 18,
    fireRateMs: 680,
    range: 24,
    spread: 0.085,
    pellets: 6,
    magSize: 8,
    color: RARITY_COLORS.legendary,
  },
];

export const BR_MEDS: BrMedSpec[] = [
  {
    id: 'med-mini-shield',
    name: 'Mini Shield Potion',
    rarity: 'common',
    kind: 'shield',
    healthRestore: 0,
    shieldRestore: 25,
    color: '#38bdf8',
  },
  {
    id: 'med-big-shield',
    name: 'Shield Potion',
    rarity: 'rare',
    kind: 'shield',
    healthRestore: 0,
    shieldRestore: 50,
    color: '#0ea5e9',
  },
  {
    id: 'med-bandage',
    name: 'City Med-Wrap',
    rarity: 'common',
    kind: 'heal',
    healthRestore: 35,
    shieldRestore: 0,
    color: '#34d399',
  },
  {
    id: 'med-slurp',
    name: 'Slurp Fizz Drink',
    rarity: 'epic',
    kind: 'slurp',
    healthRestore: 35,
    shieldRestore: 35,
    color: '#22d3ee',
  },
  {
    id: 'med-kit',
    name: 'Full Medkit',
    rarity: 'rare',
    kind: 'heal',
    healthRestore: 80,
    shieldRestore: 0,
    color: '#10b981',
  },
];

const CHEST_LOCATIONS: Array<{ x: number; y: number; z: number; zone: string; rarity: BrRarity }> = [
  { x: 0, y: 0, z: 0, zone: 'Central Plaza', rarity: 'epic' },
  { x: -16, y: 0, z: -12, zone: 'Plaza Fountain', rarity: 'rare' },
  { x: -24, y: 0, z: 2, zone: 'Coffee Shop', rarity: 'rare' },
  { x: 24, y: 4.22, z: 2, zone: 'Rooftop Lounge', rarity: 'legendary' },
  { x: -72, y: 0, z: -52, zone: 'Emerald Park Gazebo', rarity: 'epic' },
  { x: -58, y: 0, z: -64, zone: 'Emerald Park Grove', rarity: 'common' },
  { x: -82, y: 0, z: -42, zone: 'Park Pond', rarity: 'rare' },
  { x: 65, y: 0, z: -42, zone: 'Pulse Fuel Canopy', rarity: 'epic' },
  { x: 74, y: 0, z: -32, zone: 'Pulse Fuel Mart', rarity: 'rare' },
  { x: -66, y: 0, z: 68, zone: 'Oakridge Cottage', rarity: 'common' },
  { x: -24, y: 0, z: 68, zone: 'Neon Loft', rarity: 'rare' },
  { x: 24, y: 0, z: 68, zone: 'Palm Villa', rarity: 'epic' },
  { x: 66, y: 0, z: 68, zone: 'Skyline Estate', rarity: 'legendary' },
  { x: -54, y: 0, z: 22, zone: 'Sunset Studio', rarity: 'common' },
  { x: 54, y: 0, z: 22, zone: 'Parkview Flat', rarity: 'rare' },
  { x: 0, y: 0, z: -66, zone: 'North Boulevard', rarity: 'rare' },
];

const FLOOR_LOOT_POINTS: Array<{ x: number; y: number; z: number }> = [
  { x: 8, y: 0, z: 10 },
  { x: -8, y: 0, z: -9 },
  { x: 16, y: 0, z: -14 },
  { x: -30, y: 0, z: 10 },
  { x: 20, y: 0, z: 16 },
  { x: -45, y: 0, z: -32 },
  { x: -64, y: 0, z: -52 },
  { x: -76, y: 0, z: -62 },
  { x: 52, y: 0, z: -35 },
  { x: 62, y: 0, z: -50 },
  { x: 76, y: 0, z: -48 },
  { x: -45, y: 0, z: 45 },
  { x: 0, y: 0, z: 42 },
  { x: 45, y: 0, z: 45 },
  { x: -66, y: 0, z: 58 },
  { x: 24, y: 0, z: 58 },
  { x: 66, y: 0, z: 58 },
  { x: -18, y: 0, z: -48 },
  { x: 22, y: 0, z: -48 },
  { x: 42, y: 0, z: 0 },
];

const STORM_PHASES = [
  { waitSec: 18, shrinkSec: 18, targetRadius: 68, damagePerSec: 3 },
  { waitSec: 14, shrinkSec: 16, targetRadius: 42, damagePerSec: 6 },
  { waitSec: 12, shrinkSec: 14, targetRadius: 22, damagePerSec: 10 },
  { waitSec: 10, shrinkSec: 14, targetRadius: 6, damagePerSec: 16 },
];

const BOT_PROFILES: Array<{ name: string; outfit: string; accent: string }> = [
  { name: '[BOT] Striker_01', outfit: '#ef4444', accent: '#f59e0b' },
  { name: '[BOT] Nova_Rival', outfit: '#8b5cf6', accent: '#22d3ee' },
  { name: '[BOT] Apex_Ghost', outfit: '#10b981', accent: '#e2e8f0' },
  { name: '[BOT] Blaze_99', outfit: '#f97316', accent: '#fde047' },
  { name: '[BOT] Cyber_Valkyrie', outfit: '#ec4899', accent: '#38bdf8' },
];

function pickWeaponByRarity(minRarity?: BrRarity): BrWeaponSpec {
  const roll = Math.random();
  let rarity: BrRarity = 'common';
  if (minRarity === 'legendary') rarity = 'legendary';
  else if (minRarity === 'epic') rarity = roll < 0.35 ? 'legendary' : 'epic';
  else if (minRarity === 'rare') rarity = roll < 0.25 ? 'epic' : 'rare';
  else if (roll < 0.08) rarity = 'legendary';
  else if (roll < 0.26) rarity = 'epic';
  else if (roll < 0.62) rarity = 'rare';

  const pool = BR_WEAPONS.filter((w) => w.rarity === rarity);
  const picked = pool[Math.floor(Math.random() * pool.length)] ?? BR_WEAPONS[0];
  return { ...picked };
}

function pickMed(): BrMedSpec {
  const picked = BR_MEDS[Math.floor(Math.random() * BR_MEDS.length)];
  return { ...picked };
}

export interface BrEngineCallbacks {
  getOnlinePlayer: (playerId: string) => PlayerState | undefined;
  onBroadcastState: (state: BrMatchState) => void;
  onBroadcastShot: (shot: BrShotVfx) => void;
  onRewardPlayer: (params: {
    playerId: string;
    userId?: string;
    cbucks: number;
    xp: number;
    placement: number;
    kills: number;
    isVictory: boolean;
  }) => void;
}

export class BattleRoyaleManager {
  private callbacks: BrEngineCallbacks;
  private state: BrMatchState;
  private lobbyCountdownTimer: number | null = null;
  private dropEndAt = 0;
  private stormPhaseStartRadius = 112;
  private stormPhaseStartX = 0;
  private stormPhaseStartZ = 0;
  private stormTimerElapsed = 0;
  private lastShotTime = new Map<string, number>();
  private botTargetAngle = new Map<string, number>();
  private victoryResetAt = 0;
  private tickHandle: NodeJS.Timeout | null = null;
  private lastBroadcastAt = 0;

  constructor(callbacks: BrEngineCallbacks) {
    this.callbacks = callbacks;
    this.state = this.createLobbyState();
    this.tickHandle = setInterval(() => this.tick(), 250);
  }

  private createLobbyState(): BrMatchState {
    return {
      matchId: `br_${crypto.randomUUID().slice(0, 8)}`,
      phase: 'lobby',
      phaseSecondsRemaining: 0,
      queuePlayerIds: [],
      combatants: {},
      chests: this.generateChests(),
      floorLoot: this.generateFloorLoot(),
      storm: this.createInitialStorm(),
      killFeed: [],
      aliveCount: 0,
      totalCount: 0,
      victory: null,
    };
  }

  private createInitialStorm(): BrStormState {
    const first = STORM_PHASES[0];
    return {
      phase: 1,
      status: 'waiting',
      centerX: 0,
      centerZ: 0,
      currentRadius: 112,
      targetCenterX: (Math.random() - 0.5) * 26,
      targetCenterZ: (Math.random() - 0.5) * 26,
      targetRadius: first.targetRadius,
      damagePerSec: first.damagePerSec,
      secondsRemaining: first.waitSec,
    };
  }

  private generateChests(): BrLootChest[] {
    return CHEST_LOCATIONS.map((loc, idx) => ({
      id: `br-chest-${idx + 1}`,
      x: loc.x,
      y: loc.y,
      z: loc.z,
      zone: loc.zone,
      rarity: loc.rarity,
      opened: false,
    }));
  }

  private generateFloorLoot(): BrLootDrop[] {
    return FLOOR_LOOT_POINTS.map((pt, idx) => {
      const isWeapon = idx % 2 === 0;
      if (isWeapon) {
        const w = pickWeaponByRarity();
        return {
          id: `br-loot-${idx + 1}`,
          x: pt.x,
          y: pt.y,
          z: pt.z,
          kind: 'weapon',
          weapon: w,
          rarity: w.rarity,
          color: w.color,
          label: w.name,
        };
      }
      const m = pickMed();
      return {
        id: `br-loot-${idx + 1}`,
        x: pt.x,
        y: pt.y,
        z: pt.z,
        kind: 'med',
        med: m,
        rarity: m.rarity,
        color: m.color,
        label: m.name,
      };
    });
  }

  public getState(): BrMatchState {
    return this.state;
  }

  public joinQueue(playerId: string): void {
    if (this.state.phase !== 'lobby') {
      // Allow re-queue view or drop-in if lobby finished; if match active, inform player
      this.callbacks.onBroadcastState(this.state);
      return;
    }
    if (!this.state.queuePlayerIds.includes(playerId)) {
      this.state.queuePlayerIds.push(playerId);
    }
    if (this.state.phaseSecondsRemaining <= 0) {
      this.state.phaseSecondsRemaining = 10;
    }
    this.broadcastImmediate();
  }

  public leaveQueue(playerId: string): void {
    this.state.queuePlayerIds = this.state.queuePlayerIds.filter((id) => id !== playerId);
    const combatant = this.state.combatants[playerId];
    if (combatant && combatant.alive && (this.state.phase === 'dropping' || this.state.phase === 'active')) {
      this.eliminateCombatant(combatant, 'Storm / Disconnect', 'Left Arena', true);
    }
    if (this.state.queuePlayerIds.length === 0 && this.state.phase === 'lobby') {
      this.state.phaseSecondsRemaining = 0;
    }
    this.broadcastImmediate();
  }

  public startNow(requesterId: string): void {
    if (this.state.phase !== 'lobby') return;
    if (!this.state.queuePlayerIds.includes(requesterId)) {
      this.state.queuePlayerIds.push(requesterId);
    }
    this.launchMatch();
  }

  public syncPlayerPosition(playerId: string, x: number, y: number, z: number, rotationY: number): void {
    const c = this.state.combatants[playerId];
    if (!c || !c.alive) return;
    c.x = x;
    c.y = y;
    c.z = z;
    c.rotationY = rotationY;
    c.gliding = this.state.phase === 'dropping' && y > 1.2;
  }

  public syncPlayerCosmetics(player: PlayerState): void {
    const c = this.state.combatants[player.id];
    if (!c) return;
    c.name = player.name;
    c.avatar = player.avatar;
    c.equippedSkin = player.equippedSkin ?? null;
    c.emote = player.emote;
    c.emoteTimestamp = player.emoteTimestamp;
    this.broadcastImmediate();
  }

  private launchMatch(): void {
    const now = Date.now();
    const combatants: Record<string, BrCombatantState> = {};
    const queued = [...this.state.queuePlayerIds];

    for (let i = 0; i < queued.length; i++) {
      const pid = queued[i];
      const p = this.callbacks.getOnlinePlayer(pid);
      if (!p) continue;
      const angle = (i / Math.max(1, queued.length)) * Math.PI * 2;
      const dropRadius = 26 + (i % 3) * 14;
      const sx = Number((Math.cos(angle) * dropRadius).toFixed(2));
      const sz = Number((Math.sin(angle) * dropRadius).toFixed(2));
      combatants[pid] = {
        id: pid,
        name: p.name,
        isBot: false,
        alive: true,
        health: 100,
        maxHealth: 100,
        shield: 0,
        maxShield: 100,
        kills: 0,
        damageDealt: 0,
        placement: null,
        weapons: [{ ...BR_WEAPONS[0] }], // Starter Tactical Pistol so players can always shoot immediately
        activeWeaponIdx: 0,
        meds: [{ spec: { ...BR_MEDS[0] }, count: 1 }],
        x: sx,
        y: 36,
        z: sz,
        rotationY: angle + Math.PI,
        equippedSkin: p.equippedSkin ?? null,
        avatar: p.avatar,
        emote: 'none',
        emoteTimestamp: 0,
        gliding: true,
      };
    }

    // Fill remaining arena slots up to 6 combatants with clearly labeled [BOT] rivals
    const humanCount = Object.keys(combatants).length;
    const botsNeeded = Math.max(0, 6 - humanCount);
    for (let b = 0; b < botsNeeded; b++) {
      const prof = BOT_PROFILES[b % BOT_PROFILES.length];
      const bid = `bot_${b + 1}_${crypto.randomUUID().slice(0, 4)}`;
      const angle = ((humanCount + b) / 6) * Math.PI * 2 + 0.4;
      const dist = 34 + (b % 2) * 20;
      const botAvatar: AvatarConfig = {
        skinTone: '#d4a373',
        hairStyle: 'spiky',
        hairColor: '#0f172a',
        outfitColor: prof.outfit,
        accentColor: prof.accent,
        accessory: 'shades',
      };
      combatants[bid] = {
        id: bid,
        name: prof.name,
        isBot: true,
        alive: true,
        health: 100,
        maxHealth: 100,
        shield: 25,
        maxShield: 100,
        kills: 0,
        damageDealt: 0,
        placement: null,
        weapons: [pickWeaponByRarity('common')],
        activeWeaponIdx: 0,
        meds: [{ spec: { ...BR_MEDS[2] }, count: 1 }],
        x: Number((Math.cos(angle) * dist).toFixed(2)),
        y: 34,
        z: Number((Math.sin(angle) * dist).toFixed(2)),
        rotationY: Math.random() * Math.PI * 2,
        equippedSkin: null,
        avatar: botAvatar,
        emote: 'none',
        emoteTimestamp: 0,
        gliding: true,
      };
      this.botTargetAngle.set(bid, Math.random() * Math.PI * 2);
    }

    const total = Object.keys(combatants).length;
    this.stormPhaseStartRadius = 112;
    this.stormPhaseStartX = 0;
    this.stormPhaseStartZ = 0;
    this.stormTimerElapsed = 0;
    this.dropEndAt = now + 8500;

    this.state = {
      matchId: `br_${crypto.randomUUID().slice(0, 8)}`,
      phase: 'dropping',
      phaseSecondsRemaining: 9,
      queuePlayerIds: queued,
      combatants,
      chests: this.generateChests(),
      floorLoot: this.generateFloorLoot(),
      storm: this.createInitialStorm(),
      killFeed: [],
      aliveCount: total,
      totalCount: total,
      victory: null,
    };

    this.broadcastImmediate();
  }

  public openChest(playerId: string, chestId: string): { ok: boolean; error?: string } {
    const c = this.state.combatants[playerId];
    if (!c || !c.alive || (this.state.phase !== 'active' && this.state.phase !== 'dropping')) {
      return { ok: false, error: 'Not in active match' };
    }
    const chest = this.state.chests.find((ch) => ch.id === chestId);
    if (!chest || chest.opened) return { ok: false, error: 'Chest already opened' };
    if (Math.hypot(c.x - chest.x, c.z - chest.z) > 6.5) {
      return { ok: false, error: 'Move closer to chest' };
    }

    chest.opened = true;
    const weapon = pickWeaponByRarity(chest.rarity);
    const med = pickMed();

    // Auto-give weapon if space (< 3), or spawn floor drop next to chest
    if (c.weapons.length < 3) {
      c.weapons.push(weapon);
      c.activeWeaponIdx = c.weapons.length - 1;
    } else {
      this.state.floorLoot.push({
        id: `br-drop-${crypto.randomUUID().slice(0, 6)}`,
        x: chest.x + 1.2,
        y: chest.y,
        z: chest.z + 0.8,
        kind: 'weapon',
        weapon,
        rarity: weapon.rarity,
        color: weapon.color,
        label: weapon.name,
      });
    }

    this.grantMedToCombatant(c, med);
    this.broadcastImmediate();
    return { ok: true };
  }

  public pickupFloorLoot(playerId: string, lootId: string): { ok: boolean; error?: string } {
    const c = this.state.combatants[playerId];
    if (!c || !c.alive) return { ok: false, error: 'Not alive' };
    const idx = this.state.floorLoot.findIndex((l) => l.id === lootId);
    if (idx === -1) return { ok: false, error: 'Loot gone' };
    const drop = this.state.floorLoot[idx];
    if (Math.hypot(c.x - drop.x, c.z - drop.z) > 5.0) {
      return { ok: false, error: 'Too far' };
    }

    this.state.floorLoot.splice(idx, 1);

    if (drop.kind === 'weapon' && drop.weapon) {
      if (c.weapons.length < 3) {
        c.weapons.push(drop.weapon);
        c.activeWeaponIdx = c.weapons.length - 1;
      } else {
        // Swap with currently active weapon and drop old weapon
        const swappedOut = c.weapons[c.activeWeaponIdx];
        c.weapons[c.activeWeaponIdx] = drop.weapon;
        if (swappedOut) {
          this.state.floorLoot.push({
            id: `br-swap-${crypto.randomUUID().slice(0, 6)}`,
            x: c.x + 0.9,
            y: Math.max(0, c.y),
            z: c.z + 0.9,
            kind: 'weapon',
            weapon: swappedOut,
            rarity: swappedOut.rarity,
            color: swappedOut.color,
            label: swappedOut.name,
          });
        }
      }
    } else if (drop.kind === 'med' && drop.med) {
      this.grantMedToCombatant(c, drop.med);
    }

    this.broadcastImmediate();
    return { ok: true };
  }

  private grantMedToCombatant(c: BrCombatantState, med: BrMedSpec): void {
    const existing = c.meds.find((m) => m.spec.id === med.id);
    if (existing) {
      existing.count = Math.min(5, existing.count + 1);
      return;
    }
    if (c.meds.length < 3) {
      c.meds.push({ spec: med, count: 1 });
    } else {
      // Auto-apply immediately if inventory full
      this.applyMedEffects(c, med);
    }
  }

  public selectWeapon(playerId: string, slotIdx: number): void {
    const c = this.state.combatants[playerId];
    if (!c || !c.alive) return;
    if (slotIdx >= 0 && slotIdx < c.weapons.length) {
      c.activeWeaponIdx = slotIdx;
      this.broadcastImmediate();
    }
  }

  public useMed(playerId: string, medId: string): void {
    const c = this.state.combatants[playerId];
    if (!c || !c.alive) return;
    const slotIdx = c.meds.findIndex((m) => m.spec.id === medId);
    if (slotIdx === -1) return;
    const slot = c.meds[slotIdx];
    if (!this.applyMedEffects(c, slot.spec)) return;
    slot.count -= 1;
    if (slot.count <= 0) {
      c.meds.splice(slotIdx, 1);
    }
    this.broadcastImmediate();
  }

  private applyMedEffects(c: BrCombatantState, med: BrMedSpec): boolean {
    const needHeal = med.healthRestore > 0 && c.health < c.maxHealth;
    const shieldCap = med.id === 'med-mini-shield' ? 50 : c.maxShield;
    const needShield = med.shieldRestore > 0 && c.shield < shieldCap;
    if (!needHeal && !needShield) return false;

    if (med.healthRestore > 0) {
      c.health = Math.min(c.maxHealth, c.health + med.healthRestore);
    }
    if (med.shieldRestore > 0) {
      c.shield = Math.min(shieldCap, c.shield + med.shieldRestore);
    }
    return true;
  }

  public handleShoot(
    shooterId: string,
    originX: number,
    originY: number,
    originZ: number,
    dirX: number,
    dirY: number,
    dirZ: number,
  ): void {
    if (this.state.phase !== 'active' && this.state.phase !== 'dropping') return;
    const shooter = this.state.combatants[shooterId];
    if (!shooter || !shooter.alive || shooter.gliding) return;

    const weapon = shooter.weapons[shooter.activeWeaponIdx] ?? shooter.weapons[0];
    if (!weapon) return;

    const now = Date.now();
    const last = this.lastShotTime.get(shooterId) ?? 0;
    if (now - last < weapon.fireRateMs * 0.85) return;
    this.lastShotTime.set(shooterId, now);

    // Normalize aim vector
    const len = Math.hypot(dirX, dirY, dirZ) || 1;
    const ndx = dirX / len;
    const ndy = dirY / len;
    const ndz = dirZ / len;

    // Anchor shot origin near shooter to prevent spoofing shots from across the map
    const clampedOriginX =
      Math.hypot(originX - shooter.x, originZ - shooter.z) > 3.5 ? shooter.x : originX;
    const clampedOriginY = Math.max(shooter.y + 0.6, Math.min(shooter.y + 2.2, originY));
    const clampedOriginZ =
      Math.hypot(originX - shooter.x, originZ - shooter.z) > 3.5 ? shooter.z : originZ;

    let bestHit: { target: BrCombatantState; dist: number; hx: number; hy: number; hz: number } | null = null;
    let totalDamageDealt = 0;

    for (let p = 0; p < weapon.pellets; p++) {
      const px = ndx + (Math.random() - 0.5) * weapon.spread;
      const py = ndy + (Math.random() - 0.5) * weapon.spread * 0.7;
      const pz = ndz + (Math.random() - 0.5) * weapon.spread;
      const plen = Math.hypot(px, py, pz) || 1;
      const rx = px / plen;
      const ry = py / plen;
      const rz = pz / plen;

      let closestTarget: BrCombatantState | null = null;
      let closestT = weapon.range;

      for (const candidate of Object.values(this.state.combatants)) {
        if (!candidate.alive || candidate.id === shooterId) continue;

        // Ray-capsule approximation around player torso (center y + 1.05, radius 0.95)
        const tx = candidate.x - clampedOriginX;
        const ty = candidate.y + 1.05 - clampedOriginY;
        const tz = candidate.z - clampedOriginZ;
        const tProj = tx * rx + ty * ry + tz * rz;
        if (tProj < 0 || tProj > closestT) continue;

        const cx = clampedOriginX + rx * tProj;
        const cy = clampedOriginY + ry * tProj;
        const cz = clampedOriginZ + rz * tProj;

        const radialDist = Math.hypot(cx - candidate.x, cz - candidate.z);
        const vertDist = Math.abs(cy - (candidate.y + 1.05));
        if (radialDist <= 0.92 && vertDist <= 1.25) {
          closestT = tProj;
          closestTarget = candidate;
        }
      }

      if (closestTarget) {
        totalDamageDealt += weapon.damage;
        if (!bestHit || closestT < bestHit.dist) {
          bestHit = {
            target: closestTarget,
            dist: closestT,
            hx: clampedOriginX + rx * closestT,
            hy: clampedOriginY + ry * closestT,
            hz: clampedOriginZ + rz * closestT,
          };
        }
      }
    }

    if (bestHit && totalDamageDealt > 0) {
      this.applyDamage(bestHit.target, totalDamageDealt, shooter, weapon.name);
    }

    this.callbacks.onBroadcastShot({
      id: `shot_${crypto.randomUUID().slice(0, 6)}`,
      shooterId,
      fromX: clampedOriginX,
      fromY: clampedOriginY,
      fromZ: clampedOriginZ,
      toX: bestHit ? bestHit.hx : clampedOriginX + ndx * weapon.range,
      toY: bestHit ? bestHit.hy : clampedOriginY + ndy * weapon.range,
      toZ: bestHit ? bestHit.hz : clampedOriginZ + ndz * weapon.range,
      color: weapon.color,
      hitPlayerId: bestHit ? bestHit.target.id : null,
      damage: totalDamageDealt,
    });
  }

  private applyDamage(
    victim: BrCombatantState,
    amount: number,
    attacker: BrCombatantState | null,
    weaponName: string,
    isStorm = false,
  ): void {
    if (!victim.alive || amount <= 0) return;

    let rem = amount;
    if (!isStorm && victim.shield > 0) {
      const absorbed = Math.min(victim.shield, rem);
      victim.shield = Math.max(0, Number((victim.shield - absorbed).toFixed(1)));
      rem -= absorbed;
    }
    if (rem > 0) {
      victim.health = Math.max(0, Number((victim.health - rem).toFixed(1)));
    }
    if (attacker) {
      attacker.damageDealt += amount;
    }

    if (victim.health <= 0) {
      if (attacker) attacker.kills += 1;
      this.eliminateCombatant(
        victim,
        attacker ? attacker.name : 'The Storm',
        weaponName,
        isStorm,
      );
    }
  }

  private eliminateCombatant(
    victim: BrCombatantState,
    killerName: string,
    weaponName: string,
    isStorm: boolean,
  ): void {
    if (!victim.alive) return;
    victim.alive = false;
    victim.health = 0;
    victim.shield = 0;

    const currentAlive = Object.values(this.state.combatants).filter((c) => c.alive).length;
    victim.placement = currentAlive + 1;
    this.state.aliveCount = currentAlive;

    this.state.killFeed.unshift({
      id: `kf_${crypto.randomUUID().slice(0, 6)}`,
      killerName,
      victimName: victim.name,
      weaponName,
      isStorm,
      timestamp: Date.now(),
    });
    if (this.state.killFeed.length > 8) {
      this.state.killFeed.splice(8);
    }

    // Drop victim's highest rarity weapon onto the arena floor
    if (victim.weapons.length > 0) {
      const dropped = victim.weapons[victim.activeWeaponIdx] ?? victim.weapons[0];
      this.state.floorLoot.push({
        id: `br-elim-${crypto.randomUUID().slice(0, 6)}`,
        x: victim.x,
        y: Math.max(0, victim.y),
        z: victim.z,
        kind: 'weapon',
        weapon: dropped,
        rarity: dropped.rarity,
        color: dropped.color,
        label: dropped.name,
      });
    }

    this.checkMatchVictory();
    this.broadcastImmediate();
  }

  private checkMatchVictory(): void {
    if (this.state.phase !== 'active' && this.state.phase !== 'dropping') return;
    const alive = Object.values(this.state.combatants).filter((c) => c.alive);
    if (alive.length > 1) return;

    const winner = alive[0] ?? null;
    if (winner) {
      winner.placement = 1;
    }

    const sorted = Object.values(this.state.combatants).sort(
      (a, b) => (a.placement ?? 99) - (b.placement ?? 99),
    );

    const standings: BrVictorySummary['standings'] = sorted.map((c) => {
      const place = c.placement ?? sorted.length;
      const baseCbucks = place === 1 ? 250 : place <= 3 ? 120 : 35;
      const baseXp = place === 1 ? 300 : place <= 3 ? 150 : 60;
      const killCbucks = c.kills * 25;
      const killXp = c.kills * 40;
      const cbucksEarned = baseCbucks + killCbucks;
      const xpEarned = baseXp + killXp;

      if (!c.isBot) {
        const p = this.callbacks.getOnlinePlayer(c.id);
        this.callbacks.onRewardPlayer({
          playerId: c.id,
          userId: p?.userId,
          cbucks: cbucksEarned,
          xp: xpEarned,
          placement: place,
          kills: c.kills,
          isVictory: place === 1,
        });
      }

      return {
        id: c.id,
        name: c.name,
        isBot: c.isBot,
        placement: place,
        kills: c.kills,
        cbucksEarned,
        xpEarned,
      };
    });

    this.state.phase = 'victory';
    this.state.phaseSecondsRemaining = 14;
    this.victoryResetAt = Date.now() + 14_000;
    this.state.victory = {
      matchId: this.state.matchId,
      winnerId: winner?.id ?? null,
      winnerName: winner?.name ?? 'Draw',
      winnerIsBot: winner?.isBot ?? false,
      standings,
    };
    this.broadcastImmediate();
  }

  private tick(): void {
    const now = Date.now();
    const dt = 0.25;

    if (this.state.phase === 'lobby') {
      if (this.state.queuePlayerIds.length > 0 && this.state.phaseSecondsRemaining > 0) {
        this.state.phaseSecondsRemaining = Math.max(0, Number((this.state.phaseSecondsRemaining - dt).toFixed(1)));
        if (this.state.phaseSecondsRemaining <= 0) {
          this.launchMatch();
          return;
        }
        if (now - this.lastBroadcastAt >= 900) {
          this.broadcastImmediate();
        }
      }
      return;
    }

    if (this.state.phase === 'victory') {
      this.state.phaseSecondsRemaining = Math.max(0, Math.ceil((this.victoryResetAt - now) / 1000));
      if (now >= this.victoryResetAt) {
        this.state = this.createLobbyState();
        this.broadcastImmediate();
      } else if (now - this.lastBroadcastAt >= 900) {
        this.broadcastImmediate();
      }
      return;
    }

    if (this.state.phase === 'dropping') {
      const rem = Math.max(0, Math.ceil((this.dropEndAt - now) / 1000));
      this.state.phaseSecondsRemaining = rem;

      // Descend bots gracefully during drop phase
      for (const c of Object.values(this.state.combatants)) {
        if (!c.alive) continue;
        if (c.isBot && c.y > 0) {
          c.y = Math.max(0, Number((c.y - 4.4 * dt).toFixed(2)));
          c.gliding = c.y > 0.8;
        }
      }

      if (now >= this.dropEndAt) {
        this.state.phase = 'active';
        for (const c of Object.values(this.state.combatants)) {
          if (c.y > 0.5) c.y = 0;
          c.gliding = false;
        }
        this.broadcastImmediate();
      } else if (now - this.lastBroadcastAt >= 450) {
        this.broadcastImmediate();
      }
      return;
    }

    // Active Battle Royale Match Tick (Storm + Bots)
    this.updateStorm(dt);
    this.updateBots(dt);

    if (now - this.lastBroadcastAt >= 240) {
      this.broadcastImmediate();
    }
  }

  private updateStorm(dt: number): void {
    const storm = this.state.storm;
    const phaseSpec = STORM_PHASES[Math.min(storm.phase - 1, STORM_PHASES.length - 1)];

    if (storm.status === 'waiting') {
      this.stormTimerElapsed += dt;
      storm.secondsRemaining = Math.max(0, Math.ceil(phaseSpec.waitSec - this.stormTimerElapsed));
      if (this.stormTimerElapsed >= phaseSpec.waitSec) {
        storm.status = 'shrinking';
        this.stormTimerElapsed = 0;
        this.stormPhaseStartRadius = storm.currentRadius;
        this.stormPhaseStartX = storm.centerX;
        this.stormPhaseStartZ = storm.centerZ;
      }
    } else if (storm.status === 'shrinking') {
      this.stormTimerElapsed += dt;
      const progress = Math.min(1, this.stormTimerElapsed / phaseSpec.shrinkSec);
      storm.currentRadius = Number(
        (this.stormPhaseStartRadius + (storm.targetRadius - this.stormPhaseStartRadius) * progress).toFixed(2),
      );
      storm.centerX = Number(
        (this.stormPhaseStartX + (storm.targetCenterX - this.stormPhaseStartX) * progress).toFixed(2),
      );
      storm.centerZ = Number(
        (this.stormPhaseStartZ + (storm.targetCenterZ - this.stormPhaseStartZ) * progress).toFixed(2),
      );
      storm.secondsRemaining = Math.max(0, Math.ceil(phaseSpec.shrinkSec - this.stormTimerElapsed));

      if (progress >= 1) {
        if (storm.phase < STORM_PHASES.length) {
          storm.phase += 1;
          const nextSpec = STORM_PHASES[storm.phase - 1];
          storm.status = 'waiting';
          this.stormTimerElapsed = 0;
          storm.targetRadius = nextSpec.targetRadius;
          storm.targetCenterX = Math.max(-35, Math.min(35, storm.centerX + (Math.random() - 0.5) * 18));
          storm.targetCenterZ = Math.max(-35, Math.min(35, storm.centerZ + (Math.random() - 0.5) * 18));
          storm.damagePerSec = nextSpec.damagePerSec;
          storm.secondsRemaining = nextSpec.waitSec;
        } else {
          storm.status = 'final';
          storm.secondsRemaining = 0;
        }
      }
    }

    // Apply Storm Damage to anyone outside the safe circle
    for (const c of Object.values(this.state.combatants)) {
      if (!c.alive) continue;
      const dist = Math.hypot(c.x - storm.centerX, c.z - storm.centerZ);
      if (dist > storm.currentRadius) {
        this.applyDamage(c, storm.damagePerSec * dt, null, 'The Storm', true);
      }
    }
  }

  private updateBots(dt: number): void {
    const storm = this.state.storm;
    const living = Object.values(this.state.combatants).filter((c) => c.alive);

    for (const bot of living) {
      if (!bot.isBot) continue;

      const distToSafe = Math.hypot(bot.x - storm.centerX, bot.z - storm.centerZ);
      let moveAngle = this.botTargetAngle.get(bot.id) ?? 0;

      // Move toward safe circle if near or outside storm edge
      if (distToSafe > storm.currentRadius * 0.78) {
        moveAngle = Math.atan2(storm.centerX - bot.x, storm.centerZ - bot.z);
        this.botTargetAngle.set(bot.id, moveAngle);
      } else if (Math.random() < 0.08) {
        moveAngle += (Math.random() - 0.5) * 1.4;
        this.botTargetAngle.set(bot.id, moveAngle);
      }

      // Find nearest enemy target
      let nearestEnemy: BrCombatantState | null = null;
      let nearestDist = 42;
      for (const other of living) {
        if (other.id === bot.id) continue;
        const d = Math.hypot(other.x - bot.x, other.z - bot.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearestEnemy = other;
        }
      }

      // Move bot smoothly
      const botSpeed = nearestEnemy && nearestDist < 18 ? 2.4 : 4.2;
      const nx = Math.max(-88, Math.min(88, bot.x + Math.sin(moveAngle) * botSpeed * dt));
      const nz = Math.max(-88, Math.min(88, bot.z + Math.cos(moveAngle) * botSpeed * dt));
      bot.x = Number(nx.toFixed(2));
      bot.z = Number(nz.toFixed(2));
      bot.rotationY = nearestEnemy
        ? Math.atan2(nearestEnemy.x - bot.x, nearestEnemy.z - bot.z)
        : moveAngle;

      // Auto-heal if bot took damage
      if (bot.health < 55 && bot.meds.length > 0) {
        this.useMed(bot.id, bot.meds[0].spec.id);
      }

      // Shoot at nearby enemy with moderate bot accuracy
      if (nearestEnemy && nearestDist < 34 && Math.random() < 0.24) {
        const dx = nearestEnemy.x - bot.x + (Math.random() - 0.5) * 2.1;
        const dy = nearestEnemy.y + 1.05 - (bot.y + 1.25) + (Math.random() - 0.5) * 0.5;
        const dz = nearestEnemy.z - bot.z + (Math.random() - 0.5) * 2.1;
        this.handleShoot(bot.id, bot.x, bot.y + 1.25, bot.z, dx, dy, dz);
      }
    }
  }

  private broadcastImmediate(): void {
    this.lastBroadcastAt = Date.now();
    this.callbacks.onBroadcastState(this.state);
  }

  public dispose(): void {
    if (this.tickHandle) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
  }
}
