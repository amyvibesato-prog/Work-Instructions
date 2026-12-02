export type TagColor = 'emerald' | 'amber' | 'rose' | 'sky' | 'purple' | 'slate' | 'indigo' | 'orange';

export interface Tag {
  id: string;
  name: string;
  color: TagColor;
}

export interface SubGroup {
  id: string;
  name: string;
  parentGroupId: string;
}

export interface Group {
  id: string;
  name: string;
  subGroups: SubGroup[];
}

export interface AttachmentFile {
  id: string;
  name: string;
  size: number;
  type: 'pdf' | 'word' | 'excel' | 'txt' | 'adobe' | 'corel' | 'image' | 'other';
  mimeType: string;
  dataUrl: string; // Asset reference (wi-asset://...) or base64 data URL
  attachedAt?: string; // ISO or DD.MM.YYYY date when attached
  verifiedAt?: string; // ISO or DD.MM.YYYY date when validity was confirmed
  verifiedBy?: string; // User display name who confirmed validity
}

export interface StepPhoto {
  id: string;
  name: string;
  dataUrl: string; // Asset reference (wi-asset://...) or base64 data URL
}

export interface InstructionStep {
  id: string;
  title: string;
  content: string;
  photos: StepPhoto[];
  files: AttachmentFile[];
  isCollapsed?: boolean;
  hasChecklist?: boolean;
}

export interface Instruction {
  id: string;
  title: string;
  groupId: string;
  subGroupId?: string;
  tags: string[]; // Tag names
  description: string;
  steps: InstructionStep[];
  createdAt: string;
  updatedAt: string;
  version?: number; // Monotonic revision number for conflict detection
  lastModifiedBy?: string; // User display name
  lastVerifiedAt?: string; // ISO or DD.MM.YYYY date when instruction validity was last confirmed
  lastVerifiedBy?: string; // User display name who confirmed validity
}

export interface RecentInstructionItem {
  instructionId: string;
  viewedAt: string; // Formatted date/time or ISO
}

export interface AttachedInstructionStep {
  instructionId: string;
  stepId: string;
}

export interface PersonalNote {
  id: string;
  title: string;
  content: string;
  tags: string[]; // Tag names
  attachedInstructionIds: string[]; // Attached instruction IDs
  attachedSteps?: AttachedInstructionStep[]; // Attached specific instruction steps
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  id: string;
  name: string; // e.g. "Адміністратор" or "Ковальчук Іван"
  initials: string;
  createdAt: string;
  isAdmin?: boolean;
  needsPasswordSetup?: boolean;
  pendingApproval?: boolean;
  passwordHash?: string;
  favoriteGroupIds?: string[];
  favoriteSubGroupIds?: string[];
  favoriteInstructionIds?: string[];
  recentInstructions?: RecentInstructionItem[];
  personalNotes?: PersonalNote[];
  personalTags?: Tag[];
}

export interface InstructionViewEntry {
  userId: string;
  userName: string;
  userInitials: string;
  viewedAt: string; // e.g. "11.11.2026 15:40"
  timestamp: string; // ISO string
  instructionVersion?: number;
}

export interface TrashItem {
  id: string;
  type: 'instruction' | 'group' | 'subgroup';
  title: string;
  deletedAt: string; // ISO string
  deletedAtFormatted: string; // e.g. "11.11.2026 15:40"
  deletedBy: string;
  instruction?: Instruction;
  group?: Group;
  subGroup?: SubGroup;
  parentGroupId?: string;
  parentGroupName?: string;
  relatedInstructions?: Instruction[];
}

export interface AppSettings {
  validityMonths: number;
}

export type AuditActionType = 'create' | 'edit' | 'delete' | 'restore';

export interface AuditLogEntry {
  id: string;
  userId: string;
  userName: string;
  timestamp: string; // ISO string
  formattedDate: string; // e.g. "11.11.2026 10:45"
  instructionId?: string;
  instructionTitle?: string;
  element: string;
  actionType: AuditActionType;
  prevValue?: string;
  newValue?: string;
}

