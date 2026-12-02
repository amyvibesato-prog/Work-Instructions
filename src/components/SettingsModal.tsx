import React, { useState, useEffect, useRef } from 'react';
import {
  Settings,
  Users,
  Database,
  HardDrive,
  UserPlus,
  RefreshCw,
  Download,
  Upload,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  X,
  FileArchive,
  ArrowRight,
  ShieldAlert,
  Clock,
  Tag as TagIcon,
  Edit2,
  Trash2,
  Plus,
  Check,
  Search,
  FolderOpen,
  ExternalLink,
  Sparkles,
  KeyRound,
  Shield,
  BookOpen,
} from 'lucide-react';
import {
  BackupData,
  BackupDiff,
  Group,
  Instruction,
  ServerBackupMetadata,
  StorageInfo,
  Tag,
  TagColor,
  UpdateState,
  UserProfile,
} from '../types';
import { api } from '../services/api';
import {
  formatFileSize,
  getConfiguredValidityMonths,
  getTagStyle,
  setConfiguredValidityMonths,
} from '../services/storage';
import { ConfirmModal } from './ConfirmModal';

export type SettingsTab = 'users' | 'tags' | 'server-backups' | 'local-backup' | 'updates' | 'admin';

interface SettingsModalProps {
  isOpen: boolean;
  initialTab?: SettingsTab;
  currentUser: UserProfile | null;
  users: UserProfile[];
  groups: Group[];
  tags: Tag[];
  instructions: Instruction[];
  updateState?: UpdateState | null;
  onRefreshData: () => Promise<void>;
  onUserAdded: (user: UserProfile) => void;
  onUsersUpdated?: (users: UserProfile[]) => void;
  onTagsChange?: (newTags: Tag[]) => void;
  onUpdateStateChange?: (next: UpdateState) => void;
  onValidityMonthsChange?: (months: number) => void;
  onOpenAppGuide?: () => void;
  onClose: () => void;
}

