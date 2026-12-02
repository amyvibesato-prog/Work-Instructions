import { AttachmentFile, BackupData, Group, Instruction, Tag } from '../types';

const DB_NAME = 'windows_work_instructions_db';
const DB_VERSION = 1;
const STORE_NAME = 'app_data';

// Color map helper for tag styling
export const TAG_COLOR_STYLES: Record<string, { bg: string; text: string; border: string }> = {
  emerald: { bg: 'bg-emerald-100 dark:bg-emerald-950/40', text: 'text-emerald-800 dark:text-emerald-300', border: 'border-emerald-300' },
  amber: { bg: 'bg-amber-100 dark:bg-amber-950/40', text: 'text-amber-800 dark:text-amber-300', border: 'border-amber-300' },
  rose: { bg: 'bg-rose-100 dark:bg-rose-950/40', text: 'text-rose-800 dark:text-rose-300', border: 'border-rose-300' },
  sky: { bg: 'bg-sky-100 dark:bg-sky-950/40', text: 'text-sky-800 dark:text-sky-300', border: 'border-sky-300' },
  purple: { bg: 'bg-purple-100 dark:bg-purple-950/40', text: 'text-purple-800 dark:text-purple-300', border: 'border-purple-300' },
  orange: { bg: 'bg-orange-100 dark:bg-orange-950/40', text: 'text-orange-800 dark:text-orange-300', border: 'border-orange-300' },
  slate: { bg: 'bg-slate-200 dark:bg-slate-800', text: 'text-slate-800 dark:text-slate-200', border: 'border-slate-300' },
  indigo: { bg: 'bg-indigo-100 dark:bg-indigo-950/40', text: 'text-indigo-800 dark:text-indigo-300', border: 'border-indigo-300' },
};

export function getTagStyle(color?: string) {
  return TAG_COLOR_STYLES[color || 'emerald'] || TAG_COLOR_STYLES.emerald;
}

export function detectFileType(fileName: string): AttachmentFile['type'] {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (['pdf'].includes(ext)) return 'pdf';
  if (['doc', 'docx', 'rtf'].includes(ext)) return 'word';
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'excel';
  if (['txt', 'log', 'md', 'json'].includes(ext)) return 'txt';
  if (['psd', 'ai', 'eps', 'indd'].includes(ext)) return 'adobe';
  if (['cdr', 'cdt', 'cdx'].includes(ext)) return 'corel';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg'].includes(ext)) return 'image';
  return 'other';
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'КБ', 'МБ', 'ГБ'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

// ---------- Configurable Validity Period Helpers (in months, default 6) ----------
export const DEFAULT_VALIDITY_MONTHS = 6;

let activeValidityMonths: number = (() => {
  if (typeof window !== 'undefined') {
    const raw = localStorage.getItem('w_inst_validity_months');
    const parsed = raw ? parseInt(raw, 10) : NaN;
    if (!isNaN(parsed) && parsed >= 1 && parsed <= 120) return parsed;
  }
  return DEFAULT_VALIDITY_MONTHS;
})();

export function getConfiguredValidityMonths(): number {
  return activeValidityMonths;
}

export function setConfiguredValidityMonths(months: number): number {
  const clamped = Math.max(1, Math.min(120, Math.round(Number(months) || DEFAULT_VALIDITY_MONTHS)));
  activeValidityMonths = clamped;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem('w_inst_validity_months', String(clamped));
    } catch {
      // ignore
    }
  }
  return clamped;
}

export function parseUkrainianOrIsoDate(raw?: string): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Match Ukrainian DD.MM.YYYY (with optional "рр." or time)
  const uaMatch = trimmed.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (uaMatch) {
    const day = parseInt(uaMatch[1], 10);
    const month = parseInt(uaMatch[2], 10) - 1;
    const year = parseInt(uaMatch[3], 10);
    const dt = new Date(year, month, day);
    if (!isNaN(dt.getTime())) return dt.getTime();
  }

  const parsed = Date.parse(trimmed);
  return isNaN(parsed) ? null : parsed;
}

export function formatShortUaDate(raw?: string): string {
  const ts = parseUkrainianOrIsoDate(raw);
  if (!ts) return raw || '—';
  return new Date(ts).toLocaleDateString('uk-UA');
}

export function isTimestampExpired(ts: number | null, customMonths?: number): boolean {
  if (!ts) return false;
  const months = customMonths ?? activeValidityMonths;
  const validityMs = months * 30 * 24 * 60 * 60 * 1000;
  return Date.now() - ts > validityMs;
}

export function isInstructionBodyExpired(inst: Instruction, customMonths?: number): boolean {
  const ts =
    parseUkrainianOrIsoDate(inst.lastVerifiedAt) ??
    parseUkrainianOrIsoDate(inst.createdAt) ??
    parseUkrainianOrIsoDate(inst.updatedAt);
  return isTimestampExpired(ts, customMonths);
}

export function isFileExpired(
  file: AttachmentFile,
  instFallbackDate?: string,
  customMonths?: number
): boolean {
  const ts =
    parseUkrainianOrIsoDate(file.verifiedAt) ??
    parseUkrainianOrIsoDate(file.attachedAt) ??
    parseUkrainianOrIsoDate(instFallbackDate);
  return isTimestampExpired(ts, customMonths);
}

