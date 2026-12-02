import React, { useState, useRef, useEffect } from 'react';
import {
  Save,
  FileDown,
  Trash2,
  Folder,
  Plus,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  X,
  Image as ImageIcon,
  Paperclip,
  Check,
  Copy,
  Printer,
  CheckSquare,
  Square,
  RotateCcw,
  ListChecks,
  Maximize2,
  Minimize2,
  History,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Edit2,
  Star,
  Eye,
  Link2,
  PenTool,
  GripVertical,
  Sparkles,
  ClipboardPaste,
  Users,
  Clock,
  StickyNote,
  PictureInPicture2,
  ExternalLink,
} from 'lucide-react';
import {
  AttachmentFile,
  Group,
  Instruction,
  InstructionStep,
  InstructionViewEntry,
  PersonalNote,
  StepPhoto,
  Tag,
  UserProfile,
} from '../types';
import {
  detectFileType,
  formatFileSize,
  formatShortUaDate,
  getConfiguredValidityMonths,
  getInstructionExpiredStatus,
  getTagStyle,
  isFileExpired,
  openOrDownloadFile,
  readFileAsDataUrl,
} from '../services/storage';
import { api } from '../services/api';
import { ConcurrentEditorsBanner } from './ConcurrentEditorsBanner';
import { InstructionHistoryModal } from './InstructionHistoryModal';
import { PhotoAnnotatorModal } from './PhotoAnnotatorModal';

interface InstructionEditorProps {
  instruction: Instruction;
  allInstructions?: Instruction[];
  groups: Group[];
  tags: Tag[];
  isEditMode: boolean;
  currentUserName?: string;
  isAdmin?: boolean;
  users?: UserProfile[];
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onCreateNoteWithInstruction?: () => void;
  personalNotes?: PersonalNote[];
  onToggleAttachNoteToInstruction?: (noteId: string, instructionId: string) => Promise<void>;
  onToggleAttachNoteToStep?: (noteId: string, instructionId: string, stepId: string) => Promise<void>;
  onCreateNoteForTarget?: (target: {
    instructionId: string;
    stepId?: string;
  }) => Promise<PersonalNote | null>;
  onUpdatePersonalNote?: (updatedNote: PersonalNote) => Promise<void>;
  onOpenFloatingNote?: (noteId: string) => void;
  onOpenNoteInWorkspace?: (noteId: string) => void;
  searchQuery?: string;
  onSelectLinkedInstruction?: (instructionId: string) => void;
  onRequestEditMode?: () => void;
  otherEditors?: { userId: string; userName: string; lastSeen: number }[];
  onSwitchToViewMode?: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onSave: (updated: Instruction) => void;
  onDelete: (instruction: Instruction) => void;
  onDuplicate: (instruction: Instruction) => void;
  onExportPdf: (instruction: Instruction, stepIndex?: number | null) => void;
  onViewPhoto: (photo: StepPhoto) => void;
  onHasChangesChange?: (hasChanges: boolean, currentDraft?: Instruction) => void;
}

interface InstructionTemplate {
  id: string;
  name: string;
  description: string;
  steps: { title: string; content: string }[];
}

const INSTRUCTION_TEMPLATES: InstructionTemplate[] = [
  {
    id: 'tpl-standard',
    name: 'Стандартна робоча інструкція (4 кроки)',
    description: 'Підготовка робочого місця, основні дії, перевірка та завершення',
    steps: [
      {
        title: 'Підготовка та перевірка перед початком роботи',
        content: 'Перевірте наявність необхідного інструменту, матеріалів та справність обладнання перед початком виконання завдання.',
      },
      {
        title: 'Виконання основної операції',
        content: 'Виконайте послідовність дій відповідно до технологічних вимог і стандартів безпеки.',
      },
      {
        title: 'Контроль якості результату',
        content: 'Перевірте відповідність виконаної роботи встановленим критеріям якості.',
      },
      {
        title: 'Завершення роботи та фіксація даних',
        content: 'Приберіть робоче місце та зафіксуйте результат у відповідному журналі або обліковій системі.',
      },
    ],
  },
  {
    id: 'tpl-warehouse',
    name: 'Складська операція / Приймання',
    description: 'Розвантаження, звірка накладних, перевірка цілісності та розміщення',
    steps: [
      {
        title: 'Перевірка супровідних документів (ТТН / Видаткова)',
        content: 'Звірте реквізити постачальника, номер замовлення та перелік позицій у документах.',
      },
      {
        title: 'Огляд пакування та перерахунок кількості',
        content: 'Перевірте відсутність пошкоджень тари та фактичну кількість одиниць товару.',
      },
      {
        title: 'Маркування та розміщення у зоні зберігання',
        content: 'Нанесіть складські етикетки та розмістіть товар на відповідних стелажах.',
      },
      {
        title: 'Проведення прихідної накладної в системі',
        content: 'Внесіть підтверджену кількість у програму та передайте підписані документи.',
      },
    ],
  },
  {
    id: 'tpl-it',
    name: 'Робота в програмі / ІТ-інструкція',
    description: 'Авторизація, заповнення полів, перевірка та збереження документа',
    steps: [
      {
        title: 'Вхід у систему та відкриття потрібного розділу',
        content: 'Відкрийте програму, авторизуйтеся під своїм профілем і перейдіть у відповідне меню.',
      },
      {
        title: 'Створення документа та заповнення обов’язкових полів',
        content: 'Натисніть «Створити», заповніть усі обов’язкові реквізити (контрагент, склад, номенклатура).',
      },
      {
        title: 'Перевірка введених даних та збереження / проведення',
        content: 'Перевірте правильність сум і кількостей, після чого натисніть «Провести та закрити».',
      },
    ],
  },
  {
    id: 'tpl-qc',
    name: 'Контроль якості / Перевірка обладнання',
    description: 'Візуальний огляд, перевірка параметрів, дії при виявленні браку',
    steps: [
      {
        title: 'Візуальний огляд та перевірка маркування',
        content: 'Огляньте виріб або вузол на відсутність дефектів, подряпин та перевірте чіткість маркування.',
      },
      {
        title: 'Заміри контрольних параметрів',
        content: 'Виконайте вимірювання згідно з картою контролю та порівняйте з допустимими відхиленнями.',
      },
      {
        title: 'Дії у разі виявлення невідповідності (браку)',
        content: 'Відкладіть невідповідну одиницю в ізолятор браку, промаркуйте червоною біркою та повідомте відповідального.',
      },
    ],
  },
];

interface AutoResizeTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  minRows?: number;
}

const AutoResizeTextarea: React.FC<AutoResizeTextareaProps> = ({
  value,
  minRows = 2,
  className = '',
  ...props
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={textareaRef}
      value={value}
      rows={minRows}
      className={`${className} overflow-hidden resize-none`}
      {...props}
    />
  );
};

