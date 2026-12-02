import React from 'react';
import { Users, AlertCircle, Eye, Edit3 } from 'lucide-react';
import { ActiveEditor } from '../types';

interface ConcurrentEditorsBannerProps {
  otherEditors: { userId: string; userName: string; lastSeen: number }[];
  onSwitchToViewMode: () => void;
  onDismissWarning?: () => void;
}

export const ConcurrentEditorsBanner: React.FC<ConcurrentEditorsBannerProps> = ({
  otherEditors,
  onSwitchToViewMode,
  onDismissWarning,
}) => {
  if (!otherEditors || otherEditors.length === 0) return null;

  const names = otherEditors.map((e) => e.userName).join(', ');

  return (
    <div className="mx-4 mt-3 p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200 animate-fadeIn">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="p-1.5 rounded-lg bg-amber-200/60 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 shrink-0">
          <Users className="w-4 h-4" />
        </div>
        <div className="truncate">
          <span className="font-bold">Одночасне редагування:</span>{' '}
          <span>Зараз цю інструкцію також відкрили для редагування:</span>{' '}
          <strong className="underline font-semibold">{names}</strong>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onSwitchToViewMode}
          className="flex items-center gap-1 px-2.5 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
          <span>Перейти до перегляду</span>
        </button>
        {onDismissWarning && (
          <button
            type="button"
            onClick={onDismissWarning}
            className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
          >
            Продовжити редагування
          </button>
        )}
      </div>
    </div>
  );
};
