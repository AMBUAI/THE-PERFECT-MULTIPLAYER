import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { CamoPattern, CosmeticLoadout, PlayerProfile } from '../shared/types.ts';
import { sanitizeCosmeticLoadout } from '../shared/cosmetics.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DB_PATH = path.resolve(__dirname, '..', 'data', 'db.json');

export interface StoredPlayerStats {
  totalKills: number;
  totalDeaths: number;
  matchesPlayed: number;
  headshots: number;
}

export interface StoredPlayerRecord {
  id: string;
  publicCode: string;
  nickname: string;
  outfit: CamoPattern;
  cosmeticLoadout?: CosmeticLoadout;
  lastSeen: number;
  createdTime: number;
  stats: StoredPlayerStats;
  recoveryKeyHash?: string;
  sessionTokenHash?: string;
}

export interface AbuseReportRecord {
  id: string;
  reporterCode: string;
  targetCode: string;
  category?: string;
  reason: string;
  createdAt: number;
}

interface PersistedDatabase {
  version: number;
  players: Record<string, StoredPlayerRecord>;
  friends: Record<string, string[]>;
  blocked: Record<string, string[]>;
  reports: AbuseReportRecord[];
}

export type PublicPlayerRecord = Omit<StoredPlayerRecord, 'recoveryKeyHash' | 'sessionTokenHash'>;

function hashSecret(secret: string, salt?: string): string {
  const activeSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, activeSalt, 32).toString('hex');
  return `${activeSalt}:${derived}`;
}

function verifySecret(secret: string, storedHash?: string): boolean {
  if (!secret || !storedHash) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hex] = parts;
  if (!salt || !hex) return false;
  try {
    const candidate = crypto.scryptSync(secret, salt, 32);
    const expected = Buffer.from(hex, 'hex');
    if (candidate.length !== expected.length) return false;
    return crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

export function generateRecoveryKey(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(14);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]);
  return `RCV-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}-${chars.slice(12, 14).join('')}`;
}

export function generateSessionToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function stripPrivateFields(rec: StoredPlayerRecord): PublicPlayerRecord {
  const { recoveryKeyHash: _r, sessionTokenHash: _s, ...pub } = rec;
  return pub;
}

export class PersistenceStore {
  private dbPath: string;
  private data: PersistedDatabase = {
    version: 1,
    players: {},
    friends: {},
    blocked: {},
    reports: [],
  };
  private writeChain: Promise<void> = Promise.resolve();
  private flushTimer: NodeJS.Timeout | null = null;
  private dirty = false;
  private writeSeq = 0;

  constructor(dbPath?: string) {
    this.dbPath = dbPath || DEFAULT_DB_PATH;
  }

