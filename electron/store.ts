/**
 * FileStore — the shared database of the desktop app.
 *
 * Replaces the former Express server (`server.ts`) + single `db.json`. All data lives in one folder
 * (local or a network share such as `\\server\share\WorkInstructions`) which several PCs can use
 * at the same time:
 *
 *   meta.json                      library revision counter (used by clients to detect changes)
 *   users.json / groups.json / tags.json / settings.json
 *   instructions/<id>.json         one file per instruction
 *   assets/<sha256>.<ext>          photos & attachments (content addressed, never overwritten)
 *   audit/<machine>.jsonl          change journal, every PC appends only to its own file
 *   presence/<instruction>/<user>.json   "who is editing right now" heartbeats
 *   locks/                         cross-PC locks (mkdir based)
 *   backups/                       daily / manual / emergency snapshots (30 days)
 *
 * This module has no Electron dependency so it can be tested with plain Node.
 */
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import type {
  AppSettings,
  AuditLogEntry,
  BackupDiff,
  CreateBackupResult,
  Group,
  Instruction,
  InstructionViewEntry,
  PersonalNote,
  RecentInstructionItem,
  ServerBackupMetadata,
  Tag,
  TrashItem,
  UserProfile,
} from '../src/types';
import {
  ensureDir,
  exists,
  readJson,
  sanitizeFileName,
  withLock,
  withRetry,
  writeFileAtomic,
  writeJsonAtomic,
} from './fsutil';
import { AssetStore, collectAssetRefs } from './assets';

export type StoredUser = UserProfile & { password?: string; passwordHash?: string };

interface InstructionFile {
  createdTs: number;
  instruction: Instruction;
}

interface MetaFile {
  schema: number;
  version: number;
  createdAt: string;
  legacyImported?: boolean;
}

interface SharedSettings {
  customBackupDir?: string;
  validityMonths?: number;
}

export interface SaveInstructionInput {
  instruction: Instruction;
  baseVersion?: number;
  user?: { id?: string; name?: string } | null;
  force?: boolean;
}

export interface SaveInstructionOutput {
  success?: boolean;
  conflict?: boolean;
  message?: string;
  instruction?: Instruction;
  serverInstruction?: Instruction;
  version?: number;
}

export interface PortableLibrary {
  app?: string;
  version?: string;
  exportedAt?: string;
  exportedBy?: string;
  groups?: Group[];
  tags?: Tag[];
  instructions?: Instruction[];
  users?: StoredUser[];
  auditLogs?: AuditLogEntry[];
}

const PRESENCE_TTL_MS = 30_000;
const BACKUP_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const ASSET_GC_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

export function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0].toUpperCase()}.${parts[1][0].toUpperCase()}.`;
  } else if (parts.length === 1 && parts[0].length > 0) {
    return `${parts[0].slice(0, 2).toUpperCase()}.`;
  }
  return 'К.';
}

export function getFormattedNow(): string {
  const now = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()} ${pad(now.getHours())}:${pad(
    now.getMinutes()
  )}`;
}