export function getInstructionExpiredStatus(
  inst: Instruction,
  customMonths?: number
): {
  isExpired: boolean;
  bodyExpired: boolean;
  expiredFilesCount: number;
} {
  const bodyExpired = isInstructionBodyExpired(inst, customMonths);
  const fallbackDate = inst.createdAt || inst.updatedAt;
  let expiredFilesCount = 0;
  for (const step of inst.steps || []) {
    for (const f of step.files || []) {
      if (isFileExpired(f, fallbackDate, customMonths)) {
        expiredFilesCount++;
      }
    }
  }
  return {
    isExpired: bodyExpired || expiredFilesCount > 0,
    bodyExpired,
    expiredFilesCount,
  };
}

// Open or download file locally (uses default Windows handler in desktop mode)
export function openOrDownloadFile(file: AttachmentFile) {
  if (typeof window !== 'undefined' && window.desktop) {
    window.desktop
      .openAttachment({
        name: file.name,
        dataUrl: file.dataUrl,
        mimeType: file.mimeType,
      })
      .catch((err) => {
        console.error('Failed to open attachment natively', err);
      });
    return;
  }
  const link = document.createElement('a');
  link.href = file.dataUrl;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function saveAttachmentOrPhotoAs(item: { name: string; dataUrl: string; mimeType?: string }) {
  if (typeof window !== 'undefined' && window.desktop) {
    window.desktop.saveAttachmentAs(item).catch((err) => {
      console.error('Failed to save file natively', err);
    });
    return;
  }
  const link = document.createElement('a');
  link.href = item.dataUrl;
  link.download = item.name || 'file';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// Sample pallet photo generator (clean SVG base64 for offline realism)
function createPalletSampleSvg(caption: string, color: string = '#d97706'): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240">
    <rect width="320" height="240" fill="#f8fafc"/>
    <rect x="40" y="30" width="240" height="150" rx="8" fill="${color}" fill-opacity="0.15" stroke="${color}" stroke-width="2"/>
    <rect x="60" y="50" width="90" height="110" rx="4" fill="${color}" fill-opacity="0.7"/>
    <rect x="170" y="50" width="90" height="110" rx="4" fill="${color}" fill-opacity="0.5"/>
    <path d="M50 180 L270 180 M80 180 L80 200 M160 180 L160 200 M240 180 L240 200 M40 200 L280 200" stroke="#78350f" stroke-width="6" stroke-linecap="round"/>
    <text x="160" y="115" font-family="Segoe UI, sans-serif" font-size="13" font-weight="bold" fill="#1e293b" text-anchor="middle">${caption}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function createScannerSampleSvg(caption: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240">
    <rect width="320" height="240" fill="#f1f5f9"/>
    <path d="M120 70 L200 70 L190 120 L150 140 L140 200 L110 200 L120 130 Z" fill="#0284c7" stroke="#0369a1" stroke-width="2"/>
    <circle cx="160" cy="95" r="15" fill="#e0f2fe"/>
    <line x1="80" y1="95" x2="240" y2="95" stroke="#ef4444" stroke-width="3" stroke-dasharray="4,4"/>
    <text x="160" y="225" font-family="Segoe UI, sans-serif" font-size="12" font-weight="600" fill="#0f172a" text-anchor="middle">${caption}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// Clean empty initial seed for fresh database
export const INITIAL_GROUPS: Group[] = [];
export const INITIAL_TAGS: Tag[] = [];
export const INITIAL_INSTRUCTIONS: Instruction[] = [];

// Open IndexedDB database
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Storage helpers with fallback to localStorage
export async function getFromStorage<T>(key: string, defaultValue: T): Promise<T> {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        if (req.result && req.result.value !== undefined) {
          resolve(req.result.value);
        } else {
          // Check localStorage as fallback
          const local = localStorage.getItem(`w_inst_${key}`);
          if (local) {
            try {
              const parsed = JSON.parse(local);
              resolve(parsed);
              return;
            } catch {
              // fallback
            }
          }
          resolve(defaultValue);
        }
      };
      req.onerror = () => {
        const local = localStorage.getItem(`w_inst_${key}`);
        if (local) {
          try {
            resolve(JSON.parse(local));
            return;
          } catch {
            // fallback
          }
        }
        resolve(defaultValue);
      };
    });
  } catch {
    const local = localStorage.getItem(`w_inst_${key}`);
    if (local) {
      try {
        return JSON.parse(local);
      } catch {
        return defaultValue;
      }
    }
    return defaultValue;
  }
}

export async function saveToStorage<T>(key: string, value: T): Promise<void> {
  // Always save in localStorage as quick cache
  try {
    localStorage.setItem(`w_inst_${key}`, JSON.stringify(value));
  } catch (err) {
    console.warn('LocalStorage limit reached or disabled', err);
  }

  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put({ key, value });
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('IndexedDB write failed', err);
  }
}

// Higher-level Library Storage API
export interface LibraryState {
  groups: Group[];
  tags: Tag[];
  instructions: Instruction[];
}

export async function loadLibrary(): Promise<LibraryState> {
  const groups = await getFromStorage<Group[]>('groups', INITIAL_GROUPS);
  const tags = await getFromStorage<Tag[]>('tags', INITIAL_TAGS);
  const instructions = await getFromStorage<Instruction[]>('instructions', INITIAL_INSTRUCTIONS);
  return { groups, tags, instructions };
}

export async function saveGroups(groups: Group[]): Promise<void> {
  await saveToStorage('groups', groups);
}

export async function saveTags(tags: Tag[]): Promise<void> {
  await saveToStorage('tags', tags);
}

export async function saveInstructions(instructions: Instruction[]): Promise<void> {
  await saveToStorage('instructions', instructions);
}

// Convert file to base64 DataURL
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (error) => reject(error);
    reader.readAsDataURL(file);
  });
}
