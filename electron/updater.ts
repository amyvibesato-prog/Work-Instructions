/**
 * Non-mandatory GitHub updater powered by `electron-updater`.
 *
 * - Never downloads or installs automatically (`autoDownload = false`, `autoInstallOnAppQuit = false`).
 * - User can dismiss a banner for the current session or skip a specific version permanently
 *   (until an even newer version is published, or they check manually in Settings).
 */
import { app, BrowserWindow } from 'electron';
import fs from 'fs';
import path from 'path';
import electronUpdater from 'electron-updater';
import { loadConfig, updateConfig } from './config';

const { autoUpdater } = electronUpdater;

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'
  | 'dev-mode';

export interface UpdateState {
  status: UpdateStatus;
  currentVersion: string;
  availableVersion?: string;
  releaseDate?: string;
  releaseNotes?: string;
  progressPercent?: number;
  bytesPerSecond?: number;
  transferred?: number;
  total?: number;
  error?: string;
  autoCheck: boolean;
  skippedVersion?: string;
  lastCheckedAt?: string;
}

let state: UpdateState = {
  status: 'idle',
  currentVersion: '1.0.0',
  autoCheck: true,
};

let initialized = false;

function broadcast() {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send('updater:state', getUpdateState());
    }
  }
}

function setState(patch: Partial<UpdateState>) {
  state = { ...state, ...patch };
  broadcast();
}

function normalizeReleaseNotes(notes: unknown): string | undefined {
  if (!notes) return undefined;
  if (typeof notes === 'string') return notes;
  if (Array.isArray(notes)) {
    return notes
      .map((n: any) => (typeof n === 'string' ? n : `${n?.version ? `v${n.version}: ` : ''}${n?.note || ''}`))
      .join('\n\n');
  }
  return undefined;
}

export function getUpdateState(): UpdateState {
  const cfg = loadConfig();
  return {
    ...state,
    currentVersion: app.getVersion(),
    autoCheck: cfg.updates.autoCheck,
    skippedVersion: cfg.updates.skippedVersion,
    lastCheckedAt: cfg.updates.lastCheckedAt,
  };
}

function ensureAppUpdateYml() {
  if (app.isPackaged && process.resourcesPath) {
    const appUpdateYml = path.join(process.resourcesPath, 'app-update.yml');
    if (!fs.existsSync(appUpdateYml)) {
      try {
        fs.writeFileSync(
          appUpdateYml,
          [
            'owner: amyvibesato-prog',
            'repo: Work-Instructions',
            'provider: github',
            'updaterCacheDirName: work-instructions-updater',
            '',
          ].join('\n'),
          'utf-8'
        );
      } catch {
        // ignore if read-only directory
      }
    }
  }
}

export function initUpdater(): void {
  ensureAppUpdateYml();
  if (initialized) return;
  initialized = true;

  state.currentVersion = app.getVersion();

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowDowngrade = false;

  autoUpdater.on('checking-for-update', () => {
    setState({ status: 'checking', error: undefined });
  });

  autoUpdater.on('update-available', (info) => {
    const nowIso = new Date().toISOString();
    updateConfig((c) => {
      c.updates.lastCheckedAt = nowIso;
    });
    setState({
      status: 'available',
      availableVersion: info.version,
      releaseDate: info.releaseDate,
      releaseNotes: normalizeReleaseNotes(info.releaseNotes),
      progressPercent: 0,
      error: undefined,
    });
  });

  autoUpdater.on('update-not-available', () => {
    const nowIso = new Date().toISOString();
    updateConfig((c) => {
      c.updates.lastCheckedAt = nowIso;
    });
    setState({
      status: 'not-available',
      availableVersion: undefined,
      error: undefined,
    });
  });

  autoUpdater.on('download-progress', (p) => {
    setState({
      status: 'downloading',
      progressPercent: Math.round(p.percent || 0),
      bytesPerSecond: p.bytesPerSecond,
      transferred: p.transferred,
      total: p.total,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    setState({
      status: 'downloaded',
      availableVersion: info.version,
      progressPercent: 100,
      error: undefined,
    });
  });

  autoUpdater.on('error', (err) => {
    const rawMsg = err?.message || String(err);
    let friendly = rawMsg;
    if (/404|No published versions|Cannot find latest\.yml/i.test(rawMsg)) {
      friendly = 'У репозиторії GitHub ще немає опублікованих релізів (або ви вже на останній версії).';
    } else if (/ENOTFOUND|ETIMEDOUT|ECONNREFUSED|net::/i.test(rawMsg)) {
      friendly = 'Немає з’єднання з GitHub. Перевірте інтернет-підключення.';
    }
    setState({
      status: 'error',
      error: friendly,
    });
  });

  // Optional startup check (non-intrusive, after 6 seconds)
  const cfg = loadConfig();
  if (cfg.updates.autoCheck && app.isPackaged) {
    setTimeout(() => {
      checkForUpdates(true).catch(() => {});
    }, 6000);
  }
}

export async function checkForUpdates(silent = false): Promise<UpdateState> {
  initUpdater();
  if (!app.isPackaged) {
    const nowIso = new Date().toISOString();
    updateConfig((c) => {
      c.updates.lastCheckedAt = nowIso;
    });
    setState({
      status: 'dev-mode',
      error: silent
        ? undefined
        : 'Перевірка оновлень працює у встановленій (.exe) версії додатку. У режимі розробки автооновлення вимкнено.',
    });
    return getUpdateState();
  }

  try {
    setState({ status: 'checking', error: undefined });
    await autoUpdater.checkForUpdates();
  } catch (err: any) {
    if (!silent) {
      setState({ status: 'error', error: err?.message || 'Помилка перевірки оновлень' });
    } else {
      setState({ status: 'idle' });
    }
  }
  return getUpdateState();
}

export async function downloadUpdate(): Promise<UpdateState> {
  initUpdater();
  if (!app.isPackaged) {
    setState({
      status: 'dev-mode',
      error: 'Завантаження оновлень доступне лише у встановленій (.exe) версії додатку.',
    });
    return getUpdateState();
  }
  try {
    setState({ status: 'downloading', progressPercent: 0, error: undefined });
    await autoUpdater.downloadUpdate();
  } catch (err: any) {
    setState({ status: 'error', error: err?.message || 'Помилка завантаження оновлення' });
  }
  return getUpdateState();
}

export function quitAndInstallUpdate(): void {
  if (!app.isPackaged) return;
  setImmediate(() => {
    autoUpdater.quitAndInstall(false, true);
  });
}

export function setAutoCheckUpdates(enabled: boolean): UpdateState {
  updateConfig((c) => {
    c.updates.autoCheck = !!enabled;
  });
  broadcast();
  return getUpdateState();
}

export function skipUpdateVersion(version?: string): UpdateState {
  updateConfig((c) => {
    c.updates.skippedVersion = version || state.availableVersion || undefined;
  });
  broadcast();
  return getUpdateState();
}
