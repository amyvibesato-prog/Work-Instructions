/**
 * Content-addressed attachment store.
 *
 * Photos and attached files are stored once in `<dataDir>/assets/<sha256>.<ext>` and referenced
 * from instructions by a `wi-asset://asset/<sha256>.<ext>` URL (kept in the existing `dataUrl` field,
 * so the UI does not need to change). Identical files are stored only once, files are never
 * overwritten (safe for concurrent PCs), and backups can reference the same assets.
 */
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { pipeline } from 'stream/promises';
import type { Instruction } from '../src/types';
import { ensureDir, exists, writeFileAtomic, withRetry } from './fsutil';

export const ASSET_SCHEME = 'wi-asset';
const ASSET_PREFIX = `${ASSET_SCHEME}://asset/`;
const ASSET_NAME_RE = /^[a-f0-9]{64}(\.[a-z0-9]{1,10})?$/;
export const ASSET_REF_RE = /wi-asset:\/\/asset\/([a-f0-9]{64}(?:\.[a-z0-9]{1,10})?)/g;

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
  'image/svg+xml': 'svg',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'application/json': 'json',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'text/csv': 'csv',
};

const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  txt: 'text/plain; charset=utf-8',
  log: 'text/plain; charset=utf-8',
  md: 'text/plain; charset=utf-8',
  json: 'application/json',
  csv: 'text/csv',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  html: 'text/html; charset=utf-8',
};

export function mimeFromExt(ext: string): string {
  return EXT_TO_MIME[ext.toLowerCase()] || 'application/octet-stream';
}

function normalizeExt(ext: string | undefined): string {
  const e = (ext || '').toLowerCase().replace(/^\./, '').replace(/[^a-z0-9]/g, '').slice(0, 10);
  return e || 'bin';
}

export function extFromName(name: string | undefined): string {
  if (!name) return '';
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? normalizeExt(name.slice(idx + 1)) : '';
}

export function isAssetUrl(url: unknown): boolean {
  return typeof url === 'string' && url.startsWith(ASSET_PREFIX);
}

export function assetUrlFromName(fileName: string): string {
  return ASSET_PREFIX + fileName;
}

/** Returns the asset file name (`<hash>.<ext>`) from a `wi-asset://` URL, or null if invalid. */
export function assetNameFromUrl(url: string): string | null {
  if (!isAssetUrl(url)) return null;
  const name = decodeURIComponent(url.slice(ASSET_PREFIX.length).split(/[?#]/)[0]);
  return ASSET_NAME_RE.test(name) ? name : null;
}

export class AssetStore {
  constructor(public readonly dir: string) {}

  pathFor(name: string): string {
    if (!ASSET_NAME_RE.test(name)) throw new Error('Некоректне посилання на вкладення');
    return path.join(this.dir, name);
  }

  pathForUrl(url: string): string | null {
    const name = assetNameFromUrl(url);
    return name ? this.pathFor(name) : null;
  }

  async storeBuffer(buf: Buffer, ext: string): Promise<string> {
    const hash = crypto.createHash('sha256').update(buf).digest('hex');
    const name = `${hash}.${normalizeExt(ext)}`;
    const target = path.join(this.dir, name);
    if (!(await exists(target))) {
      await writeFileAtomic(target, buf);
    }
    return assetUrlFromName(name);
  }

  /** Store a `data:` URL; returns the wi-asset URL. Non-data URLs are returned unchanged. */
  async storeDataUrl(dataUrl: string, nameHint?: string): Promise<string> {
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) return dataUrl;
    const comma = dataUrl.indexOf(',');
    if (comma < 0) return dataUrl;
    const header = dataUrl.slice(5, comma);
    const payload = dataUrl.slice(comma + 1);
    const parts = header.split(';');
    const mime = (parts[0] || 'application/octet-stream').toLowerCase();
    const isBase64 = parts.includes('base64');
    const buf = isBase64 ? Buffer.from(payload, 'base64') : Buffer.from(decodeURIComponent(payload), 'utf-8');
    const ext = extFromName(nameHint) || MIME_TO_EXT[mime] || 'bin';
    return this.storeBuffer(buf, ext);
  }

  /** Copy a file from the local disk into the store (streamed, suitable for large files). */
  async importFile(srcPath: string): Promise<{ url: string; size: number }> {
    const hash = crypto.createHash('sha256');
    await pipeline(fs.createReadStream(srcPath), hash);
    const digest = hash.digest('hex');
    const name = `${digest}.${normalizeExt(extFromName(srcPath))}`;
    const target = path.join(this.dir, name);
    const st = await fsp.stat(srcPath);
    if (!(await exists(target))) {
      await ensureDir(this.dir);
      const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
      await withRetry(() => fsp.copyFile(srcPath, tmp));
      await withRetry(() => fsp.rename(tmp, target), 12, 80).catch(async (err) => {
        await fsp.rm(tmp, { force: true }).catch(() => {});
        if (!(await exists(target))) throw err;
      });
    }
    return { url: assetUrlFromName(name), size: st.size };
  }

  async readAsDataUrl(url: string, mimeHint?: string): Promise<string> {
    const p = this.pathForUrl(url);
    if (!p) return url;
    const buf = await withRetry(() => fsp.readFile(p));
    const mime = mimeHint && mimeHint !== 'application/octet-stream' ? mimeHint : mimeFromExt(extFromName(p));
    return `data:${mime.split(';')[0]};base64,${buf.toString('base64')}`;
  }

  /** Replace every inline base64 photo/file with an asset reference. */
  async externalizeInstruction(inst: Instruction): Promise<Instruction> {
    const steps = await Promise.all(
      (inst.steps || []).map(async (s) => ({
        ...s,
        photos: await Promise.all(
          (s.photos || []).map(async (p) => ({ ...p, dataUrl: await this.storeDataUrl(p.dataUrl, p.name) }))
        ),
        files: await Promise.all(
          (s.files || []).map(async (f) => ({ ...f, dataUrl: await this.storeDataUrl(f.dataUrl, f.name) }))
        ),
      }))
    );
    return { ...inst, steps };
  }

  /** Replace asset references with inline base64 (portable, self-contained export). */
  async inlineInstruction(inst: Instruction): Promise<Instruction> {
    const inline = async (url: string, mime?: string) => {
      if (!isAssetUrl(url)) return url;
      try {
        return await this.readAsDataUrl(url, mime);
      } catch {
        return url;
      }
    };
    const steps = await Promise.all(
      (inst.steps || []).map(async (s) => ({
        ...s,
        photos: await Promise.all((s.photos || []).map(async (p) => ({ ...p, dataUrl: await inline(p.dataUrl) }))),
        files: await Promise.all(
          (s.files || []).map(async (f) => ({ ...f, dataUrl: await inline(f.dataUrl, f.mimeType) }))
        ),
      }))
    );
    return { ...inst, steps };
  }
}

/** Collect all asset file names referenced anywhere in a JSON-serialisable value or raw string. */
export function collectAssetRefs(source: unknown, into = new Set<string>()): Set<string> {
  const text = typeof source === 'string' ? source : JSON.stringify(source);
  for (const m of text.matchAll(ASSET_REF_RE)) into.add(m[1]);
  return into;
}
