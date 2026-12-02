import React, { useState } from 'react';
import {
  Search,
  Plus,
  Settings,
  Folder,
  FolderOpen,
  ChevronRight,
  ChevronDown,
  MoreVertical,
  Trash2,
  Edit2,
  X,
  Tag as TagIcon,
  Layers,
  Lock,
  Check,
  User,
  History,
  LogOut,
  AlertTriangle,
  Star,
  Clock,
  StickyNote,
} from 'lucide-react';
import { Group, Instruction, SubGroup, Tag, TagColor, UserProfile } from '../types';
import { getTagStyle } from '../services/storage';

export type SidebarFilterMode = 'normal' | 'expired' | 'favorites' | 'recent' | 'notes';

interface SidebarProps {
  currentUser: UserProfile | null;
  pendingUsersCount?: number;
  personalNotesCount?: number;
  onRenameOwnNickname?: (newName: string) => Promise<void>;
  onOpenUserModal: () => void;
  onOpenAuditLogModal: () => void;
  onOpenSettingsModal: () => void;
  onOpenTrashModal?: () => void;
  trashCount?: number;
  groups: Group[];
  tags: Tag[];
  instructions?: Instruction[];
  expiredInstructionsCount?: number;
  showOnlyExpired?: boolean;
  onToggleExpiredFilter?: () => void;
  filterMode?: SidebarFilterMode;
  onSelectFilterMode?: (mode: SidebarFilterMode) => void;
  favoriteGroupIds?: string[];
  favoriteSubGroupIds?: string[];
  favoriteInstructionIds?: string[];
  recentInstructionsCount?: number;
  onToggleFavoriteGroup?: (groupId: string) => void;
  onToggleFavoriteSubGroup?: (subGroupId: string) => void;
  selectedGroupId: string | null;
  selectedSubGroupId: string | null;
  selectedTagNames: string[];
  searchQuery: string;
  isEditMode: boolean;
  onRequestEditMode: () => void;
  onExitEditMode: () => void;
  onSearchChange: (q: string) => void;
  onSelectGroup: (groupId: string | null, subGroupId?: string | null) => void;
  onToggleTagFilter: (tagName: string) => void;
  onClearTagFilters: () => void;
  onCreateInstruction: () => void;
  onOpenCreateGroupModal: () => void;
  onOpenCreateSubGroupModal: (parentGroup: Group) => void;
  onOpenRenameGroupModal: (group: Group) => void;
  onOpenRenameSubGroupModal: (parentGroup: Group, subGroup: SubGroup) => void;
  onRequestDeleteGroup: (group: Group) => void;
  onRequestDeleteSubGroup: (parentGroup: Group, subGroup: SubGroup) => void;
  onCreateTag: (name: string, color: TagColor) => void;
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

export const Sidebar: React.FC<SidebarProps> = ({
  currentUser,
  pendingUsersCount = 0,
  personalNotesCount = 0,
  onRenameOwnNickname,
  onOpenUserModal,
  onOpenAuditLogModal,
  onOpenSettingsModal,
  onOpenTrashModal,
  trashCount = 0,
  groups,
  tags,
  instructions = [],
  expiredInstructionsCount = 0,
  showOnlyExpired = false,
  onToggleExpiredFilter,
  filterMode = 'normal',
  onSelectFilterMode,
  favoriteGroupIds = [],
  favoriteSubGroupIds = [],
  favoriteInstructionIds = [],
  recentInstructionsCount = 0,
  onToggleFavoriteGroup,
  onToggleFavoriteSubGroup,
  selectedGroupId,
  selectedSubGroupId,
  selectedTagNames,
  searchQuery,
  isEditMode,
  onRequestEditMode,
  onExitEditMode,
  onSearchChange,
  onSelectGroup,
  onToggleTagFilter,
  onClearTagFilters,
  onCreateInstruction,
  onOpenCreateGroupModal,
  onOpenCreateSubGroupModal,
  onOpenRenameGroupModal,
  onOpenRenameSubGroupModal,
  onRequestDeleteGroup,
  onRequestDeleteSubGroup,
  onCreateTag,
}) => {
  const [expandedGroupIds, setExpandedGroupIds] = useState<Record<string, boolean>>({
    'g-logistics': true,
  });

  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [isAddingTag, setIsAddingTag] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [selectedTagColor, setSelectedTagColor] = useState<TagColor>('emerald');

  // Inline nickname editing state
  const [isEditingOwnName, setIsEditingOwnName] = useState(false);
  const [ownNameDraft, setOwnNameDraft] = useState('');
  const [ownNameError, setOwnNameError] = useState('');
  const [ownNameSaving, setOwnNameSaving] = useState(false);

  const handleStartEditOwnName = () => {
    if (!currentUser) return;
    setOwnNameDraft(currentUser.name);
    setOwnNameError('');
    setIsEditingOwnName(true);
  };

  const handleSaveOwnName = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!currentUser || !onRenameOwnNickname) return;
    const trimmed = ownNameDraft.trim();
    if (!trimmed) {
      setOwnNameError('Введіть нікнейм');
      return;
    }
    if (trimmed === currentUser.name) {
      setIsEditingOwnName(false);
      return;
    }
    setOwnNameSaving(true);
    setOwnNameError('');
    try {
      await onRenameOwnNickname(trimmed);
      setIsEditingOwnName(false);
    } catch (err: any) {
      setOwnNameError(err?.message || 'Помилка зміни нікнейму');
    } finally {
      setOwnNameSaving(false);
    }
  };

  const toggleGroupExpand = (groupId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedGroupIds((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  };

  const handleCreateTagSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim()) return;
    onCreateTag(newTagName.trim(), selectedTagColor);
    setNewTagName('');
    setIsAddingTag(false);
  };

  return (
    <aside className="w-72 min-w-[270px] max-w-[290px] h-full bg-[#f8fafc] dark:bg-[#131720] border-r border-slate-200/90 dark:border-slate-800 flex flex-col select-none text-slate-700 dark:text-slate-300 transition-colors duration-150">
      {/* Top Active User & Quick Access */}
      <div className="p-3 border-b border-slate-200/70 dark:border-slate-800 space-y-2.5">
        {/* User Card */}
        <div className="p-2 bg-white dark:bg-[#1a202c] border border-slate-200/80 dark:border-slate-700 rounded-lg shadow-2xs space-y-1.5">
          {isEditingOwnName ? (
            <form onSubmit={handleSaveOwnName} className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={ownNameDraft}
                  onChange={(e) => setOwnNameDraft(e.target.value)}
                  placeholder="Введіть новий нікнейм..."
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setIsEditingOwnName(false);
                  }}
                  className="flex-1 min-w-0 px-2 py-1 text-xs bg-slate-50 dark:bg-slate-900 border border-sky-400 dark:border-sky-600 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={ownNameSaving}
                  className="p-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md cursor-pointer shrink-0 disabled:opacity-50"
                  title="Зберегти нікнейм"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingOwnName(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md cursor-pointer shrink-0"
                  title="Скасувати"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {ownNameError && (
                <div className="text-[10px] text-rose-600 dark:text-rose-400 font-medium">
                  {ownNameError}
                </div>
              )}
            </form>
          ) : (
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-7 h-7 rounded-full text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs ${
                    currentUser?.isAdmin ? 'bg-amber-600' : 'bg-sky-600 dark:bg-sky-500'
                  }`}
                >
                  {currentUser?.initials || '??'}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                    {currentUser?.name || 'Неавторизований'}
                  </div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>
                    <span>
                      {currentUser?.isAdmin
                        ? isEditMode
                          ? 'Адмін • Редактор'
                          : 'Адміністратор'
                        : isEditMode
                          ? 'Редактор'
                          : 'Переглядач'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                {currentUser && onRenameOwnNickname && (
                  <button
                    type="button"
                    onClick={handleStartEditOwnName}
                    className="p-1.5 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                    title="Змінити свій нікнейм"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenUserModal}
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                  title="Змінити користувача"
                >
                  <User className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Admin notification when new users are waiting for approval */}
        {currentUser?.isAdmin && pendingUsersCount > 0 && (
          <button
            type="button"
            onClick={onOpenSettingsModal}
            className="w-full p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100/80 dark:hover:bg-amber-900/50 border border-amber-300 dark:border-amber-800 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
            title="Натисніть, щоб переглянути та підтвердити нових користувачів"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 animate-pulse" />
              <span className="text-[11px] font-bold text-amber-900 dark:text-amber-200 truncate">
                Очікують підтвердження ({pendingUsersCount})
              </span>
            </div>
            <span className="px-1.5 py-0.5 rounded bg-amber-600 text-white text-[10px] font-bold shrink-0">
              Підтвердити
            </span>
          </button>
        )}

        {/* Search input stretched to full width */}
        <div className="relative w-full">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={
              filterMode === 'notes'
                ? 'Пошук нотаток (назва, текст, інструкції)...'
                : 'Пошук інструкцій (назва, вміст)...'
            }
            className="w-full pl-8 pr-7 py-1.5 text-xs bg-white dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-2xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Action Button: "Редагування" in Read Mode, "+ Створити інструкцію" in Edit Mode */}
        {!isEditMode ? (
          <button
            type="button"
            onClick={onRequestEditMode}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Редагування</span>
          </button>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onCreateInstruction}
              className="flex-1 flex items-center justify-center gap-2 py-2 px-3 bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Створити інструкцію</span>
            </button>
            <button
              type="button"
              onClick={onExitEditMode}
              className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors cursor-pointer"
              title="Завершити редагування (перейти в режим читання)"
            >
              <Lock className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Secondary buttons: Settings, Audit Log & Trash */}
        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={onOpenSettingsModal}
            className="flex items-center justify-center gap-1 py-1.5 px-1.5 bg-white dark:bg-[#1a202c] hover:bg-slate-50 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] font-medium shadow-2xs transition-colors cursor-pointer truncate"
            title="Налаштування, користувачі та резервні копії"
          >
            <Settings className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            <span className="truncate">Налашт.</span>
          </button>
          <button
            type="button"
            onClick={onOpenAuditLogModal}
            className="flex items-center justify-center gap-1 py-1.5 px-1.5 bg-white dark:bg-[#1a202c] hover:bg-slate-50 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] font-medium shadow-2xs transition-colors cursor-pointer truncate"
            title="Журнал змін (Audit log)"
          >
            <History className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
            <span className="truncate">Журнал</span>
          </button>
          {onOpenTrashModal && (
            <button
              type="button"
              onClick={onOpenTrashModal}
              className="flex items-center justify-center gap-1 py-1.5 px-1.5 bg-white dark:bg-[#1a202c] hover:bg-rose-50 dark:hover:bg-rose-950/30 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] font-medium shadow-2xs transition-colors cursor-pointer truncate"
              title="Кошик видалених інструкцій і папок (30 днів)"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              <span className="truncate">Кошик{trashCount > 0 ? ` (${trashCount})` : ''}</span>
            </button>
          )}
        </div>
      </div>

      {/* Groups & Subgroups Section */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
        <div className="flex items-center justify-between px-1 mb-1.5">
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200 tracking-tight">
            Групи та підгрупи
          </span>
          {isEditMode && (
            <button
              type="button"
              onClick={onOpenCreateGroupModal}
              className="p-1 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-200/50 dark:hover:bg-slate-800 rounded transition-colors"
              title="Додати нову групу"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* "All instructions" button */}
        <button
          type="button"
          onClick={() => {
            onSelectFilterMode?.('normal');
            onSelectGroup(null, null);
          }}
          className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            selectedGroupId === null && !showOnlyExpired && filterMode === 'normal'
              ? 'bg-sky-100/70 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 font-semibold'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/60'
          }`}
        >
          <Layers className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
          <span>Всі інструкції</span>
        </button>

        {/* Pinned ("Обрані") personal button */}
        {onSelectFilterMode && (
          <button
            type="button"
            onClick={() =>
              onSelectFilterMode(filterMode === 'favorites' ? 'normal' : 'favorites')
            }
            className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              filterMode === 'favorites'
                ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 font-semibold ring-1 ring-amber-300 dark:ring-amber-800'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/60'
            }`}
            title="Закріплені папки, підпапки та інструкції (персонально для вашого профілю)"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Star
                className={`w-3.5 h-3.5 shrink-0 ${
                  filterMode === 'favorites' ||
                  favoriteGroupIds.length +
                    favoriteSubGroupIds.length +
                    favoriteInstructionIds.length >
                    0
                    ? 'text-amber-500 fill-amber-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              />
              <span className="truncate">Обрані (Закріплені)</span>
            </div>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
              {favoriteGroupIds.length +
                favoriteSubGroupIds.length +
                favoriteInstructionIds.length}
            </span>
          </button>
        )}

        {/* Recently Viewed ("Нещодавно переглянуті") personal button */}
        {onSelectFilterMode && (
          <button
            type="button"
            onClick={() => onSelectFilterMode(filterMode === 'recent' ? 'normal' : 'recent')}
            className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              filterMode === 'recent'
                ? 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-900 dark:text-indigo-200 font-semibold ring-1 ring-indigo-300 dark:ring-indigo-800'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/60'
            }`}
            title="Інструкції, які ви нещодавно переглядали"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Clock
                className={`w-3.5 h-3.5 shrink-0 ${
                  filterMode === 'recent'
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              />
              <span className="truncate">Нещодавно переглянуті</span>
            </div>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
              {recentInstructionsCount}
            </span>
          </button>
        )}

        {/* "Expired instructions" filter button */}
        {onToggleExpiredFilter && (
          <button
            type="button"
            onClick={onToggleExpiredFilter}
            className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              showOnlyExpired
                ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 font-semibold ring-1 ring-rose-300 dark:ring-rose-800'
                : expiredInstructionsCount > 0
                  ? 'bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100/80 dark:hover:bg-rose-950/50'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/60'
            }`}
            title="Показати інструкції або прикріплені файли, що потребують підтвердження актуальності"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle
                className={`w-3.5 h-3.5 shrink-0 ${
                  expiredInstructionsCount > 0 || showOnlyExpired
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              />
              <span className="truncate">Потребують підтвердження</span>
            </div>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold shrink-0 ${
                expiredInstructionsCount > 0
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              {expiredInstructionsCount}
            </span>
          </button>
        )}

        {/* Tree of Groups */}
        <div className="space-y-0.5 pt-1">
          {groups.map((group) => {
            const isExpanded = !!expandedGroupIds[group.id];
            const isGroupSelected = selectedGroupId === group.id && !selectedSubGroupId;
            const groupCount = instructions.filter((i) => i.groupId === group.id).length;

            return (
              <div key={group.id} className="relative">
                {/* Group Row */}
                <div
                  onClick={() => onSelectGroup(group.id, null)}
                  className={`group flex items-center justify-between px-1.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                    isGroupSelected
                      ? 'bg-sky-100/70 dark:bg-sky-950/60 text-sky-900 dark:text-sky-200 font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => toggleGroupExpand(group.id, e)}
                      className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {isExpanded ? (
                      <FolderOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    ) : (
                      <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    )}
                    <span className="truncate">{group.name}</span>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal shrink-0">
                      ({groupCount})
                    </span>
                  </div>

                  {/* Pin / Favorite star + Actions on hover in edit mode */}
                  <div className="flex items-center gap-0.5 shrink-0">
                    {onToggleFavoriteGroup && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavoriteGroup(group.id);
                        }}
                        className={`p-1 rounded transition-opacity cursor-pointer ${
                          favoriteGroupIds.includes(group.id)
                            ? 'text-amber-500 opacity-100'
                            : 'text-slate-400 opacity-0 group-hover:opacity-100 hover:text-amber-500'
                        }`}
                        title={
                          favoriteGroupIds.includes(group.id)
                            ? 'Відкріпити папку з Обраних'
                            : 'Закріпити папку в Обрані'
                        }
                      >
                        <Star
                          className={`w-3 h-3 ${
                            favoriteGroupIds.includes(group.id) ? 'fill-amber-400' : ''
                          }`}
                        />
                      </button>
                    )}

                    {isEditMode && (
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenCreateSubGroupModal(group);
                          }}
                          className="p-1 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-white dark:hover:bg-slate-700 rounded"
                          title="Додати підгрупу"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveMenuId(activeMenuId === group.id ? null : group.id);
                          }}
                          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700 rounded"
                          title="Опції"
                        >
                          <MoreVertical className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Context Menu for Group */}
                {isEditMode && activeMenuId === group.id && (
                  <div
                    className="absolute right-2 top-8 z-20 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg py-1 w-36 text-xs text-slate-700 dark:text-slate-200 animate-fadeIn"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveMenuId(null);
                        onOpenCreateSubGroupModal(group);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
                    >
                      <Plus className="w-3.5 h-3.5 text-sky-600" />
                      Додати підгрупу
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveMenuId(null);
                        onOpenRenameGroupModal(group);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
                    >
                      <Edit2 className="w-3.5 h-3.5 text-slate-500" />
                      Перейменувати
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveMenuId(null);
                        onRequestDeleteGroup(group);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 text-left"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Видалити групу
                    </button>
                  </div>
                )}

                {/* Subgroups */}
                {isExpanded && group.subGroups && group.subGroups.length > 0 && (
                  <div className="pl-6 space-y-0.5 mt-0.5 border-l border-slate-200/60 dark:border-slate-800 ml-3">
                    {group.subGroups.map((subGroup) => {
                      const isSubSelected =
                        selectedGroupId === group.id && selectedSubGroupId === subGroup.id;
                      const subInstCount = instructions.filter(
                        (i) => i.groupId === group.id && i.subGroupId === subGroup.id
                      ).length;

                      return (
                        <div
                          key={subGroup.id}
                          onClick={() => onSelectGroup(group.id, subGroup.id)}
                          className={`group/sub relative flex items-center justify-between px-2 py-1.5 rounded-md text-xs cursor-pointer transition-colors ${
                            isSubSelected
                              ? 'bg-sky-100/70 dark:bg-sky-950/60 text-sky-900 dark:text-sky-200 font-semibold'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/40 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          {/* Active vertical blue indicator bar */}
                          {isSubSelected && (
                            <div className="absolute -left-[19px] top-1 bottom-1 w-1 bg-sky-600 rounded-r" />
                          )}

                          <div className="flex items-center gap-2 min-w-0">
                            <Folder className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                            <span className="truncate">{subGroup.name}</span>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal shrink-0">
                              ({subInstCount})
                            </span>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            {onToggleFavoriteSubGroup && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleFavoriteSubGroup(subGroup.id);
                                }}
                                className={`p-1 rounded transition-opacity cursor-pointer ${
                                  favoriteSubGroupIds.includes(subGroup.id)
                                    ? 'text-amber-500 opacity-100'
                                    : 'text-slate-400 opacity-0 group-hover/sub:opacity-100 hover:text-amber-500'
                                }`}
                                title={
                                  favoriteSubGroupIds.includes(subGroup.id)
                                    ? 'Відкріпити підпапку з Обраних'
                                    : 'Закріпити підпапку в Обрані'
                                }
                              >
                                <Star
                                  className={`w-3 h-3 ${
                                    favoriteSubGroupIds.includes(subGroup.id) ? 'fill-amber-400' : ''
                                  }`}
                                />
                              </button>
                            )}

                            {isEditMode && (
                              <div className="flex items-center opacity-0 group-hover/sub:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveMenuId(
                                      activeMenuId === subGroup.id ? null : subGroup.id
                                    );
                                  }}
                                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700 rounded"
                                >
                                  <MoreVertical className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Subgroup Menu */}
                          {isEditMode && activeMenuId === subGroup.id && (
                            <div
                              className="absolute right-2 top-7 z-20 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg py-1 w-36 text-xs text-slate-700 dark:text-slate-200"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  onOpenRenameSubGroupModal(group, subGroup);
                                }}
                                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
                              >
                                <Edit2 className="w-3.5 h-3.5 text-slate-500" />
                                Перейменувати
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  onRequestDeleteSubGroup(group, subGroup);
                                }}
                                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 text-left"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Видалити
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Tags Section */}
      <div className="p-3 border-t border-slate-200/70 dark:border-slate-800 bg-[#f8fafc] dark:bg-[#131720]">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <TagIcon className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 tracking-tight">Теги</span>
          </div>
          {selectedTagNames.length > 0 && (
            <button
              type="button"
              onClick={onClearTagFilters}
              className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
            >
              Скинути ({selectedTagNames.length})
            </button>
          )}
        </div>

        {/* Tag chips cloud */}
        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag) => {
            const isSelected = selectedTagNames.includes(tag.name);
            const style = getTagStyle(tag.color);

            return (
              <button
                key={tag.id}
                type="button"
                onClick={() => onToggleTagFilter(tag.name)}
                className={`text-xs px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer border ${
                  isSelected
                    ? `${style.bg} ${style.text} ring-2 ring-sky-500 border-sky-400 shadow-xs font-bold`
                    : `${style.bg} ${style.text} border-transparent hover:opacity-80`
                }`}
              >
                {tag.name}
              </button>
            );
          })}

          {isEditMode && (
            <button
              type="button"
              onClick={() => setIsAddingTag(!isAddingTag)}
              className="text-xs px-2 py-1 rounded-md text-slate-500 dark:text-slate-400 bg-slate-200/60 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 font-medium transition-colors cursor-pointer"
              title="Додати новий тег із кольором"
            >
              +
            </button>
          )}
        </div>

        {/* Add tag form with COLOR PICKER */}
        {isEditMode && isAddingTag && (
          <form
            onSubmit={handleCreateTagSubmit}
            className="mt-2.5 p-2 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 shadow-xs space-y-2 animate-fadeIn"
          >
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Назва тегу:
              </label>
              <input
                type="text"
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="Введіть назву..."
                autoFocus
                className="w-full px-2 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-sky-500 text-slate-800 dark:text-slate-100"
              />
            </div>

            {/* Color palette selector */}
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Колір тегу:
              </label>
              <div className="flex flex-wrap gap-1.5 items-center">
                {AVAILABLE_TAG_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedTagColor(c.id)}
                    className={`w-5 h-5 rounded-full ${c.swatch} flex items-center justify-center transition-transform cursor-pointer ${
                      selectedTagColor === c.id
                        ? 'ring-2 ring-offset-1 ring-sky-600 scale-110 shadow-xs'
                        : 'opacity-80 hover:opacity-100 hover:scale-105'
                    }`}
                    title={c.label}
                  >
                    {selectedTagColor === c.id && (
                      <Check className="w-3 h-3 text-white stroke-[3]" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setIsAddingTag(false)}
                className="px-2 py-0.5 text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer"
              >
                Скасувати
              </button>
              <button
                type="submit"
                disabled={!newTagName.trim()}
                className="px-2.5 py-0.5 bg-sky-600 text-white rounded text-xs font-semibold hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
              >
                Зберегти
              </button>
            </div>
          </form>
        )}
      </div>
    </aside>
  );
};
