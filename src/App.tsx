/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { DesktopWindowFrame } from './components/DesktopWindowFrame';
import { Sidebar, SidebarFilterMode } from './components/Sidebar';
import { InstructionList } from './components/InstructionList';
import { InstructionEditor } from './components/InstructionEditor';
import { BackupModal } from './components/BackupModal';
import { PdfExportModal } from './components/PdfExportModal';
import { ConfirmModal } from './components/ConfirmModal';
import { GroupModal } from './components/GroupModal';
import { PhotoLightbox } from './components/PhotoLightbox';
import { PasswordModal } from './components/PasswordModal';
import { UnsavedChangesModal } from './components/UnsavedChangesModal';
import { UserAuthModal } from './components/UserAuthModal';
import { ConflictModal } from './components/ConflictModal';
import { AuditLogModal } from './components/AuditLogModal';
import { SettingsModal, SettingsTab } from './components/SettingsModal';
import { TrashModal } from './components/TrashModal';
import { PersonalNotesWorkspace } from './components/PersonalNotesWorkspace';
import { AppGuideModal } from './components/AppGuideModal';
import {
  ActiveEditor,
  Group,
  Instruction,
  PersonalNote,
  StepPhoto,
  SubGroup,
  Tag,
  TagColor,
  UpdateState,
  UserProfile,
} from './types';
import {
  getConfiguredValidityMonths,
  getInstructionExpiredStatus,
  loadLibrary,
  saveGroups,
  saveInstructions,
  saveTags,
  setConfiguredValidityMonths,
} from './services/storage';
import { api } from './services/api';

