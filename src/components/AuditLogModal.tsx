import React, { useState, useEffect } from 'react';
import {
  History,
  X,
  Search,
  Filter,
  User,
  Calendar,
  FileText,
  PlusCircle,
  Edit,
  Trash2,
  RotateCcw,
  RefreshCw,
} from 'lucide-react';
import { AuditLogEntry, Instruction, UserProfile } from '../types';
import { api } from '../services/api';

interface AuditLogModalProps {
  isOpen: boolean;
  users: UserProfile[];
  instructions: Instruction[];
  onClose: () => void;
}

export const AuditLogModal: React.FC<AuditLogModalProps> = ({
  isOpen,
  users,
  instructions,
  onClose,
}) => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [selectedInstructionId, setSelectedInstructionId] = useState<string>('');
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [selectedActionType, setSelectedActionType] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const data = await api.getAuditLogs({
        instructionId: selectedInstructionId || undefined,
        userId: selectedUserId || undefined,
        actionType: selectedActionType || undefined,
        search: searchQuery || undefined,
      });
      setLogs(data);
    } catch (err) {
      console.error('Failed to fetch audit logs', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchLogs();
    }
  }, [isOpen, selectedInstructionId, selectedUserId, selectedActionType]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchLogs();
  };

  const handleResetFilters = () => {
    setSelectedInstructionId('');
    setSelectedUserId('');
    setSelectedActionType('');
    setSearchQuery('');
  };

  if (!isOpen) return null;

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
        return null;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-100 dark:bg-sky-950/60 text-sky-600">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                Журнал змін (Історія дій)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Фіксація всіх змін інструкцій, назв, описів, кроків, тегів, вкладень та дій користувачів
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

        {/* Filters Toolbar */}
        <div className="p-4 bg-slate-50 dark:bg-[#131722] border-b border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            {/* Filter by Instruction */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Інструкція:
              </label>
              <select
                value={selectedInstructionId}
                onChange={(e) => setSelectedInstructionId(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white dark:bg-[#1a202c] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
              >
                <option value="">Всі інструкції</option>
                {instructions.map((i) => (
                  <option key={i.id} value={i.id} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">
                    {i.title}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter by User */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Користувач:
              </label>
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white dark:bg-[#1a202c] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
              >
                <option value="">Всі користувачі</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">
                    {u.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter by Action Type */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Тип дії:
              </label>
              <select
                value={selectedActionType}
                onChange={(e) => setSelectedActionType(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white dark:bg-[#1a202c] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
              >
                <option value="">Всі типи дій</option>
                <option value="create" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">Створення</option>
                <option value="edit" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">Редагування</option>
                <option value="delete" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">Видалення</option>
                <option value="restore" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">Відновлення</option>
              </select>
            </div>

            {/* Search Input */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Пошук у журналі:
              </label>
              <form onSubmit={handleSearchSubmit} className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Пошук..."
                  className="w-full pl-8 pr-7 py-1.5 bg-white dark:bg-[#1a202c] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-sky-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </form>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Знайдено записів: <strong>{logs.length}</strong>
            </span>
            <div className="flex items-center gap-2">
              {(selectedInstructionId || selectedUserId || selectedActionType || searchQuery) && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                >
                  Скинути фільтри
                </button>
              )}
              <button
                type="button"
                onClick={fetchLogs}
                className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Оновити</span>
              </button>
            </div>
          </div>
        </div>

        {/* Logs Table / List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {loading ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              Завантаження записів журналу...
            </div>
          ) : logs.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              Записів у журналі за обраними фільтрами не знайдено.
            </div>
          ) : (
            logs.map((log) => (
              <div
                key={log.id}
                className="p-3.5 bg-white dark:bg-[#181d27] border border-slate-200 dark:border-slate-800 rounded-xl hover:border-slate-300 dark:hover:border-slate-700 transition-colors space-y-2 shadow-2xs"
              >
                <div className="flex items-center justify-between text-xs gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {renderActionBadge(log.actionType)}
                    <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                      {log.element}
                    </span>
                    {log.instructionTitle && (
                      <span className="text-slate-500 truncate max-w-xs">
                        • {log.instructionTitle}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0 text-slate-400 text-[11px]">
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

                {/* Details */}
                <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800/80 leading-relaxed">
                  {log.newValue}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-3.5 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Закрити
          </button>
        </div>
      </div>
    </div>
  );
};
