import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  StickyNote,
  Plus,
  Trash2,
  Tag as TagIcon,
  Link2,
  ExternalLink,
  Search,
  X,
  Check,
  Lock,
  Folder,
  FileText,
  Clock,
  PictureInPicture2,
  ChevronDown,
  ChevronRight,
  ListChecks,
} from 'lucide-react';
import { Group, Instruction, PersonalNote, Tag, TagColor, UserProfile } from '../types';
import { getTagStyle } from '../services/storage';
import { ConfirmModal } from './ConfirmModal';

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

interface PersonalNotesWorkspaceProps {
  currentUser: UserProfile | null;
  notes: PersonalNote[];
  selectedNoteId: string | null;
  onSelectNote: (noteId: string | null) => void;
  onCreateNote: (initialAttachedInstructionId?: string) => void;
  onUpdateNote: (updatedNote: PersonalNote) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  allInstructions: Instruction[];
  groups: Group[];
  tags: Tag[];
  onCreatePersonalTag: (name: string, color: TagColor) => Promise<void>;
  selectedTagNames: string[];
  searchQuery: string;
  onClearFilters: () => void;
  onOpenAttachedInstruction: (instructionId: string, stepId?: string) => void;
  onOpenFloatingNote?: (noteId: string) => void;
}

export const PersonalNotesWorkspace: React.FC<PersonalNotesWorkspaceProps> = ({
  currentUser,
  notes,
  selectedNoteId,
  onSelectNote,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
  allInstructions,
  groups,
  tags,
  onCreatePersonalTag,
  selectedTagNames,
  searchQuery,
  onClearFilters,
  onOpenAttachedInstruction,
  onOpenFloatingNote,
}) => {
  // Filter notes by searchQuery and selectedTagNames
  const filteredNotes = useMemo(() => {
    return notes.filter((note) => {
      if (selectedTagNames.length > 0) {
        const hasAllTags = selectedTagNames.every((t) => note.tags?.includes(t));
        if (!hasAllTags) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const inTitle = (note.title || '').toLowerCase().includes(q);
        const inContent = (note.content || '').toLowerCase().includes(q);
        const inTags = (note.tags || []).some((t) => t.toLowerCase().includes(q));
        const inAttached = (note.attachedInstructionIds || []).some((instId) => {
          const inst = allInstructions.find((i) => i.id === instId);
          return inst && inst.title.toLowerCase().includes(q);
        });
        const inAttachedSteps = (note.attachedSteps || []).some((as) => {
          const inst = allInstructions.find((i) => i.id === as.instructionId);
          const step = inst?.steps.find((s) => s.id === as.stepId);
          return (
            (inst && inst.title.toLowerCase().includes(q)) ||
            (step && step.title.toLowerCase().includes(q))
          );
        });
        if (!inTitle && !inContent && !inTags && !inAttached && !inAttachedSteps) return false;
      }

      return true;
    });
  }, [notes, selectedTagNames, searchQuery, allInstructions]);

  const activeNote = useMemo(() => {
    if (!selectedNoteId) return null;
    return filteredNotes.find((n) => n.id === selectedNoteId) || null;
  }, [selectedNoteId, filteredNotes]);

  // Editor state for the active note
  const [titleDraft, setTitleDraft] = useState('');
  const [contentDraft, setContentDraft] = useState('');
  const [saveIndicator, setSaveIndicator] = useState<'saved' | 'saving' | null>(null);
  const [noteToDelete, setNoteToDelete] = useState<PersonalNote | null>(null);

  // Tag picker state
  const [isTagPickerOpen, setIsTagPickerOpen] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState<TagColor>('emerald');
  const tagPickerRef = useRef<HTMLDivElement>(null);

  // Instruction picker state
  const [isInstPickerOpen, setIsInstPickerOpen] = useState(false);
  const [instSearch, setInstSearch] = useState('');
  const [expandedInstIdInPicker, setExpandedInstIdInPicker] = useState<string | null>(null);
  const instPickerRef = useRef<HTMLDivElement>(null);

  // Auto-resize textarea ref
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (activeNote) {
      setTitleDraft(activeNote.title);
      setContentDraft(activeNote.content);
    } else {
      setTitleDraft('');
      setContentDraft('');
    }
    setIsTagPickerOpen(false);
    setIsInstPickerOpen(false);
  }, [activeNote?.id]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(220, el.scrollHeight)}px`;
  }, [contentDraft, activeNote?.id]);

  // Close popovers on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (tagPickerRef.current && !tagPickerRef.current.contains(e.target as Node)) {
        setIsTagPickerOpen(false);
      }
      if (instPickerRef.current && !instPickerRef.current.contains(e.target as Node)) {
        setIsInstPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getTagColorObj = (tagName: string) => {
    const found = tags.find((t) => t.name.toLowerCase() === tagName.toLowerCase());
    return getTagStyle(found?.color || 'slate');
  };

  const getInstructionBreadcrumb = (inst: Instruction) => {
    const group = groups.find((g) => g.id === inst.groupId);
    if (!group) return 'Без групи';
    const sub = inst.subGroupId
      ? group.subGroups.find((sg) => sg.id === inst.subGroupId)
      : undefined;
    return sub ? `${group.name} / ${sub.name}` : group.name;
  };

  const formatNow = () => {
    const now = new Date();
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()} ${pad(
      now.getHours()
    )}:${pad(now.getMinutes())}`;
  };

  // Debounced auto-save for title & content changes
  useEffect(() => {
    if (!activeNote) return;
    if (titleDraft === activeNote.title && contentDraft === activeNote.content) return;

    setSaveIndicator('saving');
    const timer = setTimeout(async () => {
      await onUpdateNote({
        ...activeNote,
        title: titleDraft.trim() || 'Нотатка без назви',
        content: contentDraft,
        updatedAt: formatNow(),
      });
      setSaveIndicator('saved');
    }, 450);

    return () => clearTimeout(timer);
  }, [titleDraft, contentDraft]);

  const handleToggleNoteTag = async (tagName: string) => {
    if (!activeNote) return;
    const currentTags = activeNote.tags || [];
    const exists = currentTags.includes(tagName);
    const nextTags = exists
      ? currentTags.filter((t) => t !== tagName)
      : [...currentTags, tagName];
    setSaveIndicator('saving');
    await onUpdateNote({
      ...activeNote,
      title: titleDraft.trim() || activeNote.title || 'Нотатка без назви',
      content: contentDraft,
      tags: nextTags,
      updatedAt: formatNow(),
    });
    setSaveIndicator('saved');
  };

  const handleCreateAndAssignTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNote) return;
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    await onCreatePersonalTag(trimmed, newTagColor);
    const currentTags = activeNote.tags || [];
    if (!currentTags.includes(trimmed)) {
      await onUpdateNote({
        ...activeNote,
        title: titleDraft.trim() || activeNote.title || 'Нотатка без назви',
        content: contentDraft,
        tags: [...currentTags, trimmed],
        updatedAt: formatNow(),
      });
    }
    setNewTagName('');
    setSaveIndicator('saved');
  };

  const handleToggleAttachInstruction = async (instructionId: string) => {
    if (!activeNote) return;
    const currentIds = activeNote.attachedInstructionIds || [];
    const exists = currentIds.includes(instructionId);
    const nextIds = exists
      ? currentIds.filter((id) => id !== instructionId)
      : [...currentIds, instructionId];
    setSaveIndicator('saving');
    await onUpdateNote({
      ...activeNote,
      title: titleDraft.trim() || activeNote.title || 'Нотатка без назви',
      content: contentDraft,
      attachedInstructionIds: nextIds,
      updatedAt: formatNow(),
    });
    setSaveIndicator('saved');
  };

  const handleToggleAttachStep = async (instructionId: string, stepId: string) => {
    if (!activeNote) return;
    const currentSteps = activeNote.attachedSteps || [];
    const exists = currentSteps.some(
      (s) => s.instructionId === instructionId && s.stepId === stepId
    );
    const nextSteps = exists
      ? currentSteps.filter(
          (s) => !(s.instructionId === instructionId && s.stepId === stepId)
        )
      : [...currentSteps, { instructionId, stepId }];
    setSaveIndicator('saving');
    await onUpdateNote({
      ...activeNote,
      title: titleDraft.trim() || activeNote.title || 'Нотатка без назви',
      content: contentDraft,
      attachedSteps: nextSteps,
      updatedAt: formatNow(),
    });
    setSaveIndicator('saved');
  };

  const pickerFilteredInstructions = useMemo(() => {
    const q = instSearch.trim().toLowerCase();
    if (!q) return allInstructions;
    return allInstructions.filter((inst) => {
      const inTitle = inst.title.toLowerCase().includes(q);
      const inPath = getInstructionBreadcrumb(inst).toLowerCase().includes(q);
      const inTags = (inst.tags || []).some((t) => t.toLowerCase().includes(q));
      const inSteps = (inst.steps || []).some((s) => s.title.toLowerCase().includes(q));
      return inTitle || inPath || inTags || inSteps;
    });
  }, [allInstructions, instSearch, groups]);

  const hasActiveFilters = Boolean(searchQuery.trim() || selectedTagNames.length > 0);

  return (
    <>
      {/* Column 2: Personal Notes List */}
      <section className="w-80 min-w-[300px] max-w-[340px] h-full bg-[#f8fafc] dark:bg-[#131720] border-r border-slate-200/90 dark:border-slate-800 flex flex-col select-none text-slate-800 dark:text-slate-200 transition-colors duration-150">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 space-y-2 bg-[#f8fafc] dark:bg-[#131720]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <StickyNote className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                    Особисті нотатки
                  </h2>
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {filteredNotes.length}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                  <Lock className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">
                    Лише для: {currentUser?.name || 'Поточний профіль'}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onCreateNote()}
              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-xs font-bold rounded-lg shadow-2xs transition-colors cursor-pointer flex items-center gap-1 shrink-0"
              title="Створити нову особисту нотатку"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Нова</span>
            </button>
          </div>

          {hasActiveFilters && (
            <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
              <span className="text-slate-500 dark:text-slate-400 truncate">
                Фільтр активний ({filteredNotes.length} з {notes.length})
              </span>
              <button
                type="button"
                onClick={onClearFilters}
                className="text-sky-600 dark:text-sky-400 hover:underline font-semibold cursor-pointer shrink-0"
              >
                Скинути
              </button>
            </div>
          )}
        </div>

        {/* Notes Cards List */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {filteredNotes.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 dark:text-slate-500">
              <StickyNote className="w-9 h-9 mb-2 text-emerald-500/50" />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {notes.length === 0
                  ? 'У вас ще немає особистих нотаток'
                  : 'За вибраними фільтрами нотаток не знайдено'}
              </p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mb-3">
                Особисті нотатки бачите лише ви — вони не потрапляють у загальну бібліотеку інструкцій.
              </p>
              {notes.length === 0 ? (
                <button
                  type="button"
                  onClick={() => onCreateNote()}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-2xs cursor-pointer flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Створити першу нотатку</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClearFilters}
                  className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Скинути фільтри
                </button>
              )}
            </div>
          ) : (
            filteredNotes.map((note) => {
              const isSelected = note.id === activeNote?.id;
              const attachedCount = (note.attachedInstructionIds || []).length;
              const attachedStepsCount = (note.attachedSteps || []).length;
              return (
                <div
                  key={note.id}
                  onClick={() => onSelectNote(note.id)}
                  className={`p-3 rounded-xl border transition-all cursor-pointer space-y-2 ${
                    isSelected
                      ? 'bg-white dark:bg-[#1a202c] border-emerald-500 dark:border-emerald-600 shadow-xs ring-1 ring-emerald-500/40'
                      : 'bg-white dark:bg-[#1a202c] border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug">
                      {note.title || 'Нотатка без назви'}
                    </h3>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {onOpenFloatingNote && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenFloatingNote(note.id);
                          }}
                          className="p-1 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          title="Відкрити як плаваюче вікно (поверх вікон та поза межами додатку)"
                        >
                          <PictureInPicture2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setNoteToDelete(note);
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                        title="Видалити нотатку"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {note.content && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {note.content}
                    </p>
                  )}

                  {/* Tags & Attached instructions / steps badges */}
                  {((note.tags && note.tags.length > 0) ||
                    attachedCount > 0 ||
                    attachedStepsCount > 0) && (
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      {attachedCount > 0 && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-100 dark:bg-sky-950/70 text-sky-800 dark:text-sky-300">
                          <Link2 className="w-2.5 h-2.5" />
                          <span>{attachedCount} інстр.</span>
                        </span>
                      )}
                      {attachedStepsCount > 0 && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300">
                          <ListChecks className="w-2.5 h-2.5" />
                          <span>{attachedStepsCount} етап.</span>
                        </span>
                      )}
                      {(note.tags || []).map((tName) => {
                        const style = getTagColorObj(tName);
                        return (
                          <span
                            key={tName}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${style.bg} ${style.text}`}
                          >
                            {tName}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 pt-0.5">
                    <span className="flex items-center gap-1">
                      <Clock className="w-2.5 h-2.5" />
                      <span>{note.updatedAt || note.createdAt}</span>
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Column 3: Active Personal Note Editor */}
      {activeNote ? (
        <main className="flex-1 h-full overflow-y-auto bg-white dark:bg-[#0f131a] p-6 transition-colors duration-150">
          <div className="max-w-4xl mx-auto space-y-5">
            {/* Top Privacy & Actions Bar */}
            <div className="flex items-center justify-between gap-3 flex-wrap p-3 rounded-xl bg-[#f8fafc] dark:bg-[#131720] border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  <strong>Особиста нотатка ({currentUser?.name})</strong> — зберігається лише у вашому профілі та не потрапляє в загальну бібліотеку.
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {saveIndicator === 'saving' && (
                  <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                    Збереження...
                  </span>
                )}
                {saveIndicator === 'saved' && (
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    <span>Збережено</span>
                  </span>
                )}
                {onOpenFloatingNote && (
                  <button
                    type="button"
                    onClick={() => onOpenFloatingNote(activeNote.id)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                    title="Відкрити цю нотатку як окреме плаваюче вікно (працює поза межами додатку і коли додаток згорнутий)"
                  >
                    <PictureInPicture2 className="w-3.5 h-3.5" />
                    <span>Плаваюче вікно</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNoteToDelete(activeNote)}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1a202c] hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Видалити</span>
                </button>
              </div>
            </div>

            {/* Main Note Card */}
            <div className="bg-[#f8fafc] dark:bg-[#131720] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-6 space-y-5">
              {/* Note Title */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
                  Назва особистої нотатки
                </label>
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  placeholder="Введіть заголовок нотатки..."
                  className="w-full px-3.5 py-2.5 text-base font-bold bg-white dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                />
              </div>

              {/* Note Tags Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                    <TagIcon className="w-3.5 h-3.5" />
                    <span>Теги нотатки</span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(activeNote.tags || []).map((tName) => {
                    const style = getTagColorObj(tName);
                    return (
                      <span
                        key={tName}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${style.bg} ${style.text}`}
                      >
                        <span>{tName}</span>
                        <button
                          type="button"
                          onClick={() => handleToggleNoteTag(tName)}
                          className="hover:opacity-75 cursor-pointer"
                          title="Прибрати тег з нотатки"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    );
                  })}

                  {/* Add Tag Popover Trigger */}
                  <div className="relative" ref={tagPickerRef}>
                    <button
                      type="button"
                      onClick={() => setIsTagPickerOpen((prev) => !prev)}
                      className="px-2.5 py-1 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-400 flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Додати тег</span>
                    </button>

                    {isTagPickerOpen && (
                      <div className="absolute left-0 top-9 z-30 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-3 space-y-3 animate-fadeIn">
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          Виберіть тег для нотатки:
                        </div>
                        <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                          {tags.map((t) => {
                            const assigned = (activeNote.tags || []).includes(t.name);
                            const style = getTagStyle(t.color);
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => handleToggleNoteTag(t.name)}
                                className={`px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer transition-all ${
                                  assigned
                                    ? `${style.bg} ${style.text} ring-2 ring-emerald-500 font-bold`
                                    : `${style.bg} ${style.text} opacity-80 hover:opacity-100`
                                }`}
                              >
                                <span>{t.name}</span>
                                {assigned && <Check className="w-3 h-3" />}
                              </button>
                            );
                          })}
                        </div>

                        {/* Create personal tag inline */}
                        <form
                          onSubmit={handleCreateAndAssignTag}
                          className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2"
                        >
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            Або створіть власний тег:
                          </div>
                          <input
                            type="text"
                            value={newTagName}
                            onChange={(e) => setNewTagName(e.target.value)}
                            placeholder="Назва нового тегу..."
                            className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1">
                              {AVAILABLE_TAG_COLORS.map((c) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => setNewTagColor(c.id)}
                                  className={`w-4 h-4 rounded-full ${c.swatch} cursor-pointer ${
                                    newTagColor === c.id ? 'ring-2 ring-offset-1 ring-emerald-500' : 'opacity-70'
                                  }`}
                                  title={c.label}
                                />
                              ))}
                            </div>
                            <button
                              type="submit"
                              disabled={!newTagName.trim()}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              Додати
                            </button>
                          </div>
                        </form>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Attached Instructions & Steps Section */}
              <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-sky-500" />
                    <span>
                      Прикріплені інструкції та етапи (
                      {(activeNote.attachedInstructionIds || []).length +
                        (activeNote.attachedSteps || []).length}
                      )
                    </span>
                  </span>

                  {/* Attach Instruction or Step Dropdown Picker */}
                  <div className="relative" ref={instPickerRef}>
                    <button
                      type="button"
                      onClick={() => {
                        setInstSearch('');
                        setIsInstPickerOpen((prev) => !prev);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Прикріпити інструкцію або етап</span>
                    </button>

                    {isInstPickerOpen && (
                      <div className="absolute right-0 top-10 z-30 w-80 sm:w-[430px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-3 space-y-2.5 animate-fadeIn">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            value={instSearch}
                            onChange={(e) => setInstSearch(e.target.value)}
                            placeholder="Пошук інструкції або етапу..."
                            autoFocus
                            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                          />
                        </div>

                        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                          {pickerFilteredInstructions.length === 0 ? (
                            <div className="py-4 text-center text-xs text-slate-400">
                              Інструкцій не знайдено
                            </div>
                          ) : (
                            pickerFilteredInstructions.map((inst) => {
                              const isInstAttached = (
                                activeNote.attachedInstructionIds || []
                              ).includes(inst.id);
                              const attachedStepsForInst = (activeNote.attachedSteps || []).filter(
                                (s) => s.instructionId === inst.id
                              );
                              const isExpanded =
                                expandedInstIdInPicker === inst.id || Boolean(instSearch.trim());
                              return (
                                <div key={inst.id} className="py-1.5 space-y-1">
                                  <div className="flex items-center justify-between gap-1.5 px-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedInstIdInPicker(
                                          expandedInstIdInPicker === inst.id ? null : inst.id
                                        )
                                      }
                                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer shrink-0"
                                      title="Показати етапи інструкції"
                                    >
                                      {isExpanded ? (
                                        <ChevronDown className="w-3.5 h-3.5" />
                                      ) : (
                                        <ChevronRight className="w-3.5 h-3.5" />
                                      )}
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleToggleAttachInstruction(inst.id)}
                                      className={`flex-1 min-w-0 text-left px-1.5 py-1 rounded-lg flex items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer ${
                                        isInstAttached
                                          ? 'bg-sky-50/70 dark:bg-sky-950/40 font-semibold text-sky-700 dark:text-sky-300'
                                          : 'text-slate-700 dark:text-slate-200'
                                      }`}
                                    >
                                      <div className="min-w-0">
                                        <div className="truncate font-semibold">{inst.title}</div>
                                        <div className="text-[10px] text-slate-400 truncate flex items-center gap-1">
                                          <Folder className="w-2.5 h-2.5 shrink-0" />
                                          <span>{getInstructionBreadcrumb(inst)}</span>
                                          {attachedStepsForInst.length > 0 && (
                                            <span className="text-indigo-500 font-bold">
                                              • Етапів: {attachedStepsForInst.length}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                      <span
                                        className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                          isInstAttached
                                            ? 'bg-sky-600 text-white'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
                                        }`}
                                      >
                                        {isInstAttached ? '✓ Інструкція' : '+ Інструкція'}
                                      </span>
                                    </button>
                                  </div>

                                  {/* Steps list inside instruction */}
                                  {isExpanded && inst.steps && inst.steps.length > 0 && (
                                    <div className="pl-7 pr-2 space-y-1 pt-0.5">
                                      {inst.steps.map((step, sIdx) => {
                                        const isStepAttached = attachedStepsForInst.some(
                                          (s) => s.stepId === step.id
                                        );
                                        return (
                                          <button
                                            key={step.id}
                                            type="button"
                                            onClick={() => handleToggleAttachStep(inst.id, step.id)}
                                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer border ${
                                              isStepAttached
                                                ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-300 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200 font-semibold'
                                                : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                            }`}
                                          >
                                            <span className="truncate">
                                              <strong>Етап {sIdx + 1}:</strong>{' '}
                                              {step.title || `Етап ${sIdx + 1}`}
                                            </span>
                                            <span
                                              className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                                                isStepAttached
                                                  ? 'bg-indigo-600 text-white'
                                                  : 'border border-slate-300 dark:border-slate-600'
                                              }`}
                                            >
                                              {isStepAttached && <Check className="w-3 h-3" />}
                                            </span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Attached Instructions & Steps Cards */}
                {(activeNote.attachedInstructionIds || []).length === 0 &&
                (activeNote.attachedSteps || []).length === 0 ? (
                  <div className="p-3.5 rounded-xl bg-white dark:bg-[#1a202c] border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-400 dark:text-slate-500 text-center">
                    До цієї нотатки ще не прикріплено жодної інструкції чи етапу. Натисніть «Прикріпити інструкцію або етап», щоб прив’язати нотатку до інструкції або конкретного етапу.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(activeNote.attachedInstructionIds || []).map((instId) => {
                      const inst = allInstructions.find((i) => i.id === instId);
                      if (!inst) {
                        return (
                          <div
                            key={instId}
                            className="p-3 rounded-xl bg-white dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs text-slate-400"
                          >
                            <span>Інструкцію було видалено з бібліотеки</span>
                            <button
                              type="button"
                              onClick={() => handleToggleAttachInstruction(instId)}
                              className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      }
                      return (
                        <div
                          key={`inst-${inst.id}`}
                          className="p-3 rounded-xl bg-white dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-2.5 group"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                              <FileText className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              <span className="truncate">{inst.title}</span>
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                              <Folder className="w-3 h-3 shrink-0" />
                              <span className="truncate">{getInstructionBreadcrumb(inst)}</span>
                            </div>
                            <div className="pt-1">
                              <button
                                type="button"
                                onClick={() => onOpenAttachedInstruction(inst.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                              >
                                <span>Відкрити інструкцію</span>
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleToggleAttachInstruction(inst.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
                            title="Відкріпити інструкцію від нотатки"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}

                    {(activeNote.attachedSteps || []).map((as) => {
                      const inst = allInstructions.find((i) => i.id === as.instructionId);
                      const stepIdx = inst
                        ? inst.steps.findIndex((s) => s.id === as.stepId)
                        : -1;
                      const step = stepIdx >= 0 && inst ? inst.steps[stepIdx] : null;
                      if (!inst || !step) {
                        return (
                          <div
                            key={`step-${as.instructionId}-${as.stepId}`}
                            className="p-3 rounded-xl bg-white dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs text-slate-400"
                          >
                            <span>Етап інструкції було видалено</span>
                            <button
                              type="button"
                              onClick={() => handleToggleAttachStep(as.instructionId, as.stepId)}
                              className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      }
                      return (
                        <div
                          key={`step-${inst.id}-${step.id}`}
                          className="p-3 rounded-xl bg-white dark:bg-[#1a202c] border border-indigo-200 dark:border-indigo-900/70 flex items-start justify-between gap-2.5 group"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                              <ListChecks className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                              <span className="truncate">
                                Етап {stepIdx + 1}: {step.title || `Етап ${stepIdx + 1}`}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                              <FileText className="w-3 h-3 shrink-0" />
                              <span className="truncate">{inst.title}</span>
                            </div>
                            <div className="pt-1">
                              <button
                                type="button"
                                onClick={() => onOpenAttachedInstruction(inst.id, step.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                              >
                                <span>Відкрити цей етап</span>
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleToggleAttachStep(inst.id, step.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
                            title="Відкріпити етап від нотатки"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Note Body Content */}
              <div className="space-y-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Текст особистої нотатки
                </label>
                <textarea
                  ref={textareaRef}
                  value={contentDraft}
                  onChange={(e) => setContentDraft(e.target.value)}
                  placeholder="Запишіть сюди важливі деталі, коментарі, власні підказки або чек-лист..."
                  rows={8}
                  className="w-full p-3.5 text-sm leading-relaxed bg-white dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 resize-none overflow-hidden"
                />
              </div>
            </div>
          </div>
        </main>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center p-8 bg-white dark:bg-[#0f131a] text-slate-400 dark:text-slate-500 text-center">
          <StickyNote className="w-10 h-10 mb-3 text-emerald-500/60" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Не вибрано жодної особистої нотатки
          </p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mb-4 max-w-sm">
            Виберіть нотатку зі списку ліворуч або створіть нову. До нотаток можна прикріплювати робочі інструкції та призначати теги.
          </p>
          <button
            type="button"
            onClick={() => onCreateNote()}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Створити особисту нотатку</span>
          </button>
        </div>
      )}

      {/* Styled Delete Note Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(noteToDelete)}
        title="Видалити особисту нотатку?"
        message={
          noteToDelete
            ? `Ви дійсно бажаєте видалити особисту нотатку «${noteToDelete.title || 'Без назви'}»?`
            : ''
        }
        confirmLabel="Видалити"
        cancelLabel="Скасувати"
        isDestructive={true}
        onConfirm={async () => {
          if (!noteToDelete) return;
          const targetId = noteToDelete.id;
          setNoteToDelete(null);
          await onDeleteNote(targetId);
        }}
        onCancel={() => setNoteToDelete(null)}
      />
    </>
  );
};
