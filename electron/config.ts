/**
 * Per-PC configuration stored in %APPDATA%/<app>/config.json.
 * The data folder path is pinned here so it survives restarts and updates.
 */
import { app } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';

export interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized: boolean;
}

export interface LocalConfig {
  machineId: string;
  dataDir: string;
  /** Last data dirs used, to offer quick switching. */
  recentDataDirs: string[];
  window: WindowState;
  updates: {
    autoCheck: boolean;
    skippedVersion?: string;
    lastCheckedAt?: string;
  };
  preferredExportDir?: string;
}

const CONFIG_FILE = () => path.join(app.getPath('userData'), 'config.json');

export function defaultDataDir(): string {
  return path.join(app.getPath('userData'), 'data');
}

function defaults(): LocalConfig {
  return {
    machineId: `${os.hostname()}-${crypto.randomBytes(4).toString('hex')}`,
    dataDir: defaultDataDir(),
    recentDataDirs: [],
    window: { width: 1440, height: 900, isMaximized: true },
    updates: { autoCheck: true },
  };
}

let cached: LocalConfig | null = null;

export function loadConfig(): LocalConfig {
  if (cached) return cached;
  const base = defaults();
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_FILE(), 'utf-8'));
    cached = {
      ...base,
      ...raw,
      window: { ...base.window, ...(raw.window || {}) },
      updates: { ...base.updates, ...(raw.updates || {}) },
      recentDataDirs: Array.isArray(raw.recentDataDirs) ? raw.recentDataDirs : [],
    };
  } catch {
    cached = base;
  }
  saveConfig(cached!);
  return cached!;
}

export function saveConfig(cfg: LocalConfig): void {
  cached = cfg;
  try {
    fs.mkdirSync(path.dirname(CONFIG_FILE()), { recursive: true });
    const tmp = CONFIG_FILE() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2), 'utf-8');
    fs.renameSync(tmp, CONFIG_FILE());
  } catch (err) {
    console.error('Failed to save config', err);
  }
}

export function updateConfig(patch: (cfg: LocalConfig) => void): LocalConfig {
  const cfg = loadConfig();
  patch(cfg);
  saveConfig(cfg);
  return cfg;
}