export default function App() {
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState<Group[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [instructions, setInstructions] = useState<Instruction[]>([]);
  const [validityMonths, setValidityMonths] = useState<number>(getConfiguredValidityMonths());
  const [trashCount, setTrashCount] = useState<number>(0);

  // User Accounts State
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [isUserAuthModalOpen, setIsUserAuthModalOpen] = useState<boolean>(false);

  // Settings, Trash, Guide & Audit Modals
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState<boolean>(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('users');
  const [isAuditLogModalOpen, setIsAuditLogModalOpen] = useState<boolean>(false);
  const [isTrashModalOpen, setIsTrashModalOpen] = useState<boolean>(false);
  const [isAppGuideOpen, setIsAppGuideOpen] = useState<boolean>(false);

  // Non-mandatory GitHub updater state
  const [updateState, setUpdateState] = useState<UpdateState | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState<boolean>(false);
  const lastKnownVersionRef = useRef<number>(0);

  // Concurrent Editing Presence & Conflict State
  const [activeEditors, setActiveEditors] = useState<ActiveEditor[]>([]);
  const [conflictState, setConflictState] = useState<{
    isOpen: boolean;
    message: string;
    serverInstruction: Instruction | null;
    pendingDraft: Instruction | null;
  }>({
    isOpen: false,
    message: '',
    serverInstruction: null,
    pendingDraft: null,
  });

  // Theme state ('light' | 'dark' | 'black')
  const [theme, setTheme] = useState<'light' | 'dark' | 'black'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('w_inst_theme');
      if (saved === 'dark' || saved === 'light' || saved === 'black') return saved;
    }
    return 'light';
  });

  useEffect(() => {
    if (theme === 'black') {
      document.documentElement.classList.add('dark', 'theme-black');
    } else if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('theme-black');
    } else {
      document.documentElement.classList.remove('dark', 'theme-black');
    }
    try {
      localStorage.setItem('w_inst_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Fullscreen instruction mode
  const [isFullscreenInstruction, setIsFullscreenInstruction] = useState<boolean>(false);

  // Application starts in read mode by default
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState<boolean>(false);

  // Unsaved changes guard state
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [currentDraftInstruction, setCurrentDraftInstruction] = useState<Instruction | null>(null);
  const [isUnsavedModalOpen, setIsUnsavedModalOpen] = useState<boolean>(false);
  const [pendingNavigationAction, setPendingNavigationAction] = useState<(() => void) | null>(null);

  // Selection & filtering state
  const [selectedInstructionId, setSelectedInstructionId] = useState<string | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>('g-logistics');
  const [selectedSubGroupId, setSelectedSubGroupId] = useState<string | null>('sg-receiving');
  const [selectedTagNames, setSelectedTagNames] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<SidebarFilterMode>('normal');
  const showOnlyExpired = filterMode === 'expired';

  // Modals state
  const [isBackupOpen, setIsBackupOpen] = useState(false);
  const [pdfExportState, setPdfExportState] = useState<{
    isOpen: boolean;
    instruction: Instruction | null;
    initialSelectedStepIndex?: number | null;
  }>({
    isOpen: false,
    instruction: null,
    initialSelectedStepIndex: null,
  });
  const [activeLightboxPhoto, setActiveLightboxPhoto] = useState<StepPhoto | null>(null);

  // Group / Subgroup modal state
  const [groupModalState, setGroupModalState] = useState<{
    isOpen: boolean;
    mode: 'create-group' | 'create-subgroup' | 'rename-group' | 'rename-subgroup';
    initialName?: string;
    parentGroup?: Group | null;
    targetSubGroup?: SubGroup | null;
  }>({
    isOpen: false,
    mode: 'create-group',
  });

  // Confirm delete modal state
  const [confirmModalState, setConfirmModalState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const refreshTrashCount = async () => {
    try {
      const items = await api.getTrashItems();
      setTrashCount(items.length);
    } catch {
      // ignore
    }
  };

  // Refresh server data helper
  const refreshServerData = async () => {
    try {
      const serverLib = await api.getLibrary();
      lastKnownVersionRef.current = serverLib.version || 0;
      if (typeof serverLib.validityMonths === 'number') {
        const syncedMonths = setConfiguredValidityMonths(serverLib.validityMonths);
        setValidityMonths(syncedMonths);
      }
      setGroups(serverLib.groups);
      setTags(serverLib.tags);
      setInstructions(serverLib.instructions);
      const loadedUsers = await api.getUsers().catch(() => null);
      if (loadedUsers) {
        setUsers(loadedUsers);
        setCurrentUser((prev) => {
          if (!prev) return null;
          const updated = loadedUsers.find((u) => u.id === prev.id) || null;
          if (!updated || (!updated.isAdmin && updated.pendingApproval)) return null;
          return updated;
        });
      }
      await refreshTrashCount();
      // Cache locally
      await saveGroups(serverLib.groups);
      await saveTags(serverLib.tags);
      await saveInstructions(serverLib.instructions);
    } catch (err) {
      console.warn('Could not refresh from server, using local data', err);
    }
  };

  // Initial Load: Load Users & Library (Server first, IndexedDB fallback)
  useEffect(() => {
    async function init() {
      try {
        // 1. Fetch Users
        let loadedUsers: UserProfile[] = [];
        try {
          loadedUsers = await api.getUsers();
          setUsers(loadedUsers);
        } catch (e) {
          console.warn('Failed to fetch users from server', e);
        }

        // 2. Check Active User in localStorage
        // Regular users auto-login on startup; Admin profile ALWAYS requires entering the Admin password on startup
        const savedUserId = localStorage.getItem('w_inst_active_user');
        const foundUser = loadedUsers.find((u) => u.id === savedUserId);
        if (
          foundUser &&
          !foundUser.isAdmin &&
          foundUser.id !== 'u-admin' &&
          !foundUser.pendingApproval
        ) {
          setCurrentUser(foundUser);
        } else {
          // Open user login modal on start (if last user was Admin, they must enter Admin password)
          setIsUserAuthModalOpen(true);
        }

        // 3. Load Library (Try Server first, fallback to IndexedDB)
        let loadedGroups: Group[] = [];
        let loadedTags: Tag[] = [];
        let loadedInstructions: Instruction[] = [];

        try {
          const serverLib = await api.getLibrary();
          if (serverLib && Array.isArray(serverLib.instructions)) {
            lastKnownVersionRef.current = serverLib.version || 0;
            if (typeof serverLib.validityMonths === 'number') {
              const syncedMonths = setConfiguredValidityMonths(serverLib.validityMonths);
              setValidityMonths(syncedMonths);
            }
            loadedGroups = serverLib.groups || [];
            loadedTags = serverLib.tags || [];
            loadedInstructions = serverLib.instructions || [];
            // Sync to IndexedDB cache
            await saveGroups(loadedGroups);
            await saveTags(loadedTags);
            await saveInstructions(loadedInstructions);
          } else {
            throw new Error('Invalid server library');
          }
        } catch {
          // Local fallback
          const localData = await loadLibrary();
          loadedGroups = localData.groups;
          loadedTags = localData.tags;
          loadedInstructions = localData.instructions;
        }

        setGroups(loadedGroups);
        setTags(loadedTags);
        setInstructions(loadedInstructions);
        await refreshTrashCount();

        // Select the primary sample instruction by default matching screenshot
        if (loadedInstructions.length > 0) {
          setSelectedInstructionId(loadedInstructions[0].id);
        }
      } catch (err) {
        console.error('Failed to load initial library data', err);
      } finally {
        setLoading(false);
      }
    }
    init();
  }, []);

  // Subscribe to updater state changes from Electron main process
  useEffect(() => {
    if (!window.desktop) return;
    window.desktop.getUpdateState().then(setUpdateState).catch(() => {});
    const unsub = window.desktop.onUpdateState((nextState) => {
      setUpdateState(nextState);
    });
    return unsub;
  }, []);

  // Subscribe to floating note window updates & instruction open requests
  useEffect(() => {
    if (!window.desktop) return;
    const unsubUsers = window.desktop.onUsersUpdated(() => {
      api
        .getUsers()
        .then((freshUsers) => {
          setUsers(freshUsers);
          setCurrentUser((prev) => {
            if (!prev) return null;
            return freshUsers.find((u) => u.id === prev.id) || prev;
          });
        })
        .catch(() => {});
    });
    const unsubSelectInst = window.desktop.onSelectInstructionFromNote((targetId) => {
      setFilterMode('normal');
      setInstructions((currInsts) => {
        const found = currInsts.find((i) => i.id === targetId);
        if (found) {
          setSelectedGroupId(found.groupId);
          setSelectedSubGroupId(found.subGroupId || null);
        }
        return currInsts;
      });
      setSelectedInstructionId(targetId);
    });
    return () => {
      unsubUsers();
      unsubSelectInst();
    };
  }, []);

  // Auto-open step-by-step App Guide ONLY on the first launch after login
  useEffect(() => {
    if (loading || !currentUser || isUserAuthModalOpen) return;
    try {
      const alreadySeen = localStorage.getItem('w_inst_app_guide_seen_v1');
      if (alreadySeen !== 'true') {
        localStorage.setItem('w_inst_app_guide_seen_v1', 'true');
        setIsAppGuideOpen(true);
      }
    } catch {
      // ignore localStorage errors
    }
  }, [loading, currentUser?.id, isUserAuthModalOpen]);

  // Guard window close if the operator has unsaved edits
  useEffect(() => {
    if (!window.desktop) return;
    const unsub = window.desktop.onWindowCloseRequest(() => {
      if (isEditMode && hasUnsavedChanges) {
        setPendingNavigationAction(() => () => {
          window.desktop?.windowForceClose();
        });
        setIsUnsavedModalOpen(true);
      } else {
        window.desktop?.windowForceClose();
      }
    });
    return unsub;
  }, [isEditMode, hasUnsavedChanges]);

  // Background sync with shared network folder when another PC updates the database
  useEffect(() => {
    const interval = setInterval(async () => {
      if (isEditMode && hasUnsavedChanges) return;
      try {
        const ver = await api.getVersion();
        if (ver && ver !== lastKnownVersionRef.current) {
          await refreshServerData();
        }
      } catch {
        // ignore transient network glitches
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [isEditMode, hasUnsavedChanges]);

  const expiredInstructionsCount = useMemo(() => {
    return instructions.filter((inst) => getInstructionExpiredStatus(inst).isExpired).length;
  }, [instructions, validityMonths]);

  // User Favorites, Personal Notes & Recent views helpers
  const favoriteGroupIds = currentUser?.favoriteGroupIds || [];
  const favoriteSubGroupIds = currentUser?.favoriteSubGroupIds || [];
  const favoriteInstructionIds = currentUser?.favoriteInstructionIds || [];
  const recentInstructionsList = currentUser?.recentInstructions || [];
  const personalNotes = currentUser?.personalNotes || [];
  const personalTags = currentUser?.personalTags || [];

  const combinedTagsForNotes = useMemo(() => {
    const existingNames = new Set(tags.map((t) => t.name.toLowerCase()));
    const extra = personalTags.filter((pt) => !existingNames.has(pt.name.toLowerCase()));
    return [...tags, ...extra];
  }, [tags, personalTags]);

  const recentViewedMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const r of recentInstructionsList) {
      map[r.instructionId] = r.viewedAt;
    }
    return map;
  }, [recentInstructionsList]);

  const recentInstructionsCount = useMemo(() => {
    const existingIds = new Set(instructions.map((i) => i.id));
    return recentInstructionsList.filter((r) => existingIds.has(r.instructionId)).length;
  }, [instructions, recentInstructionsList]);

  const handleToggleFavoriteGroup = async (groupId: string) => {
    if (!currentUser) return;
    const current = currentUser.favoriteGroupIds || [];
    const next = current.includes(groupId)
      ? current.filter((id) => id !== groupId)
      : [...current, groupId];
    const updatedUser = await api.updateUserPreferences({
      userId: currentUser.id,
      favoriteGroupIds: next,
    });
    setCurrentUser(updatedUser);
    setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
  };

  const handleToggleFavoriteSubGroup = async (subGroupId: string) => {
    if (!currentUser) return;
    const current = currentUser.favoriteSubGroupIds || [];
    const next = current.includes(subGroupId)
      ? current.filter((id) => id !== subGroupId)
      : [...current, subGroupId];
    const updatedUser = await api.updateUserPreferences({
      userId: currentUser.id,
      favoriteSubGroupIds: next,
    });
    setCurrentUser(updatedUser);
    setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
  };

  const handleToggleFavoriteInstruction = async (instructionId: string) => {
    if (!currentUser) return;
    const current = currentUser.favoriteInstructionIds || [];
    const next = current.includes(instructionId)
      ? current.filter((id) => id !== instructionId)
      : [...current, instructionId];
    const updatedUser = await api.updateUserPreferences({
      userId: currentUser.id,
      favoriteInstructionIds: next,
    });
    setCurrentUser(updatedUser);
    setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
  };

  // Personal Notes Handlers (saved strictly per user profile, not in shared library)
  const formatNoteNow = () => {
    const now = new Date();
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()} ${pad(
      now.getHours()
    )}:${pad(now.getMinutes())}`;
  };

  const handleCreatePersonalNote = async (initialAttachedInstructionId?: string) => {
    if (!currentUser) return;
    const attachedInst = initialAttachedInstructionId
      ? instructions.find((i) => i.id === initialAttachedInstructionId)
      : undefined;
    const nowStr = formatNoteNow();
    const newNote: PersonalNote = {
      id: `note-${Date.now()}`,
      title: attachedInst ? `Нотатка: ${attachedInst.title}` : 'Нова особиста нотатка',
      content: '',
      tags:
        selectedTagNames.length > 0
          ? [...selectedTagNames]
          : attachedInst?.tags
          ? [...attachedInst.tags]
          : [],
      attachedInstructionIds: initialAttachedInstructionId ? [initialAttachedInstructionId] : [],
      createdAt: nowStr,
      updatedAt: nowStr,
    };
    const nextNotes = [newNote, ...personalNotes];
    const updatedUser = await api.updateUserPreferences({
      userId: currentUser.id,
      personalNotes: nextNotes,
    });
    setCurrentUser(updatedUser);
    setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    setFilterMode('notes');
    setSelectedGroupId(null);
    setSelectedSubGroupId(null);
    setSelectedNoteId(newNote.id);
  };

  const handleUpdatePersonalNote = async (updatedNote: PersonalNote) => {
    if (!currentUser) return;
    const nextNotes = (currentUser.personalNotes || []).map((n) =>
      n.id === updatedNote.id ? updatedNote : n
    );
    const updatedUser = await api.updateUserPreferences({
      userId: currentUser.id,
      personalNotes: nextNotes,
    });
    setCurrentUser(updatedUser);
    setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
  };

  const handleDeletePersonalNote = async (noteId: string) => {
    if (!currentUser) return;
    const nextNotes = (currentUser.personalNotes || []).filter((n) => n.id !== noteId);
    const updatedUser = await api.updateUserPreferences({
      userId: currentUser.id,
      personalNotes: nextNotes,
    });
    setCurrentUser(updatedUser);
    setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    if (selectedNoteId === noteId) {
      setSelectedNoteId(nextNotes[0]?.id || null);
    }
  };

  const handleCreatePersonalTag = async (name: string, color: TagColor) => {
    if (!currentUser) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    if (combinedTagsForNotes.some((t) => t.name.toLowerCase() === trimmed.toLowerCase())) {
      return;
    }
    const newPersonalTag: Tag = {
      id: `pt-${Date.now()}`,
      name: trimmed,
      color,
    };
    const nextPersonalTags = [...personalTags, newPersonalTag];
    const updatedUser = await api.updateUserPreferences({
      userId: currentUser.id,
      personalTags: nextPersonalTags,
    });
    setCurrentUser(updatedUser);
    setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
  };

  const handleToggleAttachNoteToInstruction = async (noteId: string, instructionId: string) => {
    if (!currentUser) return;
    const nowStr = formatNoteNow();
    const nextNotes = (currentUser.personalNotes || []).map((n) => {
      if (n.id !== noteId) return n;
      const currentIds = n.attachedInstructionIds || [];
      const exists = currentIds.includes(instructionId);
      return {
        ...n,
        attachedInstructionIds: exists
          ? currentIds.filter((id) => id !== instructionId)
          : [...currentIds, instructionId],
        updatedAt: nowStr,
      };
    });
    const updatedUser = await api.updateUserPreferences({
      userId: currentUser.id,
      personalNotes: nextNotes,
    });
    setCurrentUser(updatedUser);
    setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
  };

  const handleToggleAttachNoteToStep = async (
    noteId: string,
    instructionId: string,
    stepId: string
  ) => {
    if (!currentUser) return;
    const nowStr = formatNoteNow();
    const nextNotes = (currentUser.personalNotes || []).map((n) => {
      if (n.id !== noteId) return n;
      const currentSteps = n.attachedSteps || [];
      const exists = currentSteps.some(
        (s) => s.instructionId === instructionId && s.stepId === stepId
      );
      return {
        ...n,
        attachedSteps: exists
          ? currentSteps.filter(
              (s) => !(s.instructionId === instructionId && s.stepId === stepId)
            )
          : [...currentSteps, { instructionId, stepId }],
        updatedAt: nowStr,
      };
    });
    const updatedUser = await api.updateUserPreferences({
      userId: currentUser.id,
      personalNotes: nextNotes,
    });
    setCurrentUser(updatedUser);
    setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
  };

  const handleCreateNoteForTarget = async (target: {
    instructionId: string;
    stepId?: string;
  }): Promise<PersonalNote | null> => {
    if (!currentUser) return null;
    const inst = instructions.find((i) => i.id === target.instructionId);
    const stepIdx =
      inst && target.stepId ? inst.steps.findIndex((s) => s.id === target.stepId) : -1;
    const step = stepIdx >= 0 && inst ? inst.steps[stepIdx] : null;
    const nowStr = formatNoteNow();
    const title = step
      ? `Нотатка до Етапу ${stepIdx + 1}: ${step.title || inst?.title || ''}`
      : inst
      ? `Нотатка: ${inst.title}`
      : 'Нова особиста нотатка';
    const newNote: PersonalNote = {
      id: `note-${Date.now()}`,
      title,
      content: '',
      tags: inst?.tags ? [...inst.tags] : [],
      attachedInstructionIds: target.stepId ? [] : [target.instructionId],
      attachedSteps: target.stepId
        ? [{ instructionId: target.instructionId, stepId: target.stepId }]
        : [],
      createdAt: nowStr,
      updatedAt: nowStr,
    };
    const nextNotes = [newNote, ...(currentUser.personalNotes || [])];
    const updatedUser = await api.updateUserPreferences({
      userId: currentUser.id,
      personalNotes: nextNotes,
    });
    setCurrentUser(updatedUser);
    setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    setSelectedNoteId(newNote.id);
    return newNote;
  };

  // Filter instructions based on search query, group/subgroup, tags, and filterMode
  const filteredInstructions = useMemo(() => {
    let baseList = instructions;

    if (filterMode === 'expired') {
      baseList = baseList.filter((inst) => getInstructionExpiredStatus(inst).isExpired);
    } else if (filterMode === 'favorites') {
      baseList = baseList.filter(
        (inst) =>
          favoriteInstructionIds.includes(inst.id) ||
          favoriteGroupIds.includes(inst.groupId) ||
          (inst.subGroupId && favoriteSubGroupIds.includes(inst.subGroupId))
      );
    } else if (filterMode === 'recent') {
      const orderMap = new Map<string, number>();
      recentInstructionsList.forEach((r, idx) => orderMap.set(r.instructionId, idx));
      baseList = baseList
        .filter((inst) => orderMap.has(inst.id))
        .sort((a, b) => (orderMap.get(a.id) ?? 999) - (orderMap.get(b.id) ?? 999));
    }

    return baseList.filter((inst) => {
      // Group filter (applied when not in global favorites/recent unless a group is explicitly selected)
      if (selectedGroupId) {
        if (inst.groupId !== selectedGroupId) return false;
        if (selectedSubGroupId && inst.subGroupId !== selectedSubGroupId) return false;
      }

      // Tag filter
      if (selectedTagNames.length > 0) {
        const hasAllTags = selectedTagNames.every((t) => inst.tags?.includes(t));
        if (!hasAllTags) return false;
      }

      // Search query filter (search by title, description, step titles, and step contents)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const inTitle = inst.title.toLowerCase().includes(q);
        const inDesc = inst.description?.toLowerCase().includes(q) || false;
        const inSteps = inst.steps?.some(
          (s) => s.title.toLowerCase().includes(q) || s.content.toLowerCase().includes(q)
        );
        const inFiles = inst.steps?.some((s) =>
          s.files?.some((f) => f.name.toLowerCase().includes(q))
        );
        if (!inTitle && !inDesc && !inSteps && !inFiles) {
          return false;
        }
      }

      return true;
    });
  }, [
    instructions,
    selectedGroupId,
    selectedSubGroupId,
    selectedTagNames,
    searchQuery,
    filterMode,
    validityMonths,
    favoriteInstructionIds,
    favoriteGroupIds,
    favoriteSubGroupIds,
    recentInstructionsList,
  ]);

  // Selected instruction object (only open if selectedInstructionId is set and present in current filtered view)
  const currentInstruction = useMemo(() => {
    if (!selectedInstructionId) return null;
    return filteredInstructions.find((i) => i.id === selectedInstructionId) || null;
  }, [selectedInstructionId, filteredInstructions]);

  // Record instruction view for Employee Read Tracking & Personal Recent Instructions
  useEffect(() => {
    if (!currentInstruction?.id || !currentUser?.id) return;
    const instId = currentInstruction.id;
    api
      .recordInstructionView(instId, currentUser)
      .then(() => {
        const nowIso = new Date().toISOString();
        setCurrentUser((prev) => {
          if (!prev) return null;
          const prevRecent = (prev.recentInstructions || []).filter(
            (r) => r.instructionId !== instId
          );
          const nextRecent = [{ instructionId: instId, viewedAt: nowIso }, ...prevRecent].slice(
            0,
            25
          );
          return { ...prev, recentInstructions: nextRecent };
        });
      })
      .catch(() => {});
  }, [currentInstruction?.id, currentUser?.id]);

  // Presence Heartbeat & Concurrent Editing Detection
  useEffect(() => {
    if (!currentInstruction || !isEditMode || !currentUser) {
      setActiveEditors([]);
      return;
    }

    const instId = currentInstruction.id;
    const uId = currentUser.id;
    const uName = currentUser.name;

    const sendPing = async () => {
      try {
        const res = await api.sendHeartbeat(instId, uId, uName);
        if (res && res.editors) {
          setActiveEditors(res.editors);
        }
      } catch (err) {
        console.warn('Heartbeat ping failed', err);
      }
    };

    // Initial ping
    sendPing();

    // Regular ping every 8 seconds
    const interval = setInterval(sendPing, 8000);

    return () => {
      clearInterval(interval);
      api.stopHeartbeat(instId, uId).catch(() => {});
    };
  }, [currentInstruction?.id, isEditMode, currentUser]);

  // Compute other editors currently editing the active instruction
  const otherEditors = useMemo(() => {
    if (!currentUser) return activeEditors;
    return activeEditors.filter((e) => e.userId !== currentUser.id);
  }, [activeEditors, currentUser]);

  // Unsaved Changes Guard helper
  const guardedNavigate = (action: () => void) => {
    if (isEditMode && hasUnsavedChanges) {
      setPendingNavigationAction(() => action);
      setIsUnsavedModalOpen(true);
    } else {
      action();
    }
  };

  const handleSaveAndProceed = async () => {
    if (currentDraftInstruction) {
      const updated = {
        ...currentDraftInstruction,
        updatedAt: new Date().toLocaleDateString('uk-UA') + ' рр.',
      };
      await handleSaveInstruction(updated);
    }
    setHasUnsavedChanges(false);
    setIsUnsavedModalOpen(false);
    if (pendingNavigationAction) {
      pendingNavigationAction();
      setPendingNavigationAction(null);
    }
  };

  const handleDiscardAndProceed = () => {
    setHasUnsavedChanges(false);
    setIsUnsavedModalOpen(false);
    if (pendingNavigationAction) {
      pendingNavigationAction();
      setPendingNavigationAction(null);
    }
  };

  const handleStayInEditor = () => {
    setIsUnsavedModalOpen(false);
    setPendingNavigationAction(null);
  };

  // Save updated instruction with Server Versioning & Conflict Detection
  const handleSaveInstruction = async (updated: Instruction, force = false): Promise<boolean> => {
    try {
      const baseVersion = currentInstruction?.version || 1;
      const res = await api.saveInstruction(
        updated,
        currentUser?.id,
        currentUser?.name,
        baseVersion,
        force
      );

      if (res.conflict) {
        setConflictState({
          isOpen: true,
          message: res.message || 'Цю інструкцію було змінено іншим користувачем на сервері.',
          serverInstruction: res.serverInstruction || null,
          pendingDraft: updated,
        });
        return false;
      }

      const savedInst: Instruction = res.instruction || updated;
      const nextList = instructions.map((i) => (i.id === savedInst.id ? savedInst : i));
      setInstructions(nextList);
      setHasUnsavedChanges(false);
      await saveInstructions(nextList);
      return true;
    } catch (err) {
      console.error('Failed to save instruction', err);
      // Fallback local save
      const nextList = instructions.map((i) => (i.id === updated.id ? updated : i));
      setInstructions(nextList);
      setHasUnsavedChanges(false);
      await saveInstructions(nextList);
      return true;
    }
  };

  // Duplicate / Clone instruction
  const handleDuplicateInstruction = async (inst: Instruction) => {
    const newId = `ins-${Date.now()}`;
    const clonedInstruction: Instruction = {
      ...inst,
      id: newId,
      version: 1,
      title: `[Копія] ${inst.title}`,
      createdAt: new Date().toLocaleDateString('uk-UA') + ' рр.',
      updatedAt: new Date().toLocaleDateString('uk-UA') + ' рр.',
      steps: inst.steps.map((s, idx) => ({
        ...s,
        id: `s-${Date.now()}-${idx}`,
        photos: s.photos?.map((p, pIdx) => ({ ...p, id: `p-${Date.now()}-${pIdx}` })) || [],
        files: s.files?.map((f, fIdx) => ({ ...f, id: `f-${Date.now()}-${fIdx}` })) || [],
      })),
    };

    try {
      await api.saveInstruction(
        clonedInstruction,
        currentUser?.id,
        currentUser?.name,
        1,
        true
      );
    } catch {
      // ignore
    }

    const nextList = [clonedInstruction, ...instructions];
    setInstructions(nextList);
    setSelectedInstructionId(newId);
    setHasUnsavedChanges(false);
    await saveInstructions(nextList);
  };

  // Create new instruction (requires edit mode)
  const handleCreateNewInstruction = async () => {
    if (!isEditMode) {
      setIsPasswordModalOpen(true);
      return;
    }

    const newId = `ins-${Date.now()}`;
    const newInstruction: Instruction = {
      id: newId,
      version: 1,
      title: 'Нова робоча інструкція',
      groupId: selectedGroupId || groups[0]?.id || 'g-logistics',
      subGroupId: selectedSubGroupId || undefined,
      tags: selectedTagNames.length > 0 ? [...selectedTagNames] : ['Склад'],
      description: '',
      createdAt: new Date().toLocaleDateString('uk-UA') + ' рр.',
      updatedAt: new Date().toLocaleDateString('uk-UA') + ' рр.',
      lastVerifiedAt: new Date().toISOString(),
      lastVerifiedBy: currentUser?.name || 'Користувач',
      steps: [
        {
          id: `s-${Date.now()}-1`,
          title: 'Початковий крок',
          content: 'Опишіть перший етап виконання завдання...',
          photos: [],
          files: [],
          hasChecklist: true,
        },
      ],
    };

    try {
      await api.saveInstruction(
        newInstruction,
        currentUser?.id,
        currentUser?.name,
        1,
        true
      );
    } catch {
      // ignore
    }

    const nextList = [newInstruction, ...instructions];
    setInstructions(nextList);
    setSelectedInstructionId(newId);
    setHasUnsavedChanges(false);
    await saveInstructions(nextList);
  };

  // Request instruction deletion with confirmation modal (moves to 30-day Trash)
  const handleRequestDeleteInstruction = (inst: Instruction) => {
    setConfirmModalState({
      isOpen: true,
      title: 'Перемістити інструкцію в Кошик?',
      message: `Ви дійсно бажаєте видалити інструкцію «${inst.title}»? Вона зберігатиметься в Кошику протягом 30 днів з можливістю відновлення.`,
      onConfirm: async () => {
        try {
          await api.deleteInstruction(inst.id, currentUser?.id, currentUser?.name);
          await refreshTrashCount();
        } catch {
          // ignore
        }

        const nextList = instructions.filter((i) => i.id !== inst.id);
        setInstructions(nextList);
        setHasUnsavedChanges(false);
        if (selectedInstructionId === inst.id) {
          setSelectedInstructionId(nextList[0]?.id || null);
        }
        await saveInstructions(nextList);
        setConfirmModalState((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  // Group and Subgroup operations
  const handleSaveGroupModal = async (name: string) => {
    const { mode, parentGroup, targetSubGroup } = groupModalState;

    if (mode === 'create-group') {
      const newGroup: Group = {
        id: `g-${Date.now()}`,
        name,
        subGroups: [],
      };
      const nextGroups = [...groups, newGroup];
      setGroups(nextGroups);
      await saveGroups(nextGroups);
      api.saveGroups(nextGroups, currentUser?.id, currentUser?.name).catch(() => {});
    } else if (mode === 'create-subgroup' && parentGroup) {
      const newSubGroup: SubGroup = {
        id: `sg-${Date.now()}`,
        name,
        parentGroupId: parentGroup.id,
      };
      const nextGroups = groups.map((g) =>
        g.id === parentGroup.id ? { ...g, subGroups: [...g.subGroups, newSubGroup] } : g
      );
      setGroups(nextGroups);
      await saveGroups(nextGroups);
      api.saveGroups(nextGroups, currentUser?.id, currentUser?.name).catch(() => {});
    } else if (mode === 'rename-group' && parentGroup) {
      const nextGroups = groups.map((g) =>
        g.id === parentGroup.id ? { ...g, name } : g
      );
      setGroups(nextGroups);
      await saveGroups(nextGroups);
      api.saveGroups(nextGroups, currentUser?.id, currentUser?.name).catch(() => {});
    } else if (mode === 'rename-subgroup' && parentGroup && targetSubGroup) {
      const nextGroups = groups.map((g) => {
        if (g.id !== parentGroup.id) return g;
        return {
          ...g,
          subGroups: g.subGroups.map((sg) => (sg.id === targetSubGroup.id ? { ...sg, name } : sg)),
        };
      });
      setGroups(nextGroups);
      await saveGroups(nextGroups);
      api.saveGroups(nextGroups, currentUser?.id, currentUser?.name).catch(() => {});
    }
  };

  // Request group deletion (moves group and its instructions to 30-day Trash)
  const handleRequestDeleteGroup = (group: Group) => {
    const relatedInstructions = instructions.filter((i) => i.groupId === group.id);
    setConfirmModalState({
      isOpen: true,
      title: 'Перемістити групу в Кошик?',
      message: `Ви впевнені, що хочете видалити групу «${group.name}»? Вона разом із ${relatedInstructions.length} інструкціями буде переміщена в Кошик на 30 днів.`,
      onConfirm: async () => {
        try {
          await api.moveToTrash(
            {
              type: 'group',
              title: group.name,
              deletedBy: currentUser?.name || 'Користувач',
              group,
              relatedInstructions,
            },
            currentUser
          );
          await refreshTrashCount();
        } catch {
          // ignore
        }
        const nextGroups = groups.filter((g) => g.id !== group.id);
        setGroups(nextGroups);
        await saveGroups(nextGroups);
        api.saveGroups(nextGroups, currentUser?.id, currentUser?.name).catch(() => {});
        if (selectedGroupId === group.id) {
          setSelectedGroupId(null);
          setSelectedSubGroupId(null);
        }
        setConfirmModalState((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  // Request subgroup deletion (moves subgroup to 30-day Trash)
  const handleRequestDeleteSubGroup = (parentGroup: Group, subGroup: SubGroup) => {
    const relatedInstructions = instructions.filter(
      (i) => i.groupId === parentGroup.id && i.subGroupId === subGroup.id
    );
    setConfirmModalState({
      isOpen: true,
      title: 'Перемістити підгрупу в Кошик?',
      message: `Ви впевнені, що хочете видалити підгрупу «${subGroup.name}»? Вона (${relatedInstructions.length} інструкцій) буде переміщена в Кошик на 30 днів.`,
      onConfirm: async () => {
        try {
          await api.moveToTrash(
            {
              type: 'subgroup',
              title: `${parentGroup.name} / ${subGroup.name}`,
              deletedBy: currentUser?.name || 'Користувач',
              subGroup,
              parentGroupId: parentGroup.id,
              parentGroupName: parentGroup.name,
              relatedInstructions,
            },
            currentUser
          );
          await refreshTrashCount();
        } catch {
          // ignore
        }
        const nextGroups = groups.map((g) => {
          if (g.id !== parentGroup.id) return g;
          return {
            ...g,
            subGroups: g.subGroups.filter((sg) => sg.id !== subGroup.id),
          };
        });
        setGroups(nextGroups);
        await saveGroups(nextGroups);
        api.saveGroups(nextGroups, currentUser?.id, currentUser?.name).catch(() => {});
        if (selectedSubGroupId === subGroup.id) {
          setSelectedSubGroupId(null);
        }
        setConfirmModalState((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  // Tag filter toggle
  const handleToggleTagFilter = (tagName: string) => {
    setSelectedTagNames((prev) =>
      prev.includes(tagName) ? prev.filter((t) => t !== tagName) : [...prev, tagName]
    );
  };

  // Create new tag with selected color
  const handleCreateTag = async (name: string, color: TagColor) => {
    if (tags.some((t) => t.name.toLowerCase() === name.toLowerCase())) return;
    const newTag: Tag = {
      id: `t-${Date.now()}`,
      name,
      color,
    };
    const nextTags = [...tags, newTag];
    setTags(nextTags);
    await saveTags(nextTags);
    api.saveTags(nextTags, currentUser?.id, currentUser?.name).catch(() => {});
  };

  // Restore library from backup
  const handleRestoreBackup = async (
    data: { groups: Group[]; tags: Tag[]; instructions: Instruction[] },
    mode: 'replace' | 'merge'
  ) => {
    if (window.desktop) {
      await window.desktop.importLibraryData({
        data,
        mode,
        user: currentUser,
        includeUsers: false,
      });
      await refreshServerData();
      setHasUnsavedChanges(false);
      return;
    }

    if (mode === 'replace') {
      setGroups(data.groups);
      setTags(data.tags);
      setInstructions(data.instructions);
      setHasUnsavedChanges(false);
      if (data.instructions.length > 0) {
        setSelectedInstructionId(data.instructions[0].id);
      }
      await saveGroups(data.groups);
      await saveTags(data.tags);
      await saveInstructions(data.instructions);
    } else {
      const existingGroupIds = new Set(groups.map((g) => g.id));
      const mergedGroups = [
        ...groups,
        ...data.groups.filter((g) => !existingGroupIds.has(g.id)),
      ];

      const existingTagNames = new Set(tags.map((t) => t.name));
      const mergedTags = [
        ...tags,
        ...data.tags.filter((t) => !existingTagNames.has(t.name)),
      ];

      const existingInstIds = new Set(instructions.map((i) => i.id));
      const mergedInstructions = [
        ...instructions,
        ...data.instructions.filter((i) => !existingInstIds.has(i.id)),
      ];

      setGroups(mergedGroups);
      setTags(mergedTags);
      setInstructions(mergedInstructions);
      setHasUnsavedChanges(false);
      await saveGroups(mergedGroups);
      await saveTags(mergedTags);
      await saveInstructions(mergedInstructions);
    }
  };

  // User Authentication Handlers
  const handleUserLogin = (user: UserProfile) => {
    setCurrentUser(user);
    try {
      localStorage.setItem('w_inst_active_user', user.id);
    } catch {
      // ignore
    }
    setIsUserAuthModalOpen(false);
  };

  const handleUserCreate = async (name: string, password?: string): Promise<UserProfile> => {
    const isAdminCreating = Boolean(currentUser?.isAdmin || currentUser?.id === 'u-admin');
    const newUser = await api.createUser({
      name,
      password,
      creatorName: currentUser?.name,
      createdByAdmin: isAdminCreating,
    });
    setUsers((prev) => [...prev, newUser]);
    // Only auto-login if the user is approved immediately and Admin isn't staying in Admin profile
    if (
      !newUser.pendingApproval &&
      (!currentUser || (!currentUser.isAdmin && currentUser.id !== 'u-admin'))
    ) {
      setCurrentUser(newUser);
      try {
        localStorage.setItem('w_inst_active_user', newUser.id);
      } catch {
        // ignore
      }
      setIsUserAuthModalOpen(false);
    }
    return newUser;
  };

  const handleRenameOwnNickname = async (newName: string) => {
    if (!currentUser) return;
    const updatedList = await api.renameUser({
      targetUserId: currentUser.id,
      newName,
      actorUserId: currentUser.id,
      actorName: currentUser.name,
    });
    setUsers(updatedList);
    const updatedSelf = updatedList.find((u) => u.id === currentUser.id);
    if (updatedSelf) {
      setCurrentUser(updatedSelf);
    }
  };

  if (loading) {
    return (
      <DesktopWindowFrame theme={theme} onSelectTheme={(t) => setTheme(t)}>
        <div className="flex-1 flex items-center justify-center bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 text-sm">
          Завантаження робочих інструкцій...
        </div>
      </DesktopWindowFrame>
    );
  }

  const showUpdateBanner = Boolean(
    !updateBannerDismissed &&
      updateState &&
      (updateState.status === 'available' ||
        updateState.status === 'downloading' ||
        updateState.status === 'downloaded') &&
      (!updateState.skippedVersion ||
        updateState.skippedVersion !== updateState.availableVersion)
  );

  const isAdminUser = Boolean(currentUser?.isAdmin || currentUser?.id === 'u-admin');
  const pendingUsersCount = users.filter(
    (u) => u.pendingApproval && !u.isAdmin && u.id !== 'u-admin'
  ).length;

  return (
    <DesktopWindowFrame
      theme={theme}
      onSelectTheme={(t) => setTheme(t)}
      isNotesActive={filterMode === 'notes'}
      notesCount={personalNotes.length}
      onToggleNotes={() => {
        guardedNavigate(() => {
          const nextMode = filterMode === 'notes' ? 'normal' : 'notes';
          setFilterMode(nextMode);
          if (nextMode === 'notes') {
            setSelectedGroupId(null);
            setSelectedSubGroupId(null);
            if (!selectedNoteId && personalNotes.length > 0) {
              setSelectedNoteId(personalNotes[0].id);
            }
          }
        });
      }}
      updateState={updateState}
      showUpdateBanner={showUpdateBanner}
      onOpenUpdatesTab={() => {
        setSettingsInitialTab('updates');
        setIsSettingsModalOpen(true);
      }}
      onDownloadUpdate={() => {
        api.downloadUpdate().then((s) => s && setUpdateState(s));
      }}
      onInstallUpdate={() => {
        api.quitAndInstallUpdate();
      }}
      onDismissUpdateBanner={() => setUpdateBannerDismissed(true)}
      onSkipUpdateVersion={(ver) => {
        api.skipUpdateVersion(ver).then((s) => s && setUpdateState(s));
        setUpdateBannerDismissed(true);
      }}
    >
      <div className="flex-1 flex h-full overflow-hidden bg-white dark:bg-[#0f131a]">
        {/* Column 1: Left Navigation Sidebar (hidden in fullscreen) */}
        {!isFullscreenInstruction && (
          <Sidebar
            currentUser={currentUser}
            pendingUsersCount={pendingUsersCount}
            personalNotesCount={personalNotes.length}
            onRenameOwnNickname={handleRenameOwnNickname}
            onOpenUserModal={() => setIsUserAuthModalOpen(true)}
            onOpenAuditLogModal={() => setIsAuditLogModalOpen(true)}
            onOpenSettingsModal={() => {
              setSettingsInitialTab('users');
              setIsSettingsModalOpen(true);
            }}
            onOpenTrashModal={() => setIsTrashModalOpen(true)}
            trashCount={trashCount}
            groups={groups}
            tags={filterMode === 'notes' ? combinedTagsForNotes : tags}
            instructions={instructions}
            expiredInstructionsCount={expiredInstructionsCount}
            showOnlyExpired={showOnlyExpired}
            onToggleExpiredFilter={() => {
              guardedNavigate(() => {
                setFilterMode((prev) => (prev === 'expired' ? 'normal' : 'expired'));
              });
            }}
            filterMode={filterMode}
            onSelectFilterMode={(mode) => {
              guardedNavigate(() => {
                setFilterMode(mode);
                if (
                  mode === 'favorites' ||
                  mode === 'recent' ||
                  mode === 'expired' ||
                  mode === 'notes'
                ) {
                  setSelectedGroupId(null);
                  setSelectedSubGroupId(null);
                }
                if (mode === 'notes' && !selectedNoteId && personalNotes.length > 0) {
                  setSelectedNoteId(personalNotes[0].id);
                }
              });
            }}
            favoriteGroupIds={favoriteGroupIds}
            favoriteSubGroupIds={favoriteSubGroupIds}
            favoriteInstructionIds={favoriteInstructionIds}
            recentInstructionsCount={recentInstructionsCount}
            onToggleFavoriteGroup={handleToggleFavoriteGroup}
            onToggleFavoriteSubGroup={handleToggleFavoriteSubGroup}
            selectedGroupId={selectedGroupId}
            selectedSubGroupId={selectedSubGroupId}
            selectedTagNames={selectedTagNames}
            searchQuery={searchQuery}
            isEditMode={isEditMode}
            onRequestEditMode={() => setIsPasswordModalOpen(true)}
            onExitEditMode={() => guardedNavigate(() => setIsEditMode(false))}
            onSearchChange={setSearchQuery}
            onSelectGroup={(gId, sgId) => {
              guardedNavigate(() => {
                setSelectedGroupId(gId);
                setSelectedSubGroupId(sgId || null);
                if (gId === null && !sgId) {
                  setFilterMode('normal');
                } else if (
                  filterMode === 'favorites' ||
                  filterMode === 'recent' ||
                  filterMode === 'notes'
                ) {
                  setFilterMode('normal');
                }
                if (selectedInstructionId) {
                  const inst = instructions.find((i) => i.id === selectedInstructionId);
                  if (
                    !inst ||
                    (gId && inst.groupId !== gId) ||
                    (sgId && inst.subGroupId !== sgId)
                  ) {
                    setSelectedInstructionId(null);
                  }
                }
              });
            }}
            onToggleTagFilter={handleToggleTagFilter}
            onClearTagFilters={() => setSelectedTagNames([])}
            onCreateInstruction={() => guardedNavigate(handleCreateNewInstruction)}
            onOpenCreateGroupModal={() =>
              setGroupModalState({ isOpen: true, mode: 'create-group' })
            }
            onOpenCreateSubGroupModal={(parentGroup) =>
              setGroupModalState({
                isOpen: true,
                mode: 'create-subgroup',
                parentGroup,
              })
            }
            onOpenRenameGroupModal={(group) =>
              setGroupModalState({
                isOpen: true,
                mode: 'rename-group',
                initialName: group.name,
                parentGroup: group,
              })
            }
            onOpenRenameSubGroupModal={(parentGroup, subGroup) =>
              setGroupModalState({
                isOpen: true,
                mode: 'rename-subgroup',
                initialName: subGroup.name,
                parentGroup,
                targetSubGroup: subGroup,
              })
            }
            onRequestDeleteGroup={handleRequestDeleteGroup}
            onRequestDeleteSubGroup={handleRequestDeleteSubGroup}
            onCreateTag={handleCreateTag}
          />
        )}

        {filterMode === 'notes' ? (
          <PersonalNotesWorkspace
            currentUser={currentUser}
            notes={personalNotes}
            selectedNoteId={selectedNoteId}
            onSelectNote={(nId) => setSelectedNoteId(nId)}
            onCreateNote={(initialInstId) => handleCreatePersonalNote(initialInstId)}
            onUpdateNote={handleUpdatePersonalNote}
            onDeleteNote={handleDeletePersonalNote}
            allInstructions={instructions}
            groups={groups}
            tags={combinedTagsForNotes}
            onCreatePersonalTag={handleCreatePersonalTag}
            selectedTagNames={selectedTagNames}
            searchQuery={searchQuery}
            onClearFilters={() => {
              setSelectedTagNames([]);
              setSearchQuery('');
            }}
            onOpenAttachedInstruction={(targetId) => {
              const targetInst = instructions.find((i) => i.id === targetId);
              setFilterMode('normal');
              if (targetInst) {
                setSelectedGroupId(targetInst.groupId);
                setSelectedSubGroupId(targetInst.subGroupId || null);
              }
              setSelectedInstructionId(targetId);
            }}
            onOpenFloatingNote={(noteId) => {
              if (currentUser) {
                api.openFloatingNote(noteId, currentUser.id);
              }
            }}
          />
        ) : (
          <>
            {/* Column 2: Instructions List (hidden in fullscreen) */}
            {!isFullscreenInstruction && (
              <InstructionList
                instructions={filteredInstructions}
                allInstructionsCount={instructions.length}
                expiredInstructionsCount={expiredInstructionsCount}
                showOnlyExpired={showOnlyExpired}
                onToggleExpiredFilter={() => {
                  guardedNavigate(() =>
                    setFilterMode((prev) => (prev === 'expired' ? 'normal' : 'expired'))
                  );
                }}
                filterMode={filterMode}
                favoriteGroupIds={favoriteGroupIds}
                favoriteSubGroupIds={favoriteSubGroupIds}
                favoriteInstructionIds={favoriteInstructionIds}
                recentViewedMap={recentViewedMap}
                onToggleFavoriteInstruction={handleToggleFavoriteInstruction}
                onToggleFavoriteGroup={handleToggleFavoriteGroup}
                onToggleFavoriteSubGroup={handleToggleFavoriteSubGroup}
                onSelectGroup={(gId, sgId) => {
                  guardedNavigate(() => {
                    setSelectedGroupId(gId);
                    setSelectedSubGroupId(sgId || null);
                    setFilterMode('normal');
                    if (selectedInstructionId) {
                      const inst = instructions.find((i) => i.id === selectedInstructionId);
                      if (
                        !inst ||
                        (gId && inst.groupId !== gId) ||
                        (sgId && inst.subGroupId !== sgId)
                      ) {
                        setSelectedInstructionId(null);
                      }
                    }
                  });
                }}
                selectedInstructionId={currentInstruction?.id || null}
                selectedGroupId={selectedGroupId}
                selectedSubGroupId={selectedSubGroupId}
                groups={groups}
                tags={tags}
                selectedTagNames={selectedTagNames}
                searchQuery={searchQuery}
                onSelectInstruction={(inst) => {
                  if (inst.id === selectedInstructionId) return;
                  guardedNavigate(() => setSelectedInstructionId(inst.id));
                }}
                onCreateNewInstruction={() => guardedNavigate(handleCreateNewInstruction)}
                onClearFilters={() => {
                  guardedNavigate(() => {
                    setSelectedGroupId(null);
                    setSelectedSubGroupId(null);
                    setSelectedTagNames([]);
                    setSearchQuery('');
                    setFilterMode('normal');
                  });
                }}
              />
            )}

            {/* Column 3: Active Instruction Editor & Viewer */}
            {currentInstruction ? (
              <InstructionEditor
                instruction={currentInstruction}
                allInstructions={instructions}
                groups={groups}
                tags={combinedTagsForNotes}
                isEditMode={isEditMode}
                currentUserName={currentUser?.name}
                isAdmin={isAdminUser}
                users={users}
                isFavorite={favoriteInstructionIds.includes(currentInstruction.id)}
                onToggleFavorite={() => handleToggleFavoriteInstruction(currentInstruction.id)}
                onCreateNoteWithInstruction={() => {
                  guardedNavigate(() => handleCreatePersonalNote(currentInstruction.id));
                }}
                personalNotes={personalNotes}
                onToggleAttachNoteToInstruction={handleToggleAttachNoteToInstruction}
                onToggleAttachNoteToStep={handleToggleAttachNoteToStep}
                onCreateNoteForTarget={handleCreateNoteForTarget}
                onUpdatePersonalNote={handleUpdatePersonalNote}
                onOpenFloatingNote={(noteId) => {
                  if (currentUser) {
                    api.openFloatingNote(noteId, currentUser.id);
                  }
                }}
                onOpenNoteInWorkspace={(noteId) => {
                  guardedNavigate(() => {
                    setFilterMode('notes');
                    setSelectedGroupId(null);
                    setSelectedSubGroupId(null);
                    setSelectedNoteId(noteId);
                  });
                }}
                searchQuery={searchQuery}
                onSelectLinkedInstruction={(targetId) => {
                  guardedNavigate(() => {
                    const targetInst = instructions.find((i) => i.id === targetId);
                    if (targetInst) {
                      if (selectedGroupId && targetInst.groupId !== selectedGroupId) {
                        setSelectedGroupId(targetInst.groupId);
                        setSelectedSubGroupId(targetInst.subGroupId || null);
                      } else if (selectedSubGroupId && targetInst.subGroupId !== selectedSubGroupId) {
                        setSelectedSubGroupId(targetInst.subGroupId || null);
                      }
                    }
                    setSelectedInstructionId(targetId);
                  });
                }}
                onRequestEditMode={() => setIsPasswordModalOpen(true)}
                otherEditors={otherEditors}
                onSwitchToViewMode={() => setIsEditMode(false)}
                isFullscreen={isFullscreenInstruction}
                onToggleFullscreen={() => setIsFullscreenInstruction(!isFullscreenInstruction)}
                onSave={handleSaveInstruction}
                onDelete={handleRequestDeleteInstruction}
                onDuplicate={handleDuplicateInstruction}
                onExportPdf={(inst, stepIndex) =>
                  setPdfExportState({
                    isOpen: true,
                    instruction: inst,
                    initialSelectedStepIndex: stepIndex !== undefined ? stepIndex : null,
                  })
                }
                onViewPhoto={(photo) => setActiveLightboxPhoto(photo)}
                onHasChangesChange={(changed, draft) => {
                  setHasUnsavedChanges(changed);
                  if (draft) setCurrentDraftInstruction(draft);
                }}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 bg-slate-50 dark:bg-[#0f131a] text-slate-400 dark:text-slate-500 text-center">
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 mb-2">
                  Не вибрано жодної інструкції
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mb-4 max-w-sm">
                  Виберіть інструкцію зі списку ліворуч або створіть нову робочу інструкцію.
                </p>
                {isEditMode ? (
                  <button
                    type="button"
                    onClick={handleCreateNewInstruction}
                    className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold rounded-lg shadow-xs cursor-pointer"
                  >
                    Створити першу інструкцію
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsPasswordModalOpen(true)}
                    className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold rounded-lg shadow-xs cursor-pointer"
                  >
                    Перейти в режим редагування
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* User Login & Profile Creation Modal */}
      <UserAuthModal
        isOpen={isUserAuthModalOpen}
        users={users}
        currentUser={currentUser}
        canClose={currentUser !== null}
        onLogin={handleUserLogin}
        onCreateUser={handleUserCreate}
        onDatabaseChanged={refreshServerData}
        onClose={() => {
          if (currentUser !== null) setIsUserAuthModalOpen(false);
        }}
      />

      {/* Settings Modal (Admin, Users, Tags, Server 30-day Backups, Local Backup, Updates) */}
      <SettingsModal
        isOpen={isSettingsModalOpen}
        initialTab={settingsInitialTab}
        currentUser={currentUser}
        users={users}
        groups={groups}
        tags={tags}
        instructions={instructions}
        updateState={updateState}
        onRefreshData={refreshServerData}
        onUserAdded={(u) => setUsers((prev) => [...prev, u])}
        onUsersUpdated={(nextUsers) => {
          setUsers(nextUsers);
          setCurrentUser((prev) => {
            if (!prev) return null;
            return nextUsers.find((u) => u.id === prev.id) || prev;
          });
        }}
        onTagsChange={(newTags) => {
          setTags(newTags);
          saveTags(newTags);
        }}
        onUpdateStateChange={(next) => setUpdateState(next)}
        onOpenAppGuide={() => setIsAppGuideOpen(true)}
        onClose={() => {
          setValidityMonths(getConfiguredValidityMonths());
          setIsSettingsModalOpen(false);
        }}
      />

      {/* Step-by-step Application User Guide Modal (auto-opens on first launch, or from Settings) */}
      <AppGuideModal
        isOpen={isAppGuideOpen}
        onClose={() => {
          try {
            localStorage.setItem('w_inst_app_guide_seen_v1', 'true');
          } catch {
            // ignore
          }
          setIsAppGuideOpen(false);
        }}
      />

      {/* 30-day Trash Modal */}
      <TrashModal
        isOpen={isTrashModalOpen}
        currentUser={currentUser}
        onRestored={async ({ groups: nextGroups, instructions: nextInstructions }) => {
          setGroups(nextGroups);
          setInstructions(nextInstructions);
          await saveGroups(nextGroups);
          await saveInstructions(nextInstructions);
          await refreshTrashCount();
        }}
        onClose={() => {
          refreshTrashCount();
          setIsTrashModalOpen(false);
        }}
      />

      {/* Audit Log Modal */}
      <AuditLogModal
        isOpen={isAuditLogModalOpen}
        users={users}
        instructions={instructions}
        onClose={() => setIsAuditLogModalOpen(false)}
      />

      {/* Concurrent Editing Conflict Resolution Modal */}
      <ConflictModal
        isOpen={conflictState.isOpen}
        message={conflictState.message}
        serverInstruction={conflictState.serverInstruction}
        onLoadServerVersion={() => {
          if (conflictState.serverInstruction) {
            const nextList = instructions.map((i) =>
              i.id === conflictState.serverInstruction!.id ? conflictState.serverInstruction! : i
            );
            setInstructions(nextList);
            saveInstructions(nextList);
          }
          setConflictState((prev) => ({ ...prev, isOpen: false }));
        }}
        onSaveAsDuplicate={() => {
          if (conflictState.pendingDraft) {
            handleDuplicateInstruction(conflictState.pendingDraft);
          }
          setConflictState((prev) => ({ ...prev, isOpen: false }));
        }}
        onForceOverwrite={() => {
          if (conflictState.pendingDraft) {
            handleSaveInstruction(conflictState.pendingDraft, true);
          }
          setConflictState((prev) => ({ ...prev, isOpen: false }));
        }}
        onCancel={() => setConflictState((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* Unsaved Changes Guard Modal */}
      <UnsavedChangesModal
        isOpen={isUnsavedModalOpen}
        onSaveAndProceed={handleSaveAndProceed}
        onDiscardAndProceed={handleDiscardAndProceed}
        onStay={handleStayInEditor}
      />

      {/* Password Modal to enter edit mode with password '1' */}
      <PasswordModal
        isOpen={isPasswordModalOpen}
        onSuccess={() => {
          setIsEditMode(true);
          setIsPasswordModalOpen(false);
        }}
        onClose={() => setIsPasswordModalOpen(false)}
      />

      {/* Legacy/Quick Backup and Restore Modal */}
      <BackupModal
        isOpen={isBackupOpen}
        groups={groups}
        tags={tags}
        instructions={instructions}
        onRestore={handleRestoreBackup}
        onClose={() => setIsBackupOpen(false)}
      />

      {/* PDF / Print Export Modal */}
      <PdfExportModal
        isOpen={pdfExportState.isOpen}
        instruction={pdfExportState.instruction}
        groups={groups}
        printedBy={currentUser?.name || 'Користувач'}
        initialSelectedStepIndex={pdfExportState.initialSelectedStepIndex}
        onClose={() =>
          setPdfExportState({
            isOpen: false,
            instruction: null,
            initialSelectedStepIndex: null,
          })
        }
      />

      {/* Photo Lightbox Full-resolution Modal */}
      <PhotoLightbox
        photo={activeLightboxPhoto}
        onClose={() => setActiveLightboxPhoto(null)}
      />

      {/* Group and Subgroup Create/Rename Modal */}
      <GroupModal
        isOpen={groupModalState.isOpen}
        mode={groupModalState.mode}
        initialName={groupModalState.initialName}
        parentGroup={groupModalState.parentGroup}
        onSave={handleSaveGroupModal}
        onClose={() => setGroupModalState((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* Confirmation Modal for safe deletion */}
      <ConfirmModal
        isOpen={confirmModalState.isOpen}
        title={confirmModalState.title}
        message={confirmModalState.message}
        onConfirm={confirmModalState.onConfirm}
        onCancel={() => setConfirmModalState((prev) => ({ ...prev, isOpen: false }))}
      />
    </DesktopWindowFrame>
  );
}
