import React, { useState } from 'react';
import {
  Filter,
  Paperclip,
  Image as ImageIcon,
  Plus,
  AlertTriangle,
  Star,
  Folder,
  Clock,
} from 'lucide-react';
import { Group, Instruction, Tag } from '../types';
import {
  getConfiguredValidityMonths,
  getInstructionExpiredStatus,
  getTagStyle,
} from '../services/storage';
import { SidebarFilterMode } from './Sidebar';

interface InstructionListProps {
  instructions: Instruction[];
  allInstructionsCount: number;
  expiredInstructionsCount?: number;
  showOnlyExpired?: boolean;
  onToggleExpiredFilter?: () => void;
  filterMode?: SidebarFilterMode;
  favoriteGroupIds?: string[];
  favoriteSubGroupIds?: string[];
  favoriteInstructionIds?: string[];
  recentViewedMap?: Record<string, string>;
  onToggleFavoriteInstruction?: (instructionId: string) => void;
  onToggleFavoriteGroup?: (groupId: string) => void;
  onToggleFavoriteSubGroup?: (subGroupId: string) => void;
  onSelectGroup?: (groupId: string | null, subGroupId?: string | null) => void;
  selectedInstructionId: string | null;
  selectedGroupId: string | null;
  selectedSubGroupId: string | null;
  groups: Group[];
  tags: Tag[];
  selectedTagNames: string[];
  searchQuery: string;
  onSelectInstruction: (instruction: Instruction) => void;
  onCreateNewInstruction: () => void;
  onClearFilters: () => void;
}