function localDateStamp(d = new Date()): string {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

// ---------- passwords ----------
function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(plain, salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(user: StoredUser, input: string): boolean {
  if (user.passwordHash && user.passwordHash.startsWith('scrypt$')) {
    const [, salt, hash] = user.passwordHash.split('$');
    const test = crypto.scryptSync(input, salt, 32);
    const expected = Buffer.from(hash, 'hex');
    return expected.length === test.length && crypto.timingSafeEqual(expected, test);
  }
  if (user.password) return user.password === input;
  return true; // legacy users without a password
}

function safeUser(u: StoredUser): UserProfile {
  const { password: _p, passwordHash: _h, ...rest } = u;
  const isAdmin = Boolean(u.isAdmin || u.id === 'u-admin');
  const hasPassword = Boolean((u.passwordHash && u.passwordHash.startsWith('scrypt$')) || u.password);
  return {
    ...rest,
    isAdmin,
    needsPasswordSetup: Boolean(isAdmin && !hasPassword),
    pendingApproval: isAdmin ? false : Boolean(u.pendingApproval),
  };
}

function withHashedPassword(u: StoredUser, plainFallback = '1'): StoredUser {
  if (u.passwordHash && u.passwordHash.startsWith('scrypt$')) {
    const { password: _p, ...rest } = u;
    return rest;
  }
  if ((u.isAdmin || u.id === 'u-admin') && !u.password) {
    return u;
  }
  const plain = (u.password ?? '').toString().trim() || plainFallback;
  const { password: _p, ...rest } = u;
  return { ...rest, passwordHash: hashPassword(plain) };
}

export class FileStore {
  readonly root: string;
  readonly machineId: string;
  readonly assets: AssetStore;
  private instCache = new Map<string, { mtimeMs: number; size: number; data: InstructionFile }>();

  constructor(root: string, machineId: string) {
    this.root = root;
    this.machineId = sanitizeFileName(machineId);
    this.assets = new AssetStore(path.join(root, 'assets'));
  }

  // ---------- paths ----------
  private p(...segments: string[]) {
    return path.join(this.root, ...segments);
  }
  get instructionsDir() {
    return this.p('instructions');
  }
  get auditDir() {
    return this.p('audit');
  }
  get presenceDir() {
    return this.p('presence');
  }
  get locksDir() {
    return this.p('locks');
  }
  get defaultBackupsDir() {
    return this.p('backups');
  }
  private instructionPath(id: string) {
    return path.join(this.instructionsDir, `${sanitizeFileName(id)}.json`);
  }

  private lock<T>(name: string, fn: () => Promise<T>) {
    return withLock(this.locksDir, name, fn);
  }

  // ---------- lifecycle ----------
  async isInitialized(): Promise<boolean> {
    return exists(this.p('meta.json'));
  }

  async hasAnyData(): Promise<boolean> {
    const [users, groups, insts] = await Promise.all([
      readJson<StoredUser[]>(this.p('users.json'), []),
      readJson<Group[]>(this.p('groups.json'), []),
      fsp.readdir(this.instructionsDir).catch(() => [] as string[]),
    ]);
    return users.length > 0 || groups.length > 0 || insts.some((f) => f.endsWith('.json'));
  }

  async init(): Promise<void> {
    for (const d of [
      this.instructionsDir,
      this.auditDir,
      this.presenceDir,
      this.locksDir,
      this.assets.dir,
      this.defaultBackupsDir,
    ]) {
      await ensureDir(d);
    }
    if (!(await this.isInitialized())) {
      await this.lock('meta', async () => {
        if (await exists(this.p('meta.json'))) return;
        const meta: MetaFile = { schema: 1, version: 1, createdAt: new Date().toISOString() };
        await writeJsonAtomic(this.p('meta.json'), meta);
        await this.addAudit({
          userId: 'system',
          userName: 'Система',
          element: 'База даних',
          actionType: 'create',
          newValue: 'Ініціалізація спільної бази інструкцій',
        });
      });
    }
  }

  private async readMeta(): Promise<MetaFile> {
    return readJson<MetaFile>(this.p('meta.json'), { schema: 1, version: 1, createdAt: new Date().toISOString() });
  }

  async getVersion(): Promise<number> {
    return (await this.readMeta()).version || 1;
  }

  private async bumpVersion(extra?: Partial<MetaFile>): Promise<number> {
    return this.lock('meta', async () => {
      const meta = await this.readMeta();
      meta.version = (meta.version || 0) + 1;
      Object.assign(meta, extra);
      await writeJsonAtomic(this.p('meta.json'), meta);
      return meta.version;
    });
  }

  // ---------- audit ----------
  async addAudit(entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'formattedDate'> & Partial<AuditLogEntry>) {
    const full: AuditLogEntry = {
      id: entry.id || uid('log'),
      timestamp: entry.timestamp || new Date().toISOString(),
      formattedDate: entry.formattedDate || getFormattedNow(),
      ...entry,
    } as AuditLogEntry;
    await ensureDir(this.auditDir);
    await withRetry(() =>
      fsp.appendFile(path.join(this.auditDir, `${this.machineId}.jsonl`), JSON.stringify(full) + '\n', 'utf-8')
    );
    return full;
  }

  async readAllAudit(): Promise<AuditLogEntry[]> {
    const files = (await fsp.readdir(this.auditDir).catch(() => [] as string[])).filter((f) => f.endsWith('.jsonl'));
    const all: AuditLogEntry[] = [];
    const seen = new Set<string>();
    for (const f of files) {
      const raw = await withRetry(() => fsp.readFile(path.join(this.auditDir, f), 'utf-8')).catch(() => '');
      for (const line of raw.split(/\r?\n/)) {
        if (!line.trim()) continue;
        try {
          const e = JSON.parse(line) as AuditLogEntry;
          if (seen.has(e.id)) continue;
          seen.add(e.id);
          all.push(e);
        } catch {
          /* skip partial line */
        }
      }
    }
    all.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
    return all;
  }

  async getAuditLogs(filters: { instructionId?: string; userId?: string; actionType?: string; search?: string } = {}) {
    let logs = await this.readAllAudit();
    if (filters.instructionId) logs = logs.filter((l) => l.instructionId === filters.instructionId);
    if (filters.userId) logs = logs.filter((l) => l.userId === filters.userId);
    if (filters.actionType) logs = logs.filter((l) => l.actionType === filters.actionType);
    if (filters.search) {
      const q = filters.search.toLowerCase();
      logs = logs.filter(
        (l) =>
          (l.userName || '').toLowerCase().includes(q) ||
          (l.instructionTitle || '').toLowerCase().includes(q) ||
          (l.element || '').toLowerCase().includes(q) ||
          (l.newValue || '').toLowerCase().includes(q)
      );
    }
    return logs;
  }

  // ---------- users ----------
  private async readUsers(): Promise<StoredUser[]> {
    const list = await readJson<StoredUser[]>(this.p('users.json'), []);
    let hasAdmin = list.some((u) => u.isAdmin || u.id === 'u-admin');
    if (!hasAdmin) {
      const builtInAdmin: StoredUser = {
        id: 'u-admin',
        name: 'Адміністратор',
        initials: 'АД.',
        isAdmin: true,
        createdAt: getFormattedNow().split(' ')[0],
      };
      const updated = [builtInAdmin, ...list];
      await writeJsonAtomic(this.p('users.json'), updated).catch(() => {});
      return updated;
    }
    return list.map((u) => (u.id === 'u-admin' ? { ...u, isAdmin: true } : u));
  }

  async getUsers(): Promise<UserProfile[]> {
    return (await this.readUsers()).map(safeUser);
  }

  async createUser(input: {
    name: string;
    password?: string;
    creatorName?: string;
    createdByAdmin?: boolean;
  }): Promise<UserProfile> {
    const trimmedName = (input.name || '').trim();
    if (!trimmedName) throw new Error('Введіть ім’я та прізвище або ініціали');

    const isPending = !input.createdByAdmin;

    const created = await this.lock('users', async () => {
      const users = await this.readUsers();
      if (users.some((u) => u.name.toLowerCase() === trimmedName.toLowerCase())) {
        throw new Error('Користувач з таким ім’ям вже існує');
      }
      const newUser: StoredUser = {
        id: `u-${Date.now()}`,
        name: trimmedName,
        initials: computeInitials(trimmedName),
        createdAt: getFormattedNow().split(' ')[0],
        pendingApproval: isPending,
        passwordHash: hashPassword((input.password || '').trim() || '1'),
      };
      users.push(newUser);
      await writeJsonAtomic(this.p('users.json'), users);
      return newUser;
    });

    await this.addAudit({
      userId: created.id,
      userName: input.creatorName || trimmedName,
      element: 'Користувачі',
      actionType: 'create',
      newValue: isPending
        ? `Створено заявку на профіль користувача (очікує підтвердження Адміна): ${trimmedName} (${created.initials})`
        : `Адміністратор створив профіль користувача: ${trimmedName} (${created.initials})`,
    });
    await this.bumpVersion();
    return safeUser(created);
  }

  async loginUser(userId: string, password?: string): Promise<UserProfile> {
    const users = await this.readUsers();
    const user = users.find((u) => u.id === userId);
    if (!user) throw new Error('Користувача не знайдено');

    const isAdminUser = Boolean(user.isAdmin || user.id === 'u-admin');
    const hasPassword = Boolean((user.passwordHash && user.passwordHash.startsWith('scrypt$')) || user.password);

    if (isAdminUser && !hasPassword) {
      throw new Error('Для профілю «Адміністратор» спочатку задайте пароль адміністратора');
    }

    if (!isAdminUser && user.pendingApproval) {
      throw new Error('Ваш профіль очікує підтвердження Адміністратором. Зверніться до Адміна.');
    }

    if (!verifyPassword(user, (password || '').trim())) {
      throw new Error('Невірний персональний пароль користувача');
    }
    // Transparently upgrade legacy plain-text passwords.
    if (!user.passwordHash && user.password) {
      await this.lock('users', async () => {
        const fresh = await this.readUsers();
        const idx = fresh.findIndex((u) => u.id === userId);
        if (idx >= 0 && !fresh[idx].passwordHash) {
          fresh[idx] = withHashedPassword(fresh[idx]);
          await writeJsonAtomic(this.p('users.json'), fresh);
        }
      }).catch(() => {});
    }
    return safeUser(user);
  }

  async approveUser(input: {
    targetUserId: string;
    adminPassword?: string;
    actorUserId?: string;
    actorName?: string;
  }): Promise<UserProfile[]> {
    const usersSnapshot = await this.readUsers();
    const actor = input.actorUserId
      ? usersSnapshot.find((u) => u.id === input.actorUserId)
      : undefined;
    const isActorAdmin = Boolean(actor && (actor.isAdmin || actor.id === 'u-admin'));

    if (!isActorAdmin) {
      if (!input.adminPassword) {
        throw new Error('Підтвердити створення нового користувача може лише Адміністратор');
      }
      await this.verifyAdminPassword(input.adminPassword);
    }

    let approvedName = '';
    const updatedList = await this.lock('users', async () => {
      const users = await this.readUsers();
      const idx = users.findIndex((u) => u.id === input.targetUserId);
      if (idx < 0) throw new Error('Користувача не знайдено');
      approvedName = users[idx].name;
      users[idx] = {
        ...users[idx],
        pendingApproval: false,
      };
      await writeJsonAtomic(this.p('users.json'), users);
      return users;
    });

    await this.addAudit({
      userId: actor?.id || 'u-admin',
      userName: input.actorName || actor?.name || 'Адміністратор',
      element: 'Користувачі',
      actionType: 'edit',
      newValue: `Адміністратор підтвердив створення профілю користувача «${approvedName}»`,
    });
    await this.bumpVersion();
    return updatedList.map(safeUser);
  }

  async renameUser(input: {
    targetUserId: string;
    newName: string;
    actorUserId?: string;
    adminPassword?: string;
    actorName?: string;
  }): Promise<UserProfile[]> {
    const trimmedName = (input.newName || '').trim();
    if (!trimmedName) {
      throw new Error('Введіть нове ім’я (нікнейм) користувача');
    }

    const usersSnapshot = await this.readUsers();
    const actor = input.actorUserId
      ? usersSnapshot.find((u) => u.id === input.actorUserId)
      : undefined;
    const isActorAdmin = Boolean(actor && (actor.isAdmin || actor.id === 'u-admin'));
    const isSelfRename = Boolean(input.actorUserId && input.actorUserId === input.targetUserId);

    if (!isSelfRename && !isActorAdmin) {
      if (!input.adminPassword) {
        throw new Error('Змінювати нікнейм інших користувачів може лише Адміністратор');
      }
      await this.verifyAdminPassword(input.adminPassword);
    }

    let prevName = '';
    const updatedList = await this.lock('users', async () => {
      const users = await this.readUsers();
      const idx = users.findIndex((u) => u.id === input.targetUserId);
      if (idx < 0) throw new Error('Користувача не знайдено');
      if (
        users.some(
          (u, i) => i !== idx && u.name.trim().toLowerCase() === trimmedName.toLowerCase()
        )
      ) {
        throw new Error('Користувач з таким нікнеймом вже існує');
      }
      prevName = users[idx].name;
      const nextInitials = computeInitials(trimmedName);
      users[idx] = {
        ...users[idx],
        name: trimmedName,
        initials: nextInitials,
      };
      await writeJsonAtomic(this.p('users.json'), users);
      return users;
    });

    if (prevName !== trimmedName) {
      await this.addAudit({
        userId: actor?.id || input.targetUserId,
        userName: input.actorName || actor?.name || trimmedName,
        element: 'Користувачі',
        actionType: 'edit',
        prevValue: prevName,
        newValue: `Змінено нікнейм користувача з «${prevName}» на «${trimmedName}»`,
      });
      await this.bumpVersion();
    }
    return updatedList.map(safeUser);
  }

  /** Set initial admin password (or change it if currentPassword matches). */
  async setupAdminPassword(input: { newPassword: string; currentPassword?: string }): Promise<UserProfile> {
    const nextPass = (input.newPassword || '').trim();
    if (!nextPass) {
      throw new Error('Введіть новий пароль Адміністратора');
    }

    const updatedAdmin = await this.lock('users', async () => {
      const users = await this.readUsers();
      const idx = users.findIndex((u) => u.isAdmin || u.id === 'u-admin');
      if (idx < 0) throw new Error('Профіль Адміністратора не знайдено');

      const admin = users[idx];
      const hasExistingPass = Boolean(
        (admin.passwordHash && admin.passwordHash.startsWith('scrypt$')) || admin.password
      );
      if (hasExistingPass) {
        if (!verifyPassword(admin, (input.currentPassword || '').trim())) {
          throw new Error('Невірний поточний пароль Адміністратора');
        }
      }

      const updated: StoredUser = {
        ...admin,
        isAdmin: true,
        passwordHash: hashPassword(nextPass),
      };
      delete updated.password;
      users[idx] = updated;
      await writeJsonAtomic(this.p('users.json'), users);
      return updated;
    });

    await this.addAudit({
      userId: updatedAdmin.id,
      userName: updatedAdmin.name,
      element: 'Адміністратор',
      actionType: 'edit',
      newValue: 'Встановлено або оновлено пароль Адміністратора',
    });
    await this.bumpVersion();
    return safeUser(updatedAdmin);
  }

  async verifyAdminPassword(password: string): Promise<{ valid: boolean }> {
    const users = await this.readUsers();
    const admin = users.find((u) => u.isAdmin || u.id === 'u-admin');
    if (!admin) throw new Error('Профіль Адміністратора не знайдено');

    const hasExistingPass = Boolean(
      (admin.passwordHash && admin.passwordHash.startsWith('scrypt$')) || admin.password
    );
    if (!hasExistingPass) {
      throw new Error(
        'Пароль Адміністратора ще не заданий. Спочатку увійдіть у профіль «Адміністратор» і задайте пароль.'
      );
    }
    if (!verifyPassword(admin, (password || '').trim())) {
      throw new Error('Невірний пароль Адміністратора');
    }
    return { valid: true };
  }

  async deleteUser(input: {
    targetUserId: string;
    adminPassword?: string;
    actorUserId?: string;
    actorName?: string;
  }): Promise<UserProfile[]> {
    const usersSnapshot = await this.readUsers();
    const actor = input.actorUserId
      ? usersSnapshot.find((u) => u.id === input.actorUserId)
      : undefined;
    const isActorAdmin = Boolean(actor && (actor.isAdmin || actor.id === 'u-admin'));

    if (!isActorAdmin || input.adminPassword) {
      await this.verifyAdminPassword(input.adminPassword || '');
    }

    let deletedUser: StoredUser | null = null;
    const remaining = await this.lock('users', async () => {
      const users = await this.readUsers();
      const target = users.find((u) => u.id === input.targetUserId);
      if (!target) throw new Error('Користувача не знайдено');
      if (target.isAdmin || target.id === 'u-admin') {
        throw new Error('Вбудований профіль «Адміністратор» видалити не можна');
      }
      deletedUser = target;
      const next = users.filter((u) => u.id !== input.targetUserId);
      await writeJsonAtomic(this.p('users.json'), next);
      return next;
    });

    if (deletedUser) {
      await this.addAudit({
        userId: 'u-admin',
        userName: input.actorName || 'Адміністратор',
        element: 'Користувачі',
        actionType: 'delete',
        prevValue: (deletedUser as StoredUser).name,
        newValue: `Видалено користувача «${(deletedUser as StoredUser).name}»`,
      });
      await this.bumpVersion();
    }
    return remaining.map(safeUser);
  }

  async resetUserPassword(input: {
    targetUserId: string;
    newPassword: string;
    adminPassword: string;
    actorName?: string;
  }): Promise<UserProfile[]> {
    await this.verifyAdminPassword(input.adminPassword);
    const nextPass = (input.newPassword || '').trim();
    if (!nextPass) throw new Error('Введіть новий пароль користувача');

    let targetName = '';
    const updatedList = await this.lock('users', async () => {
      const users = await this.readUsers();
      const idx = users.findIndex((u) => u.id === input.targetUserId);
      if (idx < 0) throw new Error('Користувача не знайдено');
      targetName = users[idx].name;
      const updated = {
        ...users[idx],
        passwordHash: hashPassword(nextPass),
      };
      delete updated.password;
      users[idx] = updated;
      await writeJsonAtomic(this.p('users.json'), users);
      return users;
    });

    await this.addAudit({
      userId: 'u-admin',
      userName: input.actorName || 'Адміністратор',
      element: 'Користувачі',
      actionType: 'edit',
      newValue: `Адміністратор змінив пароль для користувача «${targetName}»`,
    });
    await this.bumpVersion();
    return updatedList.map(safeUser);
  }

  async updateUserPreferences(input: {
    userId: string;
    favoriteGroupIds?: string[];
    favoriteSubGroupIds?: string[];
    favoriteInstructionIds?: string[];
    recentInstructions?: RecentInstructionItem[];
    personalNotes?: PersonalNote[];
    personalTags?: Tag[];
  }): Promise<UserProfile> {
    if (!input.userId) throw new Error('Не вказано користувача');
    const updatedUser = await this.lock('users', async () => {
      const users = await this.readUsers();
      const idx = users.findIndex((u) => u.id === input.userId);
      if (idx < 0) throw new Error('Користувача не знайдено');
      const current = users[idx];
      const next: StoredUser = {
        ...current,
        favoriteGroupIds: input.favoriteGroupIds ?? current.favoriteGroupIds ?? [],
        favoriteSubGroupIds: input.favoriteSubGroupIds ?? current.favoriteSubGroupIds ?? [],
        favoriteInstructionIds: input.favoriteInstructionIds ?? current.favoriteInstructionIds ?? [],
        recentInstructions: (input.recentInstructions ?? current.recentInstructions ?? []).slice(0, 30),
        personalNotes: input.personalNotes ?? current.personalNotes ?? [],
        personalTags: input.personalTags ?? current.personalTags ?? [],
      };
      users[idx] = next;
      await writeJsonAtomic(this.p('users.json'), users);
      return next;
    });
    return safeUser(updatedUser);
  }

  // ---------- groups & tags ----------
  async getGroups(): Promise<Group[]> {
    return readJson<Group[]>(this.p('groups.json'), []);
  }

  async getTags(): Promise<Tag[]> {
    return readJson<Tag[]>(this.p('tags.json'), []);
  }

  async saveGroups(groups: Group[], user?: { id?: string; name?: string } | null) {
    await this.lock('groups', () => writeJsonAtomic(this.p('groups.json'), groups || []));
    await this.addAudit({
      userId: user?.id || 'u-anon',
      userName: user?.name || 'Користувач',
      element: 'Групи та підгрупи',
      actionType: 'edit',
      newValue: `Оновлено структуру груп (всього груп: ${(groups || []).length})`,
    });
    await this.bumpVersion();
    return { success: true, groups };
  }

  async saveTags(tags: Tag[], user?: { id?: string; name?: string } | null) {
    await this.lock('tags', () => writeJsonAtomic(this.p('tags.json'), tags || []));
    await this.addAudit({
      userId: user?.id || 'u-anon',
      userName: user?.name || 'Користувач',
      element: 'Теги',
      actionType: 'edit',
      newValue: `Оновлено список тегів (всього: ${(tags || []).length})`,
    });
    await this.bumpVersion();
    return { success: true, tags };
  }

  // ---------- instructions ----------
  private async readInstructionFile(file: string): Promise<InstructionFile | null> {
    try {
      const st = await withRetry(() => fsp.stat(file));
      const cached = this.instCache.get(file);
      if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) return cached.data;
      const data = await readJson<InstructionFile | null>(file, null);
      if (!data || !data.instruction) return null;
      this.instCache.set(file, { mtimeMs: st.mtimeMs, size: st.size, data });
      return data;
    } catch (err: any) {
      if (err?.code === 'ENOENT') {
        this.instCache.delete(file);
        return null;
      }
      throw err;
    }
  }

  async listInstructionFiles(): Promise<InstructionFile[]> {
    const names = (await fsp.readdir(this.instructionsDir).catch(() => [] as string[])).filter((f) =>
      f.endsWith('.json')
    );
    const files = names.map((n) => path.join(this.instructionsDir, n));
    const live = new Set(files);
    for (const k of this.instCache.keys()) if (!live.has(k)) this.instCache.delete(k);

    const results: InstructionFile[] = [];
    // Read with limited parallelism to stay friendly to SMB servers.
    const queue = [...files];
    const workers = Array.from({ length: Math.min(8, queue.length) }, async () => {
      while (queue.length) {
        const f = queue.shift()!;
        const data = await this.readInstructionFile(f);
        if (data) results.push(data);
      }
    });
    await Promise.all(workers);
    results.sort((a, b) => (b.createdTs || 0) - (a.createdTs || 0));
    return results;
  }

  async listInstructions(): Promise<Instruction[]> {
    return (await this.listInstructionFiles()).map((f) => f.instruction);
  }

  async getInstruction(id: string): Promise<Instruction | null> {
    return (await this.readInstructionFile(this.instructionPath(id)))?.instruction || null;
  }

  async getLibrary() {
    const [groups, tags, instructions, version, appSettings] = await Promise.all([
      this.getGroups(),
      this.getTags(),
      this.listInstructions(),
      this.getVersion(),
      this.getAppSettings(),
    ]);
    return { groups, tags, instructions, version, validityMonths: appSettings.validityMonths };
  }

  private async writeInstruction(inst: Instruction, createdTs?: number) {
    const file = this.instructionPath(inst.id);
    const prev = await this.readInstructionFile(file);
    const data: InstructionFile = { createdTs: prev?.createdTs || createdTs || Date.now(), instruction: inst };
    await writeJsonAtomic(file, data);
    this.instCache.delete(file);
  }

  async saveInstruction(input: SaveInstructionInput): Promise<SaveInstructionOutput> {
    const { instruction, baseVersion, user, force } = input;
    if (!instruction || !instruction.id) throw new Error('Некоректні дані інструкції');

    const result = await this.lock(`inst-${instruction.id}`, async () => {
      const existing = await this.getInstruction(instruction.id);

      // CONFLICT DETECTION: someone else saved a newer revision since this user started editing.
      if (
        !force &&
        existing &&
        baseVersion !== undefined &&
        existing.version &&
        existing.version > baseVersion &&
        existing.lastModifiedBy &&
        existing.lastModifiedBy !== user?.name
      ) {
        return {
          conflict: true,
          message: `Інструкцію «${existing.title}» щойно відредагував користувач ${existing.lastModifiedBy} (${existing.updatedAt}). Неможливо перезаписати зміни без попереднього узгодження.`,
          serverInstruction: existing,
        } as SaveInstructionOutput;
      }

      const externalized = await this.assets.externalizeInstruction(instruction);
      const updated: Instruction = {
        ...externalized,
        version: (existing?.version || 0) + 1,
        lastModifiedBy: user?.name || 'Користувач',
        updatedAt: getFormattedNow(),
      };
      await this.writeInstruction(updated);

      const changes: string[] = [];
      if (!existing) {
        changes.push(`Створено нову інструкцію «${updated.title}»`);
      } else {
        if (existing.title !== updated.title) {
          changes.push(`Назву змінено з «${existing.title}» на «${updated.title}»`);
        }
        if ((existing.description || '') !== (updated.description || '')) changes.push('Оновлено короткий опис');
        if (existing.steps.length !== updated.steps.length) {
          changes.push(`Кількість кроків: було ${existing.steps.length}, стало ${updated.steps.length}`);
        }
        const existingTags = (existing.tags || []).join(', ');
        const newTags = (updated.tags || []).join(', ');
        if (existingTags !== newTags) changes.push(`Теги змінено: [${newTags}]`);
        const existingFiles = existing.steps.reduce((acc, s) => acc + (s.files?.length || 0), 0);
        const newFiles = updated.steps.reduce((acc, s) => acc + (s.files?.length || 0), 0);
        if (existingFiles !== newFiles) changes.push(`Вкладені файли: ${newFiles} шт.`);
        if (existing.lastVerifiedAt !== updated.lastVerifiedAt && updated.lastVerifiedAt) {
          changes.push('Підтверджено актуальність інструкції (на 6 міс.)');
        }
        if (changes.length === 0) changes.push('Внесено зміни або підтверджено актуальність файлів інструкції');
      }

      await this.addAudit({
        userId: user?.id || 'u-anon',
        userName: user?.name || 'Користувач',
        instructionId: updated.id,
        instructionTitle: updated.title,
        element: existing ? 'Редагування інструкції' : 'Створення інструкції',
        actionType: existing ? 'edit' : 'create',
        prevValue: existing ? existing.title : undefined,
        newValue: changes.join('; '),
      });

      return { success: true, instruction: updated } as SaveInstructionOutput;
    });

    if (result.success) result.version = await this.bumpVersion();
    return result;
  }

  async deleteInstruction(id: string, user?: { id?: string; name?: string } | null) {
    const deleted = await this.lock(`inst-${id}`, async () => {
      const inst = await this.getInstruction(id);
      if (!inst) return null;
      await withRetry(() => fsp.rm(this.instructionPath(id), { force: true }));
      this.instCache.delete(this.instructionPath(id));
      return inst;
    });
    if (deleted) {
      await this.moveToTrash({
        item: {
          type: 'instruction',
          title: deleted.title,
          deletedBy: user?.name || 'Користувач',
          instruction: deleted,
        },
        user,
        skipAudit: true,
      }).catch(() => {});

      await this.addAudit({
        userId: user?.id || 'u-anon',
        userName: user?.name || 'Користувач',
        instructionId: id,
        instructionTitle: deleted.title,
        element: 'Видалення інструкції',
        actionType: 'delete',
        prevValue: deleted.title,
        newValue: 'Інструкцію переміщено до Кошика (на 30 днів)',
      });
      await this.bumpVersion();
    }
    return { success: true };
  }

  // ---------- instruction read / view tracking (for Admin) ----------
  async recordInstructionView(input: {
    instructionId: string;
    user: { id: string; name: string; initials?: string; isAdmin?: boolean } | null;
  }): Promise<InstructionViewEntry[]> {
    const { instructionId, user } = input;
    if (!instructionId || !user || !user.id) {
      return this.getInstructionViews(instructionId);
    }

    const inst = await this.getInstruction(instructionId).catch(() => null);
    const nowIso = new Date().toISOString();
    const formatted = getFormattedNow();

    const viewsForInst = await this.lock('views', async () => {
      const allViews = await readJson<Record<string, InstructionViewEntry[]>>(this.p('views.json'), {});
      const list = Array.isArray(allViews[instructionId]) ? [...allViews[instructionId]] : [];
      const entry: InstructionViewEntry = {
        userId: user.id,
        userName: user.name,
        userInitials: user.initials || computeInitials(user.name),
        viewedAt: formatted,
        timestamp: nowIso,
        instructionVersion: inst?.version || 1,
      };
      const existingIdx = list.findIndex((v) => v.userId === user.id);
      if (existingIdx >= 0) {
        list[existingIdx] = entry;
      } else {
        list.push(entry);
      }
      list.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
      allViews[instructionId] = list;
      await writeJsonAtomic(this.p('views.json'), allViews);
      return list;
    });

    // Also update user's recentInstructions list
    await this.lock('users', async () => {
      const users = await this.readUsers();
      const idx = users.findIndex((u) => u.id === user.id);
      if (idx >= 0) {
        const prevRecent = users[idx].recentInstructions || [];
        const nextRecent: RecentInstructionItem[] = [
          { instructionId, viewedAt: formatted },
          ...prevRecent.filter((r) => r.instructionId !== instructionId),
        ].slice(0, 30);
        users[idx] = { ...users[idx], recentInstructions: nextRecent };
        await writeJsonAtomic(this.p('users.json'), users);
      }
    }).catch(() => {});

    return viewsForInst;
  }

  async getInstructionViews(instructionId: string): Promise<InstructionViewEntry[]> {
    if (!instructionId) return [];
    const allViews = await readJson<Record<string, InstructionViewEntry[]>>(this.p('views.json'), {});
    const list = Array.isArray(allViews[instructionId]) ? allViews[instructionId] : [];
    return [...list].sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
  }

  // ---------- 30-day Trash bin (instructions, folders, subfolders) ----------
  private async readAndCleanTrash(): Promise<TrashItem[]> {
    const raw = await readJson<TrashItem[]>(this.p('trash.json'), []);
    const cutoff = Date.now() - TRASH_RETENTION_MS;
    const valid = (Array.isArray(raw) ? raw : []).filter((item) => {
      const ts = item.deletedAt ? Date.parse(item.deletedAt) : NaN;
      return isNaN(ts) || ts >= cutoff;
    });
    if (valid.length !== raw.length) {
      await writeJsonAtomic(this.p('trash.json'), valid).catch(() => {});
    }
    valid.sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''));
    return valid;
  }

  async getTrashItems(): Promise<TrashItem[]> {
    return this.readAndCleanTrash();
  }

  async moveToTrash(input: {
    item: Omit<TrashItem, 'id' | 'deletedAt' | 'deletedAtFormatted'>;
    user?: { id?: string; name?: string } | null;
    skipAudit?: boolean;
  }): Promise<TrashItem[]> {
    const fullItem: TrashItem = {
      ...input.item,
      id: uid('trash'),
      deletedAt: new Date().toISOString(),
      deletedAtFormatted: getFormattedNow(),
      deletedBy: input.user?.name || input.item.deletedBy || 'Користувач',
    };

    const nextList = await this.lock('trash', async () => {
      const list = await this.readAndCleanTrash();
      list.unshift(fullItem);
      await writeJsonAtomic(this.p('trash.json'), list);
      return list;
    });

    if (!input.skipAudit) {
      await this.addAudit({
        userId: input.user?.id || 'u-anon',
        userName: input.user?.name || 'Користувач',
        element: 'Кошик',
        actionType: 'delete',
        prevValue: fullItem.title,
        newValue: `Переміщено до Кошика (${fullItem.type === 'group' ? 'папка' : fullItem.type === 'subgroup' ? 'підпапка' : 'інструкція'}): «${fullItem.title}»`,
      });
    }
    return nextList;
  }

  async restoreTrashItem(input: {
    trashId: string;
    user?: { id?: string; name?: string } | null;
  }): Promise<{
    trashItems: TrashItem[];
    groups: Group[];
    instructions: Instruction[];
  }> {
    const { item, remainingTrash } = await this.lock('trash', async () => {
      const list = await this.readAndCleanTrash();
      const found = list.find((t) => t.id === input.trashId) || null;
      if (!found) throw new Error('Елемент у Кошику не знайдено');
      const next = list.filter((t) => t.id !== input.trashId);
      await writeJsonAtomic(this.p('trash.json'), next);
      return { item: found, remainingTrash: next };
    });

    if (item.type === 'instruction' && item.instruction) {
      await this.lock(`inst-${item.instruction.id}`, async () => {
        await this.writeInstruction({
          ...item.instruction!,
          updatedAt: getFormattedNow(),
        });
      });
    } else if (item.type === 'group' && item.group) {
      await this.lock('groups', async () => {
        const groups = await this.getGroups();
        if (!groups.some((g) => g.id === item.group!.id)) {
          groups.push(item.group!);
          await writeJsonAtomic(this.p('groups.json'), groups);
        }
      });
      if (Array.isArray(item.relatedInstructions)) {
        for (const relInst of item.relatedInstructions) {
          await this.lock(`inst-${relInst.id}`, async () => {
            const existsNow = await this.getInstruction(relInst.id);
            if (!existsNow) {
              await this.writeInstruction(relInst);
            } else if (!existsNow.groupId) {
              await this.writeInstruction({ ...existsNow, groupId: item.group!.id });
            }
          });
        }
      }
    } else if (item.type === 'subgroup' && item.subGroup) {
      await this.lock('groups', async () => {
        const groups = await this.getGroups();
        const pIdx = groups.findIndex(
          (g) => g.id === (item.parentGroupId || item.subGroup!.parentGroupId)
        );
        if (pIdx >= 0) {
          const sgs = groups[pIdx].subGroups || [];
          if (!sgs.some((s) => s.id === item.subGroup!.id)) {
            groups[pIdx] = {
              ...groups[pIdx],
              subGroups: [...sgs, item.subGroup!],
            };
            await writeJsonAtomic(this.p('groups.json'), groups);
          }
        }
      });
      if (Array.isArray(item.relatedInstructions)) {
        for (const relInst of item.relatedInstructions) {
          await this.lock(`inst-${relInst.id}`, async () => {
            const existsNow = await this.getInstruction(relInst.id);
            if (!existsNow) {
              await this.writeInstruction(relInst);
            } else {
              await this.writeInstruction({ ...existsNow, subGroupId: item.subGroup!.id });
            }
          });
        }
      }
    }

    await this.addAudit({
      userId: input.user?.id || 'u-anon',
      userName: input.user?.name || 'Користувач',
      instructionId: item.instruction?.id,
      instructionTitle: item.instruction?.title,
      element: 'Відновлення з Кошика',
      actionType: 'restore',
      newValue: `Відновлено з Кошика: «${item.title}»`,
    });
    await this.bumpVersion();

    const [groups, instructions] = await Promise.all([this.getGroups(), this.listInstructions()]);
    return { trashItems: remainingTrash, groups, instructions };
  }

  async purgeTrashItem(input: {
    trashId: string;
    user?: { id?: string; name?: string } | null;
  }): Promise<TrashItem[]> {
    let removedTitle = '';
    const nextList = await this.lock('trash', async () => {
      const list = await this.readAndCleanTrash();
      const target = list.find((t) => t.id === input.trashId);
      removedTitle = target?.title || '';
      const next = list.filter((t) => t.id !== input.trashId);
      await writeJsonAtomic(this.p('trash.json'), next);
      return next;
    });
    if (removedTitle) {
      await this.addAudit({
        userId: input.user?.id || 'u-anon',
        userName: input.user?.name || 'Користувач',
        element: 'Кошик',
        actionType: 'delete',
        prevValue: removedTitle,
        newValue: `Остаточно видалено з Кошика: «${removedTitle}»`,
      });
    }
    return nextList;
  }

  async emptyTrash(input?: { user?: { id?: string; name?: string } | null }): Promise<TrashItem[]> {
    await this.lock('trash', () => writeJsonAtomic(this.p('trash.json'), []));
    await this.addAudit({
      userId: input?.user?.id || 'u-anon',
      userName: input?.user?.name || 'Користувач',
      element: 'Кошик',
      actionType: 'delete',
      newValue: 'Очищено весь Кошик',
    });
    return [];
  }

  // ---------- presence ----------
  async heartbeat(instructionId: string, userId: string, userName: string) {
    if (!instructionId || !userId) return { editors: [], otherEditors: [] };
    const dir = path.join(this.presenceDir, sanitizeFileName(instructionId));
    await ensureDir(dir);
    await writeJsonAtomic(path.join(dir, `${sanitizeFileName(userId)}.json`), {
      userId,
      userName: userName || 'Користувач',
      lastSeen: Date.now(),
    });

    const now = Date.now();
    const editors: { userId: string; userName: string; lastSeen: number }[] = [];
    for (const f of await fsp.readdir(dir).catch(() => [] as string[])) {
      if (!f.endsWith('.json')) continue;
      const full = path.join(dir, f);
      const info = await readJson<{ userId: string; userName: string; lastSeen: number } | null>(full, null).catch(
        () => null
      );
      if (!info) continue;
      if (now - info.lastSeen > PRESENCE_TTL_MS) {
        if (now - info.lastSeen > 4 * PRESENCE_TTL_MS) fsp.rm(full, { force: true }).catch(() => {});
        continue;
      }
      editors.push(info);
    }
    return { editors, otherEditors: editors.filter((e) => e.userId !== userId) };
  }

  async leavePresence(instructionId: string, userId: string) {
    if (!instructionId || !userId) return { success: true };
    const file = path.join(this.presenceDir, sanitizeFileName(instructionId), `${sanitizeFileName(userId)}.json`);
    await fsp.rm(file, { force: true }).catch(() => {});
    return { success: true };
  }

  // ---------- settings & backups ----------
  private async readSettings(): Promise<SharedSettings> {
    return readJson<SharedSettings>(this.p('settings.json'), {});
  }

  async getAppSettings(): Promise<AppSettings> {
    const s = await this.readSettings();
    const months = Number(s.validityMonths);
    return {
      validityMonths: !isNaN(months) && months >= 1 && months <= 120 ? Math.round(months) : 6,
    };
  }

  async saveAppSettings(input: { validityMonths: number; actorName?: string }): Promise<AppSettings> {
    const clamped = Math.max(1, Math.min(120, Math.round(Number(input.validityMonths) || 6)));
    await this.lock('settings', async () => {
      const current = await this.readSettings();
      await writeJsonAtomic(this.p('settings.json'), {
        ...current,
        validityMonths: clamped,
      });
    });
    await this.addAudit({
      userId: 'u-admin',
      userName: input.actorName || 'Адміністратор',
      element: 'Налаштування Адміністратора',
      actionType: 'edit',
      newValue: `Змінено термін актуальності інструкцій та прикріплених файлів: ${clamped} міс.`,
    });
    await this.bumpVersion();
    return { validityMonths: clamped };
  }

  async getBackupsDir(): Promise<string> {
    await ensureDir(this.defaultBackupsDir);
    return this.defaultBackupsDir;
  }

  async getBackupDirSetting() {
    const dir = await this.getBackupsDir();
    return {
      customBackupDir: '',
      effectiveDir: dir,
      defaultDir: this.defaultBackupsDir,
    };
  }

  async saveBackupDirSetting(_backupDir: string) {
    return { success: true, ...(await this.getBackupDirSetting()) };
  }

  private async cleanupOldBackups(dir: string) {
    const cutoff = Date.now() - BACKUP_RETENTION_MS;
    for (const file of await fsp.readdir(dir).catch(() => [] as string[])) {
      if (!file.endsWith('.json')) continue;
      const full = path.join(dir, file);
      try {
        const st = await fsp.stat(full);
        if (st.mtimeMs < cutoff) await fsp.rm(full, { force: true });
      } catch {
        /* ignore */
      }
    }
  }

  /**
   * Deeply compare two snapshots (`fromSnap` -> `toSnap`) across:
   * - Groups (folders) and SubGroups (subfolders)
   * - Tags (names and colors)
   * - Instructions, their Steps (stages), Attached Files, and Photos
   */
  private computeSnapshotsDiff(
    fromSnap: { groups?: Group[]; tags?: Tag[]; instructions?: Instruction[]; users?: UserProfile[] },
    toSnap: { groups?: Group[]; tags?: Tag[]; instructions?: Instruction[]; users?: UserProfile[] }
  ) {
    const fromGroups = fromSnap.groups || [];
    const toGroups = toSnap.groups || [];
    const fromTags = fromSnap.tags || [];
    const toTags = toSnap.tags || [];
    const fromInsts = fromSnap.instructions || [];
    const toInsts = toSnap.instructions || [];
    const fromUsers = fromSnap.users || [];
    const toUsers = toSnap.users || [];

    const deletedItems: string[] = [];
    const changesSummary: string[] = [];

    // 1. Groups & SubGroups
    const fromGroupMap = new Map(fromGroups.map((g) => [g.id, g]));
    const toGroupMap = new Map(toGroups.map((g) => [g.id, g]));

    const groupsToAdd: { id: string; name: string; subGroups: string[] }[] = [];
    const groupsToDelete: { id: string; name: string; subGroups: string[] }[] = [];
    const groupsToUpdate: { id: string; name: string; changes: string[] }[] = [];

    for (const tg of toGroups) {
      const fg = fromGroupMap.get(tg.id);
      if (!fg) {
        const sgs = (tg.subGroups || []).map((s) => s.name);
        groupsToAdd.push({ id: tg.id, name: tg.name, subGroups: sgs });
        changesSummary.push(
          `+ Додано папку «${tg.name}»${sgs.length ? ` (підпапок: ${sgs.length})` : ''}`
        );
      } else {
        const gChanges: string[] = [];
        if (fg.name !== tg.name) {
          gChanges.push(`Перейменовано папку: «${fg.name}» → «${tg.name}»`);
        }
        const fromSgMap = new Map((fg.subGroups || []).map((s) => [s.id, s]));
        const toSgMap = new Map((tg.subGroups || []).map((s) => [s.id, s]));
        for (const tsg of tg.subGroups || []) {
          const fsg = fromSgMap.get(tsg.id);
          if (!fsg) {
            gChanges.push(`+ Додано підпапку «${tsg.name}»`);
          } else if (fsg.name !== tsg.name) {
            gChanges.push(`✎ Перейменовано підпапку «${fsg.name}» → «${tsg.name}»`);
          }
        }
        for (const fsg of fg.subGroups || []) {
          if (!toSgMap.has(fsg.id)) {
            gChanges.push(`- Видалено підпапку «${fsg.name}»`);
            deletedItems.push(`Видалено підпапку «${fsg.name}» (у папці «${fg.name}»)`);
          }
        }
        if (gChanges.length > 0) {
          groupsToUpdate.push({ id: tg.id, name: tg.name, changes: gChanges });
          changesSummary.push(`✎ Папка «${tg.name}»: ${gChanges.join('; ')}`);
        }
      }
    }

    for (const fg of fromGroups) {
      if (!toGroupMap.has(fg.id)) {
        const sgs = (fg.subGroups || []).map((s) => s.name);
        groupsToDelete.push({ id: fg.id, name: fg.name, subGroups: sgs });
        const msg = `Видалено папку «${fg.name}»${sgs.length ? ` (підпапки: ${sgs.join(', ')})` : ''}`;
        deletedItems.push(msg);
        changesSummary.push(`- ${msg}`);
      }
    }

    // 2. Tags
    const fromTagMap = new Map(fromTags.map((t) => [t.id || t.name, t]));
    const toTagMap = new Map(toTags.map((t) => [t.id || t.name, t]));

    const tagsToAdd: { id: string; name: string; color: string }[] = [];
    const tagsToDelete: { id: string; name: string; color: string }[] = [];
    const tagsToUpdate: { id: string; name: string; changes: string[] }[] = [];

    for (const tt of toTags) {
      const key = tt.id || tt.name;
      const ft = fromTagMap.get(key) || fromTags.find((x) => x.name === tt.name);
      if (!ft) {
        tagsToAdd.push({ id: tt.id, name: tt.name, color: tt.color });
        changesSummary.push(`+ Додано тег «${tt.name}»`);
      } else {
        const tChanges: string[] = [];
        if (ft.name !== tt.name) tChanges.push(`Назва: «${ft.name}» → «${tt.name}»`);
        if (ft.color !== tt.color) tChanges.push(`Колір: ${ft.color} → ${tt.color}`);
        if (tChanges.length > 0) {
          tagsToUpdate.push({ id: tt.id, name: tt.name, changes: tChanges });
          changesSummary.push(`✎ Тег «${tt.name}»: ${tChanges.join(', ')}`);
        }
      }
    }

    for (const ft of fromTags) {
      const key = ft.id || ft.name;
      const existsInTo = toTagMap.has(key) || toTags.some((x) => x.name === ft.name);
      if (!existsInTo) {
        tagsToDelete.push({ id: ft.id, name: ft.name, color: ft.color });
        deletedItems.push(`Видалено тег «${ft.name}»`);
        changesSummary.push(`- Видалено тег «${ft.name}»`);
      }
    }

    // 3. Instructions, Steps (stages), Attached Files & Photos
    const countInstStats = (inst: Instruction) => {
      const stepsCount = (inst.steps || []).length;
      const filesCount = (inst.steps || []).reduce((acc, s) => acc + (s.files?.length || 0), 0);
      const photosCount = (inst.steps || []).reduce((acc, s) => acc + (s.photos?.length || 0), 0);
      return { stepsCount, filesCount, photosCount };
    };

    const fromInstMap = new Map(fromInsts.map((i) => [i.id, i]));
    const toInstMap = new Map(toInsts.map((i) => [i.id, i]));

    const instructionsToAdd: {
      id: string;
      title: string;
      stepsCount: number;
      filesCount: number;
      photosCount: number;
    }[] = [];
    const instructionsToDelete: {
      id: string;
      title: string;
      stepsCount: number;
      filesCount: number;
      photosCount: number;
    }[] = [];
    const instructionsToUpdate: { id: string; title: string; changes: string[] }[] = [];

    for (const ti of toInsts) {
      const fi = fromInstMap.get(ti.id);
      const stats = countInstStats(ti);
      if (!fi) {
        instructionsToAdd.push({
          id: ti.id,
          title: ti.title,
          ...stats,
        });
        changesSummary.push(
          `+ Додано інструкцію «${ti.title}» (${stats.stepsCount} етапів, ${stats.filesCount} файлів, ${stats.photosCount} фото)`
        );
      } else {
        const diffs: string[] = [];
        if (fi.title !== ti.title) {
          diffs.push(`Назва: «${fi.title}» → «${ti.title}»`);
        }
        if ((fi.description || '') !== (ti.description || '')) {
          diffs.push('Змінено короткий опис');
        }
        if (fi.groupId !== ti.groupId || (fi.subGroupId || '') !== (ti.subGroupId || '')) {
          diffs.push('Змінено папку / підпапку розташування');
        }
        const fTags = (fi.tags || []).join(', ');
        const tTags = (ti.tags || []).join(', ');
        if (fTags !== tTags) {
          diffs.push(`Теги: [${fTags || '—'}] → [${tTags || '—'}]`);
        }

        // Compare steps (stages)
        const fromSteps = fi.steps || [];
        const toSteps = ti.steps || [];
        const fromStepMap = new Map(fromSteps.map((s) => [s.id, s]));
        const toStepMap = new Map(toSteps.map((s) => [s.id, s]));

        for (const ts of toSteps) {
          const fsStep = fromStepMap.get(ts.id);
          if (!fsStep) {
            diffs.push(`+ Додано етап «${ts.title}»`);
          } else {
            if (fsStep.title !== ts.title) {
              diffs.push(`✎ Етап перейменовано: «${fsStep.title}» → «${ts.title}»`);
            }
            if ((fsStep.content || '') !== (ts.content || '')) {
              diffs.push(`✎ Змінено текст етапу «${ts.title}»`);
            }
          }
        }

        for (const fsStep of fromSteps) {
          if (!toStepMap.has(fsStep.id)) {
            diffs.push(`- Видалено етап «${fsStep.title}»`);
            deletedItems.push(`Видалено етап «${fsStep.title}» в інструкції «${ti.title}»`);
          }
        }

        // Compare attached files across steps
        const fromAllFiles = fromSteps.flatMap((s) =>
          (s.files || []).map((f) => ({ ...f, stepTitle: s.title }))
        );
        const toAllFiles = toSteps.flatMap((s) =>
          (s.files || []).map((f) => ({ ...f, stepTitle: s.title }))
        );
        const fromFileMap = new Map(fromAllFiles.map((f) => [f.id || f.name, f]));
        const toFileMap = new Map(toAllFiles.map((f) => [f.id || f.name, f]));

        for (const tf of toAllFiles) {
          const key = tf.id || tf.name;
          const ff = fromFileMap.get(key) || fromAllFiles.find((x) => x.name === tf.name);
          if (!ff) {
            diffs.push(`+ Прикріплено файл «${tf.name}» (етап «${tf.stepTitle}»)`);
          } else if (ff.dataUrl !== tf.dataUrl || ff.size !== tf.size || ff.name !== tf.name) {
            diffs.push(`↻ Оновлено файл «${tf.name}» (етап «${tf.stepTitle}»)`);
          }
        }

        for (const ff of fromAllFiles) {
          const key = ff.id || ff.name;
          const existsInTo = toFileMap.has(key) || toAllFiles.some((x) => x.name === ff.name);
          if (!existsInTo) {
            diffs.push(`- Видалено файл «${ff.name}» (етап «${ff.stepTitle}»)`);
            deletedItems.push(
              `Видалено прикріплений файл «${ff.name}» в інструкції «${ti.title}» (етап «${ff.stepTitle}»)`
            );
          }
        }

        // Compare photos across steps
        const fromAllPhotos = fromSteps.flatMap((s) =>
          (s.photos || []).map((p) => ({ ...p, stepTitle: s.title }))
        );
        const toAllPhotos = toSteps.flatMap((s) =>
          (s.photos || []).map((p) => ({ ...p, stepTitle: s.title }))
        );
        const fromPhotoMap = new Map(fromAllPhotos.map((p) => [p.id || p.dataUrl, p]));
        const toPhotoMap = new Map(toAllPhotos.map((p) => [p.id || p.dataUrl, p]));

        for (const tp of toAllPhotos) {
          const key = tp.id || tp.dataUrl;
          const fp = fromPhotoMap.get(key) || fromAllPhotos.find((x) => x.dataUrl === tp.dataUrl);
          if (!fp) {
            diffs.push(`+ Додано фото «${tp.name}» (етап «${tp.stepTitle}»)`);
          }
        }

        for (const fp of fromAllPhotos) {
          const key = fp.id || fp.dataUrl;
          const existsInTo = toPhotoMap.has(key) || toAllPhotos.some((x) => x.dataUrl === fp.dataUrl);
          if (!existsInTo) {
            diffs.push(`- Видалено фото «${fp.name}» (етап «${fp.stepTitle}»)`);
            deletedItems.push(
              `Видалено фото «${fp.name}» в інструкції «${ti.title}» (етап «${fp.stepTitle}»)`
            );
          }
        }

        if (diffs.length > 0) {
          instructionsToUpdate.push({ id: ti.id, title: ti.title, changes: diffs });
          changesSummary.push(`✎ Інструкція «${ti.title}»: ${diffs.join('; ')}`);
        }
      }
    }

    for (const fi of fromInsts) {
      if (!toInstMap.has(fi.id)) {
        const stats = countInstStats(fi);
        instructionsToDelete.push({
          id: fi.id,
          title: fi.title,
          ...stats,
        });
        const msg = `Видалено інструкцію «${fi.title}» (${stats.stepsCount} етапів, ${stats.filesCount} файлів, ${stats.photosCount} фото)`;
        deletedItems.push(msg);
        changesSummary.push(`- ${msg}`);
      }
    }

    const groupsDiff: string[] = [
      ...groupsToAdd.map(
        (g) => `+ Папка «${g.name}»${g.subGroups.length ? ` (підпапки: ${g.subGroups.join(', ')})` : ''}`
      ),
      ...groupsToUpdate.map((g) => `✎ Папка «${g.name}»: ${g.changes.join('; ')}`),
      ...groupsToDelete.map(
        (g) => `- Папка «${g.name}»${g.subGroups.length ? ` (підпапки: ${g.subGroups.join(', ')})` : ''}`
      ),
    ];

    const usersDiff: string[] = [];
    if (fromUsers.length !== toUsers.length) {
      usersDiff.push(`Користувачів: було ${fromUsers.length}, у порівнюваній версії ${toUsers.length}`);
    }

    return {
      groupsToAdd,
      groupsToUpdate,
      groupsToDelete,
      tagsToAdd,
      tagsToUpdate,
      tagsToDelete,
      instructionsToAdd,
      instructionsToUpdate,
      instructionsToDelete,
      groupsDiff,
      usersDiff,
      deletedItems,
      changesSummary,
    };
  }

  private computeSnapshotTotals(snap: {
    groups?: Group[];
    tags?: Tag[];
    instructions?: Instruction[];
  }) {
    const groups = snap.groups || [];
    const tags = snap.tags || [];
    const instructions = snap.instructions || [];
    const groupsCount = groups.length;
    const subGroupsCount = groups.reduce((acc, g) => acc + (g.subGroups?.length || 0), 0);
    const tagsCount = tags.length;
    const instructionsCount = instructions.length;
    const stepsCount = instructions.reduce((acc, i) => acc + (i.steps?.length || 0), 0);
    const filesCount = instructions.reduce(
      (acc, i) => acc + (i.steps || []).reduce((sa, s) => sa + (s.files?.length || 0), 0),
      0
    );
    const photosCount = instructions.reduce(
      (acc, i) => acc + (i.steps || []).reduce((sa, s) => sa + (s.photos?.length || 0), 0),
      0
    );
    return {
      groupsCount,
      subGroupsCount,
      tagsCount,
      instructionsCount,
      stepsCount,
      filesCount,
      photosCount,
    };
  }

  async createBackup(
    isEmergency = false,
    label?: string,
    options?: { force?: boolean; checkLoss?: boolean }
  ): Promise<ServerBackupMetadata & CreateBackupResult> {
    const dir = await this.getBackupsDir();
    await this.cleanupOldBackups(dir);
    const [groups, tags, instructions, users, auditLogs] = await Promise.all([
      this.getGroups(),
      this.getTags(),
      this.listInstructions(),
      this.getUsers(),
      this.readAllAudit(),
    ]);

    const currentSnap = { groups, tags, instructions, users };
    const totals = this.computeSnapshotTotals(currentSnap);

    // Find most recent non-emergency backup to compute changelog & check for data loss
    const existingMetaList = await this.listBackups();
    const latestPrevMeta = existingMetaList.find((b) => !b.isEmergency) || existingMetaList[0] || null;
    let changesSummary: string[] = ['Перший знімок бази даних'];
    if (latestPrevMeta) {
      try {
        const prevContent = await this.readBackup(latestPrevMeta.id);
        const diff = this.computeSnapshotsDiff(prevContent, currentSnap);

        // If checkLoss is enabled and not forced, block creation when folders/instructions/files were deleted
        if (options?.checkLoss && !options?.force && !isEmergency && diff.deletedItems.length > 0) {
          return {
            requiresConfirmation: true,
            warningMessage: `У поточній базі менше даних, ніж у попередній резервній копії «${latestPrevMeta.label || latestPrevMeta.filename}» (виявлено видалених елементів: ${diff.deletedItems.length}).`,
            deletedItems: diff.deletedItems,
            previousBackupLabel: latestPrevMeta.label || latestPrevMeta.filename,
            previousBackupDate: latestPrevMeta.createdAt,
          } as any;
        }

        changesSummary =
          diff.changesSummary.length > 0
            ? diff.changesSummary
            : ['Без структурних змін відносно попередньої копії'];
      } catch {
        changesSummary = ['Знімок актуального стану бази'];
      }
    }

    const now = new Date();
    const today = localDateStamp(now);
    const dateStr = now.toISOString().replace(/[:.]/g, '-');
    const filename = isEmergency
      ? `emergency_backup_${dateStr}.json`
      : `daily_backup_${today}.json`;
    const finalLabel =
      label || (isEmergency ? 'Аварійна копія перед відкатом' : `Щоденна резервна копія (${today})`);
    // Remove any legacy duplicate daily_backup_${today}_*.json files for the same day
    if (!isEmergency) {
      const existingFiles = await fsp.readdir(dir).catch(() => [] as string[]);
      for (const f of existingFiles) {
        if (f !== filename && f.startsWith(`daily_backup_${today}`)) {
          await fsp.rm(path.join(dir, f), { force: true }).catch(() => {});
        }
      }
    }
    const backupData = {
      app: 'windows-work-instructions',
      version: '3.0',
      storage: 'assets',
      exportedAt: now.toISOString(),
      isEmergency,
      label: finalLabel,
      changesSummary,
      ...totals,
      groups,
      tags,
      instructions,
      users,
      auditLogs,
    };
    const filePath = path.join(dir, filename);
    await writeJsonAtomic(filePath, backupData);
    const st = await fsp.stat(filePath);
    const metadata: ServerBackupMetadata = {
      id: filename,
      filename,
      createdAt: now.toISOString(),
      size: st.size,
      ...totals,
      usersCount: users.length,
      auditLogsCount: auditLogs.length,
      isEmergency,
      label: finalLabel,
      changesSummary,
    };
    return {
      ...metadata,
      backup: metadata,
    };
  }

  /** Create today's automatic backup once per day for the whole team (deduplicated across PCs, skipped if data loss is detected). */
  async ensureDailyBackup(): Promise<boolean> {
    const today = localDateStamp();
    return this.lock(
      'daily-backup',
      async () => {
        const dir = await this.getBackupsDir();
        const files = await fsp.readdir(dir).catch(() => [] as string[]);
        if (files.some((f) => f.startsWith(`daily_backup_${today}`))) return false;
        const res = await this.createBackup(false, `Щоденна автокопія (${today})`, {
          checkLoss: true,
          force: false,
        });
        if (res.requiresConfirmation) {
          console.warn(
            '[DailyBackup] Skipped automatic daily backup because current DB has fewer items than previous backup:',
            res.deletedItems
          );
          return false;
        }
        await this.gcAssets().catch((e) => console.warn('Asset GC failed', e));
        return true;
      },
    );
  }

  private async readBackup(backupId: string): Promise<PortableLibrary & Record<string, any>> {
    if (!backupId || path.basename(backupId) !== backupId || !backupId.endsWith('.json')) {
      throw new Error('Вкажіть коректну резервну копію');
    }
    const filePath = path.join(await this.getBackupsDir(), backupId);
    if (!(await exists(filePath))) throw new Error('Файл резервної копії не знайдено');
    return readJson(filePath, {} as any);
  }

  async listBackups(): Promise<ServerBackupMetadata[]> {
    const dir = await this.getBackupsDir();
    const backups: ServerBackupMetadata[] = [];
    for (const file of await fsp.readdir(dir).catch(() => [] as string[])) {
      if (!file.endsWith('.json')) continue;
      const full = path.join(dir, file);
      try {
        const st = await fsp.stat(full);
        const content = await readJson<any>(full, {});
        const totals = this.computeSnapshotTotals(content);
        backups.push({
          id: file,
          filename: file,
          createdAt: content.exportedAt || st.mtime.toISOString(),
          size: st.size,
          ...totals,
          usersCount: content.users?.length || 0,
          auditLogsCount: content.auditLogs?.length || 0,
          isEmergency: !!content.isEmergency,
          label: content.label || file,
          changesSummary: Array.isArray(content.changesSummary) ? content.changesSummary : undefined,
        });
      } catch {
        /* ignore corrupted preview */
      }
    }
    backups.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return backups;
  }

  async compareBackup(backupId: string): Promise<BackupDiff> {
    const backup = await this.readBackup(backupId);
    const [currentInstructions, groups, tags, users] = await Promise.all([
      this.listInstructions(),
      this.getGroups(),
      this.getTags(),
      this.getUsers(),
    ]);

    // Compare FROM current state TO backup state (what restoring this backup will do)
    const diff = this.computeSnapshotsDiff(
      { groups, tags, instructions: currentInstructions, users },
      {
        groups: backup.groups || [],
        tags: backup.tags || [],
        instructions: backup.instructions || [],
        users: backup.users || [],
      }
    );

    return {
      backupId,
      backupDate: backup.exportedAt || new Date().toISOString(),
      instructionsToAdd: diff.instructionsToAdd,
      instructionsToUpdate: diff.instructionsToUpdate,
      instructionsToDelete: diff.instructionsToDelete,
      groupsToAdd: diff.groupsToAdd,
      groupsToUpdate: diff.groupsToUpdate,
      groupsToDelete: diff.groupsToDelete,
      tagsToAdd: diff.tagsToAdd,
      tagsToUpdate: diff.tagsToUpdate,
      tagsToDelete: diff.tagsToDelete,
      groupsDiff: diff.groupsDiff,
      usersDiff: diff.usersDiff,
    };
  }

  /** Replace instructions on disk with the given list (used by restore / replace-import). */
  private async replaceAllInstructions(list: Instruction[]) {
    const keep = new Set(list.map((i) => `${sanitizeFileName(i.id)}.json`));
    for (const f of await fsp.readdir(this.instructionsDir).catch(() => [] as string[])) {
      if (f.endsWith('.json') && !keep.has(f)) {
        await withRetry(() => fsp.rm(path.join(this.instructionsDir, f), { force: true }));
      }
    }
    const base = Date.now();
    for (let i = 0; i < list.length; i++) {
      const inst = await this.assets.externalizeInstruction(list[i]);
      const file = this.instructionPath(inst.id);
      await writeJsonAtomic(file, { createdTs: base - i, instruction: inst } as InstructionFile);
      this.instCache.delete(file);
    }
  }

  async restoreBackup(backupId: string, user?: { id?: string; name?: string } | null) {
    const backup = await this.readBackup(backupId);
    const emergency = await this.createBackup(
      true,
      `Аварійна автокопія перед відкатом до [${backupId}] (${getFormattedNow()})`
    );

    await this.lock('restore', async () => {
      if (backup.groups) await writeJsonAtomic(this.p('groups.json'), backup.groups);
      if (backup.tags) await writeJsonAtomic(this.p('tags.json'), backup.tags);
      if (backup.instructions) await this.replaceAllInstructions(backup.instructions);
      if (backup.users && backup.users.length > 0) {
        await this.lock('users', async () => {
          const current = await this.readUsers();
          const byId = new Map(current.map((u) => [u.id, u]));
          const restored = (backup.users as StoredUser[]).map((u) => {
            const existing = byId.get(u.id);
            if (existing) return { ...safeUser(u), passwordHash: existing.passwordHash, password: existing.password };
            return withHashedPassword({ ...safeUser(u), password: '1' });
          });
          await writeJsonAtomic(this.p('users.json'), restored.map((u) => withHashedPassword(u as StoredUser)));
        });
      }
    });

    await this.addAudit({
      userId: user?.id || 'u-admin',
      userName: user?.name || 'Адміністратор',
      element: 'Резервна копія',
      actionType: 'restore',
      newValue: `Відновлено базу з копії ${backupId}. Створено аварійну копію: ${emergency.filename}`,
    });
    await this.bumpVersion();
    return { success: true, message: 'Базу даних успішно відновлено!', emergencyBackupId: emergency.filename };
  }

  // ---------- import / export ----------
  /**
   * Import a portable backup (or the legacy `server-data/db.json`) into this store.
   * `replace` overwrites groups/tags/instructions; `merge` only adds missing items.
   */
  async importLibrary(
    data: PortableLibrary,
    mode: 'replace' | 'merge',
    user?: { id?: string; name?: string } | null,
    opts: { includeUsers?: boolean; includeAudit?: boolean; legacy?: boolean } = {}
  ) {
    if (!data || !Array.isArray(data.instructions)) {
      throw new Error('Файл не містить валідної структури резервної копії робочих інструкцій.');
    }
    const groupsIn = data.groups || [];
    const tagsIn = data.tags || [];
    const instIn = data.instructions || [];

    await this.lock('restore', async () => {
      if (mode === 'replace') {
        await writeJsonAtomic(this.p('groups.json'), groupsIn);
        await writeJsonAtomic(this.p('tags.json'), tagsIn);
        await this.replaceAllInstructions(instIn);
      } else {
        const groups = await this.getGroups();
        const gIds = new Set(groups.map((g) => g.id));
        await writeJsonAtomic(this.p('groups.json'), [...groups, ...groupsIn.filter((g) => !gIds.has(g.id))]);
        const tags = await this.getTags();
        const tNames = new Set(tags.map((t) => t.name));
        await writeJsonAtomic(this.p('tags.json'), [...tags, ...tagsIn.filter((t) => !tNames.has(t.name))]);
        const existing = new Set((await this.listInstructions()).map((i) => i.id));
        const base = Date.now();
        let n = 0;
        for (const inst of instIn) {
          if (existing.has(inst.id)) continue;
          const ext = await this.assets.externalizeInstruction(inst);
          await writeJsonAtomic(this.instructionPath(ext.id), { createdTs: base - n++, instruction: ext });
        }
      }

      if (opts.includeUsers && Array.isArray(data.users) && data.users.length) {
        await this.lock('users', async () => {
          const current = await this.readUsers();
          const ids = new Set(current.map((u) => u.id));
          const names = new Set(current.map((u) => u.name.toLowerCase()));
          const added = data
            .users!.filter((u) => u && u.id && !ids.has(u.id) && !names.has((u.name || '').toLowerCase()))
            .map((u) => withHashedPassword(u));
          if (added.length) await writeJsonAtomic(this.p('users.json'), [...current, ...added]);
        });
      }
    });

    if (opts.includeAudit && Array.isArray(data.auditLogs) && data.auditLogs.length) {
      const lines = data.auditLogs.map((l) => JSON.stringify(l)).join('\n') + '\n';
      await writeFileAtomic(path.join(this.auditDir, `imported-${Date.now()}.jsonl`), lines);
    }

    await this.addAudit({
      userId: user?.id || 'u-admin',
      userName: user?.name || 'Адміністратор',
      element: 'Резервна копія',
      actionType: 'restore',
      newValue: `${opts.legacy ? 'Перенесено дані зі старої бази db.json' : 'Імпортовано локальну копію'} (${
        mode === 'replace' ? 'заміна' : 'об’єднання'
      }): ${instIn.length} інструкцій`,
    });
    await this.bumpVersion(opts.legacy ? { legacyImported: true } : undefined);
    return this.getLibrary();
  }

  async wasLegacyImported(): Promise<boolean> {
    return !!(await this.readMeta()).legacyImported;
  }

  /** Build a self-contained export (photos & files inlined as base64). */
  async exportPortable(extra: { exportedBy?: string } = {}): Promise<PortableLibrary> {
    const [groups, tags, instructions, users] = await Promise.all([
      this.getGroups(),
      this.getTags(),
      this.listInstructions(),
      this.getUsers(),
    ]);
    const inlined: Instruction[] = [];
    for (const inst of instructions) inlined.push(await this.assets.inlineInstruction(inst));
    return {
      app: 'windows-work-instructions',
      version: '2.0',
      exportedAt: new Date().toISOString(),
      exportedBy: extra.exportedBy,
      groups,
      tags,
      instructions: inlined,
      users,
    };
  }

  // ---------- maintenance ----------
  /** Delete attachments that nothing references any more (current data + all backups), with a grace period. */
  async gcAssets(): Promise<number> {
    const refs = new Set<string>();
    for (const f of await this.listInstructionFiles()) collectAssetRefs(f.instruction, refs);
    const backupDirs = new Set([this.defaultBackupsDir, await this.getBackupsDir()]);
    for (const dir of backupDirs) {
      for (const file of await fsp.readdir(dir).catch(() => [] as string[])) {
        if (!file.endsWith('.json')) continue;
        const raw = await fsp.readFile(path.join(dir, file), 'utf-8').catch(() => '');
        collectAssetRefs(raw, refs);
      }
    }
    const cutoff = Date.now() - ASSET_GC_GRACE_MS;
    let removed = 0;
    for (const name of await fsp.readdir(this.assets.dir).catch(() => [] as string[])) {
      if (refs.has(name) || name.endsWith('.tmp')) continue;
      const full = path.join(this.assets.dir, name);
      try {
        const st = await fsp.stat(full);
        if (st.mtimeMs < cutoff) {
          await fsp.rm(full, { force: true });
          removed++;
        }
      } catch {
        /* ignore */
      }
    }
    return removed;
  }
}
