import React, { useState, useEffect } from 'react';
import {
  History,
  X,
  Search,
  User,
  Calendar,
  PlusCircle,
  Edit,
  Trash2,
  RotateCcw,
  RefreshCw,
  FileText,
} from 'lucide-react';
import { AuditLogEntry, Instruction } from '../types';
import { api } from '../services/api';

interface InstructionHistoryModalProps {
  isOpen: boolean;
  instruction: Instruction;
  onClose: () => void;
}

export const InstructionHistoryModal: React.FC<InstructionHistoryModalProps> = ({
  isOpen,
  instruction,
  onClose,
}) => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchLogs = async () => {
    setLoading(true);
    try {
      // Fetch logs specifically for this instruction ID
      const data = await api.getAuditLogs({
        instructionId: instruction.id,
      });

      // Also include any logs where targetTitle matches or details mention instruction
      if (data.length === 0) {
        const allLogs = await api.getAuditLogs();
        const related = allLogs.filter(
          (l) =>
            l.instructionId === instruction.id ||
            l.instructionTitle === instruction.title
        );
        setLogs(related);
      } else {
        setLogs(data);
      }
    } catch (err) {
      console.error('Failed to load instruction history', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchLogs();
    }
  }, [isOpen, instruction.id]);

  if (!isOpen) return null;

  const filteredLogs = logs.filter((log) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      log.userName.toLowerCase().includes(q) ||
      log.element.toLowerCase().includes(q) ||
      (log.newValue && log.newValue.toLowerCase().includes(q)) ||
      log.formattedDate.toLowerCase().includes(q)
    );
  });

  const renderActionBadge = (action: string) => {
    switch (action) {
      case 'create':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
            <PlusCircle className="w-3 h-3" />
            <span>Створення</span>
          </span>
        );
      case 'edit':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300">
            <Edit className="w-3 h-3" />
            <span>Редагування</span>
          </span>
        );
      case 'delete':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300">
            <Trash2 className="w-3 h-3" />
            <span>Видалення</span>
          </span>
        );
      case 'restore':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300">
            <RotateCcw className="w-3 h-3" />
            <span>Відновлення</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
            <span>Зміна</span>
          </span>
        );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="w-full max-w-2xl bg-white dark:bg-[#131720] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[85vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-[#131720]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                Історія змін: «{instruction.title}»
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Хронологія дій, автори редагувань та змінені елементи
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 ml-2"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar & Search */}
        <div className="px-6 py-3 bg-slate-50 dark:bg-[#181d27] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Пошук у цій історії..."
              className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-[#1a202c] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Записів: <strong>{filteredLogs.length}</strong>
            </span>
            <button
              type="button"
              onClick={fetchLogs}
              className="flex items-center gap-1 px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 rounded-md transition-colors cursor-pointer shadow-2xs"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Оновити</span>
            </button>
          </div>
        </div>

        {/* History List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3 bg-slate-50/50 dark:bg-[#0b0e14]">
          {loading ? (
            <div className="text-center py-12 text-slate-400 dark:text-slate-500 text-xs">
              Завантаження історії змін...
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="text-center py-12 space-y-2">
              <FileText className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Записів про зміни цієї інструкції поки немає
              </p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 max-w-sm mx-auto">
                Будь-які подальші збереження, редагування кроків або видалення автоматично записуватимуться до цього журналу із зазначенням вашого імені та часу.
              </p>
            </div>
          ) : (
            filteredLogs.map((log) => (
              <div
                key={log.id}
                className="p-3.5 bg-white dark:bg-[#181d27] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2 shadow-2xs"
              >
                <div className="flex items-center justify-between text-xs gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {renderActionBadge(log.actionType)}
                    <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                      {log.element}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 text-slate-400 dark:text-slate-500 text-[11px]">
                    <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300 font-medium">
                      <User className="w-3 h-3 text-slate-400" />
                      {log.userName}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      {log.formattedDate}
                    </span>
                  </div>
                </div>

                {/* Details / Change description */}
                <div className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#131720] p-2.5 rounded-lg border border-slate-100 dark:border-slate-800/80 leading-relaxed">
                  {log.newValue}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 bg-white dark:bg-[#131720] border-t border-slate-100 dark:border-slate-800">
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            Версія інструкції: v{instruction.version || 1}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            Закрити
          </button>
        </div>
      </div>
    </div>
  );
};
