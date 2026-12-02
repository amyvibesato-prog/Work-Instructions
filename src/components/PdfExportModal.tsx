import React, { useState, useEffect } from 'react';
import {
  Printer,
  X,
  Download,
  FileText,
  Check,
  Layout,
  FileSpreadsheet,
  CheckSquare,
  Square,
} from 'lucide-react';
import { Group, Instruction, InstructionStep } from '../types';
import { formatFileSize } from '../services/storage';

interface PdfExportModalProps {
  isOpen: boolean;
  instruction: Instruction | null;
  groups: Group[];
  printedBy?: string;
  initialSelectedStepIndex?: number | null;
  onClose: () => void;
}

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  isOpen,
  instruction,
  groups,
  printedBy = 'Користувач',
  initialSelectedStepIndex = null,
  onClose,
}) => {
  // Printing options
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [pageBreakMode, setPageBreakMode] = useState<'continuous' | 'one-per-page'>('continuous');
  const [selectedStepIds, setSelectedStepIds] = useState<string[]>([]);
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  useEffect(() => {
    if (instruction) {
      if (initialSelectedStepIndex !== null && initialSelectedStepIndex !== undefined && instruction.steps[initialSelectedStepIndex]) {
        setSelectedStepIds([instruction.steps[initialSelectedStepIndex].id]);
      } else {
        setSelectedStepIds(instruction.steps.map((s) => s.id));
      }
    }
  }, [instruction, initialSelectedStepIndex, isOpen]);

  if (!isOpen || !instruction) return null;

  // Resolve group & subgroup titles
  const group = groups.find((g) => g.id === instruction.groupId);
  const subGroup = group?.subGroups.find((sg) => sg.id === instruction.subGroupId);
  const breadcrumb = [group?.name, subGroup?.name].filter(Boolean).join(' > ') || 'Без групи';

  const now = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  const printedAt = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;

  // Filter steps to print
  const stepsToPrint = instruction.steps.filter((s) => selectedStepIds.includes(s.id));

  const toggleStepSelection = (stepId: string) => {
    setSelectedStepIds((prev) => {
      if (prev.includes(stepId)) {
        if (prev.length <= 1) return prev; // Keep at least one
        return prev.filter((id) => id !== stepId);
      }
      return [...prev, stepId];
    });
  };

  const selectAllSteps = () => {
    setSelectedStepIds(instruction.steps.map((s) => s.id));
  };

  const selectOnlyStep = (stepId: string) => {
    setSelectedStepIds([stepId]);
  };

  const handlePrint = () => {
    // Inject dynamic print style for orientation & page breaks
    const styleId = 'dynamic-print-settings';
    let styleTag = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleTag) {
      styleTag = document.createElement('style');
      styleTag.id = styleId;
      document.head.appendChild(styleTag);
    }

    styleTag.innerHTML = `
      @page {
        size: ${orientation === 'landscape' ? 'landscape' : 'portrait'};
        margin: 12mm;
      }
      @media print {
        .print-step-item {
          ${pageBreakMode === 'one-per-page' ? 'page-break-after: always !important; break-after: page !important;' : 'page-break-inside: avoid !important; break-inside: avoid !important;'}
        }
      }
    `;

    window.print();
  };

  const handleExportPdf = async () => {
    if (window.desktop) {
      setExportingPdf(true);
      setExportNotice(null);
      try {
        const res = await window.desktop.exportInstructionPdf({
          instruction,
          groups,
          selectedStepIds,
          orientation,
          pageBreakMode,
          printedBy,
        });
        if (!res.canceled && res.filePath) {
          setExportNotice(`PDF успішно збережено: ${res.filePath}`);
        }
      } catch (err: any) {
        alert(err?.message || 'Помилка збереження PDF');
      } finally {
        setExportingPdf(false);
      }
      return;
    }
    handlePrint();
  };

  const handleDownloadHtml = async () => {
    if (window.desktop) {
      try {
        const res = await window.desktop.exportInstructionHtml({
          instruction,
          groups,
          selectedStepIds,
          orientation,
          pageBreakMode,
          printedBy,
        });
        if (!res.canceled && res.filePath) {
          setExportNotice(`HTML успішно збережено: ${res.filePath}`);
        }
      } catch (err: any) {
        alert(err?.message || 'Помилка збереження HTML');
      }
      return;
    }

    const fullHtml = `<!DOCTYPE html>
<html lang="uk">
<head>
  <meta charset="UTF-8">
  <title>${instruction.title}</title>
  <style>
    @page {
      size: ${orientation};
      margin: 12mm;
    }
    body { font-family: Segoe UI, Roboto, Helvetica, Arial, sans-serif; margin: 30px; color: #1e293b; line-height: 1.5; background: #fff; }
    h1 { font-size: 24px; margin-bottom: 6px; color: #0f172a; border-bottom: 2px solid #0284c7; padding-bottom: 8px; }
    .meta { font-size: 13px; color: #64748b; margin-bottom: 14px; }
    .tags { margin-bottom: 14px; }
    .tag { display: inline-block; padding: 2px 8px; border-radius: 4px; background: #e0f2fe; color: #0369a1; font-size: 12px; margin-right: 6px; }
    .desc { background: #f8fafc; padding: 12px; border-radius: 6px; border-left: 4px solid #0284c7; margin-bottom: 20px; font-size: 14px; }
    .step-card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 20px; ${pageBreakMode === 'one-per-page' ? 'page-break-after: always; break-after: page;' : 'page-break-inside: avoid; break-inside: avoid;'} }
    .step-header { font-size: 16px; font-weight: bold; margin-bottom: 10px; display: flex; align-items: center; gap: 8px; }
    .step-badge { background: #0284c7; color: white; border-radius: 50%; width: 24px; height: 24px; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; }
    .step-text { font-size: 14px; margin-bottom: 12px; white-space: pre-wrap; }
    .photos { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 12px; }
    .photo-item { max-width: 260px; border-radius: 6px; border: 1px solid #cbd5e1; }
    .photo-item img { max-width: 100%; height: auto; display: block; border-radius: 5px; }
    .files-list { font-size: 12px; color: #475569; background: #f1f5f9; padding: 8px 12px; border-radius: 6px; }
    .file-item { margin-top: 4px; }
    @media print {
      body { margin: 0; }
    }
  </style>
</head>
<body>
  <h1>${instruction.title}</h1>
  <div class="meta">
    <strong>Група:</strong> ${breadcrumb} | <strong>Дата:</strong> ${instruction.updatedAt || instruction.createdAt}
  </div>
  ${instruction.tags?.length ? `<div class="tags">${instruction.tags.map(t => `<span class="tag">${t}</span>`).join('')}</div>` : ''}
  ${instruction.description ? `<div class="desc">${instruction.description}</div>` : ''}
  <h2>Порядок виконання (${stepsToPrint.length} із ${instruction.steps.length} кроків)</h2>
  ${stepsToPrint.map((step) => {
    const originalIndex = instruction.steps.findIndex((s) => s.id === step.id);
    return `
      <div class="step-card">
        <div class="step-header">
          <span class="step-badge">${originalIndex + 1}</span>
          <span>${step.title || `Крок ${originalIndex + 1}`}</span>
        </div>
        <div class="step-text">${step.content || ''}</div>
        ${step.photos?.length ? `
          <div class="photos">
            ${step.photos.map(p => `
              <div class="photo-item">
                <img src="${p.dataUrl}" alt="${p.name}" />
                <div style="font-size: 11px; padding: 4px; color: #64748b; text-align: center;">${p.name}</div>
              </div>
            `).join('')}
          </div>
        ` : ''}
        ${step.files?.length ? `
          <div class="files-list">
            <strong>Прикріплені файли:</strong>
            ${step.files.map(f => `<div class="file-item">📎 ${f.name} (${formatFileSize(f.size)})</div>`).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }).join('')}
</body>
</html>`;

    const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${instruction.title.replace(/[/\\?%*:|"<>]/g, '_')}_друк.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="w-full max-w-5xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[94vh] overflow-hidden">
        {/* Top Header */}
        <div className="flex items-center justify-between px-6 py-3.5 bg-slate-900 text-white border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-sky-500/20 text-sky-400 rounded-lg">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                Параметри друку та експорту в PDF
              </h3>
              <p className="text-xs text-slate-400">
                Налаштуйте орієнтацію, розбивку на сторінки та виберіть потрібні етапи
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadHtml}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg transition-colors cursor-pointer"
              title="Завантажити автономний HTML"
            >
              <Download className="w-3.5 h-3.5" />
              Зберегти HTML
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg transition-colors cursor-pointer"
              title="Відправити на принтер"
            >
              <Printer className="w-3.5 h-3.5" />
              Друк
            </button>
            <button
              onClick={handleExportPdf}
              disabled={exportingPdf}
              className="flex items-center gap-1.5 px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              {exportingPdf ? 'Формування PDF...' : 'Зберегти у PDF'}
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors ml-1 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {exportNotice && (
          <div className="px-6 py-2 bg-emerald-950/90 text-emerald-200 border-b border-emerald-800 text-xs flex items-center justify-between">
            <span>✓ {exportNotice}</span>
            <button
              type="button"
              onClick={() => setExportNotice(null)}
              className="text-emerald-300 hover:text-white text-[11px]"
            >
              Сховати
            </button>
          </div>
        )}

        {/* Options Toolbar */}
        <div className="px-6 py-3 bg-slate-50 dark:bg-[#131722] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
          {/* Orientation Toggle */}
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Орієнтація:</span>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-900 shadow-2xs">
              <button
                type="button"
                onClick={() => setOrientation('portrait')}
                className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  orientation === 'portrait'
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Книжкова
              </button>
              <button
                type="button"
                onClick={() => setOrientation('landscape')}
                className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  orientation === 'landscape'
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Альбомна
              </button>
            </div>
          </div>

          {/* Page Break Mode */}
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Розбивка:</span>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-900 shadow-2xs">
              <button
                type="button"
                onClick={() => setPageBreakMode('continuous')}
                className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  pageBreakMode === 'continuous'
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Всі етапи друкуються підряд на одному листі (компактно)"
              >
                Всі етапи на одному листі
              </button>
              <button
                type="button"
                onClick={() => setPageBreakMode('one-per-page')}
                className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  pageBreakMode === 'one-per-page'
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Кожен етап роздруковується на окремому аркуші A4"
              >
                По одному етапі на один лист
              </button>
            </div>
          </div>

          {/* Selective Steps Picker */}
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Вибір кроків:</span>
            <button
              type="button"
              onClick={selectAllSteps}
              className={`px-2.5 py-1 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                selectedStepIds.length === instruction.steps.length
                  ? 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
              }`}
            >
              Всі ({instruction.steps.length})
            </button>
            <div className="flex items-center gap-1">
              {instruction.steps.map((step, idx) => {
                const isSelected = selectedStepIds.includes(step.id);
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => toggleStepSelection(step.id)}
                    className={`w-6 h-6 rounded text-xs font-bold transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-700 hover:border-sky-400'
                    }`}
                    title={`Крок ${idx + 1}: ${step.title}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Printable Preview Container */}
        <div className="flex-1 overflow-y-auto p-8 bg-slate-200 dark:bg-slate-950 flex justify-center">
          <div
            id="printable-instruction-preview"
            className={`w-full bg-white text-slate-900 p-8 rounded-xl shadow-lg border border-slate-300 transition-all ${
              orientation === 'landscape' ? 'max-w-4xl' : 'max-w-3xl'
            }`}
          >
            {/* Header info */}
            <div className="border-b-2 border-sky-600 pb-4 mb-6">
              <div className="flex items-center justify-end text-xs text-slate-500 mb-2">
                <span>Оновлено: {instruction.updatedAt || instruction.createdAt}</span>
              </div>
              <h1 className="text-2xl font-black text-slate-900 mb-3">
                {instruction.title}
              </h1>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-medium bg-slate-100 px-2.5 py-1 rounded">
                  📁 {breadcrumb}
                </span>
                {instruction.tags?.map((t) => (
                  <span
                    key={t}
                    className="bg-sky-50 text-sky-800 border border-sky-200 px-2 py-0.5 rounded-full font-medium"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            </div>

            {/* Description */}
            {instruction.description && (
              <div className="mb-6 p-4 bg-sky-50/60 border-l-4 border-sky-600 rounded-r-lg text-sm text-slate-700 leading-relaxed">
                <strong className="block text-xs uppercase tracking-wider text-sky-900 font-bold mb-1">
                  Опис інструкції:
                </strong>
                {instruction.description}
              </div>
            )}

            {/* Steps sequence */}
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b pb-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
                  Послідовність виконання ({stepsToPrint.length} із {instruction.steps.length} кроків)
                </h2>
                {pageBreakMode === 'one-per-page' && (
                  <span className="text-[11px] text-sky-700 bg-sky-50 px-2 py-0.5 rounded font-medium">
                    Кожен крок на окремій сторінці A4
                  </span>
                )}
              </div>

              {stepsToPrint.map((step, stepPrintIdx) => {
                const originalIndex = instruction.steps.findIndex((s) => s.id === step.id);

                return (
                  <div
                    key={step.id}
                    className={`print-step-item border border-slate-200 rounded-xl p-5 bg-white shadow-xs ${
                      pageBreakMode === 'one-per-page' ? 'mb-8' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 mb-3">
                      <span className="w-7 h-7 rounded-full bg-sky-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                        {originalIndex + 1}
                      </span>
                      <h3 className="text-base font-bold text-slate-900">
                        {step.title || `Крок ${originalIndex + 1}`}
                      </h3>
                    </div>

                    <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed mb-4 pl-10">
                      {step.content || 'Опис кроку не заповнено.'}
                    </p>

                    {/* Photos */}
                    {step.photos && step.photos.length > 0 && (
                      <div className="pl-10 mb-4">
                        <p className="text-xs font-semibold text-slate-500 mb-2">
                          Фотофіксація:
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          {step.photos.map((photo) => (
                            <div
                              key={photo.id}
                              className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50 p-1.5"
                            >
                              <img
                                src={photo.dataUrl}
                                alt={photo.name}
                                className="w-full h-32 object-contain bg-white rounded mb-1.5"
                              />
                              <p className="text-[11px] text-slate-600 truncate text-center font-medium">
                                {photo.name}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Attached files */}
                    {step.files && step.files.length > 0 && (
                      <div className="pl-10">
                        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                          <p className="text-xs font-semibold text-slate-600 mb-2">
                            Прикріплені файли та регламенти:
                          </p>
                          <div className="space-y-1.5">
                            {step.files.map((file) => (
                              <div
                                key={file.id}
                                className="flex items-center justify-between text-xs text-slate-700 bg-white p-2 rounded border border-slate-200/80"
                              >
                                <span className="font-medium truncate mr-2">
                                  📎 {file.name}
                                </span>
                                <span className="text-[11px] text-slate-500 shrink-0">
                                  {formatFileSize(file.size)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {pageBreakMode === 'one-per-page' && (
                      <div className="mt-5 pt-3 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
                        <span>
                          Надрукував: <strong className="text-slate-800">{printedBy}</strong> • Дата друку: {printedAt}
                        </span>
                        <span>
                          Орієнтація: {orientation === 'landscape' ? 'Альбомна' : 'Книжкова'} | Режим: По 1 на лист •{' '}
                          <strong className="text-slate-800">
                            ({stepPrintIdx + 1} з {stepsToPrint.length})
                          </strong>
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Document footer (in continuous mode; in PDF export footer with (N з M) is placed on every physical page) */}
            {pageBreakMode !== 'one-per-page' && (
              <div className="mt-8 pt-4 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  Надрукував: <strong className="text-slate-800">{printedBy}</strong> • Дата друку: {printedAt}
                </span>
                <span>
                  Орієнтація: {orientation === 'landscape' ? 'Альбомна' : 'Книжкова'} | Режим: Суцільний •{' '}
                  <strong className="text-slate-800">(1 з 1)</strong>
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
