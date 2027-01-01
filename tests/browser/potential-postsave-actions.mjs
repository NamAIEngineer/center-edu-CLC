import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');
const evidence = process.env.CENTER_EDU_EVIDENCE_DIR || join(process.cwd(), 'docs/qa/crm-postsave-actions-20261207/screenshots');
mkdirSync(evidence, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.setDefaultTimeout(10000);
const errors=[];
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
const shot = async (target, name) => {
  if (!captureDir) return;
  mkdirSync(captureDir, { recursive: true });
  await target.screenshot({ path: join(captureDir, name), fullPage: true, animations: 'disabled' });
};
const shotViewport = async (target, name) => {
  if (!captureDir) return;
  await target.locator('#request-feedback').waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
  await target.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('show'), null, { timeout: 6000 }).catch(() => {});
  mkdirSync(captureDir, { recursive: true });
  await target.screenshot({ path: join(captureDir, name), fullPage: false, animations: 'disabled' });
};
const shotDialog = async (target, name) => {
  if (!captureDir) return;
  mkdirSync(captureDir, { recursive: true });
  await target.getByRole('dialog').last().screenshot({ path: join(captureDir, name), animations: 'disabled' });
};
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
const get = path => page.evaluate(async path => (await (await fetch(path)).json()).data, path);
const capture = async (target, name) => {
  await target.locator('#request-feedback').waitFor({ state: 'hidden' }).catch(() => {});
  await target.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('show'), null, { timeout: 5000 }).catch(() => {});
  await target.screenshot({ path: join(evidence, name), fullPage: true, animations: 'disabled' });
};
const menu = async action => {
  const row = page.locator('#screen table tbody tr', { hasText: 'Khách thử sau lưu' }).first();
  await row.locator('.potential-action-inline').click();
  const popup = page.getByRole('menu', { name: 'Thao tác với Khách thử sau lưu' });
  await popup.getByRole('menuitem', { name: action, exact: true }).click();
};
const close = async () => { await page.locator('.modal-backdrop .close-modal').last().click(); };
const assertMenuGeometry = async (width, height) => {
  await page.setViewportSize({ width, height });
  await page.locator('#screen table tbody tr .potential-action-inline').first().click();
  const geometry = await page.evaluate(() => {
    const menu = document.querySelector('.potential-action-menu').getBoundingClientRect();
    const trigger = document.querySelector('.potential-action-inline').getBoundingClientRect();
    const sidebar = document.querySelector('.sidebar').getBoundingClientRect();
    return { menu: { left: menu.left, right: menu.right, top: menu.top, bottom: menu.bottom },
      trigger: { top: trigger.top, bottom: trigger.bottom }, sidebarRight: sidebar.right,
      viewportWidth: innerWidth, viewportHeight: innerHeight };
  });
  assert.ok(geometry.menu.left >= geometry.sidebarRight - 1, JSON.stringify(geometry));
  assert.ok(geometry.menu.right <= geometry.viewportWidth + 1, JSON.stringify(geometry));
  assert.ok(geometry.menu.top >= 0 && geometry.menu.bottom <= geometry.viewportHeight + 1, JSON.stringify(geometry));
  assert.ok(geometry.menu.top >= geometry.trigger.bottom - 1 || geometry.menu.bottom <= geometry.trigger.top + 1, JSON.stringify(geometry));
  await page.getByRole('menuitem', { name: 'Đăng ký học thử' }).waitFor({ state: 'visible' });
  await shot(page, `post-save-menu-${width}x${height}.png`);
  await page.keyboard.press('Escape');
};
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#branch-first-setup').waitFor();
  const branch = await page.evaluate(async () => (await window.CenterEdu.api('/api/branch-manager/branches', { method: 'POST', body: { code: 'POSTSAVE-1', name: 'Chi nhánh thử' } })).data);
  assert.ok(branch.id);
  const secondBranch = await page.evaluate(async () => (await window.CenterEdu.api('/api/branch-manager/branches', { method: 'POST', body: { code: 'POSTSAVE-2', name: 'Chi nhánh thử 2' } })).data);
  assert.ok(secondBranch.id);
  const saleStatusSeed = [...Array(10).fill('NEW'), ...Array(4).fill('CONTACTED'), ...Array(11).fill('CONVERTED'), 'LOST'];
  const seededLeads = await page.evaluate(async ({ branchId, statuses }) => {
    const ids = [];
    for (const [index, status] of statuses.entries()) {
      const row = (await window.CenterEdu.api('/api/potential-customers', { method: 'POST', body: {
        full_name: `Sale scope fixture ${String(index + 1).padStart(2, '0')}`,
        customer_code: `SALE-SCOPE-${String(index + 1).padStart(3, '0')}`,
        branch_id: branchId,
        status,
      } })).data;
      ids.push(row.id);
    }
    return ids;
  }, { branchId: branch.id, statuses: saleStatusSeed });
  assert.equal(seededLeads.length, 26, 'rich Sale scope fixture should fill the demo-sized status buckets');
  await page.goto(`${base}/crm/potential/index`, { waitUntil: 'networkidle' });
  const selectedBranchId = await page.locator('#branch-manager-scope select').inputValue();
  assert.equal(selectedBranchId, String(branch.id), 'the header branch selection should be available for CRM writes');
  const course = await page.evaluate(async branchId => (await window.CenterEdu.api('/api/courses', { method: 'POST', body: {
    branch_id: Number(branchId), code: 'POSTSAVE-COURSE-1', name: 'Khóa học thử sau lưu', level: 'KIDS',
    sessions_count: 24, fee_method: 'Theo buổi', fee: 350000, unit: 'Buổi', daily_evaluation: 'Đánh giá CRM QA',
  } })).data, selectedBranchId);
  assert.ok(course.id, 'a training course is required before creating a contract');
  const classroom = await page.evaluate(async ({ branchId, courseId }) => (await window.CenterEdu.api('/api/classes', { method: 'POST', body: {
    branch_id: Number(branchId), course_id: courseId, code: 'POSTSAVE-CLASS-1', name: 'Lớp thử sau lưu',
    start_date: '2026-12-10', schedule: 'Thứ Hai, Thứ Năm', sessions_count: 12, status: 'OPEN',
  } })).data, { branchId: selectedBranchId, courseId: course.id });
  assert.ok(classroom.id, 'a class is required to verify lead conversion and enrollment');
  await page.locator('#add-potential').click();
  const create = page.locator('.modal-backdrop').filter({ hasText: 'Tạo khách hàng tiềm năng' });
  assert.equal(await create.locator('[name=branch_id]').inputValue(), selectedBranchId, 'new CRM records should default to the selected header branch when multiple branches exist');
  await capture(page, '00-create-potential-selected-branch.png');
  const createDialog = create.locator('.modal');
  await createDialog.evaluate(dialog => { dialog.scrollTop = dialog.scrollHeight; });
  const createDialogMetrics = await createDialog.evaluate(dialog => ({
    clientHeight: dialog.clientHeight,
    scrollHeight: dialog.scrollHeight,
    scrollTop: dialog.scrollTop,
    bounds: { top: dialog.getBoundingClientRect().top, bottom: dialog.getBoundingClientRect().bottom },
  }));
  assert.ok(createDialogMetrics.scrollHeight > createDialogMetrics.clientHeight, 'the long CRM form should scroll inside its dialog');
  assert.ok(createDialogMetrics.scrollTop > 0, 'the dialog should allow reaching its footer');
  const createSaveBounds = await create.locator('.form-actions .primary').boundingBox();
  assert.ok(createSaveBounds && createSaveBounds.y >= createDialogMetrics.bounds.top && createSaveBounds.y + createSaveBounds.height <= createDialogMetrics.bounds.bottom, 'the save action should be reachable inside the dialog');
  await capture(page, '00b-create-potential-save-visible.png');
  await create.locator('[name=full_name]').fill('Khách thử sau lưu');
  await create.locator('[name=english_name]').fill('QA Learner');
  await create.locator('[name=gender]').selectOption('Nữ');
  await create.locator('[name=date_of_birth]').fill('2010-11-12');
  await create.locator('[name=identity_code]').fill('QA-IDENTITY-POSTSAVE');
  await create.locator('[name=phone]').fill('0900000002');
  await create.locator('[name=email]').fill('learner.postsave@example.test');
  await create.locator('[name=zalo]').fill('learner-zalo-postsave');
  await create.locator('[name=facebook]').fill('learner-facebook-postsave');
  await create.locator('[name=skype]').fill('learner-skype-postsave');
  await create.locator('[name=city]').fill('Hà Nội');
  await create.locator('[name=district]').fill('Vĩnh Thanh');
  await create.locator('[name=address]').fill('175 Ngọc chi');
  await create.locator('[name=birth_place]').fill('Hà Nội');
  await create.locator('[name=school]').fill('Trường QA EasyUp');
  await create.locator('[name=class_learned]').fill('Lớp 7');
  await create.locator('[name=center_learned]').fill('Trung tâm cũ QA');
  await create.locator('input[name="interested_courses"][value="Khóa học thử sau lưu"]').check();
  await create.locator('input[name="study_purposes"][value="IELTS"]').check();
  await create.locator('input[name="study_purposes"][value="SAT"]').check();
  await create.locator('[name=custom_course_interest]').fill('Giao tiếp QA');
  await create.locator('[name=study_purpose]').fill('Giao tiếp học thuật');
  await create.locator('[name=class_time_frame]').fill('Tối Thứ 2 và Thứ 5');
  await create.locator('[name=source_type]').fill('Người thân giới thiệu');
  await create.locator('[name=source_id]').fill('QA-REFERRAL-POSTSAVE');
  await create.locator('[name=referrer_membership_id]').fill('QA-MEMBER-POSTSAVE');
  await create.locator('[name=parent_name]').fill('Phụ huynh thử sau lưu');
  await create.locator('[name=parent_phone]').fill('0900000004');
  await create.locator('[name=parent_email]').fill('parent.postsave@example.test');
  await create.locator('[name=parent_date_of_birth]').fill('1985-02-03');
  await create.locator('[name=parent_job]').fill('Kế toán QA');
  await create.locator('[name=parent_organization]').fill('Công ty QA');
  await create.locator('[name=parent_position]').fill('Quản lý');
  await create.locator('[name=parent_zalo]').fill('guardian-one-zalo');
  await create.locator('[name=parent_facebook]').fill('guardian-one-facebook');
  await create.locator('[name=parent_membership_id]').fill('QA-GUARDIAN-POSTSAVE');
  await create.locator('[name=parent_address]').fill('Địa chỉ gia đình QA');
  await create.locator('[name=other_parent_name]').fill('Phụ huynh hai QA');
  await create.locator('[name=other_parent_phone]').fill('0900000005');
  await create.locator('[name=other_parent_email]').fill('parent.two.postsave@example.test');
  await create.locator('[name=other_parent_date_of_birth]').fill('1983-07-08');
  await create.locator('[name=other_parent_job]').fill('Kỹ sư QA');
  await create.locator('[name=other_parent_organization]').fill('Nhà máy QA');
  await create.locator('[name=other_parent_position]').fill('Trưởng nhóm');
  await create.locator('[name=other_parent_zalo]').fill('guardian-two-zalo');
  await create.locator('[name=other_parent_facebook]').fill('guardian-two-facebook');
  await create.locator('[name=other_parent_membership_id]').fill('QA-GUARDIAN-TWO-POSTSAVE');
  await create.locator('[name=test_status]').fill('Chưa kiểm tra');
  await create.locator('[name=note]').fill('Hồ sơ tổng hợp QA');
  await createDialog.evaluate(dialog => { dialog.scrollTop = 0; });
  await capture(page, '00c-create-potential-filled-profile.png');
  await createDialog.evaluate(dialog => { dialog.scrollTop = dialog.scrollHeight; });
  await capture(page, '00c2-create-potential-filled-profile-guardians.png');
  await create.locator('.form-actions .primary').click();
  await create.waitFor({ state: 'detached' });
  const createdNextSteps = page.getByRole('menu', { name: 'Thao tác với Khách thử sau lưu' });
  await createdNextSteps.waitFor({ state: 'visible' });
  assert.ok((await createdNextSteps.getByRole('menuitem').allTextContents()).includes('Đăng ký học thử'), 'Admin should see the next-step menu immediately after saving a lead');
  assert.equal(await createdNextSteps.getByRole('menuitem').first().evaluate(item => item === document.activeElement), true, 'the first next-step action should receive keyboard focus');
  await shotViewport(page, '00d-post-save-next-steps-admin.png');
  await page.keyboard.press('Escape');
  await page.reload({ waitUntil: 'networkidle' });
  const row = page.locator('#screen table tbody tr', { hasText: 'Khách thử sau lưu' }).first();
  await row.locator('.potential-action-inline').waitFor({ state: 'visible' });
  assert.equal(await row.locator('.potential-action-toggle').count(), 1, 'the lead row should show one clear action trigger');
  assert.equal((await row.locator('.potential-action-inline').innerText()).trim(), 'Thao tác ▾');
  await shot(page, 'lead-row-after-reload.png');
  const lead = (await get('/api/potential-customers')).find(x => x.full_name === 'Khách thử sau lưu');
  assert.ok(lead?.id);
  const persistedProfile = await get(`/api/potential-customers/${lead.id}`);
  for (const [field, expected] of Object.entries({
    english_name: 'QA Learner', gender: 'Nữ', date_of_birth: '2010-11-12',
    identity_code: 'QA-IDENTITY-POSTSAVE', email: 'learner.postsave@example.test',
    zalo: 'learner-zalo-postsave', facebook: 'learner-facebook-postsave', skype: 'learner-skype-postsave',
    city: 'Hà Nội', district: 'Vĩnh Thanh', address: '175 Ngọc chi', birth_place: 'Hà Nội',
    school: 'Trường QA EasyUp', class_learned: 'Lớp 7', center_learned: 'Trung tâm cũ QA',
    study_purpose: 'Giao tiếp học thuật', class_time_frame: 'Tối Thứ 2 và Thứ 5',
    source_type: 'Người thân giới thiệu', source_id: 'QA-REFERRAL-POSTSAVE',
    referrer_membership_id: 'QA-MEMBER-POSTSAVE', parent_name: 'Phụ huynh thử sau lưu',
    parent_date_of_birth: '1985-02-03', parent_job: 'Kế toán QA',
    parent_organization: 'Công ty QA', parent_position: 'Quản lý',
    parent_zalo: 'guardian-one-zalo', parent_facebook: 'guardian-one-facebook',
    parent_membership_id: 'QA-GUARDIAN-POSTSAVE', parent_address: 'Địa chỉ gia đình QA',
    other_parent_name: 'Phụ huynh hai QA', other_parent_phone: '0900000005',
    other_parent_email: 'parent.two.postsave@example.test', other_parent_date_of_birth: '1983-07-08',
    other_parent_job: 'Kỹ sư QA', other_parent_organization: 'Nhà máy QA',
    other_parent_position: 'Trưởng nhóm', other_parent_zalo: 'guardian-two-zalo',
    other_parent_facebook: 'guardian-two-facebook', other_parent_membership_id: 'QA-GUARDIAN-TWO-POSTSAVE',
    test_status: 'Chưa kiểm tra', note: 'Hồ sơ tổng hợp QA',
  })) assert.equal(persistedProfile[field], expected, `${field} should persist after reload`);
  assert.deepEqual(persistedProfile.interested_courses, ['Khóa học thử sau lưu', 'Giao tiếp QA']);
  assert.deepEqual(persistedProfile.study_purposes, ['IELTS', 'SAT']);

  await row.locator('.potential-detail').click();
  const detailModal = page.getByRole('dialog', { name: 'Khách thử sau lưu' });
  await detailModal.waitFor({ state: 'visible' });
  await capture(page, '00d-potential-profile-detail.png');
  assert.match(await detailModal.innerText(), /QA Learner/);
  assert.match(await detailModal.innerText(), /Phụ huynh hai QA/);
  await detailModal.locator('.close-modal').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await menu('Sửa thông tin');
  const editProfile = page.locator('.modal-backdrop').filter({ hasText: 'Sửa khách hàng tiềm năng' });
  await editProfile.waitFor({ state: 'visible' });
  const mobileProfileLayout = await editProfile.locator('.modal').evaluate(modal => {
    modal.scrollTop = modal.scrollHeight;
    const dialog = modal.getBoundingClientRect();
    const save = modal.querySelector('.form-actions .primary').getBoundingClientRect();
    const columns = getComputedStyle(modal.querySelector('.form-grid')).gridTemplateColumns.trim().split(/\s+/).length;
    return { left: dialog.left, right: dialog.right, viewportWidth: innerWidth, columns,
      saveTop: save.top, saveBottom: save.bottom, dialogTop: dialog.top, dialogBottom: dialog.bottom,
      scrollTop: modal.scrollTop, scrollHeight: modal.scrollHeight, clientHeight: modal.clientHeight };
  });
  assert.ok(mobileProfileLayout.left >= 0 && mobileProfileLayout.right <= mobileProfileLayout.viewportWidth,
    `mobile CRM edit should fit viewport: ${JSON.stringify(mobileProfileLayout)}`);
  assert.equal(mobileProfileLayout.columns, 1, 'mobile CRM profile fields should use a single column');
  assert.ok(mobileProfileLayout.scrollHeight > mobileProfileLayout.clientHeight && mobileProfileLayout.scrollTop > 0,
    `mobile CRM edit should scroll through the long form: ${JSON.stringify(mobileProfileLayout)}`);
  assert.ok(mobileProfileLayout.saveTop >= mobileProfileLayout.dialogTop && mobileProfileLayout.saveBottom <= mobileProfileLayout.dialogBottom,
    `mobile CRM save action should remain reachable: ${JSON.stringify(mobileProfileLayout)}`);
  await capture(page, '00f-mobile-potential-profile-edit.png');
  assert.equal(await editProfile.locator('[name=english_name]').inputValue(), 'QA Learner');
  assert.equal(await editProfile.locator('input[name="interested_courses"][value="Khóa học thử sau lưu"]').isChecked(), true);
  await editProfile.locator('[name=other_parent_phone]').fill('0900000095');
  await capture(page, '00e-edit-potential-filled-profile.png');
  await editProfile.locator('.form-actions .primary').click();
  await editProfile.waitFor({ state: 'detached' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.reload({ waitUntil: 'networkidle' });
  const editedProfile = await get(`/api/potential-customers/${lead.id}`);
  assert.equal(editedProfile.other_parent_phone, '0900000095', 'profile edit should persist after reload');
  assert.deepEqual(editedProfile.interested_courses, ['Khóa học thử sau lưu', 'Giao tiếp QA']);

  await row.locator('.potential-action-inline').click();
  const actionLabels = await page.getByRole('menu', { name: 'Thao tác với Khách thử sau lưu' }).getByRole('menuitem').allTextContents();
  for (const expected of ['Thêm lịch sử chăm sóc nhanh','Lịch sử chăm sóc','Chuyển khách hàng','Đăng ký học thử','Thêm lịch hẹn test','Thêm điểm test','Tạo hợp đồng','Thêm lớp học','Đăng ký chờ lớp','Tạo hóa đơn đóng trước','Lịch sử cuộc gọi','Sửa thông tin','Xóa hồ sơ']) assert.ok(actionLabels.includes(expected), expected);
  await capture(page, '01-admin-post-save-actions.png');
  await shot(page, 'post-save-actions-desktop.png');
  await page.keyboard.press('Escape');
  await assertMenuGeometry(848, 650);
  await assertMenuGeometry(414, 700);
  await page.setViewportSize({ width: 1280, height: 800 });

  await menu('Thêm lịch sử chăm sóc nhanh');
  const care = page.locator('.modal-backdrop').filter({ hasText: 'Ghi nhận chăm sóc' });
  await shot(page, 'quick-care-form.png');
  await care.locator('[name=note]').fill('Đã gọi tư vấn');
  await capture(page, '02-admin-care-form.png');
  await care.locator('.form-actions .primary').click();
  await care.waitFor({ state: 'detached' });
  await menu('Lịch sử chăm sóc');
  assert.match(await page.locator('.modal-backdrop').last().innerText(), /Đã gọi tư vấn/);
  await close();

  await menu('Đăng ký học thử');
  const trial = page.locator('.modal-backdrop').filter({ hasText: 'Tạo đăng ký học thử' });
  await shot(page, 'trial-registration-form.png');
  assert.equal(await trial.locator('[name=potential_customer_id]').inputValue(), String(lead.id));
  await trial.locator('[name=trial_date]').fill('05/12/2026');
  await capture(page, '03-trial-enrollment-form.png');
  await trial.locator('.form-actions .primary').click();
  await trial.waitFor({ state: 'detached' });
  assert.equal((await get('/api/potential-customers')).find(x => x.id === lead.id).trial_status, 'Đã đăng ký học thử');

  await menu('Thêm lịch hẹn test');
  const appointment = page.locator('.modal-backdrop').filter({ hasText: 'Tạo lịch hẹn test' });
  assert.equal(await appointment.locator('[name=potential_customer_id]').inputValue(), String(lead.id));
  await appointment.locator('[name=test_date]').fill('06/12/2026');
  await capture(page, '04-test-appointment-form.png');
  await appointment.locator('.form-actions .primary').click();
  await appointment.waitFor({ state: 'detached' });
  assert.equal((await get('/api/potential-customers')).find(x => x.id === lead.id).test_appointment, '2026-12-06');

  await menu('Thêm điểm test');
  const score = page.locator('.modal-backdrop').filter({ hasText: 'Thêm điểm test' });
  await score.locator('[name=test_score]').fill('8.5');
  await capture(page, '05-test-score-form.png');
  await score.locator('.form-actions .primary').click();
  await score.waitFor({ state: 'detached' });
  assert.equal((await get('/api/potential-customers')).find(x => x.id === lead.id).test_score, 8.5);
  await menu('Thêm lịch hẹn test');
  const followupTest = page.locator('.modal-backdrop').filter({ hasText: 'Tạo lịch hẹn test' });
  await followupTest.locator('[name=test_date]').fill('07/12/2026');
  await followupTest.locator('.form-actions .primary').click();
  await followupTest.waitFor({ state: 'detached' });
  assert.equal((await get('/api/potential-customers')).find(x => x.id === lead.id).test_score, 8.5);

  await menu('Đăng ký chờ lớp');
  const pending = page.locator('.modal-backdrop').filter({ hasText: 'Tạo đăng ký chờ lớp' });
  assert.equal(await pending.locator('[name=customer_name]').inputValue(), 'Khách thử sau lưu');
  await capture(page, '06-pending-class-form.png');
  await pending.locator('.form-actions .primary').click();
  await pending.waitFor({ state: 'detached' });
  assert.ok((await get('/api/pending-enrollments')).some(x => x.customer_name === 'Khách thử sau lưu'));

  await menu('Thêm lớp học');
  const missingContract = page.locator('.modal-backdrop').filter({ hasText: 'Chưa có hợp đồng' });
  await missingContract.waitFor();
  assert.equal(await missingContract.getByRole('button', { name: 'Tạo hợp đồng' }).count(), 1, 'the no-contract state should offer the next CRM step');
  await shotDialog(page, 'crm-add-class-no-contract.png');
  await missingContract.getByRole('button', { name: 'Đóng' }).click();
  await missingContract.waitFor({ state: 'detached' });

  await menu('Tạo hợp đồng');
  const contract = page.locator('.modal-backdrop').filter({ hasText: 'Tạo hợp đồng' });
  await shot(page, 'lead-contract-form.png');
  assert.equal(await contract.locator('[name=customer_type]').inputValue(), 'LEAD');
  assert.equal(await contract.locator('[name=account_id]').inputValue(), String(lead.id));
  await contract.locator('[name=contract_code]').fill('POSTSAVE-CONTRACT-1');
  await contract.locator('[name=created_date]').fill('01/12/2026');
  await contract.locator('.contract-line-item').selectOption(`COURSE:${course.id}`);
  await capture(page, '07-contract-form.png');
  await contract.locator('.form-actions .primary').click();
  await contract.waitFor({ state: 'detached' });
  const savedContract = (await get('/api/finance/contracts')).find(x => x.contract_code === 'POSTSAVE-CONTRACT-1');
  assert.equal(savedContract?.customer_type, 'LEAD');
  assert.equal(savedContract?.account_id, lead.id);
  assert.equal(savedContract?.student_name, 'Khách thử sau lưu');
  assert.ok(savedContract?.student_id, 'saving a lead contract should create and link its student profile');
  assert.equal(savedContract?.class_id, null, 'a new lead contract may be saved before a class is assigned');
  assert.equal(savedContract?.total_amount, 8400000, '24 demo-style sessions at 350,000 VND should total 8,400,000 VND');
  assert.equal(savedContract?.debt_amount, 8400000, 'the unpaid contract debt should match its total');
  const contractLookupRoute = url => {
    const parsed = new URL(url);
    return parsed.pathname === '/api/finance/contracts' && parsed.searchParams.has('q');
  };
  await page.route(contractLookupRoute, async route => {
    const response = await route.fetch();
    const body = await response.json();
    const leadContract = body.data.find(item => item.id === savedContract.id);
    assert.ok(leadContract, 'the contract lookup should include the saved lead contract');
    await route.fulfill({ response, body: JSON.stringify({ ...body, data: [leadContract, { ...leadContract, id: 999999, contract_code: 'POSTSAVE-CONTRACT-SECOND' }] }) });
  });
  await menu('Thêm lớp học');
  const contractChooser = page.getByRole('dialog', { name: 'Chọn hợp đồng' });
  await contractChooser.waitFor();
  assert.equal(await contractChooser.locator('[name=contract_id] option').count(), 2, 'multiple eligible contracts should require an explicit selection');
  await shotDialog(page, 'crm-add-class-contract-chooser.png');
  await contractChooser.locator('[name=contract_id]').selectOption(String(savedContract.id));
  await contractChooser.locator('form button[type=submit]').click();
  await contractChooser.waitFor({ state: 'detached' });
  await page.unroute(contractLookupRoute);
  const addClass = page.getByRole('dialog', { name: 'Thêm lớp học' });
  await addClass.waitFor();
  await addClass.locator('[name=course_id]').selectOption(String(course.id));
  await page.waitForFunction(id => [...document.querySelector('[role="dialog"] [name="class_id"]')?.options||[]].some(option => option.value === String(id)), classroom.id);
  await addClass.locator('[name=class_id]').selectOption(String(classroom.id));
  await addClass.locator('[name=start_date]').fill('2026-12-20');
  await shotDialog(page, 'crm-add-class-form.png');
  const addClassSave = addClass.locator('form button[type=submit]');
  let addClassRequests = 0;
  await page.route(`**/api/finance/contracts/${savedContract.id}/add-class`, async route => {
    if (route.request().method() === 'POST') {
      addClassRequests++;
      await new Promise(resolve => setTimeout(resolve, 180));
    }
    await route.continue();
  });
  const addClassResponsePromise = page.waitForResponse(response => new URL(response.url()).pathname.endsWith(`/api/finance/contracts/${savedContract.id}/add-class`) && response.request().method() === 'POST');
  await addClassSave.evaluate(button => { button.click(); button.click(); });
  assert.equal(await addClassSave.getAttribute('aria-busy'), 'true', 'class assignment should show a pending state');
  assert.match(await addClassSave.innerText(), /Đang thêm lớp/);
  await shotDialog(page, 'crm-add-class-saving.png');
  const addClassResponse = await addClassResponsePromise;
  const addClassResponseBody = await addClassResponse.json();
  assert.ok(addClassResponse.ok(), `class assignment should succeed, got HTTP ${addClassResponse.status()} ${addClassResponseBody.error?.code||''}: ${addClassResponseBody.error?.message||''}`);
  await addClass.waitFor({ state: 'detached' });
  await page.unroute(`**/api/finance/contracts/${savedContract.id}/add-class`);
  assert.equal(addClassRequests, 1, 'rapid repeated clicks must submit class assignment only once');
  const contractAfterClassAdd = await get(`/api/finance/contracts/${savedContract.id}`);
  assert.equal(contractAfterClassAdd.class_id, classroom.id, 'the contract should point to the selected class');
  assert.equal(contractAfterClassAdd.student_id, savedContract.student_id, 'adding a class must retain the converted student link');
  assert.ok((await get(`/api/classes/${classroom.id}/students`)).rows.some(item => item.student_id === savedContract.student_id), 'the selected class should contain the converted student after reload');
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal((await get(`/api/finance/contracts/${savedContract.id}`)).class_id, classroom.id, 'the added class should persist after reload');
  await menu('Thêm lớp học');
  const linkedContract = page.locator('.modal-backdrop').filter({ hasText: 'Hợp đồng đã có lớp học' });
  await linkedContract.waitFor();
  await shotDialog(page, 'crm-add-class-already-linked.png');
  await linkedContract.getByRole('button', { name: 'Đóng' }).click();
  await linkedContract.waitFor({ state: 'detached' });
  const convertedStudent = (await get('/api/students')).find(student => student.id === savedContract.student_id);
  assert.equal(convertedStudent?.parent1_name, 'Phụ huynh thử sau lưu');
  assert.equal(convertedStudent?.parent1_phone, '0900000004');
  assert.equal(convertedStudent?.english_name, 'QA Learner');
  assert.equal(convertedStudent?.gender, 'Nữ');
  assert.equal(convertedStudent?.date_of_birth, '2010-11-12');
  assert.equal(convertedStudent?.identifier, 'QA-IDENTITY-POSTSAVE');
  assert.equal(convertedStudent?.province, 'Hà Nội');
  assert.equal(convertedStudent?.ward, 'Vĩnh Thanh');
  assert.equal(convertedStudent?.address, '175 Ngọc chi');
  assert.equal(convertedStudent?.school, 'Trường QA EasyUp');
  assert.equal(convertedStudent?.class_name, 'Lớp 7');
  assert.equal(convertedStudent?.parent2_name, 'Phụ huynh hai QA');
  assert.equal(convertedStudent?.parent2_phone, '0900000095');
  assert.equal(convertedStudent?.parent2_email, 'parent.two.postsave@example.test');
  const convertedParents = (await get('/api/parents')).filter(parent => parent.student_id === savedContract.student_id);
  assert.equal(convertedParents.length, 2, 'conversion should create both parent contact records');
  const guardian = convertedParents.find(parent => parent.relationship === 'Phụ huynh 1');
  const otherGuardian = convertedParents.find(parent => parent.relationship === 'Phụ huynh 2');
  assert.equal(guardian?.full_name, 'Phụ huynh thử sau lưu');
  assert.equal(guardian?.email, 'parent.postsave@example.test');
  assert.equal(guardian?.job, 'Kế toán QA');
  assert.equal(guardian?.membership_id, 'QA-GUARDIAN-POSTSAVE');
  assert.equal(otherGuardian?.full_name, 'Phụ huynh hai QA');
  assert.equal(otherGuardian?.phone, '0900000095');
  assert.equal(otherGuardian?.email, 'parent.two.postsave@example.test');
  assert.equal(otherGuardian?.job, 'Kỹ sư QA');
  assert.equal(otherGuardian?.membership_id, 'QA-GUARDIAN-TWO-POSTSAVE');
  const confirmation = (await get('/api/enrollment-confirmations')).find(row => row.contract_code === 'POSTSAVE-CONTRACT-1');
  assert.equal(confirmation?.status, 'PENDING');
  const listedContract = (await get('/api/finance/contracts')).find(row => row.contract_code === 'POSTSAVE-CONTRACT-1');
  assert.equal(listedContract?.enrollment_confirmation_status, 'PENDING');
  assert.equal(listedContract?.class_code, 'POSTSAVE-CLASS-1');
  await page.goto(`${base}/finance/contract`, { waitUntil: 'networkidle' });
  await page.locator('#screen table tbody tr', { hasText: 'POSTSAVE-CONTRACT-1' }).waitFor();
  await capture(page, '07a-contract-list-after-save.png');
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#screen table tbody tr', { hasText: 'Đã ghi danh - Chờ Phê Duyệt' }).waitFor();
  await capture(page, '07aa-contract-list-after-reload.png');
  await page.goto(`${base}/training/confirm`, { waitUntil: 'networkidle' });
  await page.locator('#screen table tbody tr', { hasText: 'POSTSAVE-CONTRACT-1' }).waitFor();
  await capture(page, '07ab-enrollment-confirmation-after-save.png');
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#screen table tbody tr', { hasText: 'POSTSAVE-CONTRACT-1' }).waitFor();
  await capture(page, '07ac-enrollment-confirmation-after-reload.png');
  await page.goto(`${base}/center/student/index`, { waitUntil: 'networkidle' });
  await page.locator('#screen table tbody tr', { hasText: 'Khách thử sau lưu' }).waitFor();
  await capture(page, '07b-converted-student-after-save.png');
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#screen table tbody tr', { hasText: 'Khách thử sau lưu' }).waitFor();
  await capture(page, '07bb-converted-student-after-reload.png');
  await page.goto(`${base}/center/parent/index`, { waitUntil: 'networkidle' });
  await page.locator('#screen table tbody tr', { hasText: 'Phụ huynh thử sau lưu' }).waitFor();
  await capture(page, '07c-converted-parent-after-save.png');
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#screen table tbody tr', { hasText: 'Phụ huynh thử sau lưu' }).waitFor();
  await capture(page, '07cc-converted-parent-after-reload.png');
  const parentContactRow = page.locator('#screen tr[data-record-id]', { hasText: 'Phụ huynh thử sau lưu' }).first();
  await parentContactRow.locator('.row-action').click();
  const parentContactForm = page.locator('#screen .w6-form-card');
  await parentContactForm.waitFor({ state: 'visible' });
  assert.equal(await parentContactForm.locator('[name=membership_id]').inputValue(), 'QA-GUARDIAN-POSTSAVE');
  await parentContactForm.locator('[name=membership_id]').fill('QA-GUARDIAN-MANAGEMENT-EDIT');
  const invalidParentFields = await parentContactForm.locator(':invalid').evaluateAll(nodes => nodes.map(node => ({
    name: node.name, value: node.value, required: node.required,
    label: node.closest('label')?.innerText || node.getAttribute('aria-label') || '',
  })));
  assert.deepEqual(invalidParentFields, [], `parent contact edit should be submittable without an account: ${JSON.stringify(invalidParentFields)}`);
  await capture(page, '07cd-converted-parent-membership-edit.png');
  const parentSaveResponsePromise = page.waitForResponse(response =>
    new URL(response.url()).pathname === `/api/parents/${guardian.id}` && response.request().method() === 'POST',
    { timeout: 8000 },
  );
  await parentContactForm.locator('[type=submit]').click();
  const parentSaveResponse = await parentSaveResponsePromise;
  const parentSaveBody = await parentSaveResponse.json();
  assert.equal(parentSaveResponse.status(), 200, JSON.stringify(parentSaveBody));
  const parentFormClosed = await parentContactForm.waitFor({ state: 'detached', timeout: 8000 }).then(() => true).catch(() => false);
  if (!parentFormClosed) {
    const formError = await parentContactForm.locator('.w6-form-error').innerText().catch(() => '');
    throw new Error(`parent management save did not close the editor: ${formError || 'no form error was shown'}`);
  }
  const managedParent = (await get('/api/parents')).find(parent => parent.id === guardian.id);
  assert.equal(managedParent?.membership_id, 'QA-GUARDIAN-MANAGEMENT-EDIT', 'parent management form should edit the converted membership id');
  await page.goto(`${base}/crm/potential/index`, { waitUntil: 'networkidle' });
  await page.locator('#screen table tbody tr', { hasText: 'Khách thử sau lưu' }).waitFor();

  await menu('Tạo hóa đơn đóng trước');
  const bill = page.locator('.modal-backdrop').filter({ hasText: 'Tạo hóa đơn' });
  await shot(page, 'lead-invoice-form.png');
  await bill.locator('[name=invoice_code]').fill('POSTSAVE-BILL-1');
  await bill.locator('.bill-description').first().fill('Học phí thử');
  await bill.locator('.bill-price').first().fill('100000');
  await capture(page, '08-prepaid-invoice-form.png');
  await bill.getByRole('button', { name: 'Tạo hóa đơn', exact: true }).click();
  await bill.waitFor({ state: 'detached' });
  const savedBill = (await get('/api/finance/bills')).find(x => x.invoice_code === 'POSTSAVE-BILL-1');
  assert.equal(savedBill?.customer_type, 'LEAD');
  assert.equal(savedBill?.customer_id, lead.id);

  await menu('Lịch sử cuộc gọi');
  const calls = page.locator('.modal-backdrop').filter({ hasText: 'Lịch sử cuộc gọi' });
  await capture(page, '09-admin-call-history.png');
  await calls.getByRole('button', { name: 'Ghi log cuộc gọi' }).click();
  const call = page.locator('.modal-backdrop').filter({ hasText: 'Ghi log cuộc gọi' });
  assert.equal(await call.locator('[name=potential_customer_id]').inputValue(), String(lead.id));
  await call.locator('[name=note]').fill('Đã gọi xác nhận');
  await call.locator('.form-actions .primary').click();
  await call.waitFor({ state: 'detached' });
  await menu('Lịch sử cuộc gọi');
  assert.match(await page.locator('.modal-backdrop').last().innerText(), /Đã gọi xác nhận/);
  await close();

  await menu('Sửa thông tin');
  await page.locator('.modal-backdrop').filter({ hasText: 'Sửa khách hàng tiềm năng' }).waitFor();
  await close();
  await page.evaluate(async branchId => window.CenterEdu.api('/api/staff', { method: 'POST', body: {
    fullname: 'Sale Post Save QA', username: 'sale_postsave_qa', email: 'sale_postsave_qa@example.test',
    password: 'SalePostSaveTest123', branch_id: branchId, roles: ['Nhân viên sale'],
  } }), branch.id);
  const salePage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  salePage.on('pageerror', error => errors.push(error.message));
  await salePage.goto(base);
  await salePage.locator('[name=login]').fill('sale_postsave_qa');
  await salePage.locator('[name=password]').fill('SalePostSaveTest123');
  await salePage.locator('button[type=submit]').click();
  await salePage.goto(`${base}/sale/potential/index`, { waitUntil: 'networkidle' });
  await salePage.setViewportSize({ width: 390, height: 844 });
  await salePage.locator('#add-potential').click();
  const saleCreate = salePage.locator('.modal-backdrop').filter({ hasText: 'Tạo khách hàng tiềm năng' });
  await saleCreate.locator('[name=full_name]').fill('Khách Sale tự tạo');
  await saleCreate.locator('[name=phone]').fill('0900000003');
  assert.match(await saleCreate.locator('[name=sale_owner_user_id]').inputValue(), /^[1-9]\d*$/);
  assert.ok(await saleCreate.locator('[name=branch_id]').inputValue(), 'Sale create form should receive a valid branch default');
  await capture(salePage, '10-sale-create-customer-form.png');
  await saleCreate.locator('.form-actions .primary').click();
  await saleCreate.waitFor({ state: 'detached' });
  const saleCreatedNextSteps = salePage.getByRole('menu', { name: 'Thao tác với Khách Sale tự tạo' });
  await saleCreatedNextSteps.waitFor({ state: 'visible' });
  assert.ok((await saleCreatedNextSteps.getByRole('menuitem').allTextContents()).includes('Thêm lịch sử chăm sóc nhanh'), 'Sale should see allowed CRM next steps immediately after saving a lead');
  assert.equal((await saleCreatedNextSteps.getByRole('menuitem').allTextContents()).includes('Tạo hợp đồng'), false, 'auto-open must preserve Sale finance restrictions');
  const mobileMenuBounds = await saleCreatedNextSteps.evaluate(menu => {
    const bounds = menu.getBoundingClientRect();
    return {
      left: Math.round(bounds.left), right: Math.round(bounds.right),
      top: Math.round(bounds.top), bottom: Math.round(bounds.bottom),
      width: window.innerWidth, height: window.innerHeight,
      documentWidth: document.documentElement.scrollWidth,
    };
  });
  assert.ok(mobileMenuBounds.left >= 0 && mobileMenuBounds.right <= mobileMenuBounds.width, `post-save menu must stay within 390px viewport: ${JSON.stringify(mobileMenuBounds)}`);
  assert.ok(mobileMenuBounds.top >= 0 && mobileMenuBounds.bottom <= mobileMenuBounds.height, `post-save menu must remain reachable within mobile viewport: ${JSON.stringify(mobileMenuBounds)}`);
  assert.ok(mobileMenuBounds.documentWidth <= mobileMenuBounds.width + 1, `post-save menu must not create horizontal overflow: ${JSON.stringify(mobileMenuBounds)}`);
  await shotViewport(salePage, '10b-post-save-next-steps-sale-mobile.png');
  await salePage.keyboard.press('Escape');
  await salePage.setViewportSize({ width: 1280, height: 800 });
  await salePage.reload({ waitUntil: 'networkidle' });
  const saleProspectsAfterReload = await salePage.evaluate(async () => (await window.CenterEdu.api('/api/potential-customers?scope=sale')).data);
  assert.ok(saleProspectsAfterReload.length > 21, 'Sale route should expose all prospects instead of a 21-row subset');
  const saleLead = saleProspectsAfterReload.find(x => x.full_name === 'Khách Sale tự tạo');
  assert.ok(saleLead?.id, 'Sale-created lead should persist after reload');
  const saleRow = salePage.locator('#screen table tbody tr', { hasText: 'Khách Sale tự tạo' }).first();
  await saleRow.locator('.potential-action-inline').waitFor({ state: 'visible' });
  assert.equal(await saleRow.locator('.potential-action-toggle').count(), 1, 'Sale should also have one clear action trigger');
  await shot(salePage, 'sale-new-lead-visible-after-reload.png');
  await saleRow.locator('.potential-action-inline').click();
  const saleMenu = salePage.getByRole('menu', { name: 'Thao tác với Khách Sale tự tạo' });
  const saleActions = await saleMenu.getByRole('menuitem').allTextContents();
  for (const expected of ['Thêm lịch sử chăm sóc nhanh','Lịch sử chăm sóc','Đăng ký học thử','Thêm lịch hẹn test','Thêm điểm test','Đăng ký chờ lớp','Lịch sử cuộc gọi','Sửa thông tin','Xóa hồ sơ']) assert.ok(saleActions.includes(expected), `Sale CRM action missing: ${expected}`);
  assert.ok(!saleActions.includes('Chuyển khách hàng'), 'Sale must not receive the manager-only transfer action');
  assert.equal(saleActions.includes('Tạo hợp đồng'), false, 'Sale cannot create contracts without a higher permission group');
  assert.equal(saleActions.includes('Tạo hóa đơn đóng trước'), false, 'Sale cannot create invoices without the finance permission group');
  assert.equal(saleActions.includes('Thêm lớp học'), false, 'Sale cannot add a class without the finance permission group');
  await capture(salePage, '11-sale-created-customer-actions.png');
  await shot(salePage, 'sale-actions-menu.png');

  await page.evaluate(async branchId => window.CenterEdu.api('/api/staff', { method: 'POST', body: {
    fullname: 'Invoice Director Post Save QA', username: 'invoice_director_postsave_qa',
    email: 'invoice_director_postsave_qa@example.test', password: 'InvoiceDirectorPostSave123',
    branch_id: branchId, roles: ['Giám đốc trung tâm'],
  } }), branch.id);
  const directorPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  directorPage.on('pageerror', error => errors.push(error.message));
  await directorPage.goto(base);
  await directorPage.locator('[name=login]').fill('invoice_director_postsave_qa');
  await directorPage.locator('[name=password]').fill('InvoiceDirectorPostSave123');
  await directorPage.locator('button[type=submit]').click();
  await directorPage.goto(`${base}/finance/bill/index`, { waitUntil: 'networkidle' });
  const directorInvoiceRow = directorPage.locator('#screen table tbody tr', { hasText: savedBill.invoice_code }).first();
  await directorInvoiceRow.waitFor({ state: 'visible' });
  assert.equal(await directorInvoiceRow.locator('.finance-bill-confirm').count(), 1, 'Director should see the explicit approval action');
  assert.equal(await directorInvoiceRow.locator('.finance-bill-edit').count(), 0, 'Director should not get invoice editing');
  assert.equal(await directorPage.locator('#add-finance-bill,#export-finance-bills').count(), 0, 'Director should only review existing invoices');
  await capture(directorPage, 'director-invoice-approval-pending.png');
  const directorConfirm = directorPage.waitForResponse(response => new URL(response.url()).pathname.endsWith(`/api/finance/bills/${savedBill.id}/confirm`) && response.request().method() === 'POST');
  await directorInvoiceRow.locator('.finance-bill-confirm').click();
  assert.equal((await directorConfirm).status(), 200);
  await directorInvoiceRow.getByText('Đã xác nhận').waitFor();
  const confirmedBill = await directorPage.evaluate(async id => (await window.CenterEdu.api(`/api/finance/bills/${id}`)).data, savedBill.id);
  assert.equal(confirmedBill.confirmation_status, 'CONFIRMED');
  assert.equal(confirmedBill.payment_amount, 0, 'approval must not create a payment receipt');
  await capture(directorPage, 'director-invoice-approval-confirmed.png');
  await directorPage.close();
  await salePage.keyboard.press('Escape');
  assert.equal((await salePage.evaluate(async () => {
    const results = [];
    for (const path of ['/api/finance/contracts','/api/finance/bills']) {
      try { await window.CenterEdu.api(path); results.push(200); } catch (error) { results.push(error.status); }
    }
    return results;
  })).join(','), '200,200');
  const saleFinancialWriteStatuses = await salePage.evaluate(async ({contractId,billId}) => {
    const requests = [
      ['/api/finance/contracts', 'POST'], [`/api/finance/contracts/${contractId}`, 'POST'],
      ['/api/finance/bills', 'POST'], [`/api/finance/bills/${billId}`, 'POST'],
      [`/api/finance/contracts/${contractId}`, 'DELETE'], [`/api/finance/bills/${billId}`, 'DELETE'],
    ];
    const statuses=[];
    for (const [path,method] of requests) {
      try { await window.CenterEdu.api(path, {method,body:{}}); statuses.push(200); }
      catch (error) { statuses.push(error.status); }
    }
    return statuses;
  }, { contractId: savedContract.id, billId: savedBill.id });
  assert.deepEqual(saleFinancialWriteStatuses, [403,403,403,403,403,403]);

  await page.evaluate(async branchId => window.CenterEdu.api('/api/staff', { method: 'POST', body: {
    fullname: 'Finance Sale Post Save QA', username: 'finance_sale_postsave_qa', email: 'finance_sale_postsave_qa@example.test',
    password: 'FinanceSalePostSave123', branch_id: branchId, roles: ['Nhân viên sale','Quản lý tài chính'],
  } }), branch.id);
  const financeSalePage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  financeSalePage.on('pageerror', error => errors.push(error.message));
  await financeSalePage.goto(base);
  await financeSalePage.locator('[name=login]').fill('finance_sale_postsave_qa');
  await financeSalePage.locator('[name=password]').fill('FinanceSalePostSave123');
  await financeSalePage.locator('button[type=submit]').click();
  await financeSalePage.goto(`${base}/sale/potential/index`, { waitUntil: 'networkidle' });
  const financeSaleRow = financeSalePage.locator('#screen table tbody tr', { hasText: 'Khách thử sau lưu' }).first();
  await financeSaleRow.locator('.potential-action-inline').click();
  const financeActionLabels = await financeSalePage.getByRole('menu', { name: 'Thao tác với Khách thử sau lưu' }).getByRole('menuitem').allTextContents();
  assert.ok(financeActionLabels.includes('Tạo hợp đồng'));
  assert.ok(financeActionLabels.includes('Tạo hóa đơn đóng trước'));
  assert.ok(financeActionLabels.includes('Thêm lớp học'));
  await shot(financeSalePage, 'finance-authorized-actions-menu.png');
  await financeSalePage.close();
  await saleRow.locator('.potential-action-inline').click();
  await shot(salePage, 'sale-actions-menu-after-reopen.png');
  await salePage.getByRole('menuitem', { name: 'Thêm lịch sử chăm sóc nhanh' }).click();
  const saleCare = salePage.locator('.modal-backdrop').filter({ hasText: 'Ghi nhận chăm sóc' });
  await saleCare.locator('[name=note]').fill('Sale đã chăm sóc');
  await capture(salePage, '12-sale-created-customer-care-form.png');
  await saleCare.locator('.form-actions .primary').click();
  await saleCare.waitFor({ state: 'detached' });
  const saleDetail = await salePage.evaluate(async id => (await window.CenterEdu.api(`/api/potential-customers/${id}`)).data, saleLead.id);
  assert.ok(saleDetail.followups.some(row => row.note === 'Sale đã chăm sóc'), 'Sale care action should persist on the record they created');
  await shot(salePage, 'sale-care-saved.png');
  const careSummaryBefore = await salePage.evaluate(async () => (await window.CenterEdu.api('/api/potential-customers?scope=sale')).summary);
  for (let index = 0; index < 2; index++) {
    await salePage.evaluate(async ({ id, index }) => window.CenterEdu.api(`/api/potential-customers/${id}/followups`, {
      method: 'POST', body: { action_type: 'CALL', outcome: 'Chăm sóc thành công', note: `Summary event ${index + 1}` },
    }), { id: saleLead.id, index });
  }
  await salePage.reload({ waitUntil: 'networkidle' });
  const careSummaryAfter = await salePage.evaluate(async () => (await window.CenterEdu.api('/api/potential-customers?scope=sale')).summary);
  assert.equal(careSummaryAfter.successful, careSummaryBefore.successful + 2,
    'the successful-care bucket should count both persisted follow-up events for one lead');
  await capture(salePage, 'sale-success-summary-after-reload.png');
  await salePage.close();
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal((await get('/api/potential-customers')).find(x => x.id === lead.id).test_score, 8.5);
  await menu('Xóa hồ sơ');
  const deletion = page.getByRole('dialog', { name: 'Xác nhận xóa khách hàng tiềm năng' });
  await capture(page, '12-delete-confirmation.png');
  await deletion.getByRole('button', { name: 'Xóa' }).click();
  await deletion.waitFor({ state: 'detached' });
  assert.equal((await get('/api/potential-customers')).some(x => x.id === lead.id), false);
  assert.equal((await get('/api/finance/contracts')).find(x => x.contract_code === 'POSTSAVE-CONTRACT-1')?.student_name, 'Khách thử sau lưu');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({status:'PASS',scope:'CRM add-class follow-up',checks:['no-contract guidance','explicit selection when multiple contracts are returned','LEAD-to-student class enrollment through the existing versioned endpoint','reload persistence','already-linked class guard','finance permission gate','loading feedback and duplicate-submit prevention'],screenshots:['crm-add-class-no-contract.png','crm-add-class-contract-chooser.png','crm-add-class-form.png','crm-add-class-saving.png','crm-add-class-already-linked.png']}));
  console.log(JSON.stringify({status:'PASS',scope:'CRM lead post-save actions',checks:['selected branch defaults in the multi-branch create form','long create form scrolls to a reachable save action','lead contract creates a linked student and guardian','selected class enrollment and pending approval persist after reload','contract, student, parent and approval screens render saved records','Sale creates and reloads a lead, then performs care from its action menu','successful-care summary counts repeated persisted events after reload','contract and invoice actions are restricted from Sale','care, trial, test, score, pending and call persistence','lead deletion preserves independent contract history'],screenshots:['00-create-potential-selected-branch.png','00b-create-potential-save-visible.png','01-admin-post-save-actions.png','02-admin-care-form.png','03-trial-enrollment-form.png','04-test-appointment-form.png','05-test-score-form.png','06-pending-class-form.png','07-contract-form.png','07a-contract-list-after-save.png','07aa-contract-list-after-reload.png','07ab-enrollment-confirmation-after-save.png','07ac-enrollment-confirmation-after-reload.png','07b-converted-student-after-save.png','07bb-converted-student-after-reload.png','07c-converted-parent-after-save.png','07cc-converted-parent-after-reload.png','08-prepaid-invoice-form.png','09-admin-call-history.png','10-sale-create-customer-form.png','11-sale-created-customer-actions.png','12-sale-created-customer-care-form.png','12-delete-confirmation.png','sale-success-summary-after-reload.png']}));
} finally {
  await browser.close();
}
