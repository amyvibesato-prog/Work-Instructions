import React from 'react';
import { AlertTriangle, RefreshCw, Copy, Check, X } from 'lucide-react';
import { Instruction } from '../types';

interface ConflictModalProps {
  isOpen: boolean;
  message: string;
  serverInstruction: Instruction | null;
  onLoadServerVersion: () => void;
  onSaveAsDuplicate: () => void;
  onForceOverwrite: () => void;
  onCancel: () => void;
}

export const ConflictModal: React.FC<ConflictModalProps> = ({
  isOpen,
  message,
  serverInstruction,
  onLoadServerVersion,
  onSaveAsDuplicate,
  onForceOverwrite,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-amber-300 dark:border-amber-700/80 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500 text-white shadow-xs">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-amber-950 dark:text-amber-200">
                Конфлікт одночасного редагування
              </h3>
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Інструкцію змінено іншим користувачем під час вашої роботи
              </p>
            </div>
          </div>
          <button
            onClick={onCancel}
            className="text-amber-700 hover:text-amber-900 dark:text-amber-400 p-1 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            {message}
          </div>

          {serverInstruction && (
            <div className="text-xs space-y-1.5 p-3 bg-sky-50/60 dark:bg-sky-950/30 rounded-xl border border-sky-200 dark:border-sky-900">
              <div className="font-semibold text-sky-900 dark:text-sky-300">
                Актуальний стан на сервері:
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                Останній редактор: <strong>{serverInstruction.lastModifiedBy || 'Інший користувач'}</strong>
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                Час збереження: <strong>{serverInstruction.updatedAt}</strong>
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                Кількість кроків на сервері: <strong>{serverInstruction.steps.length}</strong>
              </div>
            </div>
          )}

          <div className="space-y-2 pt-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Оберіть дію для вирішення конфлікту:
            </p>

            <button
              type="button"
              onClick={onLoadServerVersion}
              className="w-full flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-sky-400 hover:bg-sky-50/50 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <RefreshCw className="w-4 h-4 text-sky-600 shrink-0" />
                <div>
                  <span className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                    Завантажити версію з сервера
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    Відкрити останні зміни колеги, скасувавши локальний чернетковий варіант
                  </span>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onSaveAsDuplicate}
              className="w-full flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-sky-400 hover:bg-sky-50/50 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Copy className="w-4 h-4 text-indigo-600 shrink-0" />
                <div>
                  <span className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                    Зберегти мої зміни як окрему копію
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    Створити нову інструкцію з вашими правками (збереже обидва варіанти)
                  </span>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onForceOverwrite}
              className="w-full flex items-center justify-between p-3 rounded-xl border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <div>
                  <span className="block text-xs font-bold text-rose-700 dark:text-rose-300">
                    Примусово перезаписати
                  </span>
                  <span className="block text-[11px] text-rose-500">
                    Замінити версію на сервері вашим варіантом
                  </span>
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-3 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Скасувати
          </button>
        </div>
      </div>
    </div>
  );
};