export interface ActiveEditor {
  userId: string;
  userName: string;
  lastSeen: number; // Date.now() timestamp
}

export interface ServerBackupMetadata {
  id: string;
  filename: string;
  createdAt: string;
  size: number;
  groupsCount?: number;
  subGroupsCount?: number;
  tagsCount?: number;
  instructionsCount: number;
  stepsCount?: number;
  filesCount?: number;
  photosCount?: number;
  usersCount: number;
  auditLogsCount: number;
  isEmergency: boolean;
  label?: string;
  changesSummary?: string[];
}

export interface CreateBackupResult {
  requiresConfirmation?: boolean;
  warningMessage?: string;
  deletedItems?: string[];
  previousBackupLabel?: string;
  previousBackupDate?: string;
  backup?: ServerBackupMetadata;
}

export interface BackupDiff {
  backupId: string;
  backupDate: string;
  instructionsToUpdate: { id: string; title: string; changes: string[] }[];
  instructionsToAdd: {
    id: string;
    title: string;
    stepsCount?: number;
    filesCount?: number;
    photosCount?: number;
  }[];
  instructionsToDelete: {
    id: string;
    title: string;
    stepsCount?: number;
    filesCount?: number;
    photosCount?: number;
  }[];
  groupsToAdd?: { id: string; name: string; subGroups: string[] }[];
  groupsToUpdate?: { id: string; name: string; changes: string[] }[];
  groupsToDelete?: { id: string; name: string; subGroups: string[] }[];
  tagsToAdd?: { id: string; name: string; color: string }[];
  tagsToUpdate?: { id: string; name: string; changes: string[] }[];
  tagsToDelete?: { id: string; name: string; color: string }[];
  groupsDiff: string[];
  usersDiff: string[];
}

export interface BackupData {
  app: 'windows-work-instructions';
  version: '1.0' | '2.0' | '3.0';
  exportedAt: string;
  groups: Group[];
  tags: Tag[];
  instructions: Instruction[];
  users?: UserProfile[];
  auditLogs?: AuditLogEntry[];
}

export interface StorageInfo {
  dataDir: string;
  configuredDir: string;
  defaultDir: string;
  recentDataDirs: string[];
  writable: boolean;
  error?: string;
  instructionsCount: number;
  usersCount: number;
  backupsCount: number;
  machineId: string;
}

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'
  | 'dev-mode';

export interface UpdateState {
  status: UpdateStatus;
  currentVersion: string;
  availableVersion?: string;
  releaseDate?: string;
  releaseNotes?: string;
  progressPercent?: number;
  bytesPerSecond?: number;
  transferred?: number;
  total?: number;
  error?: string;
  autoCheck: boolean;
  skippedVersion?: string;
  lastCheckedAt?: string;
}

export interface DesktopBridge {
  isElectron: boolean;
  windowMinimize: () => Promise<void>;
  windowToggleMaximize: () => Promise<boolean>;
  windowClose: () => Promise<void>;
  windowForceClose: () => Promise<void>;
  windowIsMaximized: () => Promise<boolean>;
  onWindowMaximizeChange: (cb: (isMaximized: boolean) => void) => () => void;
  onWindowCloseRequest: (cb: () => void) => () => void;

  openFloatingNote: (payload: { noteId: string; userId: string }) => Promise<{ ok: boolean }>;
  floatingNoteSetAlwaysOnTop: (alwaysOnTop: boolean) => Promise<boolean>;
  floatingNoteMinimize: () => Promise<void>;
  floatingNoteClose: () => Promise<void>;
  floatingNoteOpenInstruction: (instructionId: string) => Promise<void>;
  onUsersUpdated: (cb: () => void) => () => void;
  onSelectInstructionFromNote: (cb: (instructionId: string) => void) => () => void;