const AVAILABLE_TAG_COLORS: { id: TagColor; label: string; swatch: string }[] = [
  { id: 'emerald', label: 'Зелений', swatch: 'bg-emerald-500' },
  { id: 'amber', label: 'Персиковий', swatch: 'bg-amber-500' },
  { id: 'rose', label: 'Червоний', swatch: 'bg-rose-500' },
  { id: 'sky', label: 'Блакитний', swatch: 'bg-sky-500' },
  { id: 'purple', label: 'Фіолетовий', swatch: 'bg-purple-500' },
  { id: 'orange', label: 'Помаранчевий', swatch: 'bg-orange-500' },
  { id: 'slate', label: 'Сірий', swatch: 'bg-slate-500' },
  { id: 'indigo', label: 'Індиго', swatch: 'bg-indigo-500' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  initialTab,
  currentUser,
  users,
  groups,
  tags,
  instructions,
  updateState,
  onRefreshData,
  onUserAdded,
  onUsersUpdated,
  onTagsChange,
  onUpdateStateChange,
  onValidityMonthsChange,
  onOpenAppGuide,
  onClose,
}) => {
  const isCurrentUserAdmin = Boolean(currentUser?.isAdmin || currentUser?.id === 'u-admin');
  const [activeTab, setActiveTab] = useState<SettingsTab>('users');

  // Admin-only validity months state
  const [validityMonthsInput, setValidityMonthsInput] = useState<number>(() =>
    getConfiguredValidityMonths()
  );
  const [validitySaving, setValiditySaving] = useState(false);
  const [validityStatus, setValidityStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Users tab state
  const [newUserName, setNewUserName] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [userError, setUserError] = useState('');
  const [userSuccess, setUserSuccess] = useState('');
  const [userLoading, setUserLoading] = useState(false);

  // User nickname editing state
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editingUserNameDraft, setEditingUserNameDraft] = useState('');
  const [editingUserSaving, setEditingUserSaving] = useState(false);

  // Admin password confirmation & user management modal state
  const [adminPrompt, setAdminPrompt] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    requireNewPasswordForUser?: UserProfile | null;
    isSettingUpAdmin?: boolean;
    onAuthorized: (adminPassword: string, newTargetPassword?: string) => Promise<void>;
  } | null>(null);
  const [adminInputPassword, setAdminInputPassword] = useState('');
  const [targetNewPassword, setTargetNewPassword] = useState('');
  const [adminPromptError, setAdminPromptError] = useState('');
  const [adminPromptLoading, setAdminPromptLoading] = useState(false);

  // Tags tab state
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState<TagColor>('emerald');
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editTagName, setEditTagName] = useState('');
  const [editTagColor, setEditTagColor] = useState<TagColor>('emerald');
  const [tagSearchQuery, setTagSearchQuery] = useState('');
  const [tagStatus, setTagStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [tagToDelete, setTagToDelete] = useState<Tag | null>(null);

  // Server backups & Shared Storage folder tab state
  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [storageDirInput, setStorageDirInput] = useState<string>('');
  const [storageSwitchMode, setStorageSwitchMode] = useState<'use-existing' | 'copy-current'>('copy-current');
  const [storageDirSaving, setStorageDirSaving] = useState<boolean>(false);
  const [storageDirStatus, setStorageDirStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [serverBackups, setServerBackups] = useState<ServerBackupMetadata[]>([]);
  const [backupsLoading, setBackupsLoading] = useState(false);
  const [selectedBackupForDiff, setSelectedBackupForDiff] = useState<ServerBackupMetadata | null>(null);
  const [backupDiff, setBackupDiff] = useState<BackupDiff | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);
  const [restoreConfirming, setRestoreConfirming] = useState(false);
  const [restoreStatus, setRestoreStatus] = useState<{ type: 'success' | 'error'; text: string; details?: string } | null>(null);
  const [backupLossWarning, setBackupLossWarning] = useState<{
    warningMessage: string;
    deletedItems: string[];
    previousBackupLabel?: string;
    previousBackupDate?: string;
    label: string;
  } | null>(null);

  // Local backup tab state
  const [localStatus, setLocalStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [lastLocalBackupDate, setLastLocalBackupDate] = useState<string>(() => {
    return localStorage.getItem('w_inst_last_local_backup') || 'Ще не створювалася сьогодні';
  });
  const [parsedLocalImport, setParsedLocalImport] = useState<BackupData | null>(null);
  const [localImportFileName, setLocalImportFileName] = useState<string>('');
  const [localImportMode, setLocalImportMode] = useState<'replace' | 'merge'>('merge');
  const localFileInputRef = useRef<HTMLInputElement>(null);

  // Server backup directory setting state
  const [serverBackupDir, setServerBackupDir] = useState<string>('');
  const [effectiveServerDir, setEffectiveServerDir] = useState<string>('');
  const [serverDirStatus, setServerDirStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Preferred Local export folder path state
  const [preferredLocalFolder, setPreferredLocalFolder] = useState<string>(() => {
    return localStorage.getItem('w_inst_preferred_local_folder') || 'C:\\Backups\\WorkInstructions';
  });

  useEffect(() => {
    if (isOpen) {
      if (initialTab && (initialTab !== 'admin' || isCurrentUserAdmin)) {
        setActiveTab(initialTab);
      } else if (!isCurrentUserAdmin && activeTab === 'admin') {
        setActiveTab('users');
      }
      fetchServerBackups();
      fetchServerBackupDir();
      fetchStorageInfo();
      api
        .getAppSettings()
        .then((s) => {
          if (s && s.validityMonths) {
            setValidityMonthsInput(s.validityMonths);
            setConfiguredValidityMonths(s.validityMonths);
            onValidityMonthsChange?.(s.validityMonths);
          }
        })
        .catch(() => {});
    }
  }, [isOpen, initialTab, isCurrentUserAdmin]);

  const handleSaveValidityMonths = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCurrentUserAdmin) return;
    const clamped = Math.max(1, Math.min(120, Math.round(Number(validityMonthsInput) || 6)));
    setValiditySaving(true);
    setValidityStatus(null);
    try {
      const saved = await api.saveAppSettings(clamped, currentUser?.name || 'Адміністратор');
      setValidityMonthsInput(saved.validityMonths);
      setConfiguredValidityMonths(saved.validityMonths);
      onValidityMonthsChange?.(saved.validityMonths);
      setValidityStatus({
        type: 'success',
        text: `Термін актуальності інструкцій та прикріплених файлів збережено: ${saved.validityMonths} міс.`,
      });
      setTimeout(() => setValidityStatus(null), 4000);
    } catch (err: any) {
      setValidityStatus({
        type: 'error',
        text: err?.message || 'Помилка збереження параметра актуальності',
      });
    } finally {
      setValiditySaving(false);
    }
  };

  const fetchStorageInfo = async () => {
    try {
      const info = await api.getStorageInfo();
      if (info) {
        setStorageInfo(info);
        setStorageDirInput(info.dataDir);
      }
    } catch {
      // ignore
    }
  };

  const fetchServerBackupDir = async () => {
    try {
      const res = await api.getBackupDirSetting();
      setServerBackupDir(res.customBackupDir);
      setEffectiveServerDir(res.effectiveDir);
    } catch {
      // ignore
    }
  };

  const handleBrowseStorageDir = async () => {
    const picked = await api.pickDirectory(
      'Виберіть папку спільної бази даних (локальну або мережеву)',
      storageDirInput || storageInfo?.dataDir
    );
    if (picked) {
      setStorageDirInput(picked);
    }
  };

  const adminProfile = users.find((u) => u.isAdmin || u.id === 'u-admin');
  const adminNeedsSetup = Boolean(adminProfile?.needsPasswordSetup);

  const requestAdminAction = (opts: {
    title: string;
    description: string;
    requireNewPasswordForUser?: UserProfile | null;
    isSettingUpAdmin?: boolean;
    onAuthorized: (adminPassword: string, newTargetPassword?: string) => Promise<void>;
  }) => {
    setAdminInputPassword('');
    setTargetNewPassword('');
    setAdminPromptError('');
    setAdminPrompt({
      isOpen: true,
      ...opts,
    });
  };

  const handleConfirmAdminPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPrompt) return;

    setAdminPromptLoading(true);
    setAdminPromptError('');
    try {
      let effectiveAdminPass = adminInputPassword.trim();
      if (adminNeedsSetup || adminPrompt.isSettingUpAdmin) {
        const newPass = adminPrompt.isSettingUpAdmin
          ? targetNewPassword.trim()
          : adminInputPassword.trim();
        if (!newPass) {
          throw new Error('Введіть новий пароль Адміністратора');
        }
        await api.setupAdminPassword(
          newPass,
          adminNeedsSetup ? undefined : adminInputPassword.trim()
        );
        effectiveAdminPass = newPass;
      } else {
        if (!effectiveAdminPass) {
          throw new Error('Введіть пароль Адміністратора для підтвердження дії');
        }
        await api.verifyAdminPassword(effectiveAdminPass);
      }

      if (adminPrompt.requireNewPasswordForUser && !targetNewPassword.trim()) {
        throw new Error(`Введіть новий пароль для користувача «${adminPrompt.requireNewPasswordForUser.name}»`);
      }

      await adminPrompt.onAuthorized(effectiveAdminPass, targetNewPassword.trim());
      await onRefreshData();
      setAdminPrompt(null);
    } catch (err: any) {
      setAdminPromptError(err?.message || 'Помилка перевірки пароля Адміністратора');
    } finally {
      setAdminPromptLoading(false);
    }
  };

  const handleSaveStorageDir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storageDirInput.trim()) return;
    requestAdminAction({
      title: 'Зміна папки серверної бази даних',
      description: `Підтвердіть паролем Адміністратора перемикання бази даних на шлях: ${storageDirInput.trim()}`,
      onAuthorized: async () => {
        setStorageDirSaving(true);
        setStorageDirStatus(null);
        try {
          await api.changeStorageDir(storageDirInput.trim(), storageSwitchMode);
          await fetchStorageInfo();
          await fetchServerBackupDir();
          await fetchServerBackups();
          await onRefreshData();
          setStorageDirStatus({
            type: 'success',
            text: 'Папку серверного збереження бази даних успішно зафіксовано та підключено!',
          });
          setTimeout(() => setStorageDirStatus(null), 4000);
        } catch (err: any) {
          setStorageDirStatus({
            type: 'error',
            text: err?.message || 'Помилка зміни папки бази даних',
          });
          throw err;
        } finally {
          setStorageDirSaving(false);
        }
      },
    });
  };

  const handleBrowseBackupDir = async () => {
    const picked = await api.pickDirectory(
      'Виберіть папку для збереження серверних резервних копій',
      serverBackupDir || effectiveServerDir
    );
    if (picked) {
      setServerBackupDir(picked);
    }
  };

  const handleSaveBackupDir = async (e: React.FormEvent) => {
    e.preventDefault();
    requestAdminAction({
      title: 'Зміна папки серверного бекапу',
      description: 'Підтвердіть паролем Адміністратора зміну папки збереження серверних резервних копій.',
      onAuthorized: async () => {
        try {
          const res = await api.saveBackupDirSetting(serverBackupDir);
          setServerBackupDir(res.customBackupDir);
          setEffectiveServerDir(res.effectiveDir);
          setServerDirStatus({
            type: 'success',
            text: `Шлях збереження серверних копій успішно оновлено та зафіксовано!`,
          });
          fetchServerBackups();
          setTimeout(() => setServerDirStatus(null), 3500);
        } catch (err: any) {
          setServerDirStatus({ type: 'error', text: err?.message || 'Помилка збереження шляху' });
          throw err;
        }
      },
    });
  };

  const handleBrowsePreferredLocalFolder = async () => {
    const picked = await api.pickDirectory(
      'Виберіть бажану папку для локальних копій на ПК',
      preferredLocalFolder
    );
    if (picked) {
      setPreferredLocalFolder(picked);
      localStorage.setItem('w_inst_preferred_local_folder', picked);
    }
  };

  const handleSavePreferredLocalFolder = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('w_inst_preferred_local_folder', preferredLocalFolder);
    setLocalStatus({ type: 'success', text: 'Бажаний шлях для локального завантаження збережено.' });
    setTimeout(() => setLocalStatus(null), 3000);
  };

  const fetchServerBackups = async () => {
    setBackupsLoading(true);
    try {
      const data = await api.getServerBackups();
      setServerBackups(data);
    } catch (err) {
      console.error('Failed to load server backups', err);
    } finally {
      setBackupsLoading(false);
    }
  };

  if (!isOpen) return null;

  // Handle adding user
  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim()) return;

    setUserLoading(true);
    setUserError('');
    setUserSuccess('');

    try {
      const created = await api.createUser({
        name: newUserName.trim(),
        password: newUserPassword.trim(),
        creatorName: currentUser?.name,
        createdByAdmin: isCurrentUserAdmin,
      });
      onUserAdded(created);
      setNewUserName('');
      setNewUserPassword('');
      setUserSuccess(
        created.pendingApproval
          ? `Заявку для користувача «${created.name} (${created.initials})» створено (очікує підтвердження Адміністратором)!`
          : `Користувача «${created.name} (${created.initials})» успішно створено та підтверджено!`
      );
    } catch (err: any) {
      setUserError(err?.message || 'Помилка створення користувача');
    } finally {
      setUserLoading(false);
    }
  };

  const handleStartRenameUser = (u: UserProfile) => {
    setUserError('');
    setUserSuccess('');
    setEditingUserId(u.id);
    setEditingUserNameDraft(u.name);
  };

  const handleSaveRenameUser = async (u: UserProfile) => {
    const trimmed = editingUserNameDraft.trim();
    if (!trimmed) {
      setUserError('Введіть новий нікнейм користувача');
      return;
    }
    if (trimmed === u.name) {
      setEditingUserId(null);
      return;
    }

    const canRenameDirectly = Boolean(currentUser?.id === u.id || isCurrentUserAdmin);
    if (canRenameDirectly) {
      setEditingUserSaving(true);
      setUserError('');
      setUserSuccess('');
      try {
        const updatedList = await api.renameUser({
          targetUserId: u.id,
          newName: trimmed,
          actorUserId: currentUser?.id,
          actorName: currentUser?.name,
        });
        onUsersUpdated?.(updatedList);
        await onRefreshData();
        setEditingUserId(null);
        setUserSuccess(`Нікнейм змінено з «${u.name}» на «${trimmed}»!`);
      } catch (err: any) {
        setUserError(err?.message || 'Помилка зміни нікнейму');
      } finally {
        setEditingUserSaving(false);
      }
      return;
    }

    requestAdminAction({
      title: `Зміна нікнейму для «${u.name}»`,
      description: `Підтвердіть паролем Адміністратора зміну нікнейму з «${u.name}» на «${trimmed}».`,
      onAuthorized: async (adminPass) => {
        const updatedList = await api.renameUser({
          targetUserId: u.id,
          newName: trimmed,
          actorUserId: currentUser?.id,
          adminPassword: adminPass,
          actorName: currentUser?.name || 'Адміністратор',
        });
        onUsersUpdated?.(updatedList);
        setEditingUserId(null);
        setUserSuccess(`Нікнейм змінено з «${u.name}» на «${trimmed}»!`);
      },
    });
  };

  const handleApproveUserRequest = async (u: UserProfile) => {
    setUserError('');
    setUserSuccess('');
    if (isCurrentUserAdmin) {
      try {
        const updatedList = await api.approveUser({
          targetUserId: u.id,
          actorUserId: currentUser?.id,
          actorName: currentUser?.name || 'Адміністратор',
        });
        onUsersUpdated?.(updatedList);
        await onRefreshData();
        setUserSuccess(`Створення користувача «${u.name}» підтверджено!`);
      } catch (err: any) {
        setUserError(err?.message || 'Помилка підтвердження користувача');
      }
      return;
    }

    requestAdminAction({
      title: `Підтвердження нового користувача «${u.name}»`,
      description: `Підтвердіть паролем Адміністратора дозвіл на вхід для нового користувача «${u.name} (${u.initials})».`,
      onAuthorized: async (adminPass) => {
        const updatedList = await api.approveUser({
          targetUserId: u.id,
          adminPassword: adminPass,
          actorUserId: currentUser?.id,
          actorName: currentUser?.name || 'Адміністратор',
        });
        onUsersUpdated?.(updatedList);
        setUserSuccess(`Створення користувача «${u.name}» підтверджено!`);
      },
    });
  };

  // Tag Handlers
  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTagName.trim();
    if (!trimmed) {
      setTagStatus({ type: 'error', text: 'Введіть назву тегу' });
      return;
    }
    if (tags.some((t) => t.name.toLowerCase() === trimmed.toLowerCase())) {
      setTagStatus({ type: 'error', text: 'Тег з такою назвою вже існує' });
      return;
    }

    const newTag: Tag = {
      id: `t-${Date.now()}`,
      name: trimmed,
      color: newTagColor,
    };
    const nextTags = [...tags, newTag];
    onTagsChange?.(nextTags);
    await api.saveTags(nextTags, currentUser);
    setNewTagName('');
    setTagStatus({ type: 'success', text: `Тег «${trimmed}» успішно додано!` });
    setTimeout(() => setTagStatus(null), 3000);
  };

  const handleStartEditTag = (tag: Tag) => {
    setEditingTagId(tag.id);
    setEditTagName(tag.name);
    setEditTagColor(tag.color);
  };

  const handleSaveEditTag = async (tagId: string) => {
    const trimmed = editTagName.trim();
    if (!trimmed) return;

    const nextTags = tags.map((t) =>
      t.id === tagId ? { ...t, name: trimmed, color: editTagColor } : t
    );
    onTagsChange?.(nextTags);
    await api.saveTags(nextTags, currentUser);
    setEditingTagId(null);
    setTagStatus({ type: 'success', text: `Тег «${trimmed}» успішно оновлено!` });
    setTimeout(() => setTagStatus(null), 3000);
  };

  const handleDeleteTag = (tag: Tag) => {
    setTagToDelete(tag);
  };

  const confirmDeleteTag = async () => {
    if (!tagToDelete) return;
    const tag = tagToDelete;
    setTagToDelete(null);

    const nextTags = tags.filter((t) => t.id !== tag.id);
    onTagsChange?.(nextTags);
    await api.saveTags(nextTags, currentUser);
    setTagStatus({ type: 'success', text: `Тег «${tag.name}» видалено!` });
    setTimeout(() => setTagStatus(null), 3000);
  };

  // Compare server backup
  const handleSelectBackupToCompare = async (backup: ServerBackupMetadata) => {
    setSelectedBackupForDiff(backup);
    setDiffLoading(true);
    setRestoreStatus(null);
    setRestoreConfirming(false);

    try {
      const diff = await api.compareServerBackup(backup.id);
      setBackupDiff(diff);
    } catch (err: any) {
      setRestoreStatus({
        type: 'error',
        text: 'Помилка аналізу копії',
        details: err?.message,
      });
    } finally {
      setDiffLoading(false);
    }
  };

  // Execute restore with automatic emergency snapshot! (Requires Admin password)
  const handleExecuteRestore = async () => {
    if (!selectedBackupForDiff) return;
    const targetBackup = selectedBackupForDiff;

    requestAdminAction({
      title: 'Підтвердження відкату бази даних',
      description: `Для відновлення бази з резервної копії «${
        targetBackup.label || targetBackup.filename
      }» введіть пароль Адміністратора.`,
      onAuthorized: async () => {
        setBackupsLoading(true);
        setRestoreStatus(null);

        try {
          const result = await api.restoreServerBackup(targetBackup.id, currentUser);
          await onRefreshData();
          await fetchServerBackups();
          setRestoreConfirming(false);
          setSelectedBackupForDiff(null);
          setBackupDiff(null);
          setRestoreStatus({
            type: 'success',
            text: 'Базу даних успішно відновлено!',
            details: `Перед відкатом автоматично створено аварійну копію: ${result.emergencyBackupId}`,
          });
        } catch (err: any) {
          setRestoreStatus({
            type: 'error',
            text: 'Помилка відновлення бази',
            details: err?.message,
          });
          throw err;
        } finally {
          setBackupsLoading(false);
        }
      },
    });
  };

  // Create immediate manual server backup (with Data Loss Guard)
  const handleCreateManualServerBackup = async () => {
    setBackupsLoading(true);
    setRestoreStatus(null);
    setBackupLossWarning(null);
    const label = `Створено користувачем ${currentUser?.name || 'Адмін'}`;
    try {
      const res = await api.createServerBackup(label, false);
      if (res && res.requiresConfirmation) {
        setBackupLossWarning({
          warningMessage:
            res.warningMessage ||
            'У поточній версії бази менше даних, ніж у попередній резервній копії.',
          deletedItems: res.deletedItems || [],
          previousBackupLabel: res.previousBackupLabel,
          previousBackupDate: res.previousBackupDate,
          label,
        });
        return;
      }
      await fetchServerBackups();
      setRestoreStatus({
        type: 'success',
        text: 'Свіжу резервну копію успішно створено у спільній папці backups!',
      });
    } catch (err: any) {
      setRestoreStatus({
        type: 'error',
        text: 'Помилка створення копії',
        details: err?.message,
      });
    } finally {
      setBackupsLoading(false);
    }
  };

  const handleForceCreateServerBackup = () => {
    if (!backupLossWarning) return;
    const { label, deletedItems } = backupLossWarning;
    requestAdminAction({
      title: 'Підтвердження створення бекапу з меншою кількістю даних',
      description: `У поточній версії бази видалено ${deletedItems.length} елементів порівняно з попереднім бекапом. Для примусового збереження цього стану як актуального бекапу введіть пароль Адміністратора.`,
      onAuthorized: async () => {
        setBackupsLoading(true);
        try {
          await api.createServerBackup(label, true);
          setBackupLossWarning(null);
          await fetchServerBackups();
          setRestoreStatus({
            type: 'success',
            text: 'Резервну копію примусово створено за підтвердженням Адміністратора.',
          });
        } finally {
          setBackupsLoading(false);
        }
      },
    });
  };

  // Export local backup to user's computer (self-contained JSON with inlined base64 photos)
  const handleExportLocalBackup = async () => {
    try {
      const now = new Date();
      const timeFormatted = now.toLocaleDateString('uk-UA') + ' ' + now.toLocaleTimeString('uk-UA');

      if (window.desktop) {
        const res = await window.desktop.exportLocalBackupToFile({
          exportedBy: currentUser?.name || 'Користувач',
          preferredDir: preferredLocalFolder,
        });
        if (res.canceled) return;
        localStorage.setItem('w_inst_last_local_backup', timeFormatted);
        setLastLocalBackupDate(timeFormatted);
        setLocalStatus({
          type: 'success',
          text: `Локальну копію успішно збережено: ${res.filePath}`,
        });
        return;
      }

      const dateStr = now.toISOString().split('T')[0];
      const backup = {
        app: 'windows-work-instructions',
        version: '2.0',
        exportedAt: now.toISOString(),
        exportedBy: currentUser?.name || 'Користувач',
        groups,
        tags,
        instructions,
        users,
      };

      const jsonStr = JSON.stringify(backup, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `local_backup_${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      localStorage.setItem('w_inst_last_local_backup', timeFormatted);
      setLastLocalBackupDate(timeFormatted);
      setLocalStatus({
        type: 'success',
        text: 'Щоденну локальну копію успішно збережено на комп’ютер!',
      });
    } catch (err: any) {
      setLocalStatus({
        type: 'error',
        text: 'Помилка збереження локальної копії: ' + err?.message,
      });
    }
  };

  // Pick a local .json backup file to restore
  const handlePickLocalBackupFile = async () => {
    setLocalStatus(null);
    if (window.desktop) {
      try {
        const res = await window.desktop.pickBackupJsonFile();
        if (res.canceled || !res.data) return;
        if (!Array.isArray(res.data.instructions)) {
          throw new Error('Вибраний файл не містить списку робочих інструкцій.');
        }
        setLocalImportFileName(res.fileName || 'backup.json');
        setParsedLocalImport(res.data);
      } catch (err: any) {
        setParsedLocalImport(null);
        setLocalStatus({
          type: 'error',
          text: err?.message || 'Недійсний файл резервної копії',
        });
      }
      return;
    }
    localFileInputRef.current?.click();
  };

  const handleBrowserLocalFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLocalImportFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const json = JSON.parse(ev.target?.result as string);
        if (!Array.isArray(json.instructions)) {
          throw new Error('Файл не містить інструкцій');
        }
        setParsedLocalImport(json);
      } catch (err: any) {
        setParsedLocalImport(null);
        setLocalStatus({ type: 'error', text: err?.message || 'Помилка читання JSON' });
      }
    };
    reader.readAsText(file);
  };

  const handleDeleteUserRequest = async (u: UserProfile) => {
    setUserError('');
    setUserSuccess('');
    if (isCurrentUserAdmin && u.pendingApproval) {
      try {
        const updatedList = await api.deleteUser(
          u.id,
          undefined,
          currentUser?.name || 'Адміністратор',
          currentUser?.id
        );
        onUsersUpdated?.(updatedList);
        await onRefreshData();
        setUserSuccess(`Заявку користувача «${u.name}» відхилено та видалено.`);
      } catch (err: any) {
        setUserError(err?.message || 'Помилка видалення заявки');
      }
      return;
    }

    requestAdminAction({
      title: `Видалення користувача «${u.name}»`,
      description: `Ви дійсно бажаєте видалити профіль «${u.name} (${u.initials})»? Підтвердіть дію паролем Адміністратора.`,
      onAuthorized: async (adminPass) => {
        const updatedList = await api.deleteUser(
          u.id,
          adminPass,
          currentUser?.name || 'Адміністратор',
          currentUser?.id
        );
        onUsersUpdated?.(updatedList);
        setUserSuccess(`Користувача «${u.name}» успішно видалено.`);
      },
    });
  };

  const handleResetUserPasswordRequest = (u: UserProfile) => {
    setUserError('');
    setUserSuccess('');
    if (u.isAdmin || u.id === 'u-admin') {
      requestAdminAction({
        title: u.needsPasswordSetup
          ? 'Встановлення пароля Адміністратора'
          : 'Зміна пароля Адміністратора',
        description: u.needsPasswordSetup
          ? 'Задайте пароль для вбудованого профілю «Адміністратор».'
          : 'Введіть поточний та новий пароль для профілю «Адміністратор».',
        isSettingUpAdmin: true,
        onAuthorized: async () => {
          setUserSuccess('Пароль Адміністратора успішно збережено!');
        },
      });
      return;
    }

    requestAdminAction({
      title: `Скидання пароля для «${u.name}»`,
      description: `Встановіть новий персональний пароль для користувача «${u.name}» та підтвердіть паролем Адміністратора.`,
      requireNewPasswordForUser: u,
      onAuthorized: async (adminPass, newPass) => {
        await api.resetUserPassword(
          u.id,
          newPass || '1',
          adminPass,
          currentUser?.name || 'Адміністратор'
        );
        setUserSuccess(`Пароль для користувача «${u.name}» успішно оновлено!`);
      },
    });
  };

  const handleApplyLocalImport = async () => {
    if (!parsedLocalImport) return;
    const executeImport = async () => {
      if (window.desktop) {
        await window.desktop.importLibraryData({
          data: parsedLocalImport,
          mode: localImportMode,
          user: currentUser,
          includeUsers: true,
        });
      }
      await onRefreshData();
      await fetchStorageInfo();
      setLocalStatus({
        type: 'success',
        text: `Локальну резервну копію успішно імпортовано (${
          localImportMode === 'replace' ? 'заміна бази' : 'об’єднання'
        }: ${parsedLocalImport.instructions.length} інструкцій)!`,
      });
      setParsedLocalImport(null);
      setLocalImportFileName('');
    };

    if (localImportMode === 'replace') {
      requestAdminAction({
        title: 'Повна заміна бази з локального файлу',
        description:
          'Ви обрали режим повної заміни поточної бази даних. Підтвердіть дію паролем Адміністратора.',
        onAuthorized: async () => {
          await executeImport();
        },
      });
      return;
    }

    try {
      await executeImport();
    } catch (err: any) {
      setLocalStatus({
        type: 'error',
        text: err?.message || 'Помилка відновлення з локального файлу',
      });
    }
  };

  // Updater handlers
  const handleCheckUpdates = async () => {
    const s = await api.checkForUpdates();
    if (s) onUpdateStateChange?.(s);
  };

  const handleDownloadUpdate = async () => {
    const s = await api.downloadUpdate();
    if (s) onUpdateStateChange?.(s);
  };

  const handleInstallUpdate = async () => {
    await api.quitAndInstallUpdate();
  };

  const handleToggleAutoCheck = async (enabled: boolean) => {
    const s = await api.setAutoCheckUpdates(enabled);
    if (s) onUpdateStateChange?.(s);
  };

  const handleSkipVersion = async (ver?: string) => {
    const s = await api.skipUpdateVersion(ver);
    if (s) onUpdateStateChange?.(s);
  };

  const hasAvailableUpdate =
    updateState?.status === 'available' || updateState?.status === 'downloaded';

  const pendingUsers = users.filter((u) => u.pendingApproval && !u.isAdmin && u.id !== 'u-admin');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-100 dark:bg-sky-950/60 text-sky-600">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                Налаштування та керування базою
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Користувачі, спільна серверна папка, 30-денні резервні копії, локальні архіви та оновлення додатку
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenAppGuide && (
              <button
                type="button"
                onClick={onOpenAppGuide}
                className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/70 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                title="Переглянути покрокову інструкцію по користуванню додатком"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Інструкція по додатку</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          className={`grid grid-cols-2 ${
            isCurrentUserAdmin ? 'sm:grid-cols-6' : 'sm:grid-cols-5'
          } p-1.5 mx-6 mt-4 bg-slate-100 dark:bg-slate-800/80 rounded-xl text-xs font-semibold gap-1`}
        >
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`py-2 px-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 truncate ${
              activeTab === 'users'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Користувачі ({users.length})</span>
            {pendingUsers.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px] font-bold shrink-0">
                {pendingUsers.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('tags')}
            className={`py-2 px-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 truncate ${
              activeTab === 'tags'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <TagIcon className="w-3.5 h-3.5 shrink-0 text-amber-500" />
            <span className="truncate">Теги ({tags.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('server-backups')}
            className={`py-2 px-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 truncate ${
              activeTab === 'server-backups'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5 shrink-0 text-sky-500" />
            <span className="truncate">Серверні копії</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('local-backup')}
            className={`py-2 px-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 truncate ${
              activeTab === 'local-backup'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
            <span className="truncate">Локальна копія</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('updates')}
            className={`py-2 px-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 truncate relative ${
              activeTab === 'updates'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0 text-purple-500" />
            <span className="truncate">Оновлення</span>
            {hasAvailableUpdate && (
              <span className="w-2 h-2 rounded-full bg-sky-500 inline-block shrink-0" />
            )}
          </button>

          {isCurrentUserAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`py-2 px-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 truncate ${
                activeTab === 'admin'
                  ? 'bg-amber-600 text-white shadow-xs font-bold'
                  : 'text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100'
              }`}
            >
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Адмін</span>
              {pendingUsers.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-white text-amber-700 text-[10px] font-bold shrink-0">
                  {pendingUsers.length}
                </span>
              )}
            </button>
          )}
        </div>

        {/* Status alerts */}
        {restoreStatus && activeTab === 'server-backups' && (
          <div
            className={`mx-6 mt-3 p-3 rounded-xl flex items-start gap-2.5 text-xs border ${
              restoreStatus.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 text-emerald-800 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 text-rose-800 dark:text-rose-300'
            }`}
          >
            {restoreStatus.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            )}
            <div>
              <span className="font-bold">{restoreStatus.text}</span>
              {restoreStatus.details && <p className="mt-0.5 opacity-90">{restoreStatus.details}</p>}
            </div>
          </div>
        )}

        {/* Tab 1: Users */}
        {activeTab === 'users' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Pending Users Approval Section */}
            {pendingUsers.length > 0 && (
              <div className="border-2 border-amber-300 dark:border-amber-700/80 rounded-2xl p-4 bg-amber-50/70 dark:bg-amber-950/30 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0 animate-pulse" />
                    <span>
                      Очікують підтвердження Адміністратора ({pendingUsers.length})
                    </span>
                  </div>
                  <span className="text-[11px] text-amber-700 dark:text-amber-300">
                    Нові користувачі не можуть увійти без підтвердження Адміна
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {pendingUsers.map((pu) => (
                    <div
                      key={pu.id}
                      className="p-3 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/80 rounded-xl flex items-center justify-between gap-2 shadow-2xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 font-bold text-xs flex items-center justify-center shrink-0">
                          {pu.initials}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {pu.name}
                          </div>
                          <div className="text-[10px] text-amber-700 dark:text-amber-400">
                            Створено: {pu.createdAt} • Очікує підтвердження
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleApproveUserRequest(pu)}
                          className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                          title="Підтвердити створення користувача"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Підтвердити</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteUserRequest(pu)}
                          className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                          title="Відхилити та видалити заявку"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Add User Form */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50 dark:bg-[#131722] space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                <UserPlus className="w-4 h-4 text-sky-600" />
                <span>Додати нового користувача</span>
              </div>

              {userError && <div className="text-xs text-rose-600 font-medium">{userError}</div>}
              {userSuccess && <div className="text-xs text-emerald-600 font-medium">{userSuccess}</div>}

              <form onSubmit={handleAddUser} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Ім’я та прізвище або ініціали:
                  </label>
                  <input
                    type="text"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="Наприклад: Ковальчук Іван або Іван К."
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Персональний пароль для входу:
                  </label>
                  <input
                    type="password"
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    placeholder="Пароль..."
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <button
                  type="submit"
                  disabled={userLoading || !newUserName.trim()}
                  className="py-2 px-4 bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{userLoading ? 'Збереження...' : 'Зареєструвати'}</span>
                </button>
              </form>
            </div>

            {/* Registered Users List */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Зареєстровані профілі ({users.length})
                </h3>
                <span className="text-[11px] text-slate-400">
                  {isCurrentUserAdmin
                    ? 'Адміністратор може змінювати нікнейм будь-якого користувача та Адміна'
                    : 'Ви можете змінити свій нікнейм за допомогою іконки олівця'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {users.map((u) => {
                  const isAdminProfile = Boolean(u.isAdmin || u.id === 'u-admin');
                  const isSelf = currentUser?.id === u.id;
                  const canEditNickname = Boolean(isSelf || isCurrentUserAdmin);
                  const isEditingThisUser = editingUserId === u.id;
                  return (
                    <div
                      key={u.id}
                      className={`p-3.5 bg-white dark:bg-[#181d27] border rounded-xl flex flex-col gap-2 shadow-2xs ${
                        isAdminProfile
                          ? 'border-amber-300 dark:border-amber-800/80'
                          : u.pendingApproval
                          ? 'border-amber-300/80 dark:border-amber-800/60 bg-amber-50/20 dark:bg-amber-950/15'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div
                            className={`w-9 h-9 rounded-full font-bold text-xs flex items-center justify-center shrink-0 ${
                              isAdminProfile
                                ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                                : 'bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300'
                            }`}
                          >
                            {isAdminProfile ? <Shield className="w-4 h-4" /> : u.initials}
                          </div>
                          <div className="min-w-0 flex-1">
                            {isEditingThisUser ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  handleSaveRenameUser(u);
                                }}
                                className="flex items-center gap-1.5"
                              >
                                <input
                                  type="text"
                                  value={editingUserNameDraft}
                                  onChange={(e) => setEditingUserNameDraft(e.target.value)}
                                  placeholder="Новий нікнейм..."
                                  autoFocus
                                  onKeyDown={(e) => {
                                    if (e.key === 'Escape') setEditingUserId(null);
                                  }}
                                  className="flex-1 min-w-0 px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-900 border border-sky-400 dark:border-sky-600 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  disabled={editingUserSaving}
                                  className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer shrink-0 disabled:opacity-50"
                                  title="Зберегти новий нікнейм"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingUserId(null)}
                                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer shrink-0"
                                  title="Скасувати"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </form>
                            ) : (
                              <>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                    {u.name}
                                  </span>
                                  {isAdminProfile && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                      Адмін
                                    </span>
                                  )}
                                  {isSelf && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                                      Поточний
                                    </span>
                                  )}
                                  {u.pendingApproval && !isAdminProfile && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                      Очікує підтвердження
                                    </span>
                                  )}
                                </div>
                                <span className="block text-[11px] text-slate-400 truncate">
                                  {isAdminProfile
                                    ? u.needsPasswordSetup
                                      ? '⚠️ Пароль Адміна ще не заданий'
                                      : `Ініціали: ${u.initials} • Повні права керування`
                                    : `Ініціали: ${u.initials} • Створено: ${u.createdAt}`}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {!isEditingThisUser && (
                          <div className="flex items-center gap-1 shrink-0">
                            {u.pendingApproval && !isAdminProfile && (
                              <button
                                type="button"
                                onClick={() => handleApproveUserRequest(u)}
                                className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                                title="Підтвердити створення цього користувача"
                              >
                                <Check className="w-3 h-3" />
                                <span>Підтвердити</span>
                              </button>
                            )}

                            {canEditNickname && (
                              <button
                                type="button"
                                onClick={() => handleStartRenameUser(u)}
                                className="p-1.5 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                                title={
                                  isSelf
                                    ? 'Змінити свій нікнейм'
                                    : `Змінити нікнейм користувача «${u.name}»`
                                }
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleResetUserPasswordRequest(u)}
                              className="p-1.5 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                              title={
                                isAdminProfile
                                  ? u.needsPasswordSetup
                                    ? 'Задати пароль Адміністратора'
                                    : 'Змінити пароль Адміністратора'
                                  : `Скинути / змінити пароль для ${u.name} (потрібен пароль Адміна)`
                              }
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>

                            {!isAdminProfile && (
                              <button
                                type="button"
                                onClick={() => handleDeleteUserRequest(u)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                                title={`Видалити користувача ${u.name} (потрібен пароль Адміна)`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Tags Management */}
        {activeTab === 'tags' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Add Tag Form */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50 dark:bg-[#131722] space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                <TagIcon className="w-4 h-4 text-sky-600" />
                <span>Створити новий тег</span>
              </div>

              {tagStatus && (
                <div
                  className={`text-xs font-medium p-2.5 rounded-lg flex items-center gap-2 ${
                    tagStatus.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                  }`}
                >
                  {tagStatus.type === 'success' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5" />
                  )}
                  <span>{tagStatus.text}</span>
                </div>
              )}

              <form onSubmit={handleAddTag} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Назва тегу:
                    </label>
                    <input
                      type="text"
                      value={newTagName}
                      onChange={(e) => setNewTagName(e.target.value)}
                      placeholder="Наприклад: Безпека, Електроніка..."
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Колір тегу:
                    </label>
                    <div className="flex items-center gap-2 pt-1">
                      {AVAILABLE_TAG_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setNewTagColor(c.id)}
                          className={`w-6 h-6 rounded-full ${c.swatch} flex items-center justify-center transition-transform cursor-pointer ${
                            newTagColor === c.id
                              ? 'ring-2 ring-offset-2 ring-sky-500 scale-110 shadow-xs'
                              : 'opacity-70 hover:opacity-100 hover:scale-105'
                          }`}
                          title={c.label}
                        >
                          {newTagColor === c.id && (
                            <Check className="w-3.5 h-3.5 text-white stroke-[3]" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={!newTagName.trim()}
                    className="flex items-center gap-1.5 px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Додати тег</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Tags List */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                    Наявні теги ({tags.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Редагуйте назву, змінюйте колір або видаляйте непотрібні теги
                  </p>
                </div>

                <div className="relative w-48">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                  <input
                    type="text"
                    value={tagSearchQuery}
                    onChange={(e) => setTagSearchQuery(e.target.value)}
                    placeholder="Пошук тегів..."
                    className="w-full pl-8 pr-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {tags
                  .filter(
                    (t) =>
                      !tagSearchQuery.trim() ||
                      t.name.toLowerCase().includes(tagSearchQuery.toLowerCase())
                  )
                  .map((tag) => {
                    const isEditing = editingTagId === tag.id;
                    const style = getTagStyle(isEditing ? editTagColor : tag.color);
                    const usageCount = instructions.filter((i) => i.tags?.includes(tag.name)).length;

                    return (
                      <div
                        key={tag.id}
                        className="p-3 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2.5 shadow-2xs"
                      >
                        {isEditing ? (
                          <div className="space-y-2.5">
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                Назва тегу:
                              </label>
                              <input
                                type="text"
                                value={editTagName}
                                onChange={(e) => setEditTagName(e.target.value)}
                                className="w-full px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg text-slate-800 dark:text-slate-100"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                Новий колір:
                              </label>
                              <div className="flex items-center gap-1.5">
                                {AVAILABLE_TAG_COLORS.map((c) => (
                                  <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => setEditTagColor(c.id)}
                                    className={`w-5 h-5 rounded-full ${c.swatch} flex items-center justify-center transition-transform cursor-pointer ${
                                      editTagColor === c.id
                                        ? 'ring-2 ring-offset-1 ring-sky-500 scale-110'
                                        : 'opacity-70 hover:opacity-100'
                                    }`}
                                    title={c.label}
                                  >
                                    {editTagColor === c.id && (
                                      <Check className="w-3 h-3 text-white stroke-[3]" />
                                    )}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="flex items-center justify-end gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => setEditingTagId(null)}
                                className="px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                              >
                                Скасувати
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveEditTag(tag.id)}
                                disabled={!editTagName.trim()}
                                className="px-3 py-1 bg-sky-600 text-white rounded-lg text-xs font-semibold hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                              >
                                Зберегти
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`px-2.5 py-1 rounded-md text-xs font-bold ${style.bg} ${style.text}`}
                              >
                                {tag.name}
                              </span>
                              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                ({usageCount} {usageCount === 1 ? 'інструкція' : 'інструкцій'})
                              </span>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleStartEditTag(tag)}
                                className="p-1.5 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                                title="Редагувати назву або колір"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTag(tag)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                                title="Видалити тег"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Server Backups & Shared Database Folder */}
        {activeTab === 'server-backups' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Shared Database Folder (Network Share / Local Server Folder) */}
            {storageInfo && (
              <div className="border border-sky-200 dark:border-sky-900/70 rounded-xl p-4 bg-sky-50/40 dark:bg-[#131722] space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                    <HardDrive className="w-4 h-4 text-sky-600" />
                    <span>Папка серверного збереження бази даних (спільне сховище ПК)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        storageInfo.writable
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                      }`}
                    >
                      {storageInfo.writable ? '● Активна та доступна для запису' : '● Недоступна'}
                    </span>
                    <button
                      type="button"
                      onClick={() => api.openPathInExplorer(storageInfo.dataDir)}
                      className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                      title="Відкрити поточну папку бази у Провіднику Windows"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Відкрити в Провіднику</span>
                    </button>
                  </div>
                </div>

                {storageDirStatus && (
                  <div
                    className={`text-xs font-medium p-2.5 rounded-lg flex items-center gap-2 ${
                      storageDirStatus.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                        : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                    }`}
                  >
                    {storageDirStatus.type === 'success' ? (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{storageDirStatus.text}</span>
                  </div>
                )}

                <form onSubmit={handleSaveStorageDir} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Шлях до спільної папки бази (локальний диск або мережева папка на зразок{' '}
                      <code className="px-1 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800">
                        \\Server\Share\WorkInstructions
                      </code>
                      ):
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={storageDirInput}
                        onChange={(e) => setStorageDirInput(e.target.value)}
                        placeholder="Наприклад: \\SERVER\Shared\WorkInstructions або D:\WorkInstructionsData"
                        className="flex-1 px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-sky-500 font-mono"
                      />
                      <button
                        type="button"
                        onClick={handleBrowseStorageDir}
                        className="px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-sky-600" />
                        <span>Огляд…</span>
                      </button>
                      <button
                        type="submit"
                        disabled={storageDirSaving || !storageDirInput.trim()}
                        className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        {storageDirSaving ? 'Збереження...' : 'Зафіксувати папку'}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[11px] text-slate-600 dark:text-slate-400">
                    <div className="flex items-center gap-4">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="storageSwitchMode"
                          checked={storageSwitchMode === 'copy-current'}
                          onChange={() => setStorageSwitchMode('copy-current')}
                        />
                        <span>Скопіювати поточні дані у вибрану папку</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="storageSwitchMode"
                          checked={storageSwitchMode === 'use-existing'}
                          onChange={() => setStorageSwitchMode('use-existing')}
                        />
                        <span>Підключитися до вже наявної бази в папці</span>
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={() => setStorageDirInput(storageInfo.defaultDir)}
                      className="text-slate-500 hover:text-sky-600 underline cursor-pointer"
                    >
                      Скинути до стандартної папки ПК
                    </button>
                  </div>
                </form>

                {/* Info about automatic internal structure & shared backups */}
                <div className="p-3 bg-white/80 dark:bg-slate-900/70 rounded-lg border border-sky-200/80 dark:border-sky-800/60 text-[11px] text-slate-700 dark:text-slate-300 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 font-semibold text-sky-900 dark:text-sky-200">
                      <CheckCircle2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>Єдина спільна папка для бази даних та резервних копій</span>
                    </div>
                    {effectiveServerDir && (
                      <button
                        type="button"
                        onClick={() => api.openPathInExplorer(effectiveServerDir)}
                        className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline font-mono flex items-center gap-1 cursor-pointer"
                        title={`Відкрити папку резервних копій: ${effectiveServerDir}`}
                      >
                        <Database className="w-3 h-3 shrink-0" />
                        <span>Папка копій: backups/</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </button>
                    )}
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    Усередині вибраної папки програма автоматично створює підпапки для спільного сховища (
                    <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">instructions</code>,{' '}
                    <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">assets</code>,{' '}
                    <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">audit</code>) та спільну
                    папку 30-денних резервних копій (
                    <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">backups</code>). При роботі
                    кількох ПК одночасно щоденний бекап створюється один раз на добу і <strong>не дублюється</strong>.
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                  Серверні копії бази та вкладень ({serverBackups.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Автоматично створюються щодня та зберігаються за останні 30 днів
                </p>
              </div>

              <button
                type="button"
                onClick={handleCreateManualServerBackup}
                disabled={backupsLoading}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Database className="w-3.5 h-3.5" />
                <span>Створити копію зараз</span>
              </button>
            </div>

            {restoreStatus && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                  restoreStatus.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                }`}
              >
                {restoreStatus.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5">
                  <div className="font-bold">{restoreStatus.text}</div>
                  {restoreStatus.details && (
                    <div className="text-[11px] opacity-90">{restoreStatus.details}</div>
                  )}
                </div>
              </div>
            )}

            {/* Data Loss Warning Banner when trying to create a backup with fewer items than previous backup */}
            {backupLossWarning && (
              <div className="border-2 border-rose-400 dark:border-rose-700 bg-rose-50/90 dark:bg-rose-950/50 rounded-2xl p-4 space-y-3 shadow-md animate-fadeIn">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-bold text-rose-900 dark:text-rose-200">
                      Захист від втрати даних: у поточній версії менше інформації, ніж у попередньому бекапі!
                    </h4>
                    <p className="text-[11px] text-rose-800 dark:text-rose-300 mt-0.5 leading-relaxed">
                      {backupLossWarning.warningMessage} Автоматичне створення бекапу заблоковано, щоб випадково не перезаписати актуальну копію урізаною версією.
                    </p>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-rose-200 dark:border-rose-800 max-h-48 overflow-y-auto space-y-1">
                  <div className="text-[11px] font-bold text-rose-800 dark:text-rose-300 mb-1">
                    Перелік видалених елементів ({backupLossWarning.deletedItems.length}):
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-700 dark:text-slate-300">
                    {backupLossWarning.deletedItems.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setBackupLossWarning(null)}
                    className="px-3.5 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Скасувати (не записувати цей бекап)
                  </button>
                  <button
                    type="button"
                    onClick={handleForceCreateServerBackup}
                    className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Все одно записати бекап (пароль Адміна)
                  </button>
                </div>
              </div>
            )}

            {/* Backups List */}
            <div className="space-y-2.5">
              {serverBackups.length === 0 ? (
                <div className="text-center py-8 text-slate-400 text-xs">
                  Резервних копій у папці ще немає.
                </div>
              ) : (
                serverBackups.map((b) => (
                  <div
                    key={b.id}
                    className={`p-3.5 rounded-xl border transition-all space-y-2.5 ${
                      selectedBackupForDiff?.id === b.id
                        ? 'border-sky-500 bg-sky-50/50 dark:bg-sky-950/30 ring-1 ring-sky-500'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#181d27] hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-xs text-slate-900 dark:text-slate-100">
                            {b.label || b.filename}
                          </span>
                          {b.isEmergency && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-black uppercase bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              Аварійний знімок
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>
                            Час: {new Date(b.createdAt).toLocaleDateString('uk-UA')}{' '}
                            {new Date(b.createdAt).toLocaleTimeString('uk-UA')}
                          </span>
                          <span>
                            Папок: <strong>{b.groupsCount ?? 0}</strong> (підпапок: {b.subGroupsCount ?? 0})
                          </span>
                          <span>
                            Тегів: <strong>{b.tagsCount ?? 0}</strong>
                          </span>
                          <span>
                            Інструкцій: <strong>{b.instructionsCount}</strong> (етапів: {b.stepsCount ?? 0}, файлів:{' '}
                            {b.filesCount ?? 0}, фото: {b.photosCount ?? 0})
                          </span>
                          <span>Користувачів: {b.usersCount}</span>
                          <span>Розмір: {formatFileSize(b.size)}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSelectBackupToCompare(b)}
                        disabled={diffLoading}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-sky-600 hover:text-white dark:hover:bg-sky-600 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0"
                      >
                        <span>Порівняти та відновити</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Changelog stored inside this backup */}
                    {b.changesSummary && b.changesSummary.length > 0 && (
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                        <div className="font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Список змін у цьому бекапі ({b.changesSummary.length}):
                        </div>
                        <ul className="list-disc pl-4 space-y-0.5 max-h-24 overflow-y-auto">
                          {b.changesSummary.map((line, idx) => (
                            <li key={idx}>{line}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Comparison Diff Screen */}
            {selectedBackupForDiff && backupDiff && (
              <div className="border-2 border-sky-300 dark:border-sky-800 bg-white dark:bg-slate-900 rounded-2xl p-5 space-y-4 shadow-lg animate-fadeIn">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-5 h-5 text-sky-600" />
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Порівняння перед відновленням: [
                        {selectedBackupForDiff.label || selectedBackupForDiff.filename}]
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Повна різниця між поточною базою та вибраною копією (папки, підпапки, теги, інструкції, етапи та вкладення)
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setSelectedBackupForDiff(null);
                      setBackupDiff(null);
                    }}
                    className="text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                  >
                    Скасувати вибір
                  </button>
                </div>

                {/* Section 1: Folders (Groups) & Subfolders (SubGroups) + Tags Diff */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <span className="font-bold text-slate-800 dark:text-slate-200 block">
                      📁 Папки та підпапки
                    </span>
                    {(backupDiff.groupsToAdd?.length || 0) === 0 &&
                    (backupDiff.groupsToUpdate?.length || 0) === 0 &&
                    (backupDiff.groupsToDelete?.length || 0) === 0 ? (
                      <span className="text-[11px] text-slate-500 block">
                        Структура папок і підпапок ідентична поточній базі
                      </span>
                    ) : (
                      <ul className="list-disc pl-4 space-y-1 text-[11px]">
                        {backupDiff.groupsToAdd?.map((g) => (
                          <li key={g.id} className="text-emerald-700 dark:text-emerald-400">
                            <strong>+ Буде відновлено папку «{g.name}»</strong>
                            {g.subGroups.length > 0 && ` (підпапки: ${g.subGroups.join(', ')})`}
                          </li>
                        ))}
                        {backupDiff.groupsToUpdate?.map((g) => (
                          <li key={g.id} className="text-sky-700 dark:text-sky-400">
                            <strong>✎ Папка «{g.name}»:</strong> {g.changes.join('; ')}
                          </li>
                        ))}
                        {backupDiff.groupsToDelete?.map((g) => (
                          <li key={g.id} className="text-rose-700 dark:text-rose-400">
                            <strong>- Буде видалено папку «{g.name}»</strong>
                            {g.subGroups.length > 0 && ` (підпапки: ${g.subGroups.join(', ')})`}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <span className="font-bold text-slate-800 dark:text-slate-200 block">
                      🏷 Теги та користувачі
                    </span>
                    {(backupDiff.tagsToAdd?.length || 0) === 0 &&
                    (backupDiff.tagsToUpdate?.length || 0) === 0 &&
                    (backupDiff.tagsToDelete?.length || 0) === 0 &&
                    (backupDiff.usersDiff?.length || 0) === 0 ? (
                      <span className="text-[11px] text-slate-500 block">
                        Список тегів та користувачів без змін
                      </span>
                    ) : (
                      <ul className="list-disc pl-4 space-y-1 text-[11px]">
                        {backupDiff.tagsToAdd?.map((t) => (
                          <li key={t.id || t.name} className="text-emerald-700 dark:text-emerald-400">
                            <strong>+ Буде додано тег «{t.name}»</strong> ({t.color})
                          </li>
                        ))}
                        {backupDiff.tagsToUpdate?.map((t) => (
                          <li key={t.id || t.name} className="text-sky-700 dark:text-sky-400">
                            <strong>✎ Тег «{t.name}»:</strong> {t.changes.join(', ')}
                          </li>
                        ))}
                        {backupDiff.tagsToDelete?.map((t) => (
                          <li key={t.id || t.name} className="text-rose-700 dark:text-rose-400">
                            <strong>- Буде видалено тег «{t.name}»</strong>
                          </li>
                        ))}
                        {backupDiff.usersDiff?.map((uMsg, idx) => (
                          <li key={idx} className="text-slate-700 dark:text-slate-300">
                            {uMsg}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Section 2: Instructions, Stages (Steps) & Attachments Diff */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800">
                    <span className="font-bold text-emerald-800 dark:text-emerald-300 block mb-1">
                      Інструкції: буде додано / відновлено ({backupDiff.instructionsToAdd.length})
                    </span>
                    {backupDiff.instructionsToAdd.length === 0 ? (
                      <span className="text-[11px] text-slate-500">Нових інструкцій немає</span>
                    ) : (
                      <ul className="list-disc pl-4 space-y-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                        {backupDiff.instructionsToAdd.map((i) => (
                          <li key={i.id}>
                            <strong>{i.title}</strong>
                            <span className="block text-[10px] opacity-85">
                              Етапів: {i.stepsCount ?? 0} • Файлів: {i.filesCount ?? 0} • Фото:{' '}
                              {i.photosCount ?? 0}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="p-3 bg-sky-50 dark:bg-sky-950/30 rounded-xl border border-sky-200 dark:border-sky-800">
                    <span className="font-bold text-sky-800 dark:text-sky-300 block mb-1">
                      Інструкції: буде оновлено ({backupDiff.instructionsToUpdate.length})
                    </span>
                    {backupDiff.instructionsToUpdate.length === 0 ? (
                      <span className="text-[11px] text-slate-500">Змін в інструкціях немає</span>
                    ) : (
                      <ul className="list-disc pl-4 space-y-1.5 text-[11px] text-sky-700 dark:text-sky-400 max-h-56 overflow-y-auto">
                        {backupDiff.instructionsToUpdate.map((i) => (
                          <li key={i.id}>
                            <strong>{i.title}:</strong>
                            <ul className="list-circle pl-4 mt-0.5 space-y-0.5 text-[10px]">
                              {i.changes.map((ch, idx) => (
                                <li key={idx}>{ch}</li>
                              ))}
                            </ul>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="p-3 bg-rose-50 dark:bg-rose-950/30 rounded-xl border border-rose-200 dark:border-rose-800">
                    <span className="font-bold text-rose-800 dark:text-rose-300 block mb-1">
                      Інструкції: буде видалено з поточної ({backupDiff.instructionsToDelete.length})
                    </span>
                    {backupDiff.instructionsToDelete.length === 0 ? (
                      <span className="text-[11px] text-slate-500">Видалень не буде</span>
                    ) : (
                      <ul className="list-disc pl-4 space-y-1 text-[11px] text-rose-700 dark:text-rose-400">
                        {backupDiff.instructionsToDelete.map((i) => (
                          <li key={i.id}>
                            <strong>{i.title}</strong>
                            <span className="block text-[10px] opacity-85">
                              Етапів: {i.stepsCount ?? 0} • Файлів: {i.filesCount ?? 0} • Фото:{' '}
                              {i.photosCount ?? 0}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Emergency Snapshot Notice & Confirmation */}
                <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Автоматичний захист перед відкатом:</span>
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    Перед виконанням відновлення система{' '}
                    <strong>автоматично створить аварійний знімок</strong> поточної бази на випадок, якщо знадобиться повернути теперішній стан.
                  </p>
                </div>

                {!restoreConfirming ? (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setRestoreConfirming(true)}
                      className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                    >
                      Почати процедуру відновлення
                    </button>
                  </div>
                ) : (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/50 rounded-xl border border-rose-300 flex items-center justify-between gap-3 text-xs">
                    <span className="text-rose-800 dark:text-rose-300 font-bold">
                      Ви впевнені, що бажаєте замінити поточну базу версією від{' '}
                      {new Date(selectedBackupForDiff.createdAt).toLocaleDateString('uk-UA')}?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setRestoreConfirming(false)}
                        className="px-3 py-1.5 bg-white dark:bg-slate-800 border rounded-lg cursor-pointer"
                      >
                        Ні, скасувати
                      </button>
                      <button
                        type="button"
                        onClick={handleExecuteRestore}
                        className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold cursor-pointer"
                      >
                        Так, підтверджую відкат
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Local Backup (PC) */}
        {activeTab === 'local-backup' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Preferred local backup folder */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50 dark:bg-[#131722] space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                <HardDrive className="w-4 h-4 text-emerald-600" />
                <span>Бажана папка для збереження локальних копій на ПК</span>
              </div>

              <form onSubmit={handleSavePreferredLocalFolder} className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Шлях до локальної папки на ваш розсуд:
                  </label>
                  <input
                    type="text"
                    value={preferredLocalFolder}
                    onChange={(e) => setPreferredLocalFolder(e.target.value)}
                    placeholder="Наприклад: D:\Backups\WorkInstructions або C:\Users\User\Downloads"
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-mono"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleBrowsePreferredLocalFolder}
                  className="px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Огляд…</span>
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer shrink-0"
                >
                  Зберегти шлях
                </button>
              </form>
            </div>

            {localStatus && (
              <div
                className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 ${
                  localStatus.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                    : 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                }`}
              >
                {localStatus.type === 'success' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                )}
                <span>{localStatus.text}</span>
              </div>
            )}

            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <FileArchive className="w-5 h-5 text-sky-600" />
                    <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      Ручне збереження локальної копії на комп’ютер
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Створює та зберігає автономний файл{' '}
                    <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded text-[11px]">
                      .json
                    </code>{' '}
                    із повною копією інструкцій, фотографій та вкладень на диск вашого комп'ютера або флеш-накопичувач.
                  </p>

                  {/* Explicit notice about NO background autosave for local PC backups */}
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 font-medium flex items-start gap-2 mt-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Увага (Без автосейву):</strong> Локальна копія зберігається у вибраній папці{' '}
                      <strong>виключно вручну</strong> під час натискання кнопки «Зберегти на ПК». Автоматичне фонове автозбереження на ПК вимкнено для запобігання надмірному засміченню файлової системи ПК.
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-400 pt-2 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      Останній локальний бекап: <strong>{lastLocalBackupDate}</strong>
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleExportLocalBackup}
                  className="shrink-0 flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs cursor-pointer transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Зберегти на ПК</span>
                </button>
              </div>
            </div>

            {/* Restore / Import from local JSON file */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Upload className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      Відновити або імпортувати з локального файлу (.json)
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Завантажте збережену раніше локальну копію або старий файл бази даних
                  </p>
                </div>

                <div>
                  <input
                    ref={localFileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleBrowserLocalFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={handlePickLocalBackupFile}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Вибрати файл .json…</span>
                  </button>
                </div>
              </div>

              {parsedLocalImport && (
                <div className="p-4 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sky-900 dark:text-sky-200">
                      Вибрано файл: {localImportFileName} ({parsedLocalImport.instructions.length} інструкцій,{' '}
                      {(parsedLocalImport.groups || []).length} груп)
                    </span>
                    <button
                      type="button"
                      onClick={() => setParsedLocalImport(null)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      Скасувати
                    </button>
                  </div>

                  <div className="flex items-center gap-4">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="localImportMode"
                        checked={localImportMode === 'merge'}
                        onChange={() => setLocalImportMode('merge')}
                      />
                      <span>Об’єднати з поточною базою (додати відсутні)</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="localImportMode"
                        checked={localImportMode === 'replace'}
                        onChange={() => setLocalImportMode('replace')}
                      />
                      <span>Повністю замінити поточну базу</span>
                    </label>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleApplyLocalImport}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg cursor-pointer"
                    >
                      Застосувати імпорт
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 5: Non-mandatory GitHub Updates */}
        {activeTab === 'updates' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-slate-50 dark:bg-[#131722] space-y-4">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-sky-600" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Центр оновлень додатку (GitHub Releases)
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Поточна версія додатку:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      v{updateState?.currentVersion || '1.0.0'}
                    </strong>{' '}
                    • Репозиторій:{' '}
                    <code className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[11px]">
                      amyvibesato-prog/Work-Instructions
                    </code>
                  </p>
                  {updateState?.lastCheckedAt && (
                    <p className="text-[11px] text-slate-400">
                      Остання перевірка:{' '}
                      {new Date(updateState.lastCheckedAt).toLocaleDateString('uk-UA')}{' '}
                      {new Date(updateState.lastCheckedAt).toLocaleTimeString('uk-UA')}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleCheckUpdates}
                  disabled={updateState?.status === 'checking' || updateState?.status === 'downloading'}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-2 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      updateState?.status === 'checking' ? 'animate-spin' : ''
                    }`}
                  />
                  <span>
                    {updateState?.status === 'checking'
                      ? 'Перевірка...'
                      : 'Перевірити оновлення зараз'}
                  </span>
                </button>
              </div>

              {/* Non-mandatory policy toggle */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <div>
                  <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Перевіряти наявність оновлень під час запуску додатку
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    Оновлення ніколи не завантажуються і не встановлюються примусово — ви самі вирішуєте, коли оновити додаток.
                  </span>
                </div>
                <label className="inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={updateState?.autoCheck ?? true}
                    onChange={(e) => handleToggleAutoCheck(e.target.checked)}
                    className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* Update Status Card */}
            {updateState?.status === 'not-available' && (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center gap-3 text-xs text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <span className="font-bold block">У вас встановлено найновішу версію додатку!</span>
                  <span className="text-[11px] opacity-90">
                    Версія v{updateState.currentVersion} актуальна.
                  </span>
                </div>
              </div>
            )}

            {updateState?.status === 'dev-mode' && updateState.error && (
              <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300">
                {updateState.error}
              </div>
            )}

            {updateState?.status === 'error' && updateState.error && (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">Інформація про перевірку оновлень</span>
                  <span className="text-[11px] opacity-90">{updateState.error}</span>
                </div>
              </div>
            )}

            {(updateState?.status === 'available' ||
              updateState?.status === 'downloading' ||
              updateState?.status === 'downloaded') && (
              <div className="p-5 rounded-2xl border-2 border-sky-400 dark:border-sky-700 bg-sky-50/50 dark:bg-sky-950/20 space-y-4">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div>
                    <span className="px-2 py-0.5 rounded bg-sky-600 text-white text-[10px] font-bold uppercase">
                      Новий реліз
                    </span>
                    <h4 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                      Версія v{updateState.availableVersion}
                    </h4>
                    {updateState.releaseDate && (
                      <p className="text-[11px] text-slate-500">
                        Дата публікації:{' '}
                        {new Date(updateState.releaseDate).toLocaleDateString('uk-UA')}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {updateState.status === 'available' && (
                      <>
                        <button
                          type="button"
                          onClick={handleDownloadUpdate}
                          className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5"
                        >
                          <Download className="w-4 h-4" />
                          <span>Завантажити оновлення</span>
                        </button>
                        {updateState.skippedVersion !== updateState.availableVersion && (
                          <button
                            type="button"
                            onClick={() => handleSkipVersion(updateState.availableVersion)}
                            className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold rounded-lg hover:bg-slate-100 cursor-pointer"
                          >
                            Пропустити цю версію
                          </button>
                        )}
                      </>
                    )}

                    {updateState.status === 'downloaded' && (
                      <button
                        type="button"
                        onClick={handleInstallUpdate}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Встановити та перезапустити зараз</span>
                      </button>
                    )}
                  </div>
                </div>

                {updateState.status === 'downloading' && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold text-sky-800 dark:text-sky-300">
                      <span>Завантаження інсталятора оновлення...</span>
                      <span>{updateState.progressPercent || 0}%</span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-600 transition-all duration-200"
                        style={{ width: `${updateState.progressPercent || 0}%` }}
                      />
                    </div>
                  </div>
                )}

                {updateState.releaseNotes && (
                  <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap max-h-48 overflow-y-auto">
                    <strong className="block text-[11px] uppercase text-slate-400 mb-1">
                      Що нового:
                    </strong>
                    {updateState.releaseNotes}
                  </div>
                )}
              </div>
            )}

            {/* Step-by-Step User Guide Launcher Card */}
            {onOpenAppGuide && (
              <div className="p-5 rounded-2xl bg-[#f8fafc] dark:bg-[#131722] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-start gap-3 max-w-xl">
                  <div className="p-2.5 rounded-xl bg-sky-100 dark:bg-sky-950/70 text-sky-600 dark:text-sky-400 shrink-0">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Покрокова інструкція по користуванню додатком
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Охоплює головний функціонал, роботу з етапами, PDF-друк, особисті нотатки з плаваючим вікном та важливі налаштування. Автоматично вмикається лише при першому запуску.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenAppGuide}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer transition-colors flex items-center gap-2 shrink-0"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Переглянути інструкцію</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tab 6 (Admin Only): Validity Period Settings */}
        {isCurrentUserAdmin && activeTab === 'admin' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="border-2 border-amber-300 dark:border-amber-800/80 rounded-2xl p-6 bg-amber-50/30 dark:bg-amber-950/15 space-y-5">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Shield className="w-5 h-5 text-amber-600" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Термін актуальності інструкцій та прикріплених файлів
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
                    Встановіть період (у місяцях), після завершення якого інструкції та прикріплені до них файли автоматично позначаються як такі, що потребують повторного підтвердження актуальності.
                  </p>
                </div>

                <span className="px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold shrink-0">
                  Поточний термін: {validityMonthsInput} міс.
                </span>
              </div>

              {validityStatus && (
                <div
                  className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 border ${
                    validityStatus.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                      : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                  }`}
                >
                  {validityStatus.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{validityStatus.text}</span>
                </div>
              )}

              <form onSubmit={handleSaveValidityMonths} className="space-y-5">
                {/* Slider 1 to 12 months */}
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      Регулювання повзунком (від 1 до 12 місяців):
                    </span>
                    <span className="font-bold text-amber-600 dark:text-amber-400">
                      {validityMonthsInput} міс. (~{validityMonthsInput * 30} днів)
                    </span>
                  </div>

                  <input
                    type="range"
                    min={1}
                    max={12}
                    step={1}
                    value={Math.min(12, Math.max(1, validityMonthsInput || 1))}
                    onChange={(e) => setValidityMonthsInput(parseInt(e.target.value, 10) || 6)}
                    className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-amber-600"
                  />

                  <div className="flex justify-between text-[10px] font-semibold text-slate-400 px-0.5">
                    <span>1 міс.</span>
                    <span>2</span>
                    <span>3</span>
                    <span>4</span>
                    <span>5</span>
                    <span className="text-amber-600 dark:text-amber-400 font-bold">6 міс.</span>
                    <span>7</span>
                    <span>8</span>
                    <span>9</span>
                    <span>10</span>
                    <span>11</span>
                    <span>12 міс.</span>
                  </div>
                </div>

                {/* Custom number input in months */}
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                      Або введіть своє число в місяцях:
                    </label>
                    <span className="text-[11px] text-slate-500">
                      Можна вказати будь-яку кількість місяців (наприклад: 3, 6, 12, 18, 24)
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={validityMonthsInput}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setValidityMonthsInput(isNaN(val) ? 1 : val);
                      }}
                      className="w-24 px-3 py-2 text-sm font-bold text-center bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                    />
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      міс.
                    </span>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={validitySaving}
                    className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer transition-colors flex items-center gap-2 disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {validitySaving ? 'Збереження...' : 'Зберегти параметр актуальності'}
                    </span>
                  </button>
                </div>
              </form>
            </div>

            {/* Admin Nickname & Pending Users inside Admin Panel */}
            {adminProfile && (
              <div className="border border-amber-300 dark:border-amber-800/80 rounded-2xl p-5 bg-white dark:bg-[#131722] space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                    <Shield className="w-4 h-4 text-amber-600" />
                    <span>Нікнейм Адміністратора</span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Поточний нік: <strong>{adminProfile.name}</strong> ({adminProfile.initials})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={editingUserId === adminProfile.id ? editingUserNameDraft : adminProfile.name}
                    onChange={(e) => {
                      setEditingUserId(adminProfile.id);
                      setEditingUserNameDraft(e.target.value);
                    }}
                    placeholder="Новий нікнейм Адміністратора..."
                    className="flex-1 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={
                      editingUserSaving ||
                      editingUserId !== adminProfile.id ||
                      !editingUserNameDraft.trim() ||
                      editingUserNameDraft.trim() === adminProfile.name
                    }
                    onClick={() => handleSaveRenameUser(adminProfile)}
                    className="py-2 px-4 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Зберегти нік Адміна</span>
                  </button>
                </div>
              </div>
            )}

            {/* Quick User Creation inside Admin Panel */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-5 bg-slate-50 dark:bg-[#131722] space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                <UserPlus className="w-4 h-4 text-amber-600" />
                <span>Створення нового користувача (Адміністратором)</span>
              </div>
              {userError && <div className="text-xs text-rose-600 font-medium">{userError}</div>}
              {userSuccess && <div className="text-xs text-emerald-600 font-medium">{userSuccess}</div>}
              <form onSubmit={handleAddUser} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Ім’я та прізвище або ініціали:
                  </label>
                  <input
                    type="text"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="Наприклад: Ковальчук Іван"
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Персональний пароль користувача:
                  </label>
                  <input
                    type="password"
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    placeholder="Встановіть пароль..."
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={userLoading || !newUserName.trim()}
                  className="py-2 px-4 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{userLoading ? 'Створення...' : 'Створити користувача'}</span>
                </button>
              </form>
            </div>
          </div>
        )}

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

      {/* Admin Password Confirmation Modal */}
      {adminPrompt && adminPrompt.isOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-amber-300 dark:border-amber-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {adminPrompt.title}
                  </h3>
                  <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                    Вимагається підтвердження Адміністратора
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAdminPrompt(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmAdminPrompt} className="p-5 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {adminPrompt.description}
              </p>

              {adminPromptError && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{adminPromptError}</span>
                </div>
              )}

              {adminPrompt.requireNewPasswordForUser && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Новий пароль для користувача «{adminPrompt.requireNewPasswordForUser.name}»:
                  </label>
                  <input
                    type="password"
                    value={targetNewPassword}
                    onChange={(e) => setTargetNewPassword(e.target.value)}
                    placeholder="Введіть новий пароль користувача..."
                    autoFocus
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}

              {adminPrompt.isSettingUpAdmin ? (
                <>
                  {!adminNeedsSetup && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Поточний пароль Адміністратора:
                      </label>
                      <input
                        type="password"
                        value={adminInputPassword}
                        onChange={(e) => setAdminInputPassword(e.target.value)}
                        placeholder="Введіть поточний пароль Адміна..."
                        autoFocus
                        className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Новий пароль Адміністратора:
                    </label>
                    <input
                      type="password"
                      value={targetNewPassword}
                      onChange={(e) => setTargetNewPassword(e.target.value)}
                      placeholder="Задайте новий пароль Адміна..."
                      autoFocus={adminNeedsSetup}
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {adminNeedsSetup
                      ? 'Пароль Адміна ще не заданий — встановіть пароль Адміністратора:'
                      : 'Пароль Адміністратора:'}
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="password"
                      value={adminInputPassword}
                      onChange={(e) => setAdminInputPassword(e.target.value)}
                      placeholder="Введіть пароль Адміністратора..."
                      autoFocus={!adminPrompt.requireNewPasswordForUser}
                      className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdminPrompt(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  Скасувати
                </button>
                <button
                  type="submit"
                  disabled={adminPromptLoading}
                  className="px-4 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {adminPromptLoading ? 'Перевірка...' : 'Підтвердити паролем Адміна'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Styled Tag Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(tagToDelete)}
        title="Видалити тег?"
        message={
          tagToDelete
            ? (() => {
                const count = instructions.filter((i) =>
                  i.tags?.includes(tagToDelete.name)
                ).length;
                return count > 0
                  ? `Ви дійсно бажаєте видалити тег «${tagToDelete.name}»? Його призначено для ${count} інструкцій.`
                  : `Ви дійсно бажаєте видалити тег «${tagToDelete.name}»?`;
              })()
            : ''
        }
        confirmLabel="Видалити"
        cancelLabel="Скасувати"
        isDestructive={true}
        onConfirm={confirmDeleteTag}
        onCancel={() => setTagToDelete(null)}
      />
    </div>
  );
};
