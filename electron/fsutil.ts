/**
 * Low-level file helpers that are safe to use on a shared network folder (SMB).
 *
 * - Writes are atomic: data goes to a temporary file which is then renamed over the target,
 *   so readers on other PCs never see a half-written file.
 * - Locks are implemented with `mkdir`, which is atomic on local disks and on SMB shares.
 * - Transient Windows/SMB errors (EBUSY, EPERM, EACCES while another PC holds the file)
 *   are retried with a short back-off.
 */
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import os from 'os';
import crypto from 'crypto';

const TRANSIENT_CODES = new Set(['EBUSY', 'EPERM', 'EACCES', 'EAGAIN', 'EMFILE', 'ENFILE', 'UNKNOWN']);

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function withRetry<T>(fn: () => Promise<T>, attempts = 8, baseDelay = 60): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err: any) {
      lastErr = err;
      if (!err || !TRANSIENT_CODES.has(err.code)) throw err;
      await sleep(baseDelay * (i + 1) + Math.random() * 40);
    }
  }
  throw lastErr;
}

export async function ensureDir(dir: string): Promise<void> {
  await withRetry(() => fsp.mkdir(dir, { recursive: true }).then(() => undefined));
}

export async function exists(p: string): Promise<boolean> {
  try {
    await fsp.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function writeFileAtomic(file: string, data: string | Buffer): Promise<void> {
  await ensureDir(path.dirname(file));
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await withRetry(() => fsp.writeFile(tmp, data));
  try {
    await withRetry(() => fsp.rename(tmp, file), 12, 80);
  } catch (err) {
    await fsp.rm(tmp, { force: true }).catch(() => {});
    throw err;
  }
}

export async function writeJsonAtomic(file: string, value: unknown): Promise<void> {
  await writeFileAtomic(file, JSON.stringify(value, null, 2));
}

export async function readJson<T>(file: string, fallback: T): Promise<T> {
  let raw: string;
  try {
    raw = await withRetry(() => fsp.readFile(file, 'utf-8'));
  } catch (err: any) {
    if (err?.code === 'ENOENT') return fallback;
    throw err;
  }
  try {
    return JSON.parse(raw.replace(/^\uFEFF/, '')) as T;
  } catch {
    // A concurrent rename may have been caught mid-flight on some SMB servers: retry once.
    await sleep(120);
    try {
      const again = await fsp.readFile(file, 'utf-8');
      return JSON.parse(again.replace(/^\uFEFF/, '')) as T;
    } catch {
      throw new Error(`Файл даних пошкоджено або він недоступний: ${file}`);
    }
  }
}

export interface LockOptions {
  /** Max time to wait for the lock before giving up (ms). */
  timeoutMs?: number;
  /** A lock older than this is considered abandoned (crashed PC) and is broken (ms). */
  staleMs?: number;
}

/**
 * Run `fn` while holding an exclusive, cross-PC lock named `name` inside `locksDir`.
 */
export async function withLock<T>(
  locksDir: string,
  name: string,
  fn: () => Promise<T>,
  opts: LockOptions = {}
): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? 15000;
  const staleMs = opts.staleMs ?? 30000;
  const safeName = name.replace(/[^a-zA-Z0-9_.-]/g, '_');
  const lockPath = path.join(locksDir, `${safeName}.lock`);
  await ensureDir(locksDir);

  const started = Date.now();
  let delay = 40;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      await fsp.mkdir(lockPath);
      break;
    } catch (err: any) {
      if (err?.code !== 'EEXIST' && !TRANSIENT_CODES.has(err?.code)) throw err;
      try {
        const st = await fsp.stat(lockPath);
        if (Date.now() - st.mtimeMs > staleMs) {
          await fsp.rm(lockPath, { recursive: true, force: true });
          continue;
        }
      } catch {
        // Lock disappeared between mkdir and stat; just retry.
        continue;
      }
      if (Date.now() - started > timeoutMs) {
        let owner = '';
        try {
          owner = await fsp.readFile(path.join(lockPath, 'owner.txt'), 'utf-8');
        } catch {
          /* ignore */
        }
        throw new Error(
          `Базу даних зараз оновлює інший користувач${owner ? ` (${owner.trim()})` : ''}. Спробуйте ще раз за кілька секунд.`
        );
      }
      await sleep(delay + Math.random() * 30);
      delay = Math.min(delay * 1.5, 400);
    }
  }

  // Record owner for diagnostics, and keep the lock "fresh" during long operations.
  fsp
    .writeFile(path.join(lockPath, 'owner.txt'), `${os.hostname()} pid=${process.pid} ${new Date().toISOString()}`)
    .catch(() => {});
  const keepAlive = setInterval(() => {
    const now = new Date();
    fsp.utimes(lockPath, now, now).catch(() => {});
  }, Math.max(1000, staleMs / 3));

  try {
    return await fn();
  } finally {
    clearInterval(keepAlive);
    await withRetry(() => fsp.rm(lockPath, { recursive: true, force: true })).catch(() => {});
  }
}

/** Test whether a directory is reachable and writable. */
export async function probeWritable(dir: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await ensureDir(dir);
    const probe = path.join(dir, `.probe-${os.hostname()}-${process.pid}-${Date.now()}`);
    await fsp.writeFile(probe, 'ok');
    await fsp.rm(probe, { force: true });
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) };
  }
}

export function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[/\\?%*:|"<>\x00-\x1F]/g, '_').trim();
  return cleaned || 'file';
}

export function fileExistsSync(p: string): boolean {
  try {
    fs.accessSync(p);
    return true;
  } catch {
    return false;
  }
}