export const InstructionEditor: React.FC<InstructionEditorProps> = ({
  instruction,
  allInstructions = [],
  groups,
  tags,
  isEditMode,
  currentUserName,
  isAdmin = false,
  users = [],
  isFavorite = false,
  onToggleFavorite,
  onCreateNoteWithInstruction,
  personalNotes = [],
  onToggleAttachNoteToInstruction,
  onToggleAttachNoteToStep,
  onCreateNoteForTarget,
  onUpdatePersonalNote,
  onOpenFloatingNote,
  onOpenNoteInWorkspace,
  searchQuery = '',
  onSelectLinkedInstruction,
  onRequestEditMode,
  otherEditors = [],
  onSwitchToViewMode,
  isFullscreen = false,
  onToggleFullscreen,
  onSave,
  onDelete,
  onDuplicate,
  onExportPdf,
  onViewPhoto,
  onHasChangesChange,
}) => {
  const [formData, setFormData] = useState<Instruction>(instruction);
  const [hasChanges, setHasChanges] = useState(false);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);
  const [isGroupPickerOpen, setIsGroupPickerOpen] = useState(false);
  const [isTagPickerOpen, setIsTagPickerOpen] = useState(false);
  const [saveToast, setSaveToast] = useState(false);
  const [pasteToast, setPasteToast] = useState<string | null>(null);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

  // Templates & Link insertion & Drag-and-Drop & Photo Annotation state
  const [isTemplateMenuOpen, setIsTemplateMenuOpen] = useState(false);
  const [linkPickerStepIndex, setLinkPickerStepIndex] = useState<number | null>(null);
  const [linkSearchQuery, setLinkSearchQuery] = useState('');
  const [draggedStepIndex, setDraggedStepIndex] = useState<number | null>(null);
  const [dragOverStepIndex, setDragOverStepIndex] = useState<number | null>(null);
  const [annotatingPhotoTarget, setAnnotatingPhotoTarget] = useState<{
    stepIndex: number;
    photo: StepPhoto;
  } | null>(null);

  // Admin-only Employee Read Tracking state
  const [isViewsModalOpen, setIsViewsModalOpen] = useState(false);
  const [instructionViews, setInstructionViews] = useState<InstructionViewEntry[]>([]);
  const [loadingViews, setLoadingViews] = useState(false);

  // Personal Notes attachment & quick-open modal state
  const [isInstNotePickerOpen, setIsInstNotePickerOpen] = useState(false);
  const [stepNotePickerId, setStepNotePickerId] = useState<string | null>(null);
  const [openedNoteModal, setOpenedNoteModal] = useState<{
    noteId: string;
    stepId?: string;
    stepNumber?: number;
    stepTitle?: string;
  } | null>(null);
  const [modalNoteTitleDraft, setModalNoteTitleDraft] = useState('');
  const [modalNoteContentDraft, setModalNoteContentDraft] = useState('');
  const [modalNoteSaveStatus, setModalNoteSaveStatus] = useState<'saved' | 'saving' | null>(null);

  const attachedNotesToInstruction = personalNotes.filter((n) =>
    (n.attachedInstructionIds || []).includes(formData.id)
  );

  const activeModalNote = openedNoteModal
    ? personalNotes.find((n) => n.id === openedNoteModal.noteId) || null
    : null;

  useEffect(() => {
    if (activeModalNote) {
      setModalNoteTitleDraft(activeModalNote.title);
      setModalNoteContentDraft(activeModalNote.content);
      setModalNoteSaveStatus(null);
    }
  }, [activeModalNote?.id]);

  useEffect(() => {
    if (!activeModalNote || !onUpdatePersonalNote) return;
    if (
      modalNoteTitleDraft === activeModalNote.title &&
      modalNoteContentDraft === activeModalNote.content
    ) {
      return;
    }
    setModalNoteSaveStatus('saving');
    const timer = setTimeout(async () => {
      const now = new Date();
      const pad = (n: number) => n.toString().padStart(2, '0');
      const nowStr = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()} ${pad(
        now.getHours()
      )}:${pad(now.getMinutes())}`;
      await onUpdatePersonalNote({
        ...activeModalNote,
        title: modalNoteTitleDraft.trim() || 'Нотатка без назви',
        content: modalNoteContentDraft,
        updatedAt: nowStr,
      });
      setModalNoteSaveStatus('saved');
    }, 400);
    return () => clearTimeout(timer);
  }, [modalNoteTitleDraft, modalNoteContentDraft]);

  // Transient Checklist state for operator in read-only mode (cleared upon switching instructions / leaving)
  const [completedStepIds, setCompletedStepIds] = useState<Set<string>>(new Set());
  const [dismissedConcurrentWarning, setDismissedConcurrentWarning] = useState<boolean>(false);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceFileInputRef = useRef<HTMLInputElement>(null);
  const [targetStepIndexForUpload, setTargetStepIndexForUpload] = useState<number>(0);
  const [replaceFileTarget, setReplaceFileTarget] = useState<{
    stepIndex: number;
    fileId: string;
  } | null>(null);

  // Listen for Escape key to exit fullscreen
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen && onToggleFullscreen) {
        onToggleFullscreen();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen, onToggleFullscreen]);

  // Reset checklist and sync form when active instruction changes
  useEffect(() => {
    setFormData(instruction);
    setHasChanges(false);
    onHasChangesChange?.(false, instruction);
    setActiveStepIndex(0);
    setIsGroupPickerOpen(false);
    setIsTagPickerOpen(false);
    setIsTemplateMenuOpen(false);
    setLinkPickerStepIndex(null);
    // Transient checklist resets upon switching instructions!
    setCompletedStepIds(new Set());
    setDismissedConcurrentWarning(false);
  }, [instruction.id, isEditMode]);

  // Fetch read views count for Admin when instruction changes or modal opens
  useEffect(() => {
    if (!isAdmin || !instruction.id) {
      setInstructionViews([]);
      return;
    }
    let cancelled = false;
    api
      .getInstructionViews(instruction.id)
      .then((list) => {
        if (!cancelled) setInstructionViews(list || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [instruction.id, isAdmin, isViewsModalOpen]);

  // Clipboard image paste (Ctrl+V) directly into the active step in Edit Mode
  useEffect(() => {
    if (!isEditMode) return;
    const handlePaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      const imageFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) imageFiles.push(f);
        }
      }
      if (imageFiles.length === 0) return;

      e.preventDefault();
      const targetIdx = Math.min(
        Math.max(0, activeStepIndex),
        Math.max(0, formData.steps.length - 1)
      );
      const newPhotos: StepPhoto[] = [];
      for (let i = 0; i < imageFiles.length; i++) {
        try {
          const dataUrl = await readFileAsDataUrl(imageFiles[i]);
          newPhotos.push({
            id: `p-paste-${Date.now()}-${i}`,
            name: `Скріншот_${new Date().toLocaleTimeString('uk-UA').replace(/:/g, '-')}.png`,
            dataUrl,
          });
        } catch (err) {
          console.error('Failed to read pasted image', err);
        }
      }

      if (newPhotos.length > 0) {
        setFormData((prev) => {
          const nextSteps = [...prev.steps];
          const step = nextSteps[targetIdx];
          if (!step) return prev;
          nextSteps[targetIdx] = {
            ...step,
            photos: [...(step.photos || []), ...newPhotos],
          };
          const updated = { ...prev, steps: nextSteps };
          setHasChanges(true);
          onHasChangesChange?.(true, updated);
          return updated;
        });
        setPasteToast(`Додано скріншот з буфера обміну до кроку №${targetIdx + 1}`);
        setTimeout(() => setPasteToast(null), 3000);
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isEditMode, activeStepIndex, formData.steps.length]);

  const updateFormData = (updates: Partial<Instruction>) => {
    setFormData((prev) => {
      const updated = { ...prev, ...updates };
      setHasChanges(true);
      onHasChangesChange?.(true, updated);
      return updated;
    });
  };

  const handleSave = () => {
    const updated = {
      ...formData,
      updatedAt: new Date().toLocaleDateString('uk-UA') + ' рр.',
    };
    onSave(updated);
    setFormData(updated);
    setHasChanges(false);
    onHasChangesChange?.(false, updated);
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 2500);
  };

  const currentGroup = groups.find((g) => g.id === formData.groupId);
  const currentSubGroup = currentGroup?.subGroups.find((sg) => sg.id === formData.subGroupId);
  const groupLabel = [currentGroup?.name, currentSubGroup?.name].filter(Boolean).join(' > ') || 'Виберіть групу';

  const selectGroupAndSubGroup = (groupId: string, subGroupId?: string) => {
    updateFormData({ groupId, subGroupId: subGroupId || undefined });
    setIsGroupPickerOpen(false);
  };

  const toggleTag = (tagName: string) => {
    const currentTags = formData.tags || [];
    const newTags = currentTags.includes(tagName)
      ? currentTags.filter((t) => t !== tagName)
      : [...currentTags, tagName];
    updateFormData({ tags: newTags });
  };

  const updateStep = (index: number, stepUpdates: Partial<InstructionStep>) => {
    const newSteps = [...formData.steps];
    newSteps[index] = { ...newSteps[index], ...stepUpdates };
    updateFormData({ steps: newSteps });
  };

  const addStep = () => {
    const newStep: InstructionStep = {
      id: `s-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      title: `Новий крок ${formData.steps.length + 1}`,
      content: '',
      photos: [],
      files: [],
      hasChecklist: true,
    };
    updateFormData({ steps: [...formData.steps, newStep] });
    setActiveStepIndex(formData.steps.length);
  };

  const applyTemplate = (tpl: InstructionTemplate) => {
    const generatedSteps: InstructionStep[] = tpl.steps.map((s, idx) => ({
      id: `s-${Date.now()}-${idx}`,
      title: s.title,
      content: s.content,
      photos: [],
      files: [],
      hasChecklist: true,
    }));
    const hasExistingContent =
      formData.steps.length > 1 ||
      (formData.steps[0] &&
        (formData.steps[0].photos?.length > 0 ||
          formData.steps[0].files?.length > 0 ||
          (formData.steps[0].content &&
            formData.steps[0].content !== 'Опишіть перший етап виконання завдання...')));

    if (hasExistingContent) {
      updateFormData({ steps: [...formData.steps, ...generatedSteps] });
    } else {
      updateFormData({
        description: formData.description || tpl.description,
        steps: generatedSteps,
      });
    }
    setIsTemplateMenuOpen(false);
  };

  const insertInstructionLink = (stepIndex: number, targetInst: Instruction) => {
    const step = formData.steps[stepIndex];
    if (!step) return;
    const token = `[[inst:${targetInst.id}|${targetInst.title}]]`;
    const nextContent = step.content
      ? `${step.content.trimEnd()} ${token}`
      : `Див. інструкцію: ${token}`;
    updateStep(stepIndex, { content: nextContent });
    setLinkPickerStepIndex(null);
    setLinkSearchQuery('');
  };

  const removeStep = (index: number) => {
    if (formData.steps.length <= 1) {
      alert('Інструкція повинна містити щонайменше один крок.');
      return;
    }
    const newSteps = formData.steps.filter((_, i) => i !== index);
    updateFormData({ steps: newSteps });
    if (activeStepIndex >= newSteps.length) {
      setActiveStepIndex(Math.max(0, newSteps.length - 1));
    }
  };

  const moveStep = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= formData.steps.length) return;

    const newSteps = [...formData.steps];
    const [moved] = newSteps.splice(index, 1);
    newSteps.splice(targetIndex, 0, moved);
    updateFormData({ steps: newSteps });
    setActiveStepIndex(targetIndex);
  };

  const handleStepDrop = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    const newSteps = [...formData.steps];
    const [moved] = newSteps.splice(fromIndex, 1);
    newSteps.splice(toIndex, 0, moved);
    updateFormData({ steps: newSteps });
    setActiveStepIndex(toIndex);
  };

  // Checklist toggle for operator in read-only mode
  const toggleStepCompleted = (stepId: string) => {
    setCompletedStepIds((prev) => {
      const next = new Set(prev);
      if (next.has(stepId)) {
        next.delete(stepId);
      } else {
        next.add(stepId);
      }
      return next;
    });
  };

  const resetChecklist = () => {
    setCompletedStepIds(new Set());
  };

  // Total checklist items
  const checklistSteps = formData.steps.filter((s) => s.hasChecklist !== false);
  const completedCount = checklistSteps.filter((s) => completedStepIds.has(s.id)).length;
  const progressPercent = checklistSteps.length > 0 ? Math.round((completedCount / checklistSteps.length) * 100) : 0;

  // Photo uploading
  const triggerAddPhoto = (stepIndex: number) => {
    setTargetStepIndexForUpload(stepIndex);
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
      photoInputRef.current.click();
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newPhotos: StepPhoto[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const dataUrl = await readFileAsDataUrl(file);
        newPhotos.push({
          id: `p-${Date.now()}-${i}`,
          name: file.name,
          dataUrl,
        });
      } catch (err) {
        console.error('Failed to read image', err);
      }
    }

    if (newPhotos.length > 0) {
      const step = formData.steps[targetStepIndexForUpload];
      updateStep(targetStepIndexForUpload, {
        photos: [...(step.photos || []), ...newPhotos],
      });
    }
  };

  const removePhoto = (stepIndex: number, photoId: string) => {
    const step = formData.steps[stepIndex];
    updateStep(stepIndex, {
      photos: step.photos.filter((p) => p.id !== photoId),
    });
  };

  const handleSaveAnnotatedPhoto = (annotatedDataUrl: string) => {
    if (!annotatingPhotoTarget) return;
    const { stepIndex, photo } = annotatingPhotoTarget;
    const step = formData.steps[stepIndex];
    if (!step) return;
    const updatedPhotos = (step.photos || []).map((p) =>
      p.id === photo.id ? { ...p, dataUrl: annotatedDataUrl } : p
    );
    updateStep(stepIndex, { photos: updatedPhotos });
    setAnnotatingPhotoTarget(null);
  };

  // File uploading
  const triggerAddFile = (stepIndex: number) => {
    setTargetStepIndexForUpload(stepIndex);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const nowIso = new Date().toISOString();
    const newFiles: AttachmentFile[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const type = detectFileType(file.name);
        newFiles.push({
          id: `f-${Date.now()}-${i}`,
          name: file.name,
          size: file.size,
          type,
          mimeType: file.type || 'application/octet-stream',
          dataUrl,
          attachedAt: nowIso,
          verifiedAt: nowIso,
          verifiedBy: currentUserName || 'Користувач',
        });
      } catch (err) {
        console.error('Failed to read file', err);
      }
    }

    if (newFiles.length > 0) {
      const step = formData.steps[targetStepIndexForUpload];
      updateStep(targetStepIndexForUpload, {
        files: [...(step.files || []), ...newFiles],
      });
    }
  };

  const triggerReplaceFile = (stepIndex: number, fileId: string) => {
    setReplaceFileTarget({ stepIndex, fileId });
    if (replaceFileInputRef.current) {
      replaceFileInputRef.current.value = '';
      replaceFileInputRef.current.click();
    }
  };

  const handleReplaceFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !replaceFileTarget) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const type = detectFileType(file.name);
      const nowIso = new Date().toISOString();
      const { stepIndex, fileId } = replaceFileTarget;
      const newSteps = [...formData.steps];
      const step = newSteps[stepIndex];
      const updatedFiles = (step.files || []).map((f) =>
        f.id === fileId
          ? {
              ...f,
              name: file.name,
              size: file.size,
              type,
              mimeType: file.type || 'application/octet-stream',
              dataUrl,
              attachedAt: nowIso,
              verifiedAt: nowIso,
              verifiedBy: currentUserName || 'Користувач',
            }
          : f
      );
      newSteps[stepIndex] = { ...step, files: updatedFiles };
      const updatedInst: Instruction = {
        ...formData,
        steps: newSteps,
        updatedAt: new Date().toLocaleDateString('uk-UA') + ' рр.',
      };
      setFormData(updatedInst);
      onSave(updatedInst);
      setHasChanges(false);
      onHasChangesChange?.(false, updatedInst);
      setSaveToast(true);
      setTimeout(() => setSaveToast(false), 2500);
    } catch (err) {
      console.error('Failed to replace file', err);
    } finally {
      setReplaceFileTarget(null);
    }
  };

  const handleConfirmFileValidity = (stepIndex: number, fileId: string) => {
    const nowIso = new Date().toISOString();
    const newSteps = [...formData.steps];
    const step = newSteps[stepIndex];
    const updatedFiles = (step.files || []).map((f) =>
      f.id === fileId
        ? {
            ...f,
            verifiedAt: nowIso,
            verifiedBy: currentUserName || 'Користувач',
          }
        : f
    );
    newSteps[stepIndex] = { ...step, files: updatedFiles };
    const updatedInst: Instruction = {
      ...formData,
      steps: newSteps,
      updatedAt: new Date().toLocaleDateString('uk-UA') + ' рр.',
    };
    setFormData(updatedInst);
    onSave(updatedInst);
    setHasChanges(false);
    onHasChangesChange?.(false, updatedInst);
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 2500);
  };

  const handleConfirmInstructionValidity = () => {
    const nowIso = new Date().toISOString();
    const updatedInst: Instruction = {
      ...formData,
      lastVerifiedAt: nowIso,
      lastVerifiedBy: currentUserName || 'Користувач',
      updatedAt: new Date().toLocaleDateString('uk-UA') + ' рр.',
    };
    setFormData(updatedInst);
    onSave(updatedInst);
    setHasChanges(false);
    onHasChangesChange?.(false, updatedInst);
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 2500);
  };

  const removeFile = (stepIndex: number, fileId: string) => {
    const step = formData.steps[stepIndex];
    updateStep(stepIndex, {
      files: step.files.filter((f) => f.id !== fileId),
    });
  };

  const validityMonths = getConfiguredValidityMonths();

  // Helper to highlight search query inside plain text
  const renderHighlightedText = (text: string) => {
    const q = searchQuery.trim();
    if (!q) return text;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
    return parts.map((part, idx) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <mark
          key={idx}
          className="bg-amber-200 dark:bg-amber-500/40 text-slate-900 dark:text-amber-100 px-0.5 rounded font-semibold"
        >
          {part}
        </mark>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    );
  };

  // Helper to render step content with clickable [[inst:id|Title]] links and search highlighting
  const renderRichStepContent = (content: string) => {
    if (!content) return 'Опис відсутній.';
    const regex = /\[\[inst:([^|\]]+)\|([^\]]+)\]\]/g;
    const elements: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(content)) !== null) {
      if (match.index > lastIndex) {
        const plainSegment = content.slice(lastIndex, match.index);
        elements.push(
          <React.Fragment key={`txt-${lastIndex}`}>
            {renderHighlightedText(plainSegment)}
          </React.Fragment>
        );
      }
      const targetId = match[1];
      const targetTitle = match[2];
      const targetExists = allInstructions.some((i) => i.id === targetId);

      elements.push(
        <button
          key={`lnk-${match.index}`}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (targetExists && onSelectLinkedInstruction) {
              onSelectLinkedInstruction(targetId);
            }
          }}
          className={`inline-flex items-center gap-1 px-2 py-0.5 mx-0.5 rounded-md text-xs font-semibold border transition-colors ${
            targetExists
              ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/80 cursor-pointer'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 line-through cursor-not-allowed'
          }`}
          title={
            targetExists
              ? `Перейти до інструкції: «${targetTitle}»`
              : 'Пов’язану інструкцію не знайдено або видалено'
          }
        >
          <Link2 className="w-3 h-3 shrink-0" />
          <span>{renderHighlightedText(targetTitle)}</span>
        </button>
      );
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < content.length) {
      elements.push(
        <React.Fragment key={`txt-end`}>
          {renderHighlightedText(content.slice(lastIndex))}
        </React.Fragment>
      );
    }

    return elements;
  };

  const renderFileBadge = (file: AttachmentFile, stepIndex: number) => {
    let badgeColor = 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
    let iconColor = 'text-slate-500 dark:text-slate-400';
    let label = 'FILE';

    switch (file.type) {
      case 'pdf':
        badgeColor = 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800';
        iconColor = 'text-rose-600 dark:text-rose-400';
        label = 'PDF';
        break;
      case 'word':
        badgeColor = 'bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800';
        iconColor = 'text-blue-600 dark:text-blue-400';
        label = 'DOC';
        break;
      case 'excel':
        badgeColor = 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
        iconColor = 'text-emerald-600 dark:text-emerald-400';
        label = 'XLS';
        break;
      case 'txt':
        badgeColor = 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700';
        iconColor = 'text-slate-500 dark:text-slate-400';
        label = 'TXT';
        break;
      case 'adobe':
        badgeColor = 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
        iconColor = 'text-amber-600 dark:text-amber-400';
        label = 'PSD';
        break;
      case 'corel':
        badgeColor = 'bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800';
        iconColor = 'text-teal-600 dark:text-teal-400';
        label = 'CDR';
        break;
    }

    const fileExpired = isFileExpired(file, formData.createdAt || formData.updatedAt);
    const fileDateLabel = formatShortUaDate(
      file.verifiedAt || file.attachedAt || formData.createdAt || formData.updatedAt
    );

    return (
      <div
        key={file.id}
        className={`group flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-all ${
          fileExpired
            ? 'bg-rose-50/90 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200 border-rose-400 dark:border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800'
            : badgeColor
        }`}
      >
        <span className={`font-black text-[10px] uppercase px-1 rounded bg-white/80 dark:bg-slate-900/80 shadow-2xs ${iconColor}`}>
          {label}
        </span>
        <button
          type="button"
          onClick={() => openOrDownloadFile(file)}
          className="font-medium hover:underline truncate max-w-[200px] text-left cursor-pointer"
          title={`Відкрити/Завантажити ${file.name} (${formatFileSize(file.size)})`}
        >
          {renderHighlightedText(file.name)}
        </button>
        <span className="text-[10px] opacity-70 shrink-0">
          {formatFileSize(file.size)}
        </span>
        <span
          className="text-[10px] opacity-75 shrink-0"
          title={file.verifiedBy ? `Підтвердив: ${file.verifiedBy}` : 'Дата прикріплення / перевірки'}
        >
          • від {fileDateLabel}
        </span>

        {fileExpired && (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
            <AlertTriangle className="w-3 h-3" />
            <span>Потребує підтвердження (&gt; {validityMonths} міс.)</span>
          </span>
        )}

        {isEditMode && (
          <div className="flex items-center gap-1 ml-1">
            <button
              type="button"
              onClick={() => handleConfirmFileValidity(stepIndex, file.id)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                fileExpired
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                  : 'bg-white/80 dark:bg-slate-900/80 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
              }`}
              title={`Підтвердити, що цей файл актуальний (продовжити на ${validityMonths} міс.)`}
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>Підтвердити</span>
            </button>
            <button
              type="button"
              onClick={() => triggerReplaceFile(stepIndex, file.id)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-white/80 dark:bg-slate-900/80 hover:bg-sky-50 dark:hover:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-300 dark:border-sky-800 transition-colors cursor-pointer"
              title="Замінити цей файл на нову актуальну версію"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Замінити…</span>
            </button>
            <button
              type="button"
              onClick={() => removeFile(stepIndex, file.id)}
              className="text-slate-400 hover:text-rose-600 p-0.5 rounded transition-colors cursor-pointer"
              title="Видалити файл"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  };

  const expiredStatus = getInstructionExpiredStatus(formData);
  const lastVerifiedDateStr = formatShortUaDate(
    formData.lastVerifiedAt || formData.createdAt || formData.updatedAt
  );

  const openViewsModal = async () => {
    if (!isAdmin) return;
    setIsViewsModalOpen(true);
    setLoadingViews(true);
    try {
      const list = await api.getInstructionViews(formData.id);
      setInstructionViews(list || []);
    } catch {
      // ignore
    } finally {
      setLoadingViews(false);
    }
  };

  return (
    <main className="flex-1 h-full bg-white dark:bg-[#0f131a] flex flex-col overflow-hidden text-slate-800 dark:text-slate-200 select-none transition-colors duration-150">
      {/* Hidden file pickers */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handlePhotoUpload}
      />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFileUpload}
      />
      <input
        ref={replaceFileInputRef}
        type="file"
        className="hidden"
        onChange={handleReplaceFileUpload}
      />

      {/* Concurrent Editing Alert Banner */}
      {isEditMode && otherEditors.length > 0 && !dismissedConcurrentWarning && (
        <ConcurrentEditorsBanner
          otherEditors={otherEditors}
          onSwitchToViewMode={onSwitchToViewMode || (() => {})}
          onDismissWarning={() => setDismissedConcurrentWarning(true)}
        />
      )}

      {/* Validity Alert Banner (visible in both Read and Edit modes) */}
      {expiredStatus.isExpired && (
        <div className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-800/80 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="text-xs">
              <div className="font-bold text-rose-900 dark:text-rose-200">
                Потребує підтвердження актуальності (минуло понад {validityMonths} міс.)
              </div>
              <div className="text-[11px] text-rose-700 dark:text-rose-300">
                {expiredStatus.bodyExpired && (
                  <span>Інструкція не перевірялась з {lastVerifiedDateStr}. </span>
                )}
                {expiredStatus.expiredFilesCount > 0 && (
                  <span>
                    Прикріплених файлів, що потребують підтвердження або заміни:{' '}
                    <strong>{expiredStatus.expiredFilesCount} шт.</strong>{' '}
                  </span>
                )}
                {!isEditMode && (
                  <span className="underline font-medium">
                    Для підтвердження актуальності увійдіть у режим редагування.
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isEditMode ? (
              expiredStatus.bodyExpired && (
                <button
                  type="button"
                  onClick={handleConfirmInstructionValidity}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Підтвердити актуальність інструкції (на {validityMonths} міс.)</span>
                </button>
              )
            ) : (
              onRequestEditMode && (
                <button
                  type="button"
                  onClick={onRequestEditMode}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Увійти в редагування для підтвердження</span>
                </button>
              )
            )}
          </div>
        </div>
      )}

      {/* Top Header Row */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131720] space-y-3">
        {/* Row 1: Title input (or read view) + Action buttons */}
        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 shrink-0">
            Назва
          </label>
          <div className="relative flex-1 min-w-0 flex items-center gap-2">
            {isEditMode ? (
              <input
                type="text"
                value={formData.title}
                onChange={(e) => updateFormData({ title: e.target.value })}
                placeholder="Введіть назву інструкції..."
                className="w-full px-3 py-1.5 text-sm font-semibold bg-white dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 text-slate-900 dark:text-slate-100 shadow-2xs"
              />
            ) : (
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate py-1">
                {renderHighlightedText(formData.title)}
              </h2>
            )}

            {/* Personal Favorite / Pin Toggle */}
            {onToggleFavorite && (
              <button
                type="button"
                onClick={onToggleFavorite}
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                  isFavorite
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-500'
                    : 'bg-white dark:bg-[#1a202c] border-slate-200 dark:border-slate-700 text-slate-400 hover:text-amber-500'
                }`}
                title={
                  isFavorite
                    ? 'Прибрати інструкцію з обраних (закріплених)'
                    : 'Закріпити інструкцію в «Обрані» (для себе)'
                }
              >
                <Star className={`w-4 h-4 ${isFavorite ? 'fill-amber-400 text-amber-500' : ''}`} />
              </button>
            )}

            {/* Open Attached Note(s) Button for this Instruction */}
            {attachedNotesToInstruction.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setOpenedNoteModal({
                    noteId: attachedNotesToInstruction[0].id,
                  })
                }
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer shrink-0"
                title="Відкрити особисту нотатку, прикріплену до цієї інструкції"
              >
                <StickyNote className="w-3.5 h-3.5" />
                <span className="max-w-[160px] truncate">
                  {attachedNotesToInstruction.length === 1
                    ? attachedNotesToInstruction[0].title || 'Відкрити нотатку'
                    : `Нотатки (${attachedNotesToInstruction.length})`}
                </span>
              </button>
            )}

            {/* Attach Personal Note to Instruction Picker */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setStepNotePickerId(null);
                  setIsInstNotePickerOpen((prev) => !prev);
                }}
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer flex items-center gap-1 text-xs font-medium ${
                  isInstNotePickerOpen || attachedNotesToInstruction.length > 0
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    : 'bg-white dark:bg-[#1a202c] border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:border-emerald-300 dark:hover:border-emerald-800'
                }`}
                title="Прикріпити особисту нотатку до цієї інструкції"
              >
                <StickyNote className="w-4 h-4" />
                <Plus className="w-3 h-3 -ml-0.5" />
              </button>

              {isInstNotePickerOpen && (
                <div className="absolute left-0 top-9 z-40 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-2.5 text-xs space-y-2 animate-fadeIn">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Прикріпити нотатку до інструкції:
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsInstNotePickerOpen(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {personalNotes.length === 0 ? (
                      <div className="py-3 text-center text-[11px] text-slate-400">
                        У вас ще немає особистих нотаток
                      </div>
                    ) : (
                      personalNotes.map((note) => {
                        const isAttached = (note.attachedInstructionIds || []).includes(
                          formData.id
                        );
                        return (
                          <div
                            key={note.id}
                            className="flex items-center justify-between gap-1.5 py-1.5 px-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onToggleAttachNoteToInstruction?.(note.id, formData.id)
                              }
                              className="flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer"
                            >
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                                  isAttached
                                    ? 'bg-emerald-600 text-white'
                                    : 'border border-slate-300 dark:border-slate-600'
                                }`}
                              >
                                {isAttached && <Check className="w-3 h-3" />}
                              </span>
                              <span
                                className={`truncate ${
                                  isAttached
                                    ? 'font-bold text-emerald-700 dark:text-emerald-300'
                                    : 'text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                {note.title || 'Нотатка без назви'}
                              </span>
                            </button>
                            {isAttached && (
                              <button
                                type="button"
                                onClick={() => {
                                  setIsInstNotePickerOpen(false);
                                  setOpenedNoteModal({ noteId: note.id });
                                }}
                                className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold hover:bg-emerald-200 cursor-pointer shrink-0"
                              >
                                Відкрити
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      setIsInstNotePickerOpen(false);
                      if (onCreateNoteForTarget) {
                        const created = await onCreateNoteForTarget({
                          instructionId: formData.id,
                        });
                        if (created) {
                          setOpenedNoteModal({ noteId: created.id });
                        }
                      } else if (onCreateNoteWithInstruction) {
                        onCreateNoteWithInstruction();
                      }
                    }}
                    className="w-full py-1.5 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Створити нову нотатку</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {isEditMode && (
              <button
                type="button"
                onClick={handleSave}
                className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold text-white transition-all cursor-pointer shadow-xs ${
                  hasChanges
                    ? 'bg-sky-600 hover:bg-sky-700 ring-2 ring-sky-300'
                    : 'bg-sky-600 hover:bg-sky-700'
                }`}
              >
                <Save className="w-3.5 h-3.5" />
                <span>Зберегти</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onExportPdf(formData, null)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-[#1a202c] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-medium transition-colors cursor-pointer shadow-2xs"
            >
              <FileDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>Експорт у PDF</span>
            </button>

            {/* Admin-only: Employee Read Tracking Button */}
            {isAdmin && (
              <button
                type="button"
                onClick={openViewsModal}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
                title="Ознайомлення працівників (тільки для Адміна): хто і коли читав цю інструкцію"
              >
                <Eye className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Ознайомлення ({instructionViews.length})</span>
              </button>
            )}

            {/* Instruction History Button */}
            <button
              type="button"
              onClick={() => setIsHistoryModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-[#1a202c] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-medium transition-colors cursor-pointer shadow-2xs"
              title="Історія змін цієї інструкції"
            >
              <History className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Історія</span>
            </button>

            {/* Fullscreen Mode Toggle */}
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer shadow-2xs border ${
                  isFullscreen
                    ? 'bg-sky-600 hover:bg-sky-700 text-white border-sky-600'
                    : 'bg-white dark:bg-[#1a202c] hover:bg-slate-50 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
                title={isFullscreen ? 'Згорнути на звичайний екран (Esc)' : 'Відкрити інструкцію на весь екран'}
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>Згорнути</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>На весь екран</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Group selector + Duplicate & Delete button */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 shrink-0">
              Групи
            </label>
            <div className="relative">
              {isEditMode ? (
                <button
                  type="button"
                  onClick={() => setIsGroupPickerOpen(!isGroupPickerOpen)}
                  className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 dark:bg-[#1a202c] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  <span className="font-medium truncate max-w-sm">{groupLabel}</span>
                  <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                </button>
              ) : (
                <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-200">
                  <span className="font-medium truncate max-w-sm">{groupLabel}</span>
                  <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                </div>
              )}

              {isEditMode && isGroupPickerOpen && (
                <div className="absolute left-0 top-8 z-30 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-2 text-xs space-y-1 animate-fadeIn">
                  <div className="px-2 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Виберіть групу для інструкції:
                  </div>
                  {groups.map((g) => (
                    <div key={g.id} className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => selectGroupAndSubGroup(g.id)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                          formData.groupId === g.id && !formData.subGroupId
                            ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 font-semibold'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span className="truncate">{g.name}</span>
                      </button>
                      {g.subGroups.map((sg) => (
                        <button
                          key={sg.id}
                          type="button"
                          onClick={() => selectGroupAndSubGroup(g.id, sg.id)}
                          className={`w-full flex items-center gap-2 pl-6 pr-2.5 py-1 rounded-md text-left transition-colors ${
                            formData.groupId === g.id && formData.subGroupId === sg.id
                              ? 'bg-sky-100 dark:bg-sky-950 text-sky-900 dark:text-sky-200 font-bold'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          <ChevronRight className="w-3 h-3 text-slate-400" />
                          <span className="truncate">{sg.name}</span>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Action buttons on right: Validity status, Confirm Validity, Clone and Delete */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                expiredStatus.isExpired
                  ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                  : 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
              }`}
              title={
                formData.lastVerifiedBy
                  ? `Підтвердив: ${formData.lastVerifiedBy} (${lastVerifiedDateStr})`
                  : `Дата відліку актуальності: ${lastVerifiedDateStr}`
              }
            >
              {expiredStatus.isExpired ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>Потребує підтвердження (від {lastVerifiedDateStr})</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Актуальна (від {lastVerifiedDateStr})</span>
                </>
              )}
            </span>

            {isEditMode && (
              <>
                <button
                  type="button"
                  onClick={handleConfirmInstructionValidity}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 rounded-lg font-semibold transition-colors cursor-pointer"
                  title={`Підтвердити актуальність цієї інструкції на наступні ${validityMonths} міс.`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Підтвердити актуальність</span>
                </button>

                <button
                  type="button"
                  onClick={() => onDuplicate(formData)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 bg-white dark:bg-[#1a202c] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors cursor-pointer"
                  title="Створити копію (клон) цієї інструкції"
                >
                  <Copy className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Дублювати</span>
                </button>

                <button
                  type="button"
                  onClick={() => onDelete(formData)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg transition-colors cursor-pointer"
                  title="Перемістити цю інструкцію в Кошик (на 30 днів)"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>У кошик</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Row 3: Tags List */}
        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 shrink-0">
            Теги
          </label>
          <div className="flex flex-wrap items-center gap-1.5 flex-1">
            {formData.tags?.map((tagName) => {
              const tagObj = tags.find((t) => t.name === tagName);
              const style = getTagStyle(tagObj?.color);
              return (
                <span
                  key={tagName}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium ${style.bg} ${style.text}`}
                >
                  <span>{tagName}</span>
                  {isEditMode && (
                    <button
                      type="button"
                      onClick={() => toggleTag(tagName)}
                      className="hover:opacity-75 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              );
            })}

            {isEditMode && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsTagPickerOpen(!isTagPickerOpen)}
                  className="px-2 py-0.5 rounded-md text-xs bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-medium cursor-pointer"
                >
                  + Додати тег
                </button>

                {isTagPickerOpen && (
                  <div className="absolute left-0 top-7 z-30 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg p-2.5 text-xs space-y-1.5 animate-fadeIn">
                    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                      Оберіть теги:
                    </div>
                    <div className="flex flex-wrap gap-1 max-h-40 overflow-y-auto">
                      {tags.map((t) => {
                        const isAssigned = formData.tags?.includes(t.name);
                        const style = getTagStyle(t.color);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => toggleTag(t.name)}
                            className={`px-2 py-1 rounded text-xs cursor-pointer border flex items-center gap-1 ${
                              isAssigned
                                ? `${style.bg} ${style.text} ring-1 ring-sky-500 font-bold border-sky-400`
                                : `${style.bg} ${style.text} border-transparent opacity-80 hover:opacity-100`
                            }`}
                          >
                            {isAssigned && <Check className="w-3 h-3" />}
                            <span>{t.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Short Description */}
        <div>
          {isEditMode ? (
            <AutoResizeTextarea
              value={formData.description || ''}
              onChange={(e) => updateFormData({ description: e.target.value })}
              placeholder="Короткий опис інструкції..."
              minRows={2}
              className="w-full px-3 py-2 text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 shadow-2xs leading-relaxed"
            />
          ) : (
            formData.description && (
              <div className="p-2.5 bg-slate-50 dark:bg-[#1a202c] border border-slate-200/80 dark:border-slate-700/80 rounded-lg text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {renderHighlightedText(formData.description)}
              </div>
            )
          )}
        </div>
      </div>

      {/* Save Success Toast */}
      {saveToast && (
        <div className="mx-4 mt-2 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 rounded-lg text-xs flex items-center gap-2 animate-fadeIn">
          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>Інструкцію успішно збережено!</span>
        </div>
      )}

      {/* Paste Screenshot Toast */}
      {pasteToast && (
        <div className="mx-4 mt-2 px-3 py-1.5 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 rounded-lg text-xs flex items-center gap-2 animate-fadeIn">
          <ClipboardPaste className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
          <span>{pasteToast}</span>
        </div>
      )}

      {/* Body: Steps Section */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50 dark:bg-[#0b0e14]">
        {/* Section title & global step controls */}
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Кроки
            </h2>
            <span className="text-xs text-slate-400 dark:text-slate-500 font-medium">
              ({formData.steps?.length || 0})
            </span>
            {isEditMode && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-500 dark:text-slate-400">
                <ClipboardPaste className="w-3 h-3 text-sky-500" />
                <span>Ctrl+V вставляє скріншот у вибраний крок</span>
              </span>
            )}
          </div>

          {/* Edit mode controls */}
          {isEditMode ? (
            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Templates Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsTemplateMenuOpen(!isTemplateMenuOpen)}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 rounded-md transition-colors font-semibold cursor-pointer"
                  title="Заповнити кроки з готового шаблону інструкції"
                >
                  <Sparkles className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                  <span>Шаблони</span>
                </button>

                {isTemplateMenuOpen && (
                  <div className="absolute right-0 top-8 z-30 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-2 text-xs space-y-1 animate-fadeIn">
                    <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Готові шаблони кроків:
                    </div>
                    {INSTRUCTION_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applyTemplate(tpl)}
                        className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          {tpl.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                          {tpl.description}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => moveStep(activeStepIndex, 'up')}
                disabled={activeStepIndex === 0}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed rounded-md border border-slate-200 dark:border-slate-700 transition-colors"
                title="Перемістити вибраний крок вище"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => moveStep(activeStepIndex, 'down')}
                disabled={activeStepIndex === formData.steps.length - 1}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed rounded-md border border-slate-200 dark:border-slate-700 transition-colors"
                title="Перемістити вибраний крок нижче"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => triggerAddFile(activeStepIndex)}
                className="flex items-center gap-1 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-300 bg-white dark:bg-[#1a202c] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md transition-colors shadow-2xs cursor-pointer"
                title="Прикріпити файл до поточного кроку"
              >
                <Plus className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                <span>Додати файл</span>
              </button>
              <button
                type="button"
                onClick={() => removeStep(activeStepIndex)}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-md border border-slate-200 dark:border-slate-700 transition-colors"
                title="Видалити вибраний крок"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            /* Read mode: operator checklist progress bar and reset */
            checklistSteps.length > 0 && (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-2 px-3 py-1 bg-white dark:bg-[#181d27] border border-slate-200 dark:border-slate-700 rounded-lg text-xs shadow-2xs">
                  <ListChecks className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span className="text-slate-600 dark:text-slate-300 font-medium">
                    Виконано: <strong>{completedCount}</strong> з <strong>{checklistSteps.length}</strong> ({progressPercent}%)
                  </span>
                  <div className="w-16 bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden ml-1">
                    <div
                      className="bg-emerald-500 h-full transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>
                {completedCount > 0 && (
                  <button
                    type="button"
                    onClick={resetChecklist}
                    className="flex items-center gap-1 px-2.5 py-1 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-[#181d27] border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xs transition-colors cursor-pointer"
                    title="Скинути відмітки виконання для нового циклу"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Скинути</span>
                  </button>
                )}
              </div>
            )
          )}
        </div>

        {/* Steps List */}
        <div className="space-y-4">
          {formData.steps?.map((step, index) => {
            const isCurrentActive = activeStepIndex === index;
            const isStepCompleted = completedStepIds.has(step.id);
            const hasChecklistFeature = step.hasChecklist !== false;
            const isDragTarget = dragOverStepIndex === index && draggedStepIndex !== index;
            const attachedNotesToStep = personalNotes.filter((n) =>
              (n.attachedSteps || []).some(
                (s) => s.instructionId === formData.id && s.stepId === step.id
              )
            );

            return (
              <div
                key={step.id || index}
                draggable={isEditMode}
                onDragStart={(e) => {
                  if (!isEditMode) return;
                  setDraggedStepIndex(index);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e) => {
                  if (!isEditMode || draggedStepIndex === null) return;
                  e.preventDefault();
                  if (dragOverStepIndex !== index) {
                    setDragOverStepIndex(index);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverStepIndex === index) {
                    setDragOverStepIndex(null);
                  }
                }}
                onDrop={(e) => {
                  if (!isEditMode || draggedStepIndex === null) return;
                  e.preventDefault();
                  handleStepDrop(draggedStepIndex, index);
                  setDraggedStepIndex(null);
                  setDragOverStepIndex(null);
                }}
                onDragEnd={() => {
                  setDraggedStepIndex(null);
                  setDragOverStepIndex(null);
                }}
                onClick={() => setActiveStepIndex(index)}
                className={`p-4 rounded-xl border transition-all ${
                  isDragTarget
                    ? 'border-sky-500 ring-2 ring-sky-400/50 bg-sky-50/30 dark:bg-sky-950/20'
                    : isEditMode && isCurrentActive
                    ? 'border-sky-300 dark:border-sky-600 ring-1 ring-sky-200 dark:ring-sky-900 bg-white dark:bg-[#181d27] shadow-xs'
                    : isStepCompleted
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/30 dark:bg-emerald-950/15'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#181d27] hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                {/* Step Header */}
                <div className="flex items-center justify-between gap-3 mb-2.5">
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    {/* Edit Mode: Drag Handle */}
                    {isEditMode && (
                      <span
                        className="text-slate-300 dark:text-slate-600 hover:text-slate-500 dark:hover:text-slate-400 cursor-grab active:cursor-grabbing shrink-0"
                        title="Перетягніть, щоб змінити порядок кроку"
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>
                    )}

                    {/* Read Mode: Checklist Checkbox for Operator */}
                    {!isEditMode && hasChecklistFeature && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleStepCompleted(step.id);
                        }}
                        className={`p-1 rounded transition-colors cursor-pointer ${
                          isStepCompleted
                            ? 'text-emerald-600 dark:text-emerald-400 hover:text-emerald-700'
                            : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                        }`}
                        title={isStepCompleted ? 'Позначити як невиконаний' : 'Позначити крок як виконаний'}
                      >
                        {isStepCompleted ? (
                          <CheckSquare className="w-5 h-5 stroke-[2.5]" />
                        ) : (
                          <Square className="w-5 h-5" />
                        )}
                      </button>
                    )}

                    {/* Step number badge */}
                    <span className={`w-6 h-6 rounded-md border font-bold text-xs flex items-center justify-center shrink-0 ${
                      isStepCompleted
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}>
                      {index + 1}
                    </span>

                    {isEditMode ? (
                      <input
                        type="text"
                        value={step.title}
                        onChange={(e) => updateStep(index, { title: e.target.value })}
                        placeholder="Назва кроку..."
                        className="flex-1 font-semibold text-xs text-slate-900 dark:text-slate-100 bg-transparent border-b border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-sky-500 focus:outline-none px-1 py-0.5"
                      />
                    ) : (
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`font-bold text-xs ${
                          isStepCompleted
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}>
                          {renderHighlightedText(step.title)}
                        </span>
                        {isStepCompleted && (
                          <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold px-1.5 py-0.5 rounded">
                            Виконано
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right side controls of Step Header */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {/* Edit mode: Insert internal link to another instruction */}
                    {isEditMode && allInstructions.length > 1 && (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLinkPickerStepIndex(
                              linkPickerStepIndex === index ? null : index
                            );
                            setLinkSearchQuery('');
                          }}
                          className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-950/70 border border-sky-200 dark:border-sky-800 rounded-md transition-colors cursor-pointer"
                          title="Вставити внутрішнє посилання на іншу інструкцію"
                        >
                          <Link2 className="w-3 h-3" />
                          <span className="hidden md:inline">Посилання</span>
                        </button>

                        {linkPickerStepIndex === index && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 top-8 z-30 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-2 text-xs space-y-1.5 animate-fadeIn"
                          >
                            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">
                              Посилання на інструкцію:
                            </div>
                            <input
                              type="text"
                              value={linkSearchQuery}
                              onChange={(e) => setLinkSearchQuery(e.target.value)}
                              placeholder="Пошук інструкції за назвою..."
                              className="w-full px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-sky-500"
                            />
                            <div className="max-h-44 overflow-y-auto space-y-0.5">
                              {allInstructions
                                .filter(
                                  (i) =>
                                    i.id !== formData.id &&
                                    (!linkSearchQuery.trim() ||
                                      i.title
                                        .toLowerCase()
                                        .includes(linkSearchQuery.toLowerCase()))
                                )
                                .map((targetInst) => (
                                  <button
                                    key={targetInst.id}
                                    type="button"
                                    onClick={() => insertInstructionLink(index, targetInst)}
                                    className="w-full text-left px-2 py-1.5 rounded-md hover:bg-sky-50 dark:hover:bg-sky-950/50 text-slate-700 dark:text-slate-200 flex items-center gap-1.5 truncate cursor-pointer"
                                  >
                                    <Link2 className="w-3 h-3 text-sky-500 shrink-0" />
                                    <span className="truncate">{targetInst.title}</span>
                                  </button>
                                ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Step Personal Notes: Open Attached Note Button & Attach Note Picker */}
                    {attachedNotesToStep.length > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenedNoteModal({
                            noteId: attachedNotesToStep[0].id,
                            stepId: step.id,
                            stepNumber: index + 1,
                            stepTitle: step.title,
                          });
                        }}
                        className="flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer"
                        title="Відкрити особисту нотатку, прикріплену до цього етапу"
                      >
                        <StickyNote className="w-3 h-3" />
                        <span className="max-w-[130px] truncate">
                          {attachedNotesToStep.length === 1
                            ? attachedNotesToStep[0].title || 'Відкрити нотатку'
                            : `Нотатки (${attachedNotesToStep.length})`}
                        </span>
                      </button>
                    )}

                    <div className="relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => {
                          setIsInstNotePickerOpen(false);
                          setStepNotePickerId(stepNotePickerId === step.id ? null : step.id);
                        }}
                        className={`p-1 rounded transition-colors cursor-pointer flex items-center ${
                          stepNotePickerId === step.id || attachedNotesToStep.length > 0
                            ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40'
                            : 'text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400'
                        }`}
                        title="Прикріпити особисту нотатку до цього етапу"
                      >
                        <StickyNote className="w-3.5 h-3.5" />
                        <Plus className="w-2.5 h-2.5 -ml-0.5" />
                      </button>

                      {stepNotePickerId === step.id && (
                        <div className="absolute right-0 top-7 z-40 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-2.5 text-xs space-y-2 animate-fadeIn">
                          <div className="flex items-center justify-between px-1">
                            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">
                              Нотатка для Етапу {index + 1}:
                            </span>
                            <button
                              type="button"
                              onClick={() => setStepNotePickerId(null)}
                              className="text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                            {personalNotes.length === 0 ? (
                              <div className="py-3 text-center text-[11px] text-slate-400">
                                У вас ще немає особистих нотаток
                              </div>
                            ) : (
                              personalNotes.map((note) => {
                                const isAttached = (note.attachedSteps || []).some(
                                  (s) =>
                                    s.instructionId === formData.id && s.stepId === step.id
                                );
                                return (
                                  <div
                                    key={note.id}
                                    className="flex items-center justify-between gap-1.5 py-1.5 px-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg"
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onToggleAttachNoteToStep?.(
                                          note.id,
                                          formData.id,
                                          step.id
                                        )
                                      }
                                      className="flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer"
                                    >
                                      <span
                                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                                          isAttached
                                            ? 'bg-emerald-600 text-white'
                                            : 'border border-slate-300 dark:border-slate-600'
                                        }`}
                                      >
                                        {isAttached && <Check className="w-3 h-3" />}
                                      </span>
                                      <span
                                        className={`truncate ${
                                          isAttached
                                            ? 'font-bold text-emerald-700 dark:text-emerald-300'
                                            : 'text-slate-700 dark:text-slate-200'
                                        }`}
                                      >
                                        {note.title || 'Нотатка без назви'}
                                      </span>
                                    </button>
                                    {isAttached && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setStepNotePickerId(null);
                                          setOpenedNoteModal({
                                            noteId: note.id,
                                            stepId: step.id,
                                            stepNumber: index + 1,
                                            stepTitle: step.title,
                                          });
                                        }}
                                        className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold hover:bg-emerald-200 cursor-pointer shrink-0"
                                      >
                                        Відкрити
                                      </button>
                                    )}
                                  </div>
                                );
                              })
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={async () => {
                              setStepNotePickerId(null);
                              if (onCreateNoteForTarget) {
                                const created = await onCreateNoteForTarget({
                                  instructionId: formData.id,
                                  stepId: step.id,
                                });
                                if (created) {
                                  setOpenedNoteModal({
                                    noteId: created.id,
                                    stepId: step.id,
                                    stepNumber: index + 1,
                                    stepTitle: step.title,
                                  });
                                }
                              }
                            }}
                            className="w-full py-1.5 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Створити нотатку для етапу</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Quick Print Single Step Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onExportPdf(formData, index);
                      }}
                      className="p-1 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 rounded transition-colors"
                      title="Друк тільки цього кроку"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>

                    {/* Expand/Collapse */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateStep(index, { isCollapsed: !step.isCollapsed });
                      }}
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                      title="Згорнути/розгорнути крок"
                    >
                      {step.isCollapsed ? (
                        <ChevronRight className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {/* Delete Step (Edit mode only) */}
                    {isEditMode && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeStep(index);
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded"
                        title="Видалити цей крок"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Step content (if not collapsed) */}
                {!step.isCollapsed && (
                  <div className="space-y-3 pt-1">
                    {/* Content text */}
                    {isEditMode ? (
                      <AutoResizeTextarea
                        value={step.content}
                        onChange={(e) => updateStep(index, { content: e.target.value })}
                        placeholder="Опишіть порядок дій для цього кроку... (можна вставляти посилання на інші інструкції кнопкою «Посилання»)"
                        minRows={2}
                        className="w-full px-3 py-2 text-xs text-slate-700 dark:text-slate-200 bg-slate-50/70 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 leading-relaxed"
                      />
                    ) : (
                      <div className={`text-xs leading-relaxed whitespace-pre-wrap px-1 ${
                        isStepCompleted
                          ? 'text-slate-400 dark:text-slate-500'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}>
                        {renderRichStepContent(step.content)}
                      </div>
                    )}

                    {/* Edit mode: checklist option toggle */}
                    {isEditMode && (
                      <div className="flex items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={step.hasChecklist !== false}
                            onChange={(e) => updateStep(index, { hasChecklist: e.target.checked })}
                            className="rounded text-sky-600 focus:ring-0"
                          />
                          <span>Чекбокс виконання для оператора (чек-ліст у режимі читання)</span>
                        </label>
                      </div>
                    )}

                    {/* Photos thumbnails */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Фотографії {step.photos?.length > 0 && `(${step.photos.length})`}
                        </span>
                        {isEditMode && (
                          <button
                            type="button"
                            onClick={() => triggerAddPhoto(index)}
                            className="text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            Додати фото (або Ctrl+V)
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2.5 items-center">
                        {step.photos?.map((photo) => (
                          <div
                            key={photo.id}
                            className="relative group/photo w-24 h-24 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center cursor-pointer shadow-2xs hover:shadow-xs transition-all"
                            onClick={() => onViewPhoto(photo)}
                          >
                            <img
                              src={photo.dataUrl}
                              alt={photo.name}
                              className="w-full h-full object-cover"
                            />
                            {isEditMode && (
                              <>
                                {/* Annotate photo button */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setAnnotatingPhotoTarget({ stepIndex: index, photo });
                                  }}
                                  className="absolute bottom-1 left-1 px-1.5 py-0.5 bg-black/75 hover:bg-sky-600 text-white rounded text-[10px] font-semibold flex items-center gap-1 opacity-0 group-hover/photo:opacity-100 transition-opacity cursor-pointer"
                                  title="Намалювати стрілки, рамки або підписи на фото"
                                >
                                  <PenTool className="w-2.5 h-2.5" />
                                  <span>Позначки</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removePhoto(index, photo.id);
                                  }}
                                  className="absolute top-1 right-1 p-0.5 bg-black/60 hover:bg-rose-600 text-white rounded opacity-0 group-photo:opacity-100 group-hover/photo:opacity-100 transition-opacity"
                                  title="Видалити фото"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </>
                            )}
                          </div>
                        ))}

                        {isEditMode && step.photos?.length === 0 && (
                          <button
                            type="button"
                            onClick={() => triggerAddPhoto(index)}
                            className="w-24 h-24 rounded-lg border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-sky-400 flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 hover:text-sky-600 dark:hover:text-sky-400 gap-1 transition-colors cursor-pointer"
                          >
                            <ImageIcon className="w-5 h-5" />
                            <span className="text-[10px] font-medium">+ Фото</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Attached files row */}
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Прикріплені файли {step.files?.length > 0 && `(${step.files.length})`}
                        </span>
                        {isEditMode && (
                          <button
                            type="button"
                            onClick={() => triggerAddFile(index)}
                            className="text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Paperclip className="w-3 h-3" />
                            Прикріпити файл
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2 items-center">
                        {step.files?.map((file) => renderFileBadge(file, index))}

                        {isEditMode && step.files?.length === 0 && (
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 italic">
                            Файли не прикріплені (PDF, Word, Excel, TXT, Corel тощо)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Add Step Button */}
        {isEditMode && (
          <button
            type="button"
            onClick={addStep}
            className="w-full py-2.5 border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-sky-400 dark:hover:border-sky-500 hover:bg-sky-50/40 dark:hover:bg-sky-950/20 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-400 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Додати новий крок</span>
          </button>
        )}
      </div>

      {/* Single Instruction Audit History Modal */}
      <InstructionHistoryModal
        isOpen={isHistoryModalOpen}
        instruction={formData}
        onClose={() => setIsHistoryModalOpen(false)}
      />

      {/* Photo Annotation Modal */}
      <PhotoAnnotatorModal
        photo={annotatingPhotoTarget?.photo || null}
        onSave={handleSaveAnnotatedPhoto}
        onClose={() => setAnnotatingPhotoTarget(null)}
      />

      {/* Admin-Only: Employee Read Tracking Modal */}
      {isAdmin && isViewsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white dark:bg-[#141821] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden flex flex-col max-h-[82vh]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#181d27]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Eye className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Ознайомлення працівників (Тільки для Адміна)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-sm">
                    {formData.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsViewsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {loadingViews ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Завантаження даних про перегляди...
                </div>
              ) : (
                <>
                  {/* Who viewed */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      <span>
                        Ознайомилися (переглядали інструкцію): {instructionViews.length}
                      </span>
                    </div>

                    {instructionViews.length === 0 ? (
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#1a202c] border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 text-center">
                        Ще жоден користувач не відкривав цю інструкцію.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#181d27] overflow-hidden">
                        {instructionViews.map((v) => (
                          <div
                            key={v.userId}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-[11px] flex items-center justify-center shrink-0">
                                {v.userName.charAt(0).toUpperCase()}
                              </div>
                              <div className="truncate">
                                <span className="font-semibold text-slate-800 dark:text-slate-100">
                                  {v.userName}
                                </span>
                                {v.instructionVersion && (
                                  <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                                    версія v{v.instructionVersion}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              <span>
                                {new Date(v.viewedAt).toLocaleString('uk-UA', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Who hasn't viewed yet */}
                  {users.length > 0 && (
                    <div className="space-y-2 pt-2">
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-amber-500" />
                        <span>Ще не переглядали:</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {users
                          .filter(
                            (u) => !instructionViews.some((v) => v.userId === u.id)
                          )
                          .map((u) => (
                            <span
                              key={u.id}
                              className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300 text-xs font-medium"
                            >
                              {u.name}
                            </span>
                          ))}
                        {users.every((u) =>
                          instructionViews.some((v) => v.userId === u.id)
                        ) && (
                          <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                            Усі зареєстровані користувачі вже ознайомилися з цією інструкцією!
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#181d27] flex justify-end">
              <button
                type="button"
                onClick={() => setIsViewsModalOpen(false)}
                className="px-4 py-1.5 rounded-lg bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 text-white text-xs font-semibold cursor-pointer"
              >
                Закрити
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Attached Personal Note Quick-Open & Edit Modal */}
      {openedNoteModal && activeModalNote && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn"
          onClick={() => setOpenedNoteModal(null)}
        >
          <div
            className="w-full max-w-xl bg-white dark:bg-[#131720] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[85vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-[#f8fafc] dark:bg-[#131720] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                  <StickyNote className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {openedNoteModal.stepId
                      ? `Нотатка до Етапу ${openedNoteModal.stepNumber}: ${
                          openedNoteModal.stepTitle || ''
                        }`
                      : `Нотатка до інструкції: ${formData.title}`}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <span>Особиста нотатка</span>
                    {modalNoteSaveStatus === 'saving' && (
                      <span className="text-amber-500 font-semibold">• Збереження...</span>
                    )}
                    {modalNoteSaveStatus === 'saved' && (
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        • Збережено
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {onOpenFloatingNote && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenFloatingNote(activeModalNote.id);
                      setOpenedNoteModal(null);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                    title="Відкрити цю нотатку як окреме плаваюче вікно"
                  >
                    <PictureInPicture2 className="w-3.5 h-3.5" />
                    <span>Плаваюче вікно</span>
                  </button>
                )}
                {onOpenNoteInWorkspace && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = activeModalNote.id;
                      setOpenedNoteModal(null);
                      onOpenNoteInWorkspace(targetId);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1a202c] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    title="Перейти до цієї нотатки у розділі «Особисті нотатки»"
                  >
                    <span>Усі нотатки</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpenedNoteModal(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Switcher if multiple notes are attached to this target */}
            {(() => {
              const targetNotes = openedNoteModal.stepId
                ? personalNotes.filter((n) =>
                    (n.attachedSteps || []).some(
                      (s) =>
                        s.instructionId === formData.id && s.stepId === openedNoteModal.stepId
                    )
                  )
                : attachedNotesToInstruction;
              if (targetNotes.length <= 1) return null;
              return (
                <div className="px-5 py-2 bg-white dark:bg-[#1a202c] border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto">
                  {targetNotes.map((tn) => (
                    <button
                      key={tn.id}
                      type="button"
                      onClick={() =>
                        setOpenedNoteModal((prev) =>
                          prev ? { ...prev, noteId: tn.id } : null
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold truncate max-w-[180px] cursor-pointer transition-colors ${
                        tn.id === activeModalNote.id
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                      }`}
                    >
                      {tn.title || 'Нотатка'}
                    </button>
                  ))}
                </div>
              );
            })()}

            {/* Note Content Editor */}
            <div className="p-5 space-y-4 overflow-y-auto flex-1 bg-white dark:bg-[#0f131a]">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
                  Назва нотатки
                </label>
                <input
                  type="text"
                  value={modalNoteTitleDraft}
                  onChange={(e) => setModalNoteTitleDraft(e.target.value)}
                  placeholder="Назва особистої нотатки..."
                  className="w-full px-3 py-2 text-sm font-bold bg-[#f8fafc] dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              {(activeModalNote.tags || []).length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(activeModalNote.tags || []).map((tName) => {
                    const tagObj = tags.find(
                      (t) => t.name.toLowerCase() === tName.toLowerCase()
                    );
                    const style = getTagStyle(tagObj?.color);
                    return (
                      <span
                        key={tName}
                        className={`px-2 py-0.5 rounded-md text-xs font-semibold ${style.bg} ${style.text}`}
                      >
                        {tName}
                      </span>
                    );
                  })}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
                  Текст нотатки
                </label>
                <textarea
                  value={modalNoteContentDraft}
                  onChange={(e) => setModalNoteContentDraft(e.target.value)}
                  placeholder="Введіть текст особистої нотатки..."
                  rows={8}
                  className="w-full p-3 text-sm leading-relaxed bg-[#f8fafc] dark:bg-[#1a202c] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500 resize-y"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-[#f8fafc] dark:bg-[#131720] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={async () => {
                  if (openedNoteModal.stepId) {
                    await onToggleAttachNoteToStep?.(
                      activeModalNote.id,
                      formData.id,
                      openedNoteModal.stepId
                    );
                  } else {
                    await onToggleAttachNoteToInstruction?.(
                      activeModalNote.id,
                      formData.id
                    );
                  }
                  setOpenedNoteModal(null);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer transition-colors"
              >
                {openedNoteModal.stepId
                  ? 'Відкріпити від цього етапу'
                  : 'Відкріпити від інструкції'}
              </button>

              <button
                type="button"
                onClick={() => setOpenedNoteModal(null)}
                className="px-4 py-1.5 rounded-lg bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 text-white text-xs font-semibold cursor-pointer"
              >
                Закрити
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