export const InstructionList: React.FC<InstructionListProps> = ({
  instructions,
  allInstructionsCount,
  expiredInstructionsCount = 0,
  showOnlyExpired = false,
  onToggleExpiredFilter,
  filterMode = 'normal',
  favoriteGroupIds = [],
  favoriteSubGroupIds = [],
  favoriteInstructionIds = [],
  recentViewedMap = {},
  onToggleFavoriteInstruction,
  onToggleFavoriteGroup,
  onToggleFavoriteSubGroup,
  onSelectGroup,
  selectedInstructionId,
  selectedGroupId,
  selectedSubGroupId,
  groups,
  tags,
  selectedTagNames,
  searchQuery,
  onSelectInstruction,
  onCreateNewInstruction,
  onClearFilters,
}) => {
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);

  // Compute title of current group view
  const currentGroup = groups.find((g) => g.id === selectedGroupId);
  const currentSubGroup = currentGroup?.subGroups.find((sg) => sg.id === selectedSubGroupId);

  const getHeaderTitle = () => {
    if (showOnlyExpired) return 'Потребують підтвердження';
    if (filterMode === 'favorites') return 'Обрані (Закріплені)';
    if (filterMode === 'recent') return 'Нещодавно переглянуті';
    if (currentSubGroup) return currentSubGroup.name;
    if (currentGroup) return currentGroup.name;
    if (searchQuery) return `Результати пошуку: «${searchQuery}»`;
    if (selectedTagNames.length > 0) return `Фільтр за тегами: ${selectedTagNames.join(', ')}`;
    return 'Всі інструкції';
  };

  const hasActiveFilters =
    !!searchQuery ||
    selectedTagNames.length > 0 ||
    !!selectedGroupId ||
    showOnlyExpired ||
    filterMode !== 'normal';

  const pinnedGroups = groups.filter((g) => favoriteGroupIds.includes(g.id));
  const pinnedSubGroups = groups.flatMap((g) =>
    (g.subGroups || [])
      .filter((sg) => favoriteSubGroupIds.includes(sg.id))
      .map((sg) => ({ ...sg, parentGroupName: g.name }))
  );

  return (
    <section className="w-80 min-w-[300px] max-w-[340px] h-full bg-[#f8fafc] dark:bg-[#131720] border-r border-slate-200/90 dark:border-slate-800 flex flex-col select-none text-slate-800 dark:text-slate-200 transition-colors duration-150">
      {/* Top Header */}
      <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 bg-[#f8fafc] dark:bg-[#131720]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
              {getHeaderTitle()}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">
              ({instructions.length})
            </span>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setFilterMenuOpen(!filterMenuOpen)}
              className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                hasActiveFilters
                  ? 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-800'
                  : 'bg-white dark:bg-[#1a202c] text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Фільтри списку"
            >
              <Filter className="w-3.5 h-3.5" />
            </button>

            {filterMenuOpen && (
              <div className="absolute right-0 top-8 z-30 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg p-3 text-xs space-y-2 animate-fadeIn">
                <div className="flex items-center justify-between font-semibold text-slate-700 dark:text-slate-200 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span>Фільтри та сортування</span>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        onClearFilters();
                        setFilterMenuOpen(false);
                      }}
                      className="text-sky-600 dark:text-sky-400 hover:underline text-[11px]"
                    >
                      Скинути все
                    </button>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Всього в базі: <strong className="text-slate-800 dark:text-slate-200">{allInstructionsCount}</strong> інструкцій
                </div>
                {onToggleExpiredFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleExpiredFilter();
                      setFilterMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      showOnlyExpired
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800 hover:bg-rose-100'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Прострочені (&gt; {getConfiguredValidityMonths()} міс.)</span>
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900/80 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                      {expiredInstructionsCount}
                    </span>
                  </button>
                )}
                {selectedTagNames.length > 0 && (
                  <div>
                    <span className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                      Активні теги:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {selectedTagNames.map((t) => (
                        <span
                          key={t}
                          className="bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800 px-1.5 py-0.5 rounded text-[10px]"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Instructions list */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {/* Pinned Folders & Subfolders section when in 'favorites' mode */}
        {filterMode === 'favorites' && (pinnedGroups.length > 0 || pinnedSubGroups.length > 0) && (
          <div className="p-2.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/60 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900 dark:text-amber-300">
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
              <span>Закріплені папки та підпапки:</span>
            </div>
            <div className="space-y-1">
              {pinnedGroups.map((g) => (
                <div
                  key={g.id}
                  onClick={() => onSelectGroup?.(g.id, null)}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-200/70 dark:border-amber-800/50 hover:border-amber-400 text-xs cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100 truncate">
                    <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="truncate">{g.name}</span>
                  </span>
                  {onToggleFavoriteGroup && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavoriteGroup(g.id);
                      }}
                      className="text-amber-500 hover:text-amber-600 p-0.5 cursor-pointer"
                      title="Відкріпити папку"
                    >
                      <Star className="w-3.5 h-3.5 fill-amber-400" />
                    </button>
                  )}
                </div>
              ))}
              {pinnedSubGroups.map((sg) => (
                <div
                  key={sg.id}
                  onClick={() => onSelectGroup?.(sg.parentGroupId, sg.id)}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-200/70 dark:border-amber-800/50 hover:border-amber-400 text-xs cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100 truncate">
                    <Folder className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    <span className="truncate">
                      {sg.parentGroupName} &gt; {sg.name}
                    </span>
                  </span>
                  {onToggleFavoriteSubGroup && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavoriteSubGroup(sg.id);
                      }}
                      className="text-amber-500 hover:text-amber-600 p-0.5 cursor-pointer"
                      title="Відкріпити підпапку"
                    >
                      <Star className="w-3.5 h-3.5 fill-amber-400" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {instructions.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
              <Filter className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Інструкцій не знайдено
              </p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                Спробуйте змінити пошуковий запит, очистити фільтри або створити нову інструкцію.
              </p>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="text-xs text-sky-600 dark:text-sky-400 hover:underline font-medium cursor-pointer"
              >
                Показати всі інструкції
              </button>
            )}
            <button
              type="button"
              onClick={onCreateNewInstruction}
              className="mt-2 flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 text-white rounded-lg text-xs font-medium hover:bg-sky-700 shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Створити нову
            </button>
          </div>
        ) : (
          instructions.map((inst) => {
            const isSelected = inst.id === selectedInstructionId;
            const expStatus = getInstructionExpiredStatus(inst);

            // Count attachments and photos
            const photoCount =
              inst.steps?.reduce((acc, s) => acc + (s.photos?.length || 0), 0) || 0;
            const fileCount =
              inst.steps?.reduce((acc, s) => acc + (s.files?.length || 0), 0) || 0;

            return (
              <div
                key={inst.id}
                onClick={() => onSelectInstruction(inst)}
                className={`relative p-3.5 rounded-xl border transition-all cursor-pointer select-none ${
                  isSelected
                    ? 'bg-sky-50/70 dark:bg-sky-950/40 border-sky-500 shadow-xs ring-1 ring-sky-500'
                    : expStatus.isExpired
                      ? 'bg-rose-50/30 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800/80 hover:border-rose-400'
                      : 'bg-white dark:bg-[#181d27] border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-2xs'
                }`}
              >
                {/* Title + Favorite Star */}
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2 flex-1">
                    {inst.title}
                  </h3>
                  {onToggleFavoriteInstruction && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavoriteInstruction(inst.id);
                      }}
                      className={`p-1 -mr-1 -mt-1 rounded-md transition-colors cursor-pointer shrink-0 ${
                        favoriteInstructionIds.includes(inst.id)
                          ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                          : 'text-slate-300 dark:text-slate-600 hover:text-amber-500'
                      }`}
                      title={
                        favoriteInstructionIds.includes(inst.id)
                          ? 'Відкріпити з Обраних'
                          : 'Закріпити інструкцію в Обрані'
                      }
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${
                          favoriteInstructionIds.includes(inst.id) ? 'fill-amber-400' : ''
                        }`}
                      />
                    </button>
                  )}
                </div>

                {/* Date & Expired Badge */}
                <div className="flex items-center justify-between gap-1.5 mb-2.5 flex-wrap">
                  <div className="text-[11px] text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                    {filterMode === 'recent' && recentViewedMap[inst.id] ? (
                      <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-medium">
                        <Clock className="w-3 h-3" />
                        Переглянуто: {recentViewedMap[inst.id]}
                      </span>
                    ) : (
                      <span>{inst.updatedAt || inst.createdAt}</span>
                    )}
                  </div>
                  {expStatus.isExpired && (
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[10px] font-bold"
                      title="Минуло більше 6 місяців — потребує підтвердження актуальності"
                    >
                      <AlertTriangle className="w-3 h-3 text-rose-600 shrink-0" />
                      <span>Підтвердити актуальність</span>
                    </span>
                  )}
                </div>

                {/* Footer: Tags on left, attachments count icons on right */}
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                  {/* Tags */}
                  <div className="flex flex-wrap gap-1 min-w-0">
                    {inst.tags?.slice(0, 3).map((tagName) => {
                      const tagObj = tags.find((t) => t.name === tagName);
                      const style = getTagStyle(tagObj?.color);
                      return (
                        <span
                          key={tagName}
                          className={`text-[10px] px-2 py-0.5 rounded-md font-medium truncate ${style.bg} ${style.text}`}
                        >
                          {tagName}
                        </span>
                      );
                    })}
                    {inst.tags?.length > 3 && (
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 px-1 py-0.5">
                        +{inst.tags.length - 3}
                      </span>
                    )}
                  </div>

                  {/* Attachment indicators */}
                  <div className="flex items-center gap-1.5 text-slate-400 dark:text-slate-500 shrink-0">
                    {fileCount > 0 && (
                      <span
                        className="flex items-center gap-0.5 text-[10px] font-medium"
                        title={`${fileCount} прикріплених файлів`}
                      >
                        <Paperclip className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                        {fileCount > 1 && <span>{fileCount}</span>}
                      </span>
                    )}
                    {photoCount > 0 && (
                      <span
                        className="flex items-center gap-0.5 text-[10px] font-medium"
                        title={`${photoCount} фотографій`}
                      >
                        <ImageIcon className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                        {photoCount > 1 && <span>{photoCount}</span>}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