  getUsers: () => Promise<UserProfile[]>;
  createUser: (payload: {
    name: string;
    password?: string;
    creatorName?: string;
    createdByAdmin?: boolean;
  }) => Promise<UserProfile>;
  loginUser: (payload: { userId: string; password?: string }) => Promise<UserProfile>;
  setupAdminPassword: (payload: { newPassword: string; currentPassword?: string }) => Promise<UserProfile>;
  verifyAdminPassword: (payload: { password: string }) => Promise<{ valid: boolean }>;
  approveUser: (payload: {
    targetUserId: string;
    adminPassword?: string;
    actorUserId?: string;
    actorName?: string;
  }) => Promise<UserProfile[]>;
  renameUser: (payload: {
    targetUserId: string;
    newName: string;
    actorUserId?: string;
    adminPassword?: string;
    actorName?: string;
  }) => Promise<UserProfile[]>;
  deleteUser: (payload: {
    targetUserId: string;
    adminPassword?: string;
    actorUserId?: string;
    actorName?: string;
  }) => Promise<UserProfile[]>;
  resetUserPassword: (payload: {
    targetUserId: string;
    newPassword: string;
    adminPassword: string;
    actorName?: string;
  }) => Promise<UserProfile[]>;
  updateUserPreferences: (payload: {
    userId: string;
    favoriteGroupIds?: string[];
    favoriteSubGroupIds?: string[];
    favoriteInstructionIds?: string[];
    recentInstructions?: RecentInstructionItem[];
    personalNotes?: PersonalNote[];
    personalTags?: Tag[];
  }) => Promise<UserProfile>;
  getAppSettings: () => Promise<AppSettings>;
  saveAppSettings: (payload: {
    validityMonths: number;
    actorName?: string;
  }) => Promise<AppSettings>;
  recordInstructionView: (payload: {
    instructionId: string;
    user: { id: string; name: string; initials?: string; isAdmin?: boolean } | null;
  }) => Promise<InstructionViewEntry[]>;
  getInstructionViews: (instructionId: string) => Promise<InstructionViewEntry[]>;
  getTrashItems: () => Promise<TrashItem[]>;
  moveToTrash: (payload: {
    item: Omit<TrashItem, 'id' | 'deletedAt' | 'deletedAtFormatted'>;
    user?: { id?: string; name?: string } | null;
  }) => Promise<TrashItem[]>;
  restoreTrashItem: (payload: {
    trashId: string;
    user?: { id?: string; name?: string } | null;
  }) => Promise<{
    trashItems: TrashItem[];
    groups: Group[];
    instructions: Instruction[];
  }>;
  purgeTrashItem: (payload: {
    trashId: string;
    user?: { id?: string; name?: string } | null;
  }) => Promise<TrashItem[]>;
  emptyTrash: (payload?: {
    user?: { id?: string; name?: string } | null;
  }) => Promise<TrashItem[]>;
  getLibrary: () => Promise<{
    groups: Group[];
    tags: Tag[];
    instructions: Instruction[];
    version: number;
    validityMonths?: number;
  }>;
  getVersion: () => Promise<number>;
  saveInstruction: (payload: {
    instruction: Instruction;
    baseVersion?: number;
    user?: { id?: string; name?: string } | null;
    force?: boolean;
  }) => Promise<{
    success?: boolean;
    conflict?: boolean;
    message?: string;
    instruction?: Instruction;
    serverInstruction?: Instruction;
    version?: number;
  }>;
  deleteInstruction: (payload: { id: string; user?: { id?: string; name?: string } | null }) => Promise<void>;
  saveGroups: (payload: { groups: Group[]; user?: { id?: string; name?: string } | null }) => Promise<void>;
  saveTags: (payload: { tags: Tag[]; user?: { id?: string; name?: string } | null }) => Promise<void>;

