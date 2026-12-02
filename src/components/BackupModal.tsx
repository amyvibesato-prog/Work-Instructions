import React, { useState, useRef } from 'react';
import { Download, Upload, CheckCircle2, AlertCircle, X, Database, FileArchive, RefreshCw } from 'lucide-react';
import { BackupData, Group, Instruction, Tag } from '../types';

interface BackupModalProps {
  isOpen: boolean;
  groups: Group[];
  tags: Tag[];
  instructions: Instruction[];
  onRestore: (data: { groups: Group[]; tags: Tag[]; instructions: Instruction[] }, mode: 'replace' | 'merge') => void;
  onClose: () => void;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  isOpen,
  groups,
  tags,
  instructions,
  onRestore,
  onClose,
}) => {
  const [restoreMode, setRestoreMode] = useState<'replace' | 'merge'>('replace');
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string; details?: string } | null>(null);
  const [parsedBackup, setParsedBackup] = useState<BackupData | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  // Total statistics
  const totalSteps = instructions.reduce((acc, curr) => acc + (curr.steps?.length || 0), 0);
  const totalPhotos = instructions.reduce((acc, curr) => acc + (curr.steps?.reduce((sAcc, s) => sAcc + (s.photos?.length || 0), 0) || 0), 0);
  const totalFiles = instructions.reduce((acc, curr) => acc + (curr.steps?.reduce((sAcc, s) => sAcc + (s.files?.length || 0), 0) || 0), 0);

  // Export full backup with attachments
  const handleExportBackup = () => {
    try {
      const backup: BackupData = {
        app: 'windows-work-instructions',
        version: '1.0',
        exportedAt: new Date().toISOString(),
        groups,
        tags,
        instructions,
      };

      const jsonStr = JSON.stringify(backup, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStr = new Date().toISOString().split('T')[0];
      a.href = url;
      a.download = `backup_work_instructions_${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setStatusMessage({
        type: 'success',
        text: 'Резервну копію успішно створено та завантажено!',
        details: `Включено: ${instructions.length} інструкцій, ${totalPhotos} фото, ${totalFiles} прикріплених файлів у повному обсязі.`,
      });
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: 'Помилка створення резервної копії',
        details: err?.message || 'Не вдалося серіалізувати дані.',
      });
    }
  };

  // Handle file selection for restore
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setStatusMessage(null);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const json = JSON.parse(text);

        if (!json.instructions || !Array.isArray(json.instructions) || !Array.isArray(json.groups)) {
          throw new Error('Файл не містить валідної структури резервної копії робочих інструкцій.');
        }

        setParsedBackup(json as BackupData);
      } catch (err: any) {
        setParsedBackup(null);
        setStatusMessage({
          type: 'error',
          text: 'Недійсний файл резервної копії',
          details: err?.message || 'Файл пошкоджено або він має неправильний формат JSON.',
        });
      }
    };
    reader.onerror = () => {
      setStatusMessage({
        type: 'error',
        text: 'Не вдалося прочитати вибраний файл',
      });
    };
    reader.readAsText(file);
  };

  const handleApplyRestore = () => {
    if (!parsedBackup) return;

    try {
      const restoredInstructionsCount = parsedBackup.instructions.length;
      const restoredGroupsCount = parsedBackup.groups.length;

      onRestore(
        {
          groups: parsedBackup.groups,
          tags: parsedBackup.tags || [],
          instructions: parsedBackup.instructions,
        },
        restoreMode
      );

      setStatusMessage({
        type: 'success',
        text: 'Дані успішно відновлено!',
        details: `${restoreMode === 'replace' ? 'Повністю відновлено' : 'Об’єднано'}: ${restoredInstructionsCount} інструкцій та ${restoredGroupsCount} груп.`,
      });
      setParsedBackup(null);
      setFileName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: 'Помилка відновлення даних',
        details: err?.message || 'Сталася помилка при записі у сховище.',
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-100 dark:bg-sky-950/60 text-sky-600">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                Резервне копіювання та відновлення
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Збереження повної локальної бази інструкцій разом із фотографіями та прикріпленими файлами
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status notification */}
        {statusMessage && (
          <div
            className={`mx-6 mt-4 p-4 rounded-xl flex items-start gap-3 border ${
              statusMessage.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 text-emerald-800 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 text-rose-800 dark:text-rose-300'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
            )}
            <div>
              <p className="text-sm font-semibold">{statusMessage.text}</p>
              {statusMessage.details && (
                <p className="text-xs mt-0.5 opacity-90">{statusMessage.details}</p>
              )}
            </div>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Current Library Summary */}
          <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-4 border border-slate-200/80 dark:border-slate-700/60">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
              Поточний стан локальної бази
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="bg-white dark:bg-slate-800 p-2.5 rounded-lg border border-slate-200/60 dark:border-slate-700">
                <span className="text-xl font-bold text-sky-600">{instructions.length}</span>
                <span className="block text-[11px] text-slate-500">Інструкцій</span>
              </div>
              <div className="bg-white dark:bg-slate-800 p-2.5 rounded-lg border border-slate-200/60 dark:border-slate-700">
                <span className="text-xl font-bold text-slate-700 dark:text-slate-200">{groups.length}</span>
                <span className="block text-[11px] text-slate-500">Груп</span>
              </div>
              <div className="bg-white dark:bg-slate-800 p-2.5 rounded-lg border border-slate-200/60 dark:border-slate-700">
                <span className="text-xl font-bold text-amber-600">{totalPhotos}</span>
                <span className="block text-[11px] text-slate-500">Фотографій</span>
              </div>
              <div className="bg-white dark:bg-slate-800 p-2.5 rounded-lg border border-slate-200/60 dark:border-slate-700">
                <span className="text-xl font-bold text-emerald-600">{totalFiles}</span>
                <span className="block text-[11px] text-slate-500">Вкладень</span>
              </div>
            </div>
          </div>

          {/* Section 1: Create Backup */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-sky-300 transition-colors">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <FileArchive className="w-5 h-5 text-sky-600" />
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    Створити резервну копію бібліотеки
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Експортує всі групи, підгрупи, інструкції, покроковий опис, фото та прикріплені файли в один файл <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded text-[11px]">.json</code> для збереження на комп'ютері чи флешці.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportBackup}
                className="shrink-0 flex items-center gap-2 px-4 py-2.5 bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Зберегти копію
              </button>
            </div>
          </div>

          {/* Section 2: Restore from Backup */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <RefreshCw className="w-5 h-5 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Відновити дані з резервної копії
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Виберіть попередньо збережений файл резервної копії. Усі вкладення та фото будуть повністю відновлені.
            </p>

            {/* File picker */}
            <div className="flex items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
                id="backup-file-input"
              />
              <label
                htmlFor="backup-file-input"
                className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg cursor-pointer border border-slate-300 dark:border-slate-700 transition-colors"
              >
                <Upload className="w-4 h-4" />
                Вибрати файл .json
              </label>
              {fileName && (
                <span className="text-xs text-slate-600 dark:text-slate-300 truncate max-w-xs font-medium">
                  {fileName}
                </span>
              )}
            </div>

            {/* Parsed backup info */}
            {parsedBackup && (
              <div className="bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-sky-900 dark:text-sky-200 font-semibold">
                  <span>Файл перевірено та готовий до відновлення:</span>
                  <span className="text-[11px] font-normal text-sky-700">
                    Створено: {new Date(parsedBackup.exportedAt).toLocaleDateString('uk-UA')}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bg-white/80 dark:bg-slate-800 p-2 rounded border border-sky-100">
                    <span className="font-bold text-sky-700">{parsedBackup.instructions.length}</span> інструкцій
                  </div>
                  <div className="bg-white/80 dark:bg-slate-800 p-2 rounded border border-sky-100">
                    <span className="font-bold text-sky-700">{parsedBackup.groups.length}</span> груп
                  </div>
                  <div className="bg-white/80 dark:bg-slate-800 p-2 rounded border border-sky-100">
                    <span className="font-bold text-sky-700">{parsedBackup.tags?.length || 0}</span> тегів
                  </div>
                </div>

                {/* Restore Mode Radio */}
                <div className="pt-2 border-t border-sky-100 dark:border-sky-900/50">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Спосіб відновлення:
                  </label>
                  <div className="space-y-2 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="restoreMode"
                        value="replace"
                        checked={restoreMode === 'replace'}
                        onChange={() => setRestoreMode('replace')}
                        className="text-sky-600"
                      />
                      <span>
                        <strong>Замінити поточну базу</strong> (повна заміна бібліотеки даними з копії)
                      </span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="restoreMode"
                        value="merge"
                        checked={restoreMode === 'merge'}
                        onChange={() => setRestoreMode('merge')}
                        className="text-sky-600"
                      />
                      <span>
                        <strong>Об'єднати з поточною базою</strong> (додати нові інструкції та групи)
                      </span>
                    </label>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={handleApplyRestore}
                    className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-xs font-bold rounded-lg shadow-sm transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Застосувати відновлення
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-3.5 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Закрити
          </button>
        </div>
      </div>
    </div>
  );
};
