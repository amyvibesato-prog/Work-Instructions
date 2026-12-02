import React, { useState, useEffect, useRef } from 'react';
import {
  User,
  UserPlus,
  KeyRound,
  AlertCircle,
  LogIn,
  Shield,
  Database,
  FolderOpen,
  CheckCircle2,
  ChevronDown,
  Check,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { StorageInfo, UserProfile } from '../types';
import { api } from '../services/api';

interface UserAuthModalProps {
  isOpen: boolean;
  users: UserProfile[];
  currentUser?: UserProfile | null;
  onLogin: (user: UserProfile) => void;
  onCreateUser: (name: string, password?: string) => Promise<UserProfile>;
  onDatabaseChanged?: () => Promise<void>;
  onClose?: () => void;
  canClose?: boolean;
}

export const UserAuthModal: React.FC<UserAuthModalProps> = ({
  isOpen,
  users,
  currentUser,
  onLogin,
  onCreateUser,
  onDatabaseChanged,
  onClose,
  canClose = false,
}) => {
  const isCurrentUserAdmin = Boolean(currentUser?.isAdmin || currentUser?.id === 'u-admin');
  const [tab, setTab] = useState<'select' | 'create'>('select');
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [isUserDropdownOpen, setIsUserDropdownOpen] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [password, setPassword] = useState<string>('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState<string>('');

  const [newName, setNewName] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [waitingApprovalUser, setWaitingApprovalUser] = useState<UserProfile | null>(null);
  const [adminApprovalPass, setAdminApprovalPass] = useState<string>('');
  const [showInlineAdminApprove, setShowInlineAdminApprove] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [dbSuccess, setDbSuccess] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  // Connected Database State inside login modal
  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [showCustomDbInput, setShowCustomDbInput] = useState<boolean>(false);
  const [customDbPath, setCustomDbPath] = useState<string>('');
  const [connectingDb, setConnectingDb] = useState<boolean>(false);
  const [forceStorageStep, setForceStorageStep] = useState<boolean>(false);
  const [confirmedLocalStorage, setConfirmedLocalStorage] = useState<boolean>(() => {
    try {
      return localStorage.getItem('w_inst_local_storage_confirmed') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsUserDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setError('');
      setDbSuccess('');
      setPassword('');
      setConfirmAdminPassword('');
      setAdminApprovalPass('');
      setShowInlineAdminApprove(false);
      setForceStorageStep(false);
      setIsUserDropdownOpen(false);
      api
        .getStorageInfo()
        .then((info) => {
          if (info) {
            setStorageInfo(info);
            setCustomDbPath(info.dataDir);
          }
        })
        .catch(() => {});
    } else {
      setWaitingApprovalUser(null);
    }
  }, [isOpen]);

  // Poll for Admin approval while waitingApprovalUser is active
  useEffect(() => {
    if (!isOpen || !waitingApprovalUser) return;
    const timer = setInterval(async () => {
      try {
        const freshUsers = await api.getUsers();
        const match = freshUsers.find((u) => u.id === waitingApprovalUser.id);
        if (!match) {
          setWaitingApprovalUser(null);
          setError('Заявку на створення нового користувача було відхилено Адміністратором.');
          if (onDatabaseChanged) await onDatabaseChanged();
          return;
        }
        if (!match.pendingApproval) {
          setWaitingApprovalUser(null);
          if (onDatabaseChanged) await onDatabaseChanged();
          onLogin(match);
        }
      } catch {
        // ignore transient polling error
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [isOpen, waitingApprovalUser, onDatabaseChanged, onLogin]);

  useEffect(() => {
    if (users.length > 0) {
      const stillExists = users.some((u) => u.id === selectedUserId);
      if (!stillExists) {
        const lastSavedId = localStorage.getItem('w_inst_active_user');
        const savedUser = lastSavedId ? users.find((u) => u.id === lastSavedId) : null;
        if (savedUser) {
          setSelectedUserId(savedUser.id);
        } else {
          // Prefer non-admin user if available, otherwise first user (Admin)
          const nonAdmin = users.find((u) => !u.isAdmin);
          setSelectedUserId((nonAdmin || users[0]).id);
        }
      }
    } else {
      setTab('create');
    }
  }, [users, selectedUserId]);

  if (!isOpen) return null;

  const selectedUser = users.find((u) => u.id === selectedUserId) || null;
  const isInitialAdminSetup = Boolean(selectedUser?.isAdmin && selectedUser?.needsPasswordSetup);

  const handleBrowseAndConnectDb = async () => {
    setError('');
    setDbSuccess('');
    const picked = await api.pickDirectory(
      'Виберіть папку бази даних (локальну або мережеву)',
      storageInfo?.dataDir
    );
    if (!picked) return;
    await connectToDatabaseFolder(picked);
  };

  const connectToDatabaseFolder = async (folderPath: string) => {
    const trimmed = folderPath.trim();
    if (!trimmed) return;
    setConnectingDb(true);
    setError('');
    setDbSuccess('');
    try {
      const res = await api.changeStorageDir(trimmed, 'use-existing');
      const info = await api.getStorageInfo();
      if (info) {
        setStorageInfo(info);
        setCustomDbPath(info.dataDir);
      }
      if (onDatabaseChanged) {
        await onDatabaseChanged();
      }
      setShowCustomDbInput(false);
      setForceStorageStep(false);
      setTab('select');
      setDbSuccess(
        `Спільне сховище підключено (${res.library.instructions.length} інструкцій, ${res.users.length} профілів)`
      );
    } catch (err: any) {
      setError(err?.message || 'Не вдалося підключитися до вибраної папки бази даних');
    } finally {
      setConnectingDb(false);
    }
  };

  const handleSelectLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId || !selectedUser) {
      setError('Виберіть користувача зі списку');
      return;
    }

    setLoading(true);
    setError('');

    try {
      if (isInitialAdminSetup) {
        if (!password.trim()) {
          throw new Error('Задайте пароль для профілю «Адміністратор»');
        }
        if (password.trim() !== confirmAdminPassword.trim()) {
          throw new Error('Паролі не співпадають. Перевірте введення.');
        }
        const adminProfile = await api.setupAdminPassword(password.trim());
        if (onDatabaseChanged) await onDatabaseChanged();
        setPassword('');
        setConfirmAdminPassword('');
        onLogin(adminProfile);
        return;
      }

      const loggedIn = await api.loginUser(selectedUserId, password);
      setPassword('');
      onLogin(loggedIn);
    } catch (err: any) {
      setError(err?.message || 'Помилка входу');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent, stayInCurrentProfile = false) => {
    e.preventDefault();
    if (!newName.trim()) {
      setError('Введіть ім’я та прізвище або ініціали');
      return;
    }

    setLoading(true);
    setError('');
    setDbSuccess('');

    try {
      const created = await onCreateUser(newName.trim(), newPassword.trim());
      setNewName('');
      setNewPassword('');
      if (created.pendingApproval) {
        setSelectedUserId(created.id);
        setWaitingApprovalUser(created);
        setShowInlineAdminApprove(false);
        setAdminApprovalPass('');
        return;
      }
      if (stayInCurrentProfile && canClose) {
        setDbSuccess(`Профіль «${created.name} (${created.initials})» успішно створено!`);
      } else {
        onLogin(created);
      }
    } catch (err: any) {
      setError(err?.message || 'Помилка створення облікового запису');
    } finally {
      setLoading(false);
    }
  };

  const handleInlineAdminApprove = async (targetUser: UserProfile) => {
    if (!adminApprovalPass.trim() && !isCurrentUserAdmin) {
      setError('Введіть пароль Адміністратора для підтвердження нового користувача');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const updatedList = await api.approveUser({
        targetUserId: targetUser.id,
        adminPassword: adminApprovalPass.trim() || undefined,
        actorUserId: currentUser?.id,
        actorName: currentUser?.name || 'Адміністратор',
      });
      if (onDatabaseChanged) await onDatabaseChanged();
      setAdminApprovalPass('');
      setShowInlineAdminApprove(false);
      setWaitingApprovalUser(null);
      const approved = updatedList.find((u) => u.id === targetUser.id) || {
        ...targetUser,
        pendingApproval: false,
      };
      if (isCurrentUserAdmin && canClose) {
        setDbSuccess(`Користувача «${approved.name}» підтверджено!`);
      } else {
        onLogin(approved);
      }
    } catch (err: any) {
      setError(err?.message || 'Не вдалося підтвердити користувача');
    } finally {
      setLoading(false);
    }
  };

  const isUsingDefaultLocalDir = Boolean(
    storageInfo &&
      storageInfo.defaultDir &&
      storageInfo.dataDir.trim().toLowerCase() === storageInfo.defaultDir.trim().toLowerCase()
  );
  const mustConnectStorageFirst =
    Boolean(storageInfo) && ((isUsingDefaultLocalDir && !confirmedLocalStorage) || forceStorageStep);

  const handleConfirmLocalStorage = () => {
    setConfirmedLocalStorage(true);
    setForceStorageStep(false);
    try {
      localStorage.setItem('w_inst_local_storage_confirmed', 'true');
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-slate-100 dark:border-slate-800 text-center relative">
          <div className="w-11 h-11 rounded-2xl bg-sky-600 text-white flex items-center justify-center mx-auto mb-2.5 shadow-md">
            {mustConnectStorageFirst ? <Database className="w-5 h-5" /> : <User className="w-5 h-5" />}
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {mustConnectStorageFirst
              ? 'Підключення спільного сховища'
              : 'Вхід у Work Instructions'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {mustConnectStorageFirst
              ? 'Крок 1: Вкажіть спільну серверну папку перед входом або створенням профілю'
              : 'Виберіть свій профіль або створіть нового користувача у підключеному сховищі'}
          </p>

          {canClose && onClose && (
            <button
              onClick={onClose}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        {/* STEP 1: Connect Shared Storage First (when on fresh PC or changing storage) */}
        {mustConnectStorageFirst && storageInfo ? (
          <div className="p-6 space-y-4 overflow-y-auto">
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 text-xs text-amber-900 dark:text-amber-200 space-y-1.5 leading-relaxed">
              <div className="font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Спочатку підключіть спільну папку бази даних</span>
              </div>
              <p className="text-[11px] text-amber-800 dark:text-amber-300">
                Щоб список користувачів, новий створений профіль, інструкції та резервні копії зберігалися на спільному сервері (а не лише локально на цьому ПК), виберіть спільну папку сховища:
              </p>
            </div>

            {error && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleBrowseAndConnectDb}
              disabled={connectingDb}
              className="w-full py-3 px-4 bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white font-bold text-xs rounded-xl shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <FolderOpen className="w-4 h-4" />
              <span>
                {connectingDb
                  ? 'Підключення до сховища...'
                  : 'Обрати спільну папку сховища у Провіднику…'}
              </span>
            </button>

            <div className="space-y-1.5 pt-1">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Або вставте мережевий шлях до папки сервера:
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={customDbPath}
                  onChange={(e) => setCustomDbPath(e.target.value)}
                  placeholder="Наприклад: \\Dyno\рабочая\11\Kolia\Work_Instructions_Server"
                  className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => connectToDatabaseFolder(customDbPath)}
                  disabled={connectingDb || !customDbPath.trim()}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer shrink-0 disabled:opacity-50"
                >
                  Підключити
                </button>
              </div>
            </div>

            {storageInfo.recentDataDirs && storageInfo.recentDataDirs.length > 0 && (
              <div className="space-y-1 pt-1">
                <span className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                  Раніше підключені папки:
                </span>
                {storageInfo.recentDataDirs.slice(0, 4).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => connectToDatabaseFolder(dir)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-[11px] font-mono text-sky-600 dark:text-sky-400 truncate block cursor-pointer border border-slate-200 dark:border-slate-700"
                  >
                    📁 {dir}
                  </button>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleConfirmLocalStorage}
                className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer"
              >
                Працювати автономно на цьому ПК (локальна папка)
              </button>
              {forceStorageStep && (
                <button
                  type="button"
                  onClick={() => setForceStorageStep(false)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Назад до входу
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Connected Database Summary Bar */}
            {storageInfo && (
              <div className="mx-6 mt-3.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 min-w-0">
                    <Database
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isUsingDefaultLocalDir ? 'text-amber-500' : 'text-emerald-600'
                      }`}
                    />
                    <span className="truncate">
                      {isUsingDefaultLocalDir
                        ? `Локальна база ПК (${storageInfo.instructionsCount} інстр.)`
                        : `Спільне сховище (${storageInfo.instructionsCount} інстр.)`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setForceStorageStep(true)}
                    className="px-2.5 py-1 bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold rounded-lg flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                    title="Змінити або підключити спільну серверну папку"
                  >
                    <FolderOpen className="w-3 h-3" />
                    <span>Змінити сховище…</span>
                  </button>
                </div>

                <div
                  className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate"
                  title={storageInfo.dataDir}
                >
                  📁 {storageInfo.dataDir}
                </div>
              </div>
            )}

        {/* Tab Switcher */}
        <div className="grid grid-cols-2 p-1.5 mx-6 mt-3 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setTab('select');
              setError('');
            }}
            className={`py-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              tab === 'select'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Вибрати профіль ({users.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('create');
              setError('');
            }}
            className={`py-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              tab === 'create'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Створити користувача</span>
          </button>
        </div>

        {/* Status / Error messages */}
        {dbSuccess && (
          <div className="mx-6 mt-3 p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{dbSuccess}</span>
          </div>
        )}

        {error && (
          <div className="mx-6 mt-3 p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Waiting for Admin Approval Screen (when a new user registers at first login) */}
        {waitingApprovalUser ? (
          <div className="p-6 space-y-4 overflow-y-auto">
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/80 space-y-3 text-center">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                <Clock className="w-5 h-5 animate-pulse" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                  Очікування підтвердження Адміністратором
                </h3>
                <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                  Заявку на створення нового користувача{' '}
                  <strong>
                    «{waitingApprovalUser.name} ({waitingApprovalUser.initials})»
                  </strong>{' '}
                  відправлено. Вхід у додаток відкриється автоматично одразу після підтвердження Адміністратором.
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100/80 dark:bg-amber-900/50 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                <RefreshCw className="w-3 h-3 animate-spin" />
                <span>Автоматична перевірка статусу кожні 3 сек...</span>
              </div>
            </div>

            {/* Option for Admin to approve right here if Admin is nearby */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <button
                type="button"
                onClick={() => setShowInlineAdminApprove((prev) => !prev)}
                className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-amber-600" />
                  <span>Підтвердити паролем Адміністратора на цьому ПК</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform ${
                    showInlineAdminApprove ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showInlineAdminApprove && (
                <div className="space-y-2 pt-1">
                  <div className="relative">
                    <KeyRound className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="password"
                      value={adminApprovalPass}
                      onChange={(e) => setAdminApprovalPass(e.target.value)}
                      placeholder="Введіть пароль Адміністратора..."
                      className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={loading || (!adminApprovalPass.trim() && !isCurrentUserAdmin)}
                    onClick={() => handleInlineAdminApprove(waitingApprovalUser)}
                    className="w-full py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Підтвердити користувача та увійти</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setWaitingApprovalUser(null);
                setTab('select');
                setError('');
              }}
              className="w-full py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            >
              Повернутися до вибору іншого профілю
            </button>
          </div>
        ) : tab === 'select' ? (
          <form onSubmit={handleSelectLogin} className="p-6 space-y-4 overflow-y-auto">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Виберіть користувача:
              </label>
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsUserDropdownOpen((prev) => !prev)}
                  className="w-full h-11 px-3.5 bg-slate-50 dark:bg-[#1a202c] hover:bg-slate-100/80 dark:hover:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition-colors cursor-pointer grid grid-cols-[24px_1fr_24px] items-center"
                >
                  <span />
                  <span className="font-semibold text-center truncate">
                    {selectedUser
                      ? selectedUser.isAdmin
                        ? `${selectedUser.name} (Адмін)`
                        : selectedUser.pendingApproval
                        ? `${selectedUser.name} (Очікує підтвердження)`
                        : `${selectedUser.name} (${selectedUser.initials})`
                      : 'Виберіть профіль'}
                  </span>
                  <span className="flex items-center justify-center text-slate-400 dark:text-slate-400">
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-150 ${
                        isUserDropdownOpen ? 'rotate-180 text-sky-500' : ''
                      }`}
                    />
                  </span>
                </button>

                {isUserDropdownOpen && (
                  <div className="absolute left-0 right-0 top-12 z-40 bg-white dark:bg-[#161b26] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl py-1.5 max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 animate-fadeIn">
                    {users.map((u) => {
                      const isSelected = u.id === selectedUserId;
                      const label = u.isAdmin
                        ? `${u.name} (Адмін)`
                        : u.pendingApproval
                        ? `${u.name} (Очікує підтвердження)`
                        : `${u.name} (${u.initials})`;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            setSelectedUserId(u.id);
                            setPassword('');
                            setConfirmAdminPassword('');
                            setError('');
                            setIsUserDropdownOpen(false);
                          }}
                          className={`w-full px-3.5 py-2.5 text-xs transition-colors cursor-pointer grid grid-cols-[20px_1fr_20px] items-center ${
                            isSelected
                              ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 font-bold'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 font-medium'
                          }`}
                        >
                          <span />
                          <span className="text-center truncate">{label}</span>
                          <span className="flex items-center justify-center">
                            {isSelected && <Check className="w-3.5 h-3.5 text-sky-500" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {selectedUser?.pendingApproval && !selectedUser.isAdmin ? (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/80 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Профіль очікує підтвердження Адміністратором</span>
                </div>
                <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                  Новий користувач <strong>«{selectedUser.name}»</strong> ще не підтверджений Адміністратором. Дочекайтеся підтвердження або попросіть Адміністратора підтвердити профіль.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setWaitingApprovalUser(selectedUser)}
                    className="flex-1 py-2 px-3 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Перейти в режим очікування / Підтвердити</span>
                  </button>
                </div>
              </div>
            ) : isInitialAdminSetup ? (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <Shield className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Перший вхід Адміністратора — задайте пароль</span>
                </div>
                <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                  Цей пароль знадобиться для видалення користувачів, скидання паролів, відкату резервних копій та зміни шляху серверної бази.
                </p>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Новий пароль Адміністратора:
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Введіть новий пароль Адміна..."
                    autoFocus
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Підтвердіть пароль Адміністратора:
                  </label>
                  <input
                    type="password"
                    value={confirmAdminPassword}
                    onChange={(e) => setConfirmAdminPassword(e.target.value)}
                    placeholder="Повторіть пароль Адміна..."
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {selectedUser?.isAdmin && (
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-2">
                    <Shield className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>
                      Для входу в профіль <strong>Адміністратор</strong> обов'язково потрібно ввести пароль адміністратора.
                    </span>
                  </div>
                )}
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {selectedUser?.isAdmin ? 'Пароль Адміністратора:' : 'Персональний пароль:'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      selectedUser?.isAdmin
                        ? 'Введіть пароль Адміністратора...'
                        : 'Введіть персональний пароль...'
                    }
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  />
                </div>
              </div>
            )}

            {!(selectedUser?.pendingApproval && !selectedUser.isAdmin) && (
              <button
                type="submit"
                disabled={loading || !selectedUserId}
                className="w-full mt-2 py-2.5 bg-sky-600 hover:bg-sky-700 active:bg-sky-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                <span>
                  {loading
                    ? 'Зачекайте...'
                    : isInitialAdminSetup
                    ? 'Зберегти пароль Адміна та увійти'
                    : 'Увійти в профіль'}
                </span>
              </button>
            )}
          </form>
        ) : (
          /* Form Tab 2: Create User */
          <form onSubmit={handleCreateSubmit} className="p-6 space-y-4 overflow-y-auto">
            {!isCurrentUserAdmin && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2 leading-relaxed">
                <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Після реєстрації нового облікового запису необхідно дочекатися, поки <strong>Адміністратор підтвердить</strong> створення користувача.
                </span>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Ім’я та прізвище (або ініціали):
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Наприклад: Ковальчук Іван або Іван К."
                autoFocus
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Приймається повне прізвище або його перша літера (ініціали будуть сформовані автоматично).
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Персональний пароль для входу:
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Встановіть пароль..."
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                />
              </div>
            </div>

              <div className="space-y-2 pt-1">
                <button
                  type="submit"
                  disabled={loading || !newName.trim()}
                  className="w-full py-2.5 bg-sky-600 hover:bg-sky-700 active:bg-sky-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{loading ? 'Створення...' : 'Зареєструвати та увійти'}</span>
                </button>
                {canClose && (
                  <button
                    type="button"
                    disabled={loading || !newName.trim()}
                    onClick={(e) => handleCreateSubmit(e as any, true)}
                    className="w-full py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Створити користувача (залишитись у поточному профілі)</span>
                  </button>
                )}
              </div>
            </form>
          )}
          </>
        )}
      </div>
    </div>
  );
};
