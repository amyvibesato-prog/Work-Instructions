import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  protocol,
  shell,
} from 'electron';
import fs from 'fs';
import fsp from 'fs/promises';
import os from 'os';
import path from 'path';
import {
  ASSET_SCHEME,
  assetNameFromUrl,
  extFromName,
  isAssetUrl,
  mimeFromExt,
} from './assets';
import {
  defaultDataDir,
  loadConfig,
  saveConfig,
  updateConfig,
} from './config';
import {
  ensureDir,
  exists,
  probeWritable,
  readJson,
  sanitizeFileName,
} from './fsutil';
import {
  exportInstructionToHtml,
  exportInstructionToPdf,
  ExportDocumentParams,
} from './pdf';
import { FileStore, PortableLibrary } from './store';
import {
  checkForUpdates,
  downloadUpdate,
  getUpdateState,
  initUpdater,
  quitAndInstallUpdate,
  setAutoCheckUpdates,
  skipUpdateVersion,
} from './updater';

// Register `wi-asset://` as a privileged scheme BEFORE app is ready so <img>, fetch(), etc. work seamlessly.
protocol.registerSchemesAsPrivileged([
  {
    scheme: ASSET_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

// Pin `userData` to a stable folder name so renaming `productName` across updates never resets settings or data.
const STABLE_USER_DATA_DIR = path.join(app.getPath('appData'), 'WorkInstructions');
app.setPath('userData', STABLE_USER_DATA_DIR);

let mainWindow: BrowserWindow | null = null;
const floatingNoteWindows = new Map<string, BrowserWindow>();
let store: FileStore;
let allowImmediateClose = false;

function broadcastUsersUpdated(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('db:users-updated');
  }
  for (const [, win] of floatingNoteWindows) {
    if (!win.isDestroyed()) {
      win.webContents.send('db:users-updated');
    }
  }
}

function createOrFocusFloatingNoteWindow(noteId: string, userId: string): BrowserWindow {
  const existing = floatingNoteWindows.get(noteId);
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore();
    existing.show();
    existing.focus();
    return existing;
  }

  const win = new BrowserWindow({
    width: 440,
    height: 520,
    minWidth: 290,
    minHeight: 240,
    frame: false,
    show: false,
    alwaysOnTop: true,
    title: 'Особиста нотатка',
    backgroundColor: '#0f131a',
    icon: getIconPath(),
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  floatingNoteWindows.set(noteId, win);

  win.once('ready-to-show', () => {
    win.show();
    win.focus();
  });

  win.on('closed', () => {
    floatingNoteWindows.delete(noteId);
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    const sep = devUrl.includes('?') ? '&' : '?';
    win.loadURL(
      `${devUrl}${sep}floatingNoteId=${encodeURIComponent(noteId)}&userId=${encodeURIComponent(userId)}`
    );
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
      query: { floatingNoteId: noteId, userId },
    });
  }

  return win;
}

// Single instance lock so clicking the shortcut twice focuses the existing window
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function getPreloadPath(): string {
  return path.join(__dirname, 'preload.cjs');
}

function getIconPath(): string | undefined {
  const candidates = [
    path.join(app.getAppPath(), 'build-resources', 'icon.ico'),
    path.join(process.resourcesPath || '', 'icon.ico'),
    path.join(__dirname, '..', 'build-resources', 'icon.ico'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

/** Migrate legacy `server-data/db.json` once if the fresh store has no data yet. */
async function tryAutoMigrateLegacyDb(targetStore: FileStore): Promise<void> {
  try {
    if (await targetStore.wasLegacyImported()) return;
    if (await targetStore.hasAnyData()) return;

    const candidates = [
      path.join(app.getAppPath(), 'server-data', 'db.json'),
      path.join(process.cwd(), 'server-data', 'db.json'),
      path.join(path.dirname(process.execPath), 'server-data', 'db.json'),
    ];
    for (const candidate of candidates) {
      if (!(await exists(candidate))) continue;
      const legacy = await readJson<PortableLibrary | null>(candidate, null);
      if (!legacy) continue;
      const hasAnyLegacy =
        (legacy.instructions && legacy.instructions.length > 0) ||
        (legacy.groups && legacy.groups.length > 0) ||
        (legacy.users && legacy.users.length > 0);
      if (hasAnyLegacy) {
        await targetStore.importLibrary(legacy, 'replace', null, {
          includeUsers: true,
          includeAudit: true,
          legacy: true,
        });
        console.log(`[Migration] Imported legacy db.json from ${candidate}`);
        return;
      }
    }
  } catch (err) {
    console.warn('Legacy migration skipped:', err);
  }
}

/**
 * Migrate user data from previous `productName` folders in `%APPDATA%`
 * (`Робочі інструкції`, `Work Instructions`, `work-instructions`, etc.)
 * into the pinned `STABLE_USER_DATA_DIR` so updates never lose data.
 */
async function migratePreviousAppDataDirs(): Promise<void> {
  try {
    const appData = app.getPath('appData');
    const entries = await fsp.readdir(appData, { withFileTypes: true }).catch(() => []);
    const candidates: string[] = [];

    for (const e of entries) {
      if (!e.isDirectory()) continue;
      if (e.name === 'WorkInstructions') continue;
      if (
        e.name === 'Work Instructions' ||
        e.name === 'work-instructions' ||
        e.name === 'Робочі інструкції' ||
        e.name.includes('Р РѕР±РѕС‡С–')
      ) {
        candidates.push(path.join(appData, e.name));
      }
    }

    const stableConfigPath = path.join(STABLE_USER_DATA_DIR, 'config.json');
    if (await exists(stableConfigPath)) return;

    const stableDataDir = path.join(STABLE_USER_DATA_DIR, 'data');

    // Score candidates: prefer a folder that has a custom network/shared dataDir or real user profiles
    let bestCand: { dir: string; cfg: any; score: number } | null = null;
    for (const cand of candidates) {
      const candData = path.join(cand, 'data');
      const candCfg = await readJson<any>(path.join(cand, 'config.json'), null);
      const candUsers = await readJson<any[]>(path.join(candData, 'users.json'), []);
      const realUsers = Array.isArray(candUsers)
        ? candUsers.filter((u) => u && !u.isAdmin && u.id !== 'u-admin')
        : [];
      const hasCustomDataDir = Boolean(
        candCfg &&
          candCfg.dataDir &&
          path.resolve(candCfg.dataDir).toLowerCase() !== path.resolve(candData).toLowerCase()
      );
      const score = (hasCustomDataDir ? 100 : 0) + realUsers.length * 10 + (candCfg ? 1 : 0);
      if (!bestCand || score > bestCand.score) {
        bestCand = { dir: cand, cfg: candCfg, score };
      }
    }

    if (bestCand && bestCand.score > 0) {
      const candData = path.join(bestCand.dir, 'data');
      if (await exists(candData)) {
        await copyDirectoryRecursive(candData, stableDataDir);
      }
      if (bestCand.cfg) {
        const candCfg = bestCand.cfg;
        const hasCustomDataDir =
          candCfg.dataDir &&
          path.resolve(candCfg.dataDir).toLowerCase() !== path.resolve(candData).toLowerCase();
        updateConfig((c) => {
          if (hasCustomDataDir) {
            c.dataDir = candCfg.dataDir;
          }
          if (Array.isArray(candCfg.recentDataDirs) && candCfg.recentDataDirs.length > 0) {
            c.recentDataDirs = Array.from(new Set([...candCfg.recentDataDirs, ...(c.recentDataDirs || [])]));
          }
        });
      }
      console.log(`[Migration] Restored previous userData from ${bestCand.dir}`);
    }
  } catch (err) {
    console.warn('Previous AppData migration skipped:', err);
  }
}

async function initStore(customDir?: string): Promise<FileStore> {
  await migratePreviousAppDataDirs();
  const cfg = loadConfig();
  const desiredDir = customDir || cfg.dataDir || defaultDataDir();
  const probe = await probeWritable(desiredDir);

  let activeDir = desiredDir;
  if (!probe.ok) {
    console.warn(`Configured dataDir "${desiredDir}" is not writable (${probe.error}), falling back to default.`);
    activeDir = defaultDataDir();
    await ensureDir(activeDir);
  }

  store = new FileStore(activeDir, cfg.machineId);
  await store.init();
  await tryAutoMigrateLegacyDb(store);
  await store.ensureDailyBackup().catch((e) => console.warn('Daily backup check failed:', e));
  return store;
}

async function copyDirectoryRecursive(src: string, dest: string): Promise<void> {
  await ensureDir(dest);
  const entries = await fsp.readdir(src, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (entry.name === 'locks' || entry.name.endsWith('.tmp') || entry.name.startsWith('.probe-')) {
      continue;
    }
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDirectoryRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      if (!(await exists(destPath))) {
        await fsp.copyFile(srcPath, destPath);
      }
    }
  }
}

function createMainWindow(): BrowserWindow {
  const cfg = loadConfig();
  const { width, height, x, y, isMaximized } = cfg.window;

  const win = new BrowserWindow({
    width: width || 1440,
    height: height || 900,
    x,
    y,
    minWidth: 980,
    minHeight: 620,
    frame: false,
    show: false,
    title: 'Work Instructions',
    backgroundColor: '#0f131a',
    icon: getIconPath(),
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (isMaximized) {
    win.maximize();
  }

  win.once('ready-to-show', () => {
    win.show();
  });

  const saveBounds = () => {
    if (win.isDestroyed()) return;
    const maximized = win.isMaximized();
    const bounds = maximized ? cfg.window : win.getBounds();
    updateConfig((c) => {
      c.window = {
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        isMaximized: maximized,
      };
    });
  };

  win.on('resize', saveBounds);
  win.on('move', saveBounds);
  win.on('maximize', () => {
    saveBounds();
    win.webContents.send('win:maximized-changed', true);
  });
  win.on('unmaximize', () => {
    saveBounds();
    win.webContents.send('win:maximized-changed', false);
  });

  // Intercept window close so renderer can guard unsaved changes
  win.on('close', (e) => {
    if (allowImmediateClose) return;
    e.preventDefault();
    win.webContents.send('win:request-close');
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  return win;
}

function registerAssetProtocol(): void {
  protocol.handle(ASSET_SCHEME, async (request) => {
    try {
      const name = assetNameFromUrl(request.url);
      if (!name || !store) {
        return new Response('Not found', { status: 404 });
      }
      const filePath = store.assets.pathFor(name);
      const buf = await fsp.readFile(filePath);
      const mime = mimeFromExt(extFromName(name));
      return new Response(buf, {
        status: 200,
        headers: {
          'Content-Type': mime,
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

function registerIpcHandlers(): void {
  // Window controls
  ipcMain.handle('win:minimize', () => {
    mainWindow?.minimize();
  });
  ipcMain.handle('win:toggle-maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    } else {
      mainWindow.maximize();
      return true;
    }
  });
  ipcMain.handle('win:is-maximized', () => {
    return mainWindow?.isMaximized() ?? false;
  });
  ipcMain.handle('win:close', () => {
    mainWindow?.close();
  });
  ipcMain.handle('win:force-close', () => {
    allowImmediateClose = true;
    for (const [, win] of floatingNoteWindows) {
      if (!win.isDestroyed()) win.close();
    }
    floatingNoteWindows.clear();
    mainWindow?.close();
  });

  // Floating Personal Note Windows (can float outside main app and stay visible when main app is minimized)
  ipcMain.handle('note-win:open', (_e, payload: { noteId: string; userId: string }) => {
    if (!payload?.noteId || !payload?.userId) return { ok: false };
    createOrFocusFloatingNoteWindow(payload.noteId, payload.userId);
    return { ok: true };
  });
  ipcMain.handle('note-win:set-always-on-top', (e, payload: { alwaysOnTop: boolean }) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win || win.isDestroyed()) return false;
    const next = Boolean(payload?.alwaysOnTop);
    win.setAlwaysOnTop(next, 'floating');
    return win.isAlwaysOnTop();
  });
  ipcMain.handle('note-win:minimize', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (win && !win.isDestroyed()) win.minimize();
  });
  ipcMain.handle('note-win:close', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (win && !win.isDestroyed()) win.close();
  });
  ipcMain.handle('note-win:open-instruction', (_e, payload: { instructionId: string }) => {
    if (!payload?.instructionId) return;
    if (!mainWindow || mainWindow.isDestroyed()) {
      mainWindow = createMainWindow();
    } else {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
    mainWindow.webContents.send('note:select-instruction', payload.instructionId);
  });

  // Users & Library
  ipcMain.handle('db:get-users', () => store.getUsers());
  ipcMain.handle('db:create-user', (_e, payload) => store.createUser(payload));
  ipcMain.handle('db:login-user', (_e, payload) =>
    store.loginUser(payload.userId, payload.password)
  );
  ipcMain.handle('db:setup-admin-password', (_e, payload) =>
    store.setupAdminPassword(payload)
  );
  ipcMain.handle('db:verify-admin-password', (_e, payload) =>
    store.verifyAdminPassword(payload?.password)
  );
  ipcMain.handle('db:approve-user', (_e, payload) => store.approveUser(payload));
  ipcMain.handle('db:rename-user', (_e, payload) => store.renameUser(payload));
  ipcMain.handle('db:delete-user', (_e, payload) => store.deleteUser(payload));
  ipcMain.handle('db:reset-user-password', (_e, payload) =>
    store.resetUserPassword(payload)
  );
  ipcMain.handle('db:update-user-preferences', async (_e, payload) => {
    const updated = await store.updateUserPreferences(payload);
    broadcastUsersUpdated();
    return updated;
  });
  ipcMain.handle('db:get-app-settings', () => store.getAppSettings());
  ipcMain.handle('db:save-app-settings', (_e, payload) => store.saveAppSettings(payload));
  ipcMain.handle('db:record-instruction-view', (_e, payload) =>
    store.recordInstructionView(payload)
  );
  ipcMain.handle('db:get-instruction-views', (_e, payload) =>
    store.getInstructionViews(payload?.instructionId)
  );
  ipcMain.handle('db:get-trash', () => store.getTrashItems());
  ipcMain.handle('db:move-to-trash', (_e, payload) => store.moveToTrash(payload));
  ipcMain.handle('db:restore-trash', (_e, payload) => store.restoreTrashItem(payload));
  ipcMain.handle('db:purge-trash', (_e, payload) => store.purgeTrashItem(payload));
  ipcMain.handle('db:empty-trash', (_e, payload) => store.emptyTrash(payload));
  ipcMain.handle('db:get-library', () => store.getLibrary());
  ipcMain.handle('db:get-version', () => store.getVersion());
  ipcMain.handle('db:save-instruction', (_e, payload) => store.saveInstruction(payload));
  ipcMain.handle('db:delete-instruction', (_e, payload) =>
    store.deleteInstruction(payload.id, payload.user)
  );
  ipcMain.handle('db:save-groups', (_e, payload) =>
    store.saveGroups(payload.groups, payload.user)
  );
  ipcMain.handle('db:save-tags', (_e, payload) =>
    store.saveTags(payload.tags, payload.user)
  );

  // Presence
  ipcMain.handle('db:heartbeat', (_e, payload) =>
    store.heartbeat(payload.instructionId, payload.userId, payload.userName)
  );
  ipcMain.handle('db:leave-presence', (_e, payload) =>
    store.leavePresence(payload.instructionId, payload.userId)
  );

  // Audit logs
  ipcMain.handle('db:get-audit-logs', (_e, filters) => store.getAuditLogs(filters || {}));

  // Backups
  ipcMain.handle('db:get-backups', () => store.listBackups());
  ipcMain.handle('db:create-backup', (_e, payload) =>
    store.createBackup(false, payload?.label || 'Ручна резервна копія', {
      checkLoss: true,
      force: Boolean(payload?.force),
    })
  );
  ipcMain.handle('db:compare-backup', (_e, payload) =>
    store.compareBackup(payload.backupId)
  );
  ipcMain.handle('db:restore-backup', (_e, payload) =>
    store.restoreBackup(payload.backupId, payload.user)
  );
  ipcMain.handle('db:get-backup-dir', () => store.getBackupDirSetting());
  ipcMain.handle('db:save-backup-dir', (_e, payload) =>
    store.saveBackupDirSetting(payload.backupDir)
  );

  // Portable export to a file on PC (native Save dialog)
  ipcMain.handle(
    'db:export-portable-file',
    async (_e, payload: { exportedBy?: string; preferredDir?: string }) => {
      const dateStr = new Date().toISOString().split('T')[0];
      const defaultName = `local_backup_${dateStr}.json`;
      let defaultPath = defaultName;
      if (payload?.preferredDir && payload.preferredDir.trim()) {
        try {
          await ensureDir(payload.preferredDir.trim());
          defaultPath = path.join(payload.preferredDir.trim(), defaultName);
        } catch {
          defaultPath = defaultName;
        }
      }
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow || undefined!, {
        title: 'Зберегти локальну резервну копію на ПК',
        defaultPath,
        filters: [{ name: 'Резервна копія JSON (*.json)', extensions: ['json'] }],
      });
      if (canceled || !filePath) return { canceled: true };

      const portable = await store.exportPortable({ exportedBy: payload?.exportedBy });
      await fsp.writeFile(filePath, JSON.stringify(portable, null, 2), 'utf-8');
      return { canceled: false, filePath };
    }
  );

  ipcMain.handle(
    'db:import-library',
    (_e, payload: { data: PortableLibrary; mode: 'replace' | 'merge'; user?: any; includeUsers?: boolean }) =>
      store.importLibrary(payload.data, payload.mode, payload.user, {
        includeUsers: payload.includeUsers ?? true,
      })
  );

  ipcMain.handle('dialog:pick-backup-json', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow || undefined!, {
      title: 'Виберіть файл резервної копії (.json)',
      properties: ['openFile'],
      filters: [{ name: 'Файли резервних копій (*.json)', extensions: ['json'] }],
    });
    if (canceled || !filePaths[0]) return { canceled: true };
    const raw = await fsp.readFile(filePaths[0], 'utf-8');
    const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
    return {
      canceled: false,
      filePath: filePaths[0],
      fileName: path.basename(filePaths[0]),
      data: parsed,
    };
  });

  ipcMain.handle(
    'dialog:pick-directory',
    async (_e, payload: { title?: string; defaultPath?: string }) => {
      const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow || undefined!, {
        title: payload?.title || 'Виберіть папку',
        defaultPath:
          payload?.defaultPath && fs.existsSync(payload.defaultPath)
            ? payload.defaultPath
            : undefined,
        properties: ['openDirectory', 'createDirectory'],
      });
      if (canceled || !filePaths[0]) return { canceled: true };
      return { canceled: false, directoryPath: filePaths[0] };
    }
  );

  ipcMain.handle('shell:open-path', async (_e, payload: { targetPath: string }) => {
    if (!payload?.targetPath) return { ok: false };
    await ensureDir(payload.targetPath).catch(() => {});
    const err = await shell.openPath(payload.targetPath);
    return { ok: !err, error: err || undefined };
  });

  // Open an attached file in its default Windows application
  ipcMain.handle(
    'file:open-attachment',
    async (_e, file: { name: string; dataUrl: string; mimeType?: string }) => {
      const tmpDir = path.join(os.tmpdir(), 'work-instructions-open');
      await ensureDir(tmpDir);
      const targetPath = path.join(tmpDir, sanitizeFileName(file.name || 'attachment'));

      if (isAssetUrl(file.dataUrl)) {
        const srcPath = store.assets.pathForUrl(file.dataUrl);
        if (!srcPath || !(await exists(srcPath))) {
          throw new Error('Файл вкладення не знайдено у сховищі');
        }
        await fsp.copyFile(srcPath, targetPath);
      } else if (typeof file.dataUrl === 'string' && file.dataUrl.startsWith('data:')) {
        const comma = file.dataUrl.indexOf(',');
        const header = file.dataUrl.slice(5, comma);
        const body = file.dataUrl.slice(comma + 1);
        const buf = header.includes('base64')
          ? Buffer.from(body, 'base64')
          : Buffer.from(decodeURIComponent(body), 'utf-8');
        await fsp.writeFile(targetPath, buf);
      } else {
        throw new Error('Невідомий формат вкладення');
      }

      const openErr = await shell.openPath(targetPath);
      if (openErr) {
        // Fallback: reveal in Explorer if no default app is associated
        shell.showItemInFolder(targetPath);
      }
      return { ok: true, filePath: targetPath };
    }
  );

  // Save an attachment / photo via native "Save As" dialog
  ipcMain.handle(
    'file:save-attachment-as',
    async (_e, file: { name: string; dataUrl: string; mimeType?: string }) => {
      const defaultName = sanitizeFileName(file.name || 'file');
      const ext = extFromName(defaultName);
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow || undefined!, {
        title: 'Зберегти файл на комп’ютер',
        defaultPath: defaultName,
        filters: ext
          ? [{ name: `Файл (*.${ext})`, extensions: [ext] }, { name: 'Усі файли', extensions: ['*'] }]
          : [{ name: 'Усі файли', extensions: ['*'] }],
      });
      if (canceled || !filePath) return { canceled: true };

      if (isAssetUrl(file.dataUrl)) {
        const srcPath = store.assets.pathForUrl(file.dataUrl);
        if (!srcPath) throw new Error('Файл не знайдено');
        await fsp.copyFile(srcPath, filePath);
      } else if (typeof file.dataUrl === 'string' && file.dataUrl.startsWith('data:')) {
        const comma = file.dataUrl.indexOf(',');
        const header = file.dataUrl.slice(5, comma);
        const body = file.dataUrl.slice(comma + 1);
        const buf = header.includes('base64')
          ? Buffer.from(body, 'base64')
          : Buffer.from(decodeURIComponent(body), 'utf-8');
        await fsp.writeFile(filePath, buf);
      }
      return { canceled: false, filePath };
    }
  );

  // PDF & HTML export
  ipcMain.handle('pdf:export', (_e, params: ExportDocumentParams) =>
    exportInstructionToPdf(mainWindow, params, store.assets, loadConfig().preferredExportDir)
  );
  ipcMain.handle('pdf:export-html', (_e, params: ExportDocumentParams) =>
    exportInstructionToHtml(mainWindow, params, store.assets, loadConfig().preferredExportDir)
  );

  // Storage directory management (local or shared network folder)
  ipcMain.handle('storage:get-info', async () => {
    const cfg = loadConfig();
    const probe = await probeWritable(store.root);
    const [instructions, users, backups] = await Promise.all([
      store.listInstructions().catch(() => []),
      store.getUsers().catch(() => []),
      store.listBackups().catch(() => []),
    ]);
    return {
      dataDir: store.root,
      configuredDir: cfg.dataDir,
      defaultDir: defaultDataDir(),
      recentDataDirs: cfg.recentDataDirs || [],
      writable: probe.ok,
      error: probe.error,
      instructionsCount: instructions.length,
      usersCount: users.length,
      backupsCount: backups.length,
      machineId: cfg.machineId,
    };
  });

  ipcMain.handle(
    'storage:change-dir',
    async (
      _e,
      payload: { newDir: string; mode: 'use-existing' | 'copy-current' }
    ) => {
      const target = (payload?.newDir || '').trim();
      if (!target) throw new Error('Вкажіть шлях до папки сховища даних');

      const probe = await probeWritable(target);
      if (!probe.ok) {
        throw new Error(
          `Папка недоступна для запису: ${target}. Перевірте права доступу або мережеве з’єднання. (${probe.error || ''})`
        );
      }

      const previousRoot = store.root;
      if (path.resolve(previousRoot) !== path.resolve(target)) {
        if (payload.mode === 'copy-current') {
          await copyDirectoryRecursive(previousRoot, target);
        }
      }

      updateConfig((c) => {
        c.dataDir = target;
        const recent = [target, ...c.recentDataDirs.filter((d) => d !== target)].slice(0, 6);
        c.recentDataDirs = recent;
      });

      await initStore(target);
      const lib = await store.getLibrary();
      const users = await store.getUsers();
      return {
        success: true,
        dataDir: store.root,
        library: lib,
        users,
      };
    }
  );

  // Updates (non-mandatory GitHub releases)
  ipcMain.handle('updater:get-state', () => getUpdateState());
  ipcMain.handle('updater:check', () => checkForUpdates(false));
  ipcMain.handle('updater:download', () => downloadUpdate());
  ipcMain.handle('updater:install', () => {
    allowImmediateClose = true;
    quitAndInstallUpdate();
  });
  ipcMain.handle('updater:set-auto-check', (_e, payload: { enabled: boolean }) =>
    setAutoCheckUpdates(!!payload?.enabled)
  );
  ipcMain.handle('updater:skip-version', (_e, payload: { version?: string }) =>
    skipUpdateVersion(payload?.version)
  );
}

app.whenReady().then(async () => {
  await initStore();
  registerAssetProtocol();
  registerIpcHandlers();
  mainWindow = createMainWindow();
  initUpdater();

  // Periodic daily backup check every 6 hours while app is open
  setInterval(() => {
    store?.ensureDailyBackup().catch(() => {});
  }, 6 * 60 * 60 * 1000);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
