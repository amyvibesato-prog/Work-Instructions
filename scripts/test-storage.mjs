import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { FileStore } = require('../dist-electron/store.cjs');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wi-store-test-'));
const sharedDir = path.join(tmpRoot, 'shared-db');
const customBackupDir = path.join(tmpRoot, 'custom-backups');

try {
  // Simulate two PCs working on the same shared network folder
  const pc1 = new FileStore(sharedDir, 'PC-WAREHOUSE-01');
  const pc2 = new FileStore(sharedDir, 'PC-WAREHOUSE-02');

  await pc1.init();
  await pc2.init();

  // 1. Users & auth (including built-in Admin profile)
  const initialUsers = await pc1.getUsers();
  const adminUser = initialUsers.find((u) => u.isAdmin);
  assert.ok(adminUser, 'Built-in Admin profile should exist');
  assert.equal(adminUser.id, 'u-admin');
  assert.equal(adminUser.needsPasswordSetup, true);

  const configuredAdmin = await pc1.setupAdminPassword({ newPassword: 'admin-secret' });
  assert.equal(configuredAdmin.isAdmin, true);
  assert.equal(configuredAdmin.needsPasswordSetup, false);
  await pc2.verifyAdminPassword('admin-secret');
  await assert.rejects(() => pc2.verifyAdminPassword('wrong-admin'), /Невірний пароль Адміністратора/);

  const user1 = await pc1.createUser({ name: 'Ковальчук Іван', password: '123' });
  const user2 = await pc2.createUser({
    name: 'Петренко Олена',
    password: '456',
    createdByAdmin: true,
  });
  assert.equal(user1.initials, 'К.І.');
  assert.equal(user1.pendingApproval, true);
  assert.equal(user2.initials, 'П.О.');
  assert.equal(user2.pendingApproval, false);

  // New user created at first login must wait for Admin approval before logging in
  await assert.rejects(
    () => pc2.loginUser(user1.id, '123'),
    /очікує підтвердження Адміністратором/
  );
  await pc1.approveUser({
    targetUserId: user1.id,
    adminPassword: 'admin-secret',
    actorName: configuredAdmin.name,
  });

  const loggedIn = await pc2.loginUser(user1.id, '123');
  assert.equal(loggedIn.name, 'Ковальчук Іван');
  assert.equal(loggedIn.pendingApproval, false);
  await assert.rejects(() => pc2.loginUser(user1.id, 'wrong'), /Невірний персональний пароль/);

  // Test renaming Admin nickname, user self-rename, and Admin renaming another user
  const afterAdminRename = await pc1.renameUser({
    targetUserId: 'u-admin',
    newName: 'Головний Адмін',
    actorUserId: 'u-admin',
  });
  assert.equal(afterAdminRename.find((u) => u.id === 'u-admin').name, 'Головний Адмін');

  const afterSelfRename = await pc2.renameUser({
    targetUserId: user2.id,
    newName: 'Петренко Олена Сергіївна',
    actorUserId: user2.id,
  });
  assert.equal(afterSelfRename.find((u) => u.id === user2.id).name, 'Петренко Олена Сергіївна');

  const afterAdminRenameUser = await pc1.renameUser({
    targetUserId: user2.id,
    newName: 'Петренко Олена',
    actorUserId: 'u-admin',
  });
  assert.equal(afterAdminRenameUser.find((u) => u.id === user2.id).name, 'Петренко Олена');

  // Admin resets user2 password and deletes a temporary user
  const tempUser = await pc1.createUser({ name: 'Тимчасовий Працівник', password: '999' });
  await pc1.resetUserPassword({
    targetUserId: user2.id,
    newPassword: '789',
    adminPassword: 'admin-secret',
    actorName: configuredAdmin.name,
  });
  const loggedIn2 = await pc2.loginUser(user2.id, '789');
  assert.equal(loggedIn2.name, 'Петренко Олена');
  await pc1.deleteUser({
    targetUserId: tempUser.id,
    adminPassword: 'admin-secret',
    actorName: configuredAdmin.name,
  });
  const afterDeleteUsers = await pc2.getUsers();
  assert.ok(!afterDeleteUsers.some((u) => u.id === tempUser.id));

  // 2. Instruction with inline base64 photo -> externalized into assets/<sha256>.png
  const samplePngBase64 =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  const save1 = await pc1.saveInstruction({
    instruction: {
      id: 'inst-1',
      title: 'Приймання палет',
      groupId: 'g-1',
      tags: ['Склад'],
      description: 'Перевірка цілісності',
      createdAt: '11.11.2026',
      updatedAt: '11.11.2026',
      steps: [
        {
          id: 's-1',
          title: 'Крок 1',
          content: 'Оглянути палету',
          photos: [{ id: 'p-1', name: 'pallet.png', dataUrl: samplePngBase64 }],
          files: [],
        },
      ],
    },
    baseVersion: 1,
    user: user1,
  });

  assert.equal(save1.success, true);
  assert.equal(save1.instruction.version, 1);
  assert.match(save1.instruction.steps[0].photos[0].dataUrl, /^wi-asset:\/\/asset\/[a-f0-9]{64}\.png$/);

  const assetFiles = fs.readdirSync(path.join(sharedDir, 'assets'));
  assert.equal(assetFiles.length, 1);

  // 3. Multi-PC presence heartbeat
  await pc1.heartbeat('inst-1', user1.id, user1.name);
  const hb2 = await pc2.heartbeat('inst-1', user2.id, user2.name);
  assert.equal(hb2.otherEditors.length, 1);
  assert.equal(hb2.otherEditors[0].userName, 'Ковальчук Іван');

  // 4. Multi-PC conflict detection: PC2 updates to v2, then PC1 tries to save based on old v1
  const save2 = await pc2.saveInstruction({
    instruction: {
      ...save1.instruction,
      title: 'Приймання палет (оновлено Оленою)',
    },
    baseVersion: 1,
    user: user2,
  });
  assert.equal(save2.success, true);
  assert.equal(save2.instruction.version, 2);

  const conflictRes = await pc1.saveInstruction({
    instruction: {
      ...save1.instruction,
      title: 'Приймання палет (варіант Івана)',
    },
    baseVersion: 1,
    user: user1,
  });
  assert.equal(conflictRes.conflict, true);
  assert.equal(conflictRes.serverInstruction.version, 2);

  // Force overwrite resolves conflict and increments to v3
  const forced = await pc1.saveInstruction({
    instruction: {
      ...save1.instruction,
      title: 'Приймання палет (узгоджено)',
    },
    baseVersion: 1,
    user: user1,
    force: true,
  });
  assert.equal(forced.success, true);
  assert.equal(forced.instruction.version, 3);

  // 5. Shared backups folder inside the single database root & daily deduplication across PCs
  const dirSetting = await pc1.getBackupDirSetting();
  assert.equal(dirSetting.effectiveDir, path.join(sharedDir, 'backups'));

  const created1 = await pc1.ensureDailyBackup();
  assert.equal(created1, true);
  const created2 = await pc2.ensureDailyBackup();
  assert.equal(created2, false, 'Second PC should not duplicate today daily backup');

  const manualBackup = await pc1.createBackup(false, 'Перед змінами', { checkLoss: true, force: false });
  assert.ok(!manualBackup.requiresConfirmation);
  assert.equal(manualBackup.instructionsCount, 1);
  assert.equal(manualBackup.stepsCount, 1);
  assert.equal(manualBackup.photosCount, 1);
  assert.ok(Array.isArray(manualBackup.changesSummary));
  const allDaily = (await pc2.listBackups()).filter((b) => !b.isEmergency);
  assert.equal(allDaily.length, 1, 'Daily backup for today should not duplicate');

  await pc2.deleteInstruction('inst-1', user2);
  assert.equal((await pc1.listInstructions()).length, 0);

  // Data-loss guard blocks creating a backup with fewer items unless forced
  const lossGuardRes = await pc1.createBackup(false, 'Спроба перезапису після видалення', {
    checkLoss: true,
    force: false,
  });
  assert.equal(lossGuardRes.requiresConfirmation, true);
  assert.ok(lossGuardRes.deletedItems.some((item) => item.includes('Приймання палет (узгоджено)')));

  const diff = await pc1.compareBackup(manualBackup.id);
  assert.equal(diff.instructionsToAdd.length, 1);
  assert.equal(diff.instructionsToAdd[0].stepsCount, 1);
  assert.equal(diff.instructionsToAdd[0].photosCount, 1);

  const restoreRes = await pc1.restoreBackup(manualBackup.id, user1);
  assert.equal(restoreRes.success, true);
  assert.match(restoreRes.emergencyBackupId, /^emergency_backup_/);
  assert.equal((await pc2.listInstructions()).length, 1);

  // 6. Portable export inlines base64 back
  const portable = await pc1.exportPortable({ exportedBy: user1.name });
  assert.match(portable.instructions[0].steps[0].photos[0].dataUrl, /^data:image\/png;base64,/);

  // 7. Audit logs merged from both PCs
  const logs = await pc1.getAuditLogs();
  assert.ok(logs.length >= 6);

  // 8. Admin App Settings (configurable validity months)
  const defaultSettings = await pc1.getAppSettings();
  assert.equal(defaultSettings.validityMonths, 6);
  const updatedSettings = await pc1.saveAppSettings({ validityMonths: 9, actorName: configuredAdmin.name });
  assert.equal(updatedSettings.validityMonths, 9);
  const libWithSettings = await pc2.getLibrary();
  assert.equal(libWithSettings.validityMonths, 9);

  // 9. User Favorites, Personal Notes & Employee Read Tracking (Views)
  const prefsUser = await pc1.updateUserPreferences({
    userId: user1.id,
    favoriteGroupIds: ['g-1'],
    favoriteInstructionIds: ['inst-1'],
    personalTags: [{ id: 'pt-1', name: 'МійТег', color: 'emerald' }],
    personalNotes: [
      {
        id: 'note-1',
        title: 'Особиста нотатка Івана',
        content: 'Перевірити маркування палет перед зміною',
        tags: ['Склад', 'МійТег'],
        attachedInstructionIds: ['inst-1'],
        attachedSteps: [{ instructionId: 'inst-1', stepId: 's-1' }],
        createdAt: '23.11.2026 13:00',
        updatedAt: '23.11.2026 13:00',
      },
    ],
  });
  assert.deepEqual(prefsUser.favoriteGroupIds, ['g-1']);
  assert.deepEqual(prefsUser.favoriteInstructionIds, ['inst-1']);
  assert.equal(prefsUser.personalNotes.length, 1);
  assert.equal(prefsUser.personalNotes[0].title, 'Особиста нотатка Івана');
  assert.deepEqual(prefsUser.personalNotes[0].tags, ['Склад', 'МійТег']);
  assert.deepEqual(prefsUser.personalNotes[0].attachedInstructionIds, ['inst-1']);
  assert.deepEqual(prefsUser.personalNotes[0].attachedSteps, [
    { instructionId: 'inst-1', stepId: 's-1' },
  ]);
  // Personal notes of user1 do not appear in user2's profile or in general library
  const user2Check = (await pc2.getUsers()).find((u) => u.id === user2.id);
  assert.equal((user2Check.personalNotes || []).length, 0);
  assert.equal((await pc2.listInstructions()).length, 1);

  await pc1.recordInstructionView({ instructionId: 'inst-1', user: user1 });
  await pc2.recordInstructionView({ instructionId: 'inst-1', user: user2 });
  const views = await pc1.getInstructionViews('inst-1');
  assert.equal(views.length, 2);
  assert.ok(views.some((v) => v.userName === 'Ковальчук Іван'));
  assert.ok(views.some((v) => v.userName === 'Петренко Олена'));

  const updatedUser1 = (await pc1.getUsers()).find((u) => u.id === user1.id);
  assert.equal(updatedUser1.recentInstructions.length, 1);
  assert.equal(updatedUser1.recentInstructions[0].instructionId, 'inst-1');

  // 10. 30-day Trash Bin (delete -> list trash -> restore)
  await pc1.deleteInstruction('inst-1', user1);
  assert.equal((await pc2.listInstructions()).length, 0);
  const trashItems = await pc2.getTrashItems();
  assert.ok(trashItems.length >= 1);
  const latestTrash = trashItems[0];
  assert.equal(latestTrash.type, 'instruction');

  const restoredTrash = await pc2.restoreTrashItem({ trashId: latestTrash.id, user: user2 });
  assert.ok(Array.isArray(restoredTrash.trashItems));
  assert.equal(restoredTrash.instructions.length, 1);
  assert.equal(restoredTrash.instructions[0].id, 'inst-1');

  console.log('✓ All FileStore tests passed!');
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