  public async init(): Promise<void> {
    try {
      const raw = await fs.readFile(this.dbPath, 'utf8');
      const cleaned = raw.replace(/^\uFEFF/, '').trim();
      if (!cleaned) {
        await this.flushNow();
        return;
      }
      const parsed = JSON.parse(cleaned) as Partial<PersistedDatabase>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Root database value must be a JSON object');
      }
      this.data = {
        version: 1,
        players: parsed.players && typeof parsed.players === 'object' && !Array.isArray(parsed.players) ? parsed.players : {},
        friends: parsed.friends && typeof parsed.friends === 'object' && !Array.isArray(parsed.friends) ? parsed.friends : {},
        blocked: parsed.blocked && typeof parsed.blocked === 'object' && !Array.isArray(parsed.blocked) ? parsed.blocked : {},
        reports: Array.isArray(parsed.reports) ? parsed.reports : [],
      };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | undefined)?.code;
      if (code && code !== 'ENOENT') {
        console.warn(`[PersistenceStore] Error reading ${this.dbPath} (${code}); reinitializing.`);
      } else if (!code) {
        console.warn(`[PersistenceStore] Corrupt database in ${this.dbPath}; backing up and reinitializing.`);
        try {
          await fs.copyFile(this.dbPath, `${this.dbPath}.corrupt-${Date.now()}.bak`);
        } catch {
          // Ignore backup failure
        }
      }
      await fs.mkdir(path.dirname(this.dbPath), { recursive: true });
      await this.flushNow();
    }
  }

  public async dispose(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.dirty) {
      await this.flushNow();
    } else {
      await this.writeChain;
    }
  }

  private scheduleFlush() {
    this.dirty = true;
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flushNow();
    }, 250);
  }

  public flushNow(): Promise<void> {
    this.dirty = false;
    const payload = JSON.stringify(this.data, null, 2) + '\n';
    const seq = ++this.writeSeq;
    this.writeChain = this.writeChain
      .then(async () => {
        await fs.mkdir(path.dirname(this.dbPath), { recursive: true });
        const tmpPath = `${this.dbPath}.${process.pid}.${Date.now()}.${seq}.tmp`;
        try {
          await fs.writeFile(tmpPath, payload, 'utf8');
          await fs.rename(tmpPath, this.dbPath);
        } catch (err) {
          await fs.unlink(tmpPath).catch(() => {});
          throw err;
        }
      })
      .catch((err) => {
        console.error('[PersistenceStore] Failed writing DB:', err);
      });
    return this.writeChain;
  }

  public getPlayer(publicCode: string): StoredPlayerRecord | undefined {
    return this.data.players[publicCode];
  }

  public listPlayers(): StoredPlayerRecord[] {
    return Object.values(this.data.players);
  }

  public verifyBearerToken(publicCode: string, token?: string): boolean {
    if (!token) return false;
    const rec = this.data.players[publicCode];
    if (!rec) return false;
    return verifySecret(token, rec.sessionTokenHash);
  }

  public hasSessionCredential(publicCode: string): boolean {
    return Boolean(this.data.players[publicCode]?.sessionTokenHash);
  }

  public upsertPlayer(
    cleanProfile: PlayerProfile,
    options?: { bearerToken?: string; allowStatUpdate?: boolean }
  ): {
    record: PublicPlayerRecord;
    recoveryKey?: string;
    sessionToken?: string;
    unauthorized?: boolean;
  } {
    const existing = this.data.players[cleanProfile.publicCode];
    const now = Date.now();

    if (!existing) {
      const recoveryKey = generateRecoveryKey();
      const sessionToken = generateSessionToken();
      const created: StoredPlayerRecord = {
        id: cleanProfile.id,
        publicCode: cleanProfile.publicCode,
        nickname: cleanProfile.nickname,
        outfit: cleanProfile.outfit,
        cosmeticLoadout: sanitizeCosmeticLoadout(cleanProfile.cosmeticLoadout, !cleanProfile.cosmeticLoadout),
        lastSeen: now,
        createdTime: cleanProfile.createdTime || now,
        stats: {
          totalKills: cleanProfile.stats.totalKills,
          totalDeaths: cleanProfile.stats.totalDeaths,
          matchesPlayed: cleanProfile.stats.matchesPlayed,
          headshots: cleanProfile.stats.headshots,
        },
        recoveryKeyHash: hashSecret(recoveryKey),
        sessionTokenHash: hashSecret(sessionToken),
      };
      this.data.players[cleanProfile.publicCode] = created;
      this.scheduleFlush();
      return {
        record: stripPrivateFields(created),
        recoveryKey,
        sessionToken,
      };
    }

    const tokenValid = verifySecret(options?.bearerToken || '', existing.sessionTokenHash);
    const sameLegacyOwner = !existing.sessionTokenHash && !options?.bearerToken && existing.id === cleanProfile.id;

    if (!tokenValid && !sameLegacyOwner) {
      return {
        record: stripPrivateFields(existing),
        unauthorized: true,
      };
    }

    existing.nickname = cleanProfile.nickname || existing.nickname;
    existing.outfit = cleanProfile.outfit || existing.outfit;
    if (cleanProfile.cosmeticLoadout !== undefined) {
      existing.cosmeticLoadout = sanitizeCosmeticLoadout(cleanProfile.cosmeticLoadout, false);
    }
    existing.lastSeen = now;
    if (options?.allowStatUpdate && tokenValid) {
      existing.stats = {
        totalKills: Math.max(existing.stats.totalKills, cleanProfile.stats.totalKills),
        totalDeaths: Math.max(existing.stats.totalDeaths, cleanProfile.stats.totalDeaths),
        matchesPlayed: Math.max(existing.stats.matchesPlayed, cleanProfile.stats.matchesPlayed),
        headshots: Math.max(existing.stats.headshots, cleanProfile.stats.headshots),
      };
    }

    let rotatedToken: string | undefined;
    let rotatedKey: string | undefined;
    if (!existing.recoveryKeyHash) {
      rotatedKey = generateRecoveryKey();
      existing.recoveryKeyHash = hashSecret(rotatedKey);
    }
    if (!existing.sessionTokenHash) {
      rotatedToken = generateSessionToken();
      existing.sessionTokenHash = hashSecret(rotatedToken);
    }

    this.scheduleFlush();
    return {
      record: stripPrivateFields(existing),
      recoveryKey: rotatedKey,
      sessionToken: rotatedToken,
    };
  }

  public recordServerMatchStats(
    publicCode: string,
    delta: { kills: number; deaths: number; headshots: number; matches: number }
  ): void {
    const rec = this.data.players[publicCode];
    if (!rec) return;
    rec.stats.totalKills += Math.max(0, delta.kills);
    rec.stats.totalDeaths += Math.max(0, delta.deaths);
    rec.stats.headshots += Math.max(0, delta.headshots);
    rec.stats.matchesPlayed += Math.max(0, delta.matches);
    rec.lastSeen = Date.now();
    this.scheduleFlush();
  }

  public restoreByRecoveryKey(
    publicCode: string,
    recoveryKey: string
  ): { record: PublicPlayerRecord; sessionToken: string } | null {
    const rec = this.data.players[publicCode];
    if (!rec || !verifySecret(recoveryKey.trim().toUpperCase(), rec.recoveryKeyHash)) {
      return null;
    }
    const newSessionToken = generateSessionToken();
    rec.sessionTokenHash = hashSecret(newSessionToken);
    rec.lastSeen = Date.now();
    this.scheduleFlush();
    return {
      record: stripPrivateFields(rec),
      sessionToken: newSessionToken,
    };
  }

  public addFriend(myCode: string, friendCode: string): string[] {
    const list = new Set(this.data.friends[myCode] || []);
    list.add(friendCode);
    this.data.friends[myCode] = Array.from(list);
    this.scheduleFlush();
    return this.data.friends[myCode];
  }

  public removeFriend(myCode: string, friendCode: string): string[] {
    const next = (this.data.friends[myCode] || []).filter((c) => c !== friendCode);
    this.data.friends[myCode] = next;
    this.scheduleFlush();
    return next;
  }

  public getFriendCodes(myCode: string): string[] {
    return this.data.friends[myCode] || [];
  }

  public blockPlayer(myCode: string, targetCode: string): string[] {
    const blocked = new Set(this.data.blocked[myCode] || []);
    blocked.add(targetCode);
    this.data.blocked[myCode] = Array.from(blocked);
    this.data.friends[myCode] = (this.data.friends[myCode] || []).filter((c) => c !== targetCode);
    this.scheduleFlush();
    return this.data.blocked[myCode];
  }

  public unblockPlayer(myCode: string, targetCode: string): string[] {
    const next = (this.data.blocked[myCode] || []).filter((c) => c !== targetCode);
    this.data.blocked[myCode] = next;
    this.scheduleFlush();
    return next;
  }

  public getBlockedCodes(myCode: string): string[] {
    return this.data.blocked[myCode] || [];
  }

  public isBlockedEither(codeA: string, codeB: string): boolean {
    const aBlocked = this.data.blocked[codeA] || [];
    const bBlocked = this.data.blocked[codeB] || [];
    return aBlocked.includes(codeB) || bBlocked.includes(codeA);
  }

  public addReport(
    reporterCode: string,
    targetCode: string,
    reason: string,
    category?: string
  ): { record?: AbuseReportRecord; duplicate?: boolean } {
    const now = Date.now();
    const DUPLICATE_WINDOW_MS = 5 * 60_000;
    const recent = this.data.reports.find(
      (r) =>
        r.reporterCode === reporterCode &&
        r.targetCode === targetCode &&
        now - r.createdAt < DUPLICATE_WINDOW_MS
    );
    if (recent) {
      return { duplicate: true };
    }
    const entry: AbuseReportRecord = {
      id: `rep_${now}_${crypto.randomBytes(3).toString('hex')}`,
      reporterCode,
      targetCode,
      category: category ? category.slice(0, 48) : undefined,
      reason: reason.slice(0, 240),
      createdAt: now,
    };
    this.data.reports.push(entry);
    if (this.data.reports.length > 500) {
      this.data.reports = this.data.reports.slice(-500);
    }
    this.scheduleFlush();
    return { record: entry };
  }
}