  sendHeartbeat: (payload: {
    instructionId: string;
    userId: string;
    userName: string;
  }) => Promise<{ editors: ActiveEditor[]; otherEditors: ActiveEditor[] }>;
  leavePresence: (payload: { instructionId: string; userId: string }) => Promise<void>;
  getAuditLogs: (filters?: {
    instructionId?: string;
    userId?: string;
    actionType?: string;
    search?: string;
  }) => Promise<AuditLogEntry[]>;

  getServerBackups: () => Promise<ServerBackupMetadata[]>;
  createServerBackup: (
    payload?: string | { label?: string; force?: boolean }
  ) => Promise<CreateBackupResult & Partial<ServerBackupMetadata>>;
  compareServerBackup: (backupId: string) => Promise<BackupDiff>;
  restoreServerBackup: (
    backupId: string,
    user: UserProfile | null
  ) => Promise<{ success: boolean; emergencyBackupId: string }>;
  getBackupDirSetting: () => Promise<{
    customBackupDir: string;
    effectiveDir: string;
    defaultDir: string;
  }>;
  saveBackupDirSetting: (backupDir: string) => Promise<{
    customBackupDir: string;
    effectiveDir: string;
    defaultDir: string;
  }>;

  exportLocalBackupToFile: (payload: {
    exportedBy?: string;
    preferredDir?: string;
  }) => Promise<{ canceled: boolean; filePath?: string }>;
  importLibraryData: (payload: {
    data: unknown;
    mode: 'replace' | 'merge';
    user?: { id?: string; name?: string } | null;
    includeUsers?: boolean;
  }) => Promise<{ groups: Group[]; tags: Tag[]; instructions: Instruction[]; version: number }>;
  pickBackupJsonFile: () => Promise<{
    canceled: boolean;
    filePath?: string;
    fileName?: string;
    data?: BackupData;
  }>;
  pickDirectory: (payload?: {
    title?: string;
    defaultPath?: string;
  }) => Promise<{ canceled: boolean; directoryPath?: string }>;
  openPathInExplorer: (targetPath: string) => Promise<{ ok: boolean; error?: string }>;

  openAttachment: (file: { name: string; dataUrl: string; mimeType?: string }) => Promise<{
    ok: boolean;
    filePath?: string;
  }>;
  saveAttachmentAs: (file: { name: string; dataUrl: string; mimeType?: string }) => Promise<{
    canceled: boolean;
    filePath?: string;
  }>;
  exportInstructionPdf: (params: {
    instruction: Instruction;
    groups: Group[];
    selectedStepIds: string[];
    orientation: 'portrait' | 'landscape';
    pageBreakMode: 'continuous' | 'one-per-page';
    printedBy?: string;
  }) => Promise<{ canceled: boolean; filePath?: string }>;
  exportInstructionHtml: (params: {
    instruction: Instruction;
    groups: Group[];
    selectedStepIds: string[];
    orientation: 'portrait' | 'landscape';
    pageBreakMode: 'continuous' | 'one-per-page';
    printedBy?: string;
  }) => Promise<{ canceled: boolean; filePath?: string }>;

  getStorageInfo: () => Promise<StorageInfo>;
  changeStorageDir: (payload: {
    newDir: string;
    mode: 'use-existing' | 'copy-current';
  }) => Promise<{
    success: boolean;
    dataDir: string;
    library: { groups: Group[]; tags: Tag[]; instructions: Instruction[]; version: number };
    users: UserProfile[];
  }>;

  getUpdateState: () => Promise<UpdateState>;
  checkForUpdates: () => Promise<UpdateState>;
  downloadUpdate: () => Promise<UpdateState>;
  quitAndInstallUpdate: () => Promise<void>;
  setAutoCheckUpdates: (enabled: boolean) => Promise<UpdateState>;
  skipUpdateVersion: (version?: string) => Promise<UpdateState>;
  onUpdateState: (cb: (state: UpdateState) => void) => () => void;
}

declare global {
  interface Window {
    desktop?: DesktopBridge;
  }
}
