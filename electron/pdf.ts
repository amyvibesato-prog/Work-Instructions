/**
 * Native PDF & HTML export for instructions.
 *
 * Uses a hidden offscreen BrowserWindow and `webContents.printToPDF` so the exported PDF
 * always contains crisp text, embedded images (resolved from `wi-asset://` into data URLs)
 * and opens a native Windows "Save As" dialog.
 */
import { BrowserWindow, dialog, shell } from 'electron';
import fsp from 'fs/promises';
import path from 'path';
import type { Group, Instruction } from '../src/types';
import type { AssetStore } from './assets';
import { sanitizeFileName } from './fsutil';

export interface ExportDocumentParams {
  instruction: Instruction;
  groups: Group[];
  selectedStepIds: string[];
  orientation: 'portrait' | 'landscape';
  pageBreakMode: 'continuous' | 'one-per-page';
  printedBy?: string;
  useNativePdfHeaderFooter?: boolean;
}

function escapeHtml(text: string | undefined): string {
  return (text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'КБ', 'МБ', 'ГБ'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export async function buildPrintableHtml(
  params: ExportDocumentParams,
  assets: AssetStore
): Promise<string> {
  const inlined = await assets.inlineInstruction(params.instruction);
  const { groups, selectedStepIds, orientation, pageBreakMode, useNativePdfHeaderFooter } = params;
  const printedBy = (params.printedBy || '').trim() || 'Невідомий користувач';
  const now = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  const printedAt = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;

  const group = groups.find((g) => g.id === inlined.groupId);
  const subGroup = group?.subGroups.find((sg) => sg.id === inlined.subGroupId);
  const breadcrumb = [group?.name, subGroup?.name].filter(Boolean).join(' > ') || 'Без групи';

  const selectedSet = new Set(selectedStepIds);
  const stepsToPrint =
    selectedSet.size > 0
      ? inlined.steps.filter((s) => selectedSet.has(s.id))
      : inlined.steps;

  return `<!DOCTYPE html>
<html lang="uk">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(inlined.title)}</title>
  <style>
    @page {
      size: A4 ${orientation};
      margin: ${useNativePdfHeaderFooter ? '12mm 12mm 18mm 12mm' : '12mm'};
    }
    * { box-sizing: border-box; }
    body {
      font-family: "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      margin: 0;
      padding: 16px;
      color: #1e293b;
      line-height: 1.5;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc-header {
      border-bottom: 2px solid #0284c7;
      padding-bottom: 12px;
      margin-bottom: 18px;
    }
    .doc-header-top {
      display: flex;
      justify-content: flex-end;
      font-size: 11px;
      color: #64748b;
      margin-bottom: 6px;
    }
    h1 {
      font-size: 22px;
      font-weight: 800;
      margin: 0 0 10px 0;
      color: #0f172a;
    }
    .meta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
      font-size: 12px;
      color: #475569;
    }
    .group-pill {
      background: #f1f5f9;
      padding: 3px 9px;
      border-radius: 5px;
      font-weight: 600;
    }
    .tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      background: #e0f2fe;
      border: 1px solid #bae6fd;
      color: #0369a1;
      font-size: 11px;
      font-weight: 600;
    }
    .desc {
      background: #f0f9ff;
      padding: 12px 14px;
      border-radius: 6px;
      border-left: 4px solid #0284c7;
      margin-bottom: 18px;
      font-size: 13px;
      color: #334155;
    }
    .desc-label {
      display: block;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #0c4a6e;
      font-weight: 700;
      margin-bottom: 4px;
    }
    .section-title {
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #475569;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 6px;
      margin: 0 0 14px 0;
    }
    .step-card {
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 14px 16px;
      margin-bottom: 14px;
      background: #ffffff;
      ${
        pageBreakMode === 'one-per-page'
          ? 'page-break-after: always; break-after: page;'
          : 'page-break-inside: avoid; break-inside: avoid;'
      }
    }
    .step-card:last-of-type {
      page-break-after: auto;
      break-after: auto;
    }
    .step-header {
      font-size: 15px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .step-badge {
      background: #0284c7;
      color: #ffffff;
      border-radius: 50%;
      width: 24px;
      height: 24px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: 700;
      flex-shrink: 0;
    }
    .step-text {
      font-size: 13px;
      color: #334155;
      margin: 0 0 12px 34px;
      white-space: pre-wrap;
    }
    .photos-wrap {
      margin: 0 0 10px 34px;
    }
    .sub-caption {
      font-size: 11px;
      font-weight: 600;
      color: #64748b;
      margin: 0 0 6px 0;
    }
    .photos {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
    }
    .photo-item {
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      padding: 6px;
      break-inside: avoid;
    }
    .photo-item img {
      width: 100%;
      height: 130px;
      object-fit: contain;
      background: #ffffff;
      display: block;
      border-radius: 4px;
      margin-bottom: 4px;
    }
    .photo-caption {
      font-size: 10px;
      color: #475569;
      text-align: center;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .files-list {
      margin-left: 34px;
      font-size: 11px;
      color: #475569;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      padding: 8px 10px;
      border-radius: 6px;
    }
    .file-item {
      display: flex;
      justify-content: space-between;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 4px;
      padding: 4px 8px;
      margin-top: 4px;
    }
    .doc-footer {
      margin-top: 20px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: #94a3b8;
    }
  </style>
</head>
<body>
  <div class="doc-header">
    <div class="doc-header-top">
      <span>Оновлено: ${escapeHtml(inlined.updatedAt || inlined.createdAt)}</span>
    </div>
    <h1>${escapeHtml(inlined.title)}</h1>
    <div class="meta-row">
      <span class="group-pill">📁 ${escapeHtml(breadcrumb)}</span>
      ${(inlined.tags || []).map((t) => `<span class="tag">#${escapeHtml(t)}</span>`).join('')}
    </div>
  </div>
  ${
    inlined.description
      ? `<div class="desc"><span class="desc-label">Опис інструкції:</span>${escapeHtml(inlined.description)}</div>`
      : ''
  }
  <div class="section-title">Послідовність виконання (${stepsToPrint.length} із ${inlined.steps.length} кроків)</div>
  ${stepsToPrint
    .map((step) => {
      const idx = inlined.steps.findIndex((s) => s.id === step.id);
      return `
      <div class="step-card">
        <div class="step-header">
          <span class="step-badge">${idx + 1}</span>
          <span>${escapeHtml(step.title || `Крок ${idx + 1}`)}</span>
        </div>
        <div class="step-text">${escapeHtml(step.content || 'Опис кроку не заповнено.')}</div>
        ${
          step.photos?.length
            ? `<div class="photos-wrap">
                <div class="sub-caption">Фотофіксація:</div>
                <div class="photos">
                  ${step.photos
                    .map(
                      (p) => `
                    <div class="photo-item">
                      <img src="${p.dataUrl}" alt="${escapeHtml(p.name)}" />
                      <div class="photo-caption">${escapeHtml(p.name)}</div>
                    </div>`
                    )
                    .join('')}
                </div>
              </div>`
            : ''
        }
        ${
          step.files?.length
            ? `<div class="files-list">
                <strong>Прикріплені файли та регламенти:</strong>
                ${step.files
                  .map(
                    (f) =>
                      `<div class="file-item"><span>📎 ${escapeHtml(f.name)}</span><span>${formatFileSize(
                        f.size
                      )}</span></div>`
                  )
                  .join('')}
              </div>`
            : ''
        }
      </div>`;
    })
    .join('')}
  ${
    useNativePdfHeaderFooter
      ? ''
      : `<div class="doc-footer">
    <span>Надрукував: <strong>${escapeHtml(printedBy)}</strong> • Дата друку: ${escapeHtml(printedAt)}</span>
    <span>Орієнтація: ${orientation === 'landscape' ? 'Альбомна' : 'Книжкова'} | Режим: ${
          pageBreakMode === 'one-per-page' ? 'По 1 на лист' : 'Суцільний'
        }</span>
  </div>`
  }
</body>
</html>`;
}

export async function exportInstructionToPdf(
  parentWindow: BrowserWindow | null,
  params: ExportDocumentParams,
  assets: AssetStore,
  defaultDir?: string
): Promise<{ canceled: boolean; filePath?: string }> {
  const defaultName = `${sanitizeFileName(params.instruction.title)}.pdf`;
  const defaultPath = defaultDir ? path.join(defaultDir, defaultName) : defaultName;

  const { canceled, filePath } = await dialog.showSaveDialog(parentWindow || undefined!, {
    title: 'Зберегти інструкцію у PDF',
    defaultPath,
    filters: [{ name: 'Документ PDF (*.pdf)', extensions: ['pdf'] }],
  });

  if (canceled || !filePath) return { canceled: true };

  const html = await buildPrintableHtml({ ...params, useNativePdfHeaderFooter: true }, assets);
  const printedBy = (params.printedBy || '').trim() || 'Користувач';
  const now = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  const printedAt = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;
  const orientationLabel = params.orientation === 'landscape' ? 'Альбомна' : 'Книжкова';
  const modeLabel = params.pageBreakMode === 'one-per-page' ? 'По 1 на лист' : 'Суцільний';

  const footerTemplate = `
    <div style="width: 100%; font-family: 'Segoe UI', Roboto, Arial, sans-serif; font-size: 9px; color: #64748b; padding: 0 12mm; box-sizing: border-box; display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #e2e8f0; padding-top: 4px;">
      <span>Надрукував: <strong style="color: #1e293b;">${escapeHtml(printedBy)}</strong> • Дата друку: ${escapeHtml(printedAt)}</span>
      <span>Орієнтація: ${orientationLabel} | Режим: ${modeLabel} • <strong>(<span class="pageNumber"></span> з <span class="totalPages"></span>)</strong></span>
    </div>
  `;

  const win = new BrowserWindow({
    show: false,
    width: 1024,
    height: 768,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  try {
    const tmpHtmlPath = path.join(
      path.dirname(filePath),
      `.tmp-print-${process.pid}-${Date.now()}.html`
    );
    await fsp.writeFile(tmpHtmlPath, html, 'utf-8');
    try {
      await win.loadFile(tmpHtmlPath);
      // Wait for all images to decode
      await win.webContents.executeJavaScript(`
        Promise.all(Array.from(document.images).map(img => img.complete ? Promise.resolve() : new Promise(r => { img.onload = r; img.onerror = r; })))
      `);
      const pdfBuffer = await win.webContents.printToPDF({
        landscape: params.orientation === 'landscape',
        pageSize: 'A4',
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: '<div></div>',
        footerTemplate,
        margins: {
          top: 0.45,
          bottom: 0.65,
          left: 0.45,
          right: 0.45,
        },
      });
      await fsp.writeFile(filePath, pdfBuffer);
    } finally {
      await fsp.rm(tmpHtmlPath, { force: true }).catch(() => {});
    }
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }

  shell.openPath(filePath).catch(() => {});
  return { canceled: false, filePath };
}

export async function exportInstructionToHtml(
  parentWindow: BrowserWindow | null,
  params: ExportDocumentParams,
  assets: AssetStore,
  defaultDir?: string
): Promise<{ canceled: boolean; filePath?: string }> {
  const defaultName = `${sanitizeFileName(params.instruction.title)}_друк.html`;
  const defaultPath = defaultDir ? path.join(defaultDir, defaultName) : defaultName;

  const { canceled, filePath } = await dialog.showSaveDialog(parentWindow || undefined!, {
    title: 'Зберегти автономний HTML для друку',
    defaultPath,
    filters: [{ name: 'Вебсторінка HTML (*.html)', extensions: ['html'] }],
  });

  if (canceled || !filePath) return { canceled: true };
  const html = await buildPrintableHtml(params, assets);
  await fsp.writeFile(filePath, html, 'utf-8');
  return { canceled: false, filePath };
}
