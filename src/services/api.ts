import {
  AppSettings,
  AuditLogEntry,
  BackupDiff,
  Group,
  Instruction,
  InstructionViewEntry,
  PersonalNote,
  RecentInstructionItem,
  ServerBackupMetadata,
  StorageInfo,
  Tag,
  TrashItem,
  UpdateState,
  UserProfile,
} from '../types';

export interface LibraryResponse {
  groups: Group[];
  tags: Tag[];
  instructions: Instruction[];
  version: number;
  validityMonths?: number;
}

export interface SaveInstructionResult {
  success?: boolean;
  conflict?: boolean;
  message?: string;
  instruction?: Instruction;
  serverInstruction?: Instruction;
  version?: number;
}

function normalizeUserArg(
  userOrUserId?: UserProfile | null | string,
  userName?: string
): { id?: string; name?: string } | null {
  if (typeof userOrUserId === 'string') {
    return { id: userOrUserId, name: userName };
  }
  if (userOrUserId) {
    return { id: userOrUserId.id, name: userOrUserId.name };
  }
  return null;
}

export const api = {
  // Users
  async getUsers(): Promise<UserProfile[]> {
    if (window.desktop) {
      return window.desktop.getUsers();
    }
    const res = await fetch('/api/users');
    if (!res.ok) throw new Error('Не вдалося отримати список користувачів');
    return res.json();
  },

  async createUser(
    nameOrParams:
      | string
      | { name: string; password?: string; creatorName?: string; createdByAdmin?: boolean },
    password?: string,
    creatorName?: string,
    createdByAdmin?: boolean
  ): Promise<UserProfile> {
    let name = '';
    let pass = password;
    let creator = creatorName;
    let byAdmin = createdByAdmin;
    if (typeof nameOrParams === 'object') {
      name = nameOrParams.name;
      pass = nameOrParams.password;
      creator = nameOrParams.creatorName;
      byAdmin = nameOrParams.createdByAdmin;
    } else {
      name = nameOrParams;
    }

    if (window.desktop) {
      return window.desktop.createUser({
        name,
        password: pass,
        creatorName: creator,
        createdByAdmin: byAdmin,
      });
    }

    const res = await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, password: pass, creatorName: creator, createdByAdmin: byAdmin }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Помилка створення користувача');
    return data;
  },

  async loginUser(userId: string, password?: string): Promise<UserProfile> {
    if (window.desktop) {
      return window.desktop.loginUser({ userId, password });
    }
    const res = await fetch('/api/users/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Помилка авторизації');
    return data;
  },

  async setupAdminPassword(newPassword: string, currentPassword?: string): Promise<UserProfile> {
    if (!window.desktop) throw new Error('Доступно у настільній версії додатку');
    return window.desktop.setupAdminPassword({ newPassword, currentPassword });
  },

  async verifyAdminPassword(password: string): Promise<{ valid: boolean }> {
    if (!window.desktop) throw new Error('Доступно у настільній версії додатку');
    return window.desktop.verifyAdminPassword({ password });
  },

  async approveUser(payload: {
    targetUserId: string;
    adminPassword?: string;
    actorUserId?: string;
    actorName?: string;
  }): Promise<UserProfile[]> {
    if (!window.desktop) throw new Error('Доступно у настільній версії додатку');
    return window.desktop.approveUser(payload);
  },

  async renameUser(payload: {
    targetUserId: string;
    newName: string;
    actorUserId?: string;
    adminPassword?: string;
    actorName?: string;
  }): Promise<UserProfile[]> {
    if (!window.desktop) throw new Error('Доступно у настільній версії додатку');
    return window.desktop.renameUser(payload);
  },

  async deleteUser(
    targetUserId: string,
    adminPassword?: string,
    actorName?: string,
    actorUserId?: string
  ): Promise<UserProfile[]> {
    if (!window.desktop) throw new Error('Доступно у настільній версії додатку');
    return window.desktop.deleteUser({ targetUserId, adminPassword, actorName, actorUserId });
  },

  async resetUserPassword(
    targetUserId: string,
    newPassword: string,
    adminPassword: string,
    actorName?: string
  ): Promise<UserProfile[]> {
    if (!window.desktop) throw new Error('Доступно у настільній версії додатку');
    return window.desktop.resetUserPassword({
      targetUserId,
      newPassword,
      adminPassword,
      actorName,
    });
  },

  async updateUserPreferences(payload: {
    userId: string;
    favoriteGroupIds?: string[];
    favoriteSubGroupIds?: string[];
    favoriteInstructionIds?: string[];
    recentInstructions?: RecentInstructionItem[];
    personalNotes?: PersonalNote[];
    personalTags?: Tag[];
  }): Promise<UserProfile> {
    if (window.desktop) {
      return window.desktop.updateUserPreferences(payload);
    }
    throw new Error('Доступно у настільній версії додатку');
  },

  async openFloatingNote(noteId: string, userId: string): Promise<void> {
    if (window.desktop) {
      await window.desktop.openFloatingNote({ noteId, userId });
    }
  },

  async getAppSettings(): Promise<AppSettings> {
    if (window.desktop) {
      return window.desktop.getAppSettings();
    }
    return { validityMonths: 6 };
  },

  async saveAppSettings(validityMonths: number, actorName?: string): Promise<AppSettings> {
    if (window.desktop) {
      return window.desktop.saveAppSettings({ validityMonths, actorName });
    }
    return { validityMonths };
  },

  async recordInstructionView(
    instructionId: string,
    user: UserProfile | null
  ): Promise<InstructionViewEntry[]> {
    if (window.desktop) {
      return window.desktop.recordInstructionView({
        instructionId,
        user: user
          ? { id: user.id, name: user.name, initials: user.initials, isAdmin: user.isAdmin }
          : null,
      });
    }
    return [];
  },

  async getInstructionViews(instructionId: string): Promise<InstructionViewEntry[]> {
    if (window.desktop) {
      return window.desktop.getInstructionViews(instructionId);
    }
    return [];
  },

  async getTrashItems(): Promise<TrashItem[]> {
    if (window.desktop) {
      return window.desktop.getTrashItems();
    }
    return [];
  },

  async moveToTrash(
    item: Omit<TrashItem, 'id' | 'deletedAt' | 'deletedAtFormatted'>,
    user?: UserProfile | null
  ): Promise<TrashItem[]> {
    if (window.desktop) {
      return window.desktop.moveToTrash({
        item,
        user: user ? { id: user.id, name: user.name } : null,
      });
    }
    return [];
  },

  async restoreTrashItem(
    trashId: string,
    user?: UserProfile | null
  ): Promise<{
    trashItems: TrashItem[];
    groups: Group[];
    instructions: Instruction[];
  }> {
    if (!window.desktop) throw new Error('Доступно у настільній версії додатку');
    return window.desktop.restoreTrashItem({
      trashId,
      user: user ? { id: user.id, name: user.name } : null,
    });
  },

  async purgeTrashItem(trashId: string, user?: UserProfile | null): Promise<TrashItem[]> {
    if (!window.desktop) return [];
    return window.desktop.purgeTrashItem({
      trashId,
      user: user ? { id: user.id, name: user.name } : null,
    });
  },

  async emptyTrash(user?: UserProfile | null): Promise<TrashItem[]> {
    if (!window.desktop) return [];
    return window.desktop.emptyTrash({
      user: user ? { id: user.id, name: user.name } : null,
    });
  },

  // Library
  async getLibrary(): Promise<LibraryResponse> {
    if (window.desktop) {
      return window.desktop.getLibrary();
    }
    const res = await fetch('/api/library');
    if (!res.ok) throw new Error('Помилка завантаження бібліотеки');
    return res.json();
  },

  async getVersion(): Promise<number> {
    if (window.desktop) {
      return window.desktop.getVersion();
    }
    const lib = await this.getLibrary();
    return lib.version;
  },

  async saveInstruction(
    instruction: Instruction,
    userOrUserId?: UserProfile | null | string,
    userName?: string,
    baseVersion?: number,
    force?: boolean
  ): Promise<SaveInstructionResult> {
    const userObj = normalizeUserArg(userOrUserId, userName);
    if (window.desktop) {
      return window.desktop.saveInstruction({
        instruction,
        baseVersion,
        user: userObj,
        force,
      });
    }

    const res = await fetch('/api/instructions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ instruction, baseVersion, user: userObj, force }),
    });
    return res.json();
  },

  async deleteInstruction(
    id: string,
    userOrUserId?: UserProfile | null | string,
    userName?: string
  ): Promise<void> {
    const userObj = normalizeUserArg(userOrUserId, userName);
    if (window.desktop) {
      await window.desktop.deleteInstruction({ id, user: userObj });
      return;
    }

    const res = await fetch(`/api/instructions/${id}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: userObj }),
    });
    if (!res.ok) throw new Error('Помилка видалення інструкції');
  },

  async saveGroups(
    groups: Group[],
    userOrUserId?: UserProfile | null | string,
    userName?: string
  ): Promise<void> {
    const userObj = normalizeUserArg(userOrUserId, userName);
    if (window.desktop) {
      await window.desktop.saveGroups({ groups, user: userObj });
      return;
    }

    const res = await fetch('/api/groups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ groups, user: userObj }),
    });
    if (!res.ok) throw new Error('Помилка збереження груп');
  },

  async saveTags(
    tags: Tag[],
    userOrUserId?: UserProfile | null | string,
    userName?: string
  ): Promise<void> {
    const userObj = normalizeUserArg(userOrUserId, userName);
    if (window.desktop) {
      await window.desktop.saveTags({ tags, user: userObj });
      return;
    }

    const res = await fetch('/api/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tags, user: userObj }),
    });
    if (!res.ok) throw new Error('Помилка збереження тегів');
  },

  // Concurrent Editing Presence
  async sendHeartbeat(
    instructionId: string,
    userId: string,
    userName: string
  ): Promise<{
    editors: { userId: string; userName: string; lastSeen: number }[];
    otherEditors: { userId: string; userName: string; lastSeen: number }[];
  }> {
    try {
      if (window.desktop) {
        return await window.desktop.sendHeartbeat({ instructionId, userId, userName });
      }
      const res = await fetch('/api/presence/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instructionId, userId, userName }),
      });
      if (!res.ok) return { editors: [], otherEditors: [] };
      const data = await res.json();
      return {
        editors: data.editors || data.otherEditors || [],
        otherEditors: data.otherEditors || [],
      };
    } catch {
      return { editors: [], otherEditors: [] };
    }
  },

  async leavePresence(instructionId: string, userId: string): Promise<void> {
    try {
      if (window.desktop) {
        await window.desktop.leavePresence({ instructionId, userId });
        return;
      }
      await fetch('/api/presence/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instructionId, userId }),
      });
    } catch {
      // ignore
    }
  },

  async stopHeartbeat(instructionId: string, userId: string): Promise<void> {
    return this.leavePresence(instructionId, userId);
  },

  // Audit Logs
  async getAuditLogs(filters?: {
    instructionId?: string;
    userId?: string;
    actionType?: string;
    search?: string;
  }): Promise<AuditLogEntry[]> {
    if (window.desktop) {
      return window.desktop.getAuditLogs(filters);
    }
    const params = new URLSearchParams();
    if (filters?.instructionId) params.set('instructionId', filters.instructionId);
    if (filters?.userId) params.set('userId', filters.userId);
    if (filters?.actionType) params.set('actionType', filters.actionType);
    if (filters?.search) params.set('search', filters.search);

    const res = await fetch(`/api/audit-logs?${params.toString()}`);
    if (!res.ok) throw new Error('Помилка отримання журналу змін');
    return res.json();
  },

  // Backups
  async getServerBackups(): Promise<ServerBackupMetadata[]> {
    if (window.desktop) {
      return window.desktop.getServerBackups();
    }
    const res = await fetch('/api/backups');
    if (!res.ok) throw new Error('Помилка отримання резервних копій');
    return res.json();
  },

  async createServerBackup(
    label?: string,
    force = false
  ): Promise<ServerBackupMetadata & {
    requiresConfirmation?: boolean;
    warningMessage?: string;
    deletedItems?: string[];
    previousBackupLabel?: string;
    previousBackupDate?: string;
  }> {
    if (window.desktop) {
      return window.desktop.createServerBackup({ label, force }) as any;
    }
    const res = await fetch('/api/backups/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, force }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Помилка створення резервної копії');
    return data.metadata;
  },

  async compareServerBackup(backupId: string): Promise<BackupDiff> {
    if (window.desktop) {
      return window.desktop.compareServerBackup(backupId);
    }
    const res = await fetch('/api/backups/compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ backupId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Помилка аналізу копії');
    return data;
  },

  async restoreServerBackup(
    backupId: string,
    user: UserProfile | null
  ): Promise<{ success: boolean; emergencyBackupId: string }> {
    if (window.desktop) {
      return window.desktop.restoreServerBackup(backupId, user);
    }
    const res = await fetch('/api/backups/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ backupId, user }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Помилка відновлення з копії');
    return data;
  },

  // Settings
  async getBackupDirSetting(): Promise<{
    customBackupDir: string;
    effectiveDir: string;
    defaultDir: string;
  }> {
    if (window.desktop) {
      return window.desktop.getBackupDirSetting();
    }
    const res = await fetch('/api/settings/backup-dir');
    if (!res.ok) throw new Error('Помилка отримання шляху збереження резервних копій');
    return res.json();
  },

  async saveBackupDirSetting(backupDir: string): Promise<{
    customBackupDir: string;
    effectiveDir: string;
    defaultDir: string;
  }> {
    if (window.desktop) {
      return window.desktop.saveBackupDirSetting(backupDir);
    }
    const res = await fetch('/api/settings/backup-dir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ backupDir }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Помилка оновлення шляху резервних копій');
    return data;
  },

  // Desktop-specific: Storage folder & updates
  async getStorageInfo(): Promise<StorageInfo | null> {
    if (window.desktop) {
      return window.desktop.getStorageInfo();
    }
    return null;
  },

  async changeStorageDir(newDir: string, mode: 'use-existing' | 'copy-current') {
    if (!window.desktop) throw new Error('Доступно лише у настільній версії');
    return window.desktop.changeStorageDir({ newDir, mode });
  },

  async pickDirectory(title?: string, defaultPath?: string): Promise<string | null> {
    if (!window.desktop) return null;
    const res = await window.desktop.pickDirectory({ title, defaultPath });
    return res.canceled ? null : res.directoryPath || null;
  },

  async openPathInExplorer(targetPath: string): Promise<void> {
    if (window.desktop) {
      await window.desktop.openPathInExplorer(targetPath);
    }
  },

  async getUpdateState(): Promise<UpdateState | null> {
    if (window.desktop) return window.desktop.getUpdateState();
    return null;
  },

  async checkForUpdates(): Promise<UpdateState | null> {
    if (window.desktop) return window.desktop.checkForUpdates();
    return null;
  },

  async downloadUpdate(): Promise<UpdateState | null> {
    if (window.desktop) return window.desktop.downloadUpdate();
    return null;
  },

  async quitAndInstallUpdate(): Promise<void> {
    if (window.desktop) await window.desktop.quitAndInstallUpdate();
  },

  async setAutoCheckUpdates(enabled: boolean): Promise<UpdateState | null> {
    if (window.desktop) return window.desktop.setAutoCheckUpdates(enabled);
    return null;
  },

  async skipUpdateVersion(version?: string): Promise<UpdateState | null> {
    if (window.desktop) return window.desktop.skipUpdateVersion(version);
    return null;
  },
};
