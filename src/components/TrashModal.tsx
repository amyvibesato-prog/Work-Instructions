import React, { useState, useEffect } from 'react';
import {
  Trash2,
  RotateCcw,
  X,
  Folder,
  FileText,
  Clock,
  AlertTriangle,
  Search,
  CheckCircle2,
} from 'lucide-react';
import { Group, Instruction, TrashItem, UserProfile } from '../types';
import { api } from '../services/api';
import { ConfirmModal } from './ConfirmModal';

interface TrashModalProps {
  isOpen: boolean;
  currentUser: UserProfile | null;
  onRestored: (payload: { groups: Group[]; instructions: Instruction[] }) => void;
  onClose: () => void;
}

export const TrashModal: React.FC<TrashModalProps> = ({
  isOpen,
  currentUser,
  onRestored,
  onClose,
}) => {
  const [items, setItems] = useState<TrashItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'instruction' | 'group'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const loadTrash = async () => {
    setLoading(true);
    try {
      const list = await api.getTrashItems();
      setItems(list);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setStatusMsg(null);
      loadTrash();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const getDaysRemaining = (deletedAtIso: string): number => {
    const ts = Date.parse(deletedAtIso);
    if (isNaN(ts)) return 30;
    const elapsedDays = Math.floor((Date.now() - ts) / (24 * 60 * 60 * 1000));
    return Math.max(1, 30 - elapsedDays);
  };

  const handleRestore = async (item: TrashItem) => {
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await api.restoreTrashItem(item.id, currentUser);
      setItems(res.trashItems);
      onRestored({ groups: res.groups, instructions: res.instructions });
      setStatusMsg(`Відновлено: «${item.title}»`);
      setTimeout(() => setStatusMsg(null), 3500);
    } catch (err: any) {
      alert(err?.message || 'Помилка відновлення з Кошика');
    } finally {
      setLoading(false);
    }
  };

  const handlePurge = (item: TrashItem) => {
    setConfirmAction({
      title: 'Видалити з Кошика назавжди?',
      message: `Ви дійсно бажаєте остаточно видалити «${item.title}» з Кошика без можливості відновлення?`,
      onConfirm: async () => {
        setConfirmAction(null);
        setLoading(true);
        try {
          const next = await api.purgeTrashItem(item.id, currentUser);
          setItems(next);
        } finally {
          setLoading(false);
        }
      },
    });
  };

  const handleEmptyTrash = () => {
    if (items.length === 0) return;
    setConfirmAction({
      title: 'Очистити весь Кошик?',
      message: `Ви дійсно бажаєте очистити весь Кошик (${items.length} елементів) без можливості відновлення?`,
      onConfirm: async () => {
        setConfirmAction(null);
        setLoading(true);
        try {
          await api.emptyTrash(currentUser);
          setItems([]);
          setStatusMsg('Кошик успішно очищено.');
        } finally {
          setLoading(false);
        }
      },
    });
  };

  const filteredItems = items.filter((item) => {
    if (filterType === 'instruction' && item.type !== 'instruction') return false;
    if (filterType === 'group' && item.type !== 'group' && item.type !== 'subgroup') return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        (item.deletedBy || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[88vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                Кошик видалених інструкцій та папок (30 днів)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Видалені елементи зберігаються 30 днів і можуть бути відновлені в 1 клік
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button
                type="button"
                onClick={handleEmptyTrash}
                disabled={loading}
                className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-semibold cursor-pointer transition-colors"
              >
                Очистити Кошик
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filters & Search */}
        <div className="px-6 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setFilterType('all')}
              className={`px-3 py-1 rounded-md cursor-pointer transition-colors ${
                filterType === 'all'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Усі ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterType('instruction')}
              className={`px-3 py-1 rounded-md cursor-pointer transition-colors ${
                filterType === 'instruction'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Інструкції ({items.filter((i) => i.type === 'instruction').length})
            </button>
            <button
              type="button"
              onClick={() => setFilterType('group')}
              className={`px-3 py-1 rounded-md cursor-pointer transition-colors ${
                filterType === 'group'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Папки та підпапки (
              {items.filter((i) => i.type === 'group' || i.type === 'subgroup').length})
            </button>
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Пошук у Кошику..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        {statusMsg && (
          <div className="mx-6 mt-3 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* Items list */}
        <div className="flex-1 overflow-y-auto p-6 space-y-2.5">
          {filteredItems.length === 0 ? (
            <div className="py-12 text-center text-slate-400 space-y-2">
              <Trash2 className="w-10 h-10 mx-auto opacity-40" />
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                Кошик порожній
              </p>
              <p className="text-xs text-slate-400">
                Видалені інструкції, папки та підпапки відображатимуться тут протягом 30 днів.
              </p>
            </div>
          ) : (
            filteredItems.map((item) => {
              const daysLeft = getDaysRemaining(item.deletedAt);
              const isFolder = item.type === 'group' || item.type === 'subgroup';
              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#181d27] flex items-center justify-between gap-3 hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`p-2 rounded-lg shrink-0 mt-0.5 ${
                        isFolder
                          ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-600'
                          : 'bg-sky-100 dark:bg-sky-950/50 text-sky-600'
                      }`}
                    >
                      {isFolder ? (
                        <Folder className="w-4 h-4" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {item.type === 'group'
                            ? `Папка${
                                item.relatedInstructions?.length
                                  ? ` (${item.relatedInstructions.length} інстр.)`
                                  : ''
                              }`
                            : item.type === 'subgroup'
                            ? `Підпапка${
                                item.parentGroupName ? ` у «${item.parentGroupName}»` : ''
                              }`
                            : `Інструкція (${item.instruction?.steps?.length || 0} етапів)`}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-400 flex items-center gap-3 mt-1 flex-wrap">
                        <span>
                          Видалив: <strong className="text-slate-600 dark:text-slate-300">{item.deletedBy}</strong>
                        </span>
                        <span>Дата: {item.deletedAtFormatted}</span>
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                          <Clock className="w-3 h-3" />
                          Залишилось {daysLeft} дн.
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRestore(item)}
                      disabled={loading}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Відновити</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePurge(item)}
                      disabled={loading}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer transition-colors"
                      title="Видалити назавжди"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
            Елементи старіші за 30 днів видаляються автоматично
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            Закрити
          </button>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(confirmAction)}
        title={confirmAction?.title || ''}
        message={confirmAction?.message || ''}
        confirmLabel="Видалити"
        cancelLabel="Скасувати"
        isDestructive={true}
        onConfirm={() => confirmAction?.onConfirm()}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
};
