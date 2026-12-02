import { contextBridge, ipcRenderer } from 'electron';

const desktopApi = {
  isElectron: true,

  // Window frame controls
  windowMinimize: () => ipcRenderer.invoke('win:minimize'),
  windowToggleMaximize: () => ipcRenderer.invoke('win:toggle-maximize'),
  windowClose: () => ipcRenderer.invoke('win:close'),
  windowForceClose: () => ipcRenderer.invoke('win:force-close'),
  windowIsMaximized: () => ipcRenderer.invoke('win:is-maximized'),
  onWindowMaximizeChange: (cb: (isMaximized: boolean) => void) => {
    const listener = (_e: unknown, val: boolean) => cb(val);
    ipcRenderer.on('win:maximized-changed', listener);
    return () => ipcRenderer.removeListener('win:maximized-changed', listener);
  },
  onWindowCloseRequest: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on('win:request-close', listener);
    return () => ipcRenderer.removeListener('win:request-close', listener);
  },

  // Floating Personal Note Windows
  openFloatingNote: (payload: { noteId: string; userId: string }) =>
    ipcRenderer.invoke('note-win:open', payload),
  floatingNoteSetAlwaysOnTop: (alwaysOnTop: boolean) =>
    ipcRenderer.invoke('note-win:set-always-on-top', { alwaysOnTop }),
  floatingNoteMinimize: () => ipcRenderer.invoke('note-win:minimize'),
  floatingNoteClose: () => ipcRenderer.invoke('note-win:close'),
  floatingNoteOpenInstruction: (instructionId: string) =>
    ipcRenderer.invoke('note-win:open-instruction', { instructionId }),
  onUsersUpdated: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on('db:users-updated', listener);
    return () => ipcRenderer.removeListener('db:users-updated', listener);
  },
  onSelectInstructionFromNote: (cb: (instructionId: string) => void) => {
    const listener = (_e: unknown, instructionId: string) => cb(instructionId);
    ipcRenderer.on('note:select-instruction', listener);
    return () => ipcRenderer.removeListener('note:select-instruction', listener);
  },

  // Users & Library
  getUsers: () => ipcRenderer.invoke('db:get-users'),
  createUser: (payload: {
    name: string;
    password?: string;
    creatorName?: string;
    createdByAdmin?: boolean;
  }) => ipcRenderer.invoke('db:create-user', payload),
  loginUser: (payload: { userId: string; password?: string }) =>
    ipcRenderer.invoke('db:login-user', payload),
  setupAdminPassword: (payload: { newPassword: string; currentPassword?: string }) =>
    ipcRenderer.invoke('db:setup-admin-password', payload),
  verifyAdminPassword: (payload: { password: string }) =>
    ipcRenderer.invoke('db:verify-admin-password', payload),
  approveUser: (payload: {
    targetUserId: string;
    adminPassword?: string;
    actorUserId?: string;
    actorName?: string;
  }) => ipcRenderer.invoke('db:approve-user', payload),
  renameUser: (payload: {
    targetUserId: string;
    newName: string;
    actorUserId?: string;
    adminPassword?: string;
    actorName?: string;
  }) => ipcRenderer.invoke('db:rename-user', payload),
  deleteUser: (payload: {
    targetUserId: string;
    adminPassword?: string;
    actorUserId?: string;
    actorName?: string;
  }) => ipcRenderer.invoke('db:delete-user', payload),
  resetUserPassword: (payload: {
    targetUserId: string;
    newPassword: string;
    adminPassword: string;
    actorName?: string;
  }) => ipcRenderer.invoke('db:reset-user-password', payload),
  updateUserPreferences: (payload: unknown) =>
    ipcRenderer.invoke('db:update-user-preferences', payload),
  getAppSettings: () => ipcRenderer.invoke('db:get-app-settings'),
  saveAppSettings: (payload: { validityMonths: number; actorName?: string }) =>
    ipcRenderer.invoke('db:save-app-settings', payload),
  recordInstructionView: (payload: {
    instructionId: string;
    user: { id: string; name: string; initials?: string; isAdmin?: boolean } | null;
  }) => ipcRenderer.invoke('db:record-instruction-view', payload),
  getInstructionViews: (instructionId: string) =>
    ipcRenderer.invoke('db:get-instruction-views', { instructionId }),
  getTrashItems: () => ipcRenderer.invoke('db:get-trash'),
  moveToTrash: (payload: unknown) => ipcRenderer.invoke('db:move-to-trash', payload),
  restoreTrashItem: (payload: { trashId: string; user?: unknown }) =>
    ipcRenderer.invoke('db:restore-trash', payload),
  purgeTrashItem: (payload: { trashId: string; user?: unknown }) =>
    ipcRenderer.invoke('db:purge-trash', payload),
  emptyTrash: (payload?: { user?: unknown }) =>
    ipcRenderer.invoke('db:empty-trash', payload || {}),
  getLibrary: () => ipcRenderer.invoke('db:get-library'),
  getVersion: () => ipcRenderer.invoke('db:get-version'),
  saveInstruction: (payload: unknown) => ipcRenderer.invoke('db:save-instruction', payload),
  deleteInstruction: (payload: { id: string; user?: { id?: string; name?: string } | null }) =>
    ipcRenderer.invoke('db:delete-instruction', payload),
  saveGroups: (payload: { groups: unknown[]; user?: { id?: string; name?: string } | null }) =>
    ipcRenderer.invoke('db:save-groups', payload),
  saveTags: (payload: { tags: unknown[]; user?: { id?: string; name?: string } | null }) =>
    ipcRenderer.invoke('db:save-tags', payload),

  // Presence
  sendHeartbeat: (payload: { instructionId: string; userId: string; userName: string }) =>
    ipcRenderer.invoke('db:heartbeat', payload),
  leavePresence: (payload: { instructionId: string; userId: string }) =>
    ipcRenderer.invoke('db:leave-presence', payload),

  // Audit logs
  getAuditLogs: (filters?: Record<string, string | undefined>) =>
    ipcRenderer.invoke('db:get-audit-logs', filters || {}),

  // Backups
  getServerBackups: () => ipcRenderer.invoke('db:get-backups'),
  createServerBackup: (payload?: string | { label?: string; force?: boolean }) =>
    ipcRenderer.invoke(
      'db:create-backup',
      typeof payload === 'string' ? { label: payload } : payload || {}
    ),
  compareServerBackup: (backupId: string) => ipcRenderer.invoke('db:compare-backup', { backupId }),
  restoreServerBackup: (backupId: string, user: unknown) =>
    ipcRenderer.invoke('db:restore-backup', { backupId, user }),
  getBackupDirSetting: () => ipcRenderer.invoke('db:get-backup-dir'),
  saveBackupDirSetting: (backupDir: string) =>
    ipcRenderer.invoke('db:save-backup-dir', { backupDir }),

  // Portable export / import & native dialogs
  exportLocalBackupToFile: (payload: { exportedBy?: string; preferredDir?: string }) =>
    ipcRenderer.invoke('db:export-portable-file', payload),
  importLibraryData: (payload: {
    data: unknown;
    mode: 'replace' | 'merge';
    user?: { id?: string; name?: string } | null;
    includeUsers?: boolean;
  }) => ipcRenderer.invoke('db:import-library', payload),
  pickBackupJsonFile: () => ipcRenderer.invoke('dialog:pick-backup-json'),
  pickDirectory: (payload?: { title?: string; defaultPath?: string }) =>
    ipcRenderer.invoke('dialog:pick-directory', payload || {}),
  openPathInExplorer: (targetPath: string) =>
    ipcRenderer.invoke('shell:open-path', { targetPath }),

  // Attachments & PDF
  openAttachment: (file: { name: string; dataUrl: string; mimeType?: string }) =>
    ipcRenderer.invoke('file:open-attachment', file),
  saveAttachmentAs: (file: { name: string; dataUrl: string; mimeType?: string }) =>
    ipcRenderer.invoke('file:save-attachment-as', file),
  exportInstructionPdf: (params: unknown) => ipcRenderer.invoke('pdf:export', params),
  exportInstructionHtml: (params: unknown) => ipcRenderer.invoke('pdf:export-html', params),

  // Storage directory management (local or shared network folder)
  getStorageInfo: () => ipcRenderer.invoke('storage:get-info'),
  changeStorageDir: (payload: {
    newDir: string;
    mode: 'use-existing' | 'copy-current';
  }) => ipcRenderer.invoke('storage:change-dir', payload),

  // Updates (non-mandatory GitHub releases)
  getUpdateState: () => ipcRenderer.invoke('updater:get-state'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  quitAndInstallUpdate: () => ipcRenderer.invoke('updater:install'),
  setAutoCheckUpdates: (enabled: boolean) =>
    ipcRenderer.invoke('updater:set-auto-check', { enabled }),
  skipUpdateVersion: (version?: string) =>
    ipcRenderer.invoke('updater:skip-version', { version }),
  onUpdateState: (cb: (state: unknown) => void) => {
    const listener = (_e: unknown, state: unknown) => cb(state);
    ipcRenderer.on('updater:state', listener);
    return () => ipcRenderer.removeListener('updater:state', listener);
  },
};

contextBridge.exposeInMainWorld('desktop', desktopApi);
