import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  StickyNote,
  Pin,
  Minus,
  X,
  Check,
  Tag as TagIcon,
  Link2,
  ExternalLink,
  Plus,
  Search,
  Folder,
  FileText,
  ListChecks,
} from 'lucide-react';
import { Group, Instruction, PersonalNote, Tag, UserProfile } from '../types';
import { api } from '../services/api';
import { getTagStyle } from '../services/storage';

interface FloatingNoteWindowProps {
  noteId: string;
  userId: string;
}

export const FloatingNoteWindow: React.FC<FloatingNoteWindowProps> = ({ noteId, userId }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [note, setNote] = useState<PersonalNote | null>(null);
  const [instructions, setInstructions] = useState<Instruction[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [libraryTags, setLibraryTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(true);

  const [titleDraft, setTitleDraft] = useState('');
  const [contentDraft, setContentDraft] = useState('');
  const [saveIndicator, setSaveIndicator] = useState<'saved' | 'saving' | null>(null);
  const [alwaysOnTop, setAlwaysOnTop] = useState(true);

  const [isTagPickerOpen, setIsTagPickerOpen] = useState(false);
  const [isInstPickerOpen, setIsInstPickerOpen] = useState(false);
  const [instSearch, setInstSearch] = useState('');

  const tagPickerRef = useRef<HTMLDivElement>(null);
  const instPickerRef = useRef<HTMLDivElement>(null);
  const isDirtyRef = useRef(false);

  // Sync theme ('light' | 'dark' | 'black') from localStorage and live storage events
  const applyThemeFromStorage = () => {
    const saved = localStorage.getItem('w_inst_theme') || 'light';
    if (saved === 'black') {
      document.documentElement.classList.add('dark', 'theme-black');
    } else if (saved === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('theme-black');
    } else {
      document.documentElement.classList.remove('dark', 'theme-black');
    }
  };

  const loadData = async (preserveDraftIfDirty = false) => {
    try {
      const [users, lib] = await Promise.all([api.getUsers(), api.getLibrary()]);
      setInstructions(lib.instructions || []);
      setGroups(lib.groups || []);
      setLibraryTags(lib.tags || []);

      const foundUser = users.find((u) => u.id === userId) || users[0] || null;
      setUser(foundUser);
      const foundNote = (foundUser?.personalNotes || []).find((n) => n.id === noteId) || null;
      setNote(foundNote);
      if (foundNote && (!preserveDraftIfDirty || !isDirtyRef.current)) {
        setTitleDraft(foundNote.title);
        setContentDraft(foundNote.content);
      }
    } catch (err) {
      console.error('Failed to load floating note data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    applyThemeFromStorage();
    loadData(false);

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'w_inst_theme') {
        applyThemeFromStorage();
      }
    };
    window.addEventListener('storage', onStorage);

    const unsubUsers = window.desktop?.onUsersUpdated(() => {
      loadData(true);
    });

    return () => {
      window.removeEventListener('storage', onStorage);
      unsubUsers?.();
    };
  }, [noteId, userId]);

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

  const combinedTags = useMemo(() => {
    const personal = user?.personalTags || [];
    const existingNames = new Set(libraryTags.map((t) => t.name.toLowerCase()));
    const extra = personal.filter((pt) => !existingNames.has(pt.name.toLowerCase()));
    return [...libraryTags, ...extra];
  }, [libraryTags, user?.personalTags]);

  const getTagColorObj = (tagName: string) => {
    const found = combinedTags.find((t) => t.name.toLowerCase() === tagName.toLowerCase());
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

  const persistUpdatedNote = async (updatedNote: PersonalNote) => {
    if (!user) return;
    setSaveIndicator('saving');
    try {
      const freshUsers = await api.getUsers();
      const freshUser = freshUsers.find((u) => u.id === user.id) || user;
      const nextNotes = (freshUser.personalNotes || []).map((n) =>
        n.id === updatedNote.id ? updatedNote : n
      );
      const savedUser = await api.updateUserPreferences({
        userId: user.id,
        personalNotes: nextNotes,
      });
      setUser(savedUser);
      setNote(updatedNote);
      isDirtyRef.current = false;
      setSaveIndicator('saved');
    } catch {
      setSaveIndicator(null);
    }
  };

  // Debounced auto-save for title and content
  useEffect(() => {
    if (!note || !user) return;
    if (titleDraft === note.title && contentDraft === note.content) return;

    isDirtyRef.current = true;
    setSaveIndicator('saving');
    const timer = setTimeout(() => {
      persistUpdatedNote({
        ...note,
        title: titleDraft.trim() || 'Нотатка без назви',
        content: contentDraft,
        updatedAt: formatNow(),
      });
    }, 400);

    return () => clearTimeout(timer);
  }, [titleDraft, contentDraft]);

  const handleToggleTag = async (tagName: string) => {
    if (!note) return;
    const current = note.tags || [];
    const nextTags = current.includes(tagName)
      ? current.filter((t) => t !== tagName)
      : [...current, tagName];
    await persistUpdatedNote({
      ...note,
      title: titleDraft.trim() || note.title || 'Нотатка без назви',
      content: contentDraft,
      tags: nextTags,
      updatedAt: formatNow(),
    });
  };

  const handleToggleAttachedInstruction = async (instId: string) => {
    if (!note) return;
    const current = note.attachedInstructionIds || [];
    const nextIds = current.includes(instId)
      ? current.filter((id) => id !== instId)
      : [...current, instId];
    await persistUpdatedNote({
      ...note,
      title: titleDraft.trim() || note.title || 'Нотатка без назви',
      content: contentDraft,
      attachedInstructionIds: nextIds,
      updatedAt: formatNow(),
    });
  };

  const handleToggleAttachedStep = async (instructionId: string, stepId: string) => {
    if (!note) return;
    const currentSteps = note.attachedSteps || [];
    const exists = currentSteps.some(
      (s) => s.instructionId === instructionId && s.stepId === stepId
    );
    const nextSteps = exists
      ? currentSteps.filter(
          (s) => !(s.instructionId === instructionId && s.stepId === stepId)
        )
      : [...currentSteps, { instructionId, stepId }];
    await persistUpdatedNote({
      ...note,
      title: titleDraft.trim() || note.title || 'Нотатка без назви',
      content: contentDraft,
      attachedSteps: nextSteps,
      updatedAt: formatNow(),
    });
  };

  const handleToggleAlwaysOnTop = async () => {
    const next = !alwaysOnTop;
    setAlwaysOnTop(next);
    if (window.desktop) {
      const actual = await window.desktop.floatingNoteSetAlwaysOnTop(next);
      setAlwaysOnTop(actual);
    }
  };

  const filteredPickerInstructions = useMemo(() => {
    const q = instSearch.trim().toLowerCase();
    if (!q) return instructions;
    return instructions.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        getInstructionBreadcrumb(i).toLowerCase().includes(q)
    );
  }, [instructions, instSearch, groups]);

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-white dark:bg-[#0f131a] text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 select-none">
      {/* Draggable Floating Window Header */}
      <div
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
        className="h-9 min-h-[36px] px-3 bg-[#f8fafc] dark:bg-[#131720] border-b border-slate-200/90 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
      >
        <div className="flex items-center gap-2 min-w-0">
          <StickyNote className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
            {titleDraft || 'Особиста нотатка'}
          </span>
          {saveIndicator === 'saving' && (
            <span className="text-[10px] text-amber-500 shrink-0">• Збереження...</span>
          )}
          {saveIndicator === 'saved' && (
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 shrink-0 flex items-center gap-0.5">
              <Check className="w-3 h-3" />
            </span>
          )}
        </div>

        <div
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
          className="flex items-center -mr-2 h-full shrink-0"
        >
          <button
            type="button"
            onClick={handleToggleAlwaysOnTop}
            className={`px-2 h-7 rounded-md inline-flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer mr-1 ${
              alwaysOnTop
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
            title={
              alwaysOnTop
                ? 'Закріплено поверх усіх вікон (натисніть, щоб відкріпити)'
                : 'Закріпити поверх усіх вікон'
            }
          >
            <Pin className="w-3 h-3" />
            <span>Поверх вікон</span>
          </button>

          <button
            type="button"
            onClick={() => window.desktop?.floatingNoteMinimize()}
            className="w-8 h-full inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Згорнути плаваючу нотатку"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => window.desktop?.floatingNoteClose()}
            className="w-8 h-full inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
            title="Закрити плаваюче вікно"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
          Завантаження нотатки...
        </div>
      ) : !note ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-xs text-slate-400 space-y-2">
          <p>Нотатку не знайдено або її було видалено.</p>
          <button
            type="button"
            onClick={() => window.desktop?.floatingNoteClose()}
            className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg font-semibold cursor-pointer"
          >
            Закрити вікно
          </button>
        </div>
      ) : (
        <div className="flex-1 flex flex-col overflow-hidden p-3.5 gap-3 bg-white dark:bg-[#0f131a]">
          {/* Title Input */}
          <input
            type="text"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            placeholder="Заголовок нотатки..."
            className="w-full px-3 py-2 text-sm font-bold bg-[#f8fafc] dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />

          {/* Compact Tags & Attached Instructions Bar */}
          <div className="space-y-2">
            {/* Tags */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(note.tags || []).map((tName) => {
                const style = getTagColorObj(tName);
                return (
                  <span
                    key={tName}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${style.bg} ${style.text}`}
                  >
                    <span>{tName}</span>
                    <button
                      type="button"
                      onClick={() => handleToggleTag(tName)}
                      className="hover:opacity-75 cursor-pointer"
                      title="Прибрати тег"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                );
              })}

              <div className="relative" ref={tagPickerRef}>
                <button
                  type="button"
                  onClick={() => setIsTagPickerOpen((prev) => !prev)}
                  className="px-2 py-0.5 rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-400 flex items-center gap-1 cursor-pointer"
                >
                  <TagIcon className="w-3 h-3" />
                  <span>+ Тег</span>
                </button>

                {isTagPickerOpen && (
                  <div className="absolute left-0 top-7 z-30 w-60 bg-white dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-2.5 space-y-2">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Теги нотатки:
                    </div>
                    <div className="flex flex-wrap gap-1 max-h-36 overflow-y-auto">
                      {combinedTags.map((t) => {
                        const assigned = (note.tags || []).includes(t.name);
                        const style = getTagStyle(t.color);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => handleToggleTag(t.name)}
                            className={`px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                              assigned
                                ? `${style.bg} ${style.text} ring-1 ring-emerald-500 font-bold`
                                : `${style.bg} ${style.text} opacity-80 hover:opacity-100`
                            }`}
                          >
                            <span>{t.name}</span>
                            {assigned && <Check className="w-2.5 h-2.5" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Attach Instruction trigger */}
              <div className="relative" ref={instPickerRef}>
                <button
                  type="button"
                  onClick={() => {
                    setInstSearch('');
                    setIsInstPickerOpen((prev) => !prev);
                  }}
                  className="px-2 py-0.5 rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:border-sky-500 flex items-center gap-1 cursor-pointer"
                >
                  <Link2 className="w-3 h-3" />
                  <span>+ Інструкція</span>
                </button>

                {isInstPickerOpen && (
                  <div className="absolute left-0 top-7 z-30 w-72 bg-white dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-2.5 space-y-2">
                    <div className="relative">
                      <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={instSearch}
                        onChange={(e) => setInstSearch(e.target.value)}
                        placeholder="Пошук інструкції..."
                        autoFocus
                        className="w-full pl-6 pr-2 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredPickerInstructions.map((inst) => {
                        const attached = (note.attachedInstructionIds || []).includes(inst.id);
                        return (
                          <button
                            key={inst.id}
                            type="button"
                            onClick={() => handleToggleAttachedInstruction(inst.id)}
                            className={`w-full text-left px-2 py-1.5 text-xs flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer ${
                              attached ? 'text-sky-600 dark:text-sky-400 font-bold' : ''
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate">{inst.title}</div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {getInstructionBreadcrumb(inst)}
                              </div>
                            </div>
                            {attached && <Check className="w-3.5 h-3.5 text-sky-500 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Attached Instructions & Steps List */}
            {((note.attachedInstructionIds || []).length > 0 ||
              (note.attachedSteps || []).length > 0) && (
              <div className="flex flex-col gap-1 max-h-32 overflow-y-auto">
                {(note.attachedInstructionIds || []).map((instId) => {
                  const inst = instructions.find((i) => i.id === instId);
                  if (!inst) return null;
                  return (
                    <div
                      key={`inst-${inst.id}`}
                      className="px-2.5 py-1.5 rounded-lg bg-[#f8fafc] dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => window.desktop?.floatingNoteOpenInstruction(inst.id)}
                        className="flex items-center gap-1.5 min-w-0 text-left text-sky-600 dark:text-sky-400 hover:underline font-semibold cursor-pointer"
                        title="Відкрити цю інструкцію в основному вікні додатку"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{inst.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleAttachedInstruction(inst.id)}
                        className="text-slate-400 hover:text-rose-500 p-0.5 cursor-pointer shrink-0"
                        title="Відкріпити інструкцію"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
                {(note.attachedSteps || []).map((as) => {
                  const inst = instructions.find((i) => i.id === as.instructionId);
                  const stepIdx = inst ? inst.steps.findIndex((s) => s.id === as.stepId) : -1;
                  const step = stepIdx >= 0 && inst ? inst.steps[stepIdx] : null;
                  if (!inst || !step) return null;
                  return (
                    <div
                      key={`step-${inst.id}-${step.id}`}
                      className="px-2.5 py-1.5 rounded-lg bg-[#f8fafc] dark:bg-[#1a202c] border border-indigo-200 dark:border-indigo-900/70 flex items-center justify-between gap-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => window.desktop?.floatingNoteOpenInstruction(inst.id)}
                        className="flex items-center gap-1.5 min-w-0 text-left text-indigo-600 dark:text-indigo-400 hover:underline font-semibold cursor-pointer"
                        title="Відкрити інструкцію з цим етапом в основному вікні"
                      >
                        <ListChecks className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {inst.title} • Етап {stepIdx + 1}: {step.title || `Етап ${stepIdx + 1}`}
                        </span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleAttachedStep(inst.id, step.id)}
                        className="text-slate-400 hover:text-rose-500 p-0.5 cursor-pointer shrink-0"
                        title="Відкріпити етап"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Note Content Textarea */}
          <textarea
            value={contentDraft}
            onChange={(e) => setContentDraft(e.target.value)}
            placeholder="Текст особистої нотатки..."
            className="flex-1 w-full p-3 text-xs sm:text-sm leading-relaxed bg-[#f8fafc] dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500 resize-none"
          />
        </div>
      )}
    </div>
  );
};
