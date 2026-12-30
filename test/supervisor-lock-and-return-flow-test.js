/**
 * Verification tests for:
 * 1. Locking reports for supervisors (view-only) after admin approval.
 * 2. Sending teacher-fixed reports that were returned by a supervisor directly back to supervisor approval (skipping principal).
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// ---------------------------------------------------------------------------
// Load public/js/api.js in a sandbox
// ---------------------------------------------------------------------------
const apiJs = fs.readFileSync(path.join(__dirname, '../public/js/api.js'), 'utf8');
const localStore = {};
const apiSandbox = {
  console,
  window: { addEventListener() {}, dispatchEvent() {} },
  document: { addEventListener() {} },
  localStorage: {
    getItem: (k) => (k in localStore ? localStore[k] : null),
    setItem: (k, v) => { localStore[k] = String(v); },
    removeItem: (k) => { delete localStore[k]; }
  },
  CustomEvent: function (name, opts) { this.type = name; this.detail = opts && opts.detail; },
  Date, Math, JSON, Set, Map, Array, Object, String, Number, Boolean, RegExp, Error,
  encodeURIComponent, parseFloat, parseInt, isNaN
};
vm.createContext(apiSandbox);
vm.runInContext(apiJs, apiSandbox);
const API = apiSandbox.window.API || apiSandbox.API;

// ---------------------------------------------------------------------------
// 1A. API layer: Admin approval locks report for supervisors
// ---------------------------------------------------------------------------
const adminApprovedReport = {
  id: 'REP-LOCK-TEST-1',
  teacherId: '012345678',
  teacherName: 'ישראל ישראלי',
  district: 'מרכז',
  year: 2026,
  month: 8,
  status: 'pending_supervisor',
  daysData: [
    { dayOfMonth: 5, dayName: 'רביעי', fixedHours: 6, absenceHours: 0, overtimeHours: 4, description: 'סיור שדה' }
  ]
};
API.saveReport(adminApprovedReport, { skipRemote: true });
API.adminFinalApprove('REP-LOCK-TEST-1', { id: 'adm1', name: 'ממונה מחוז', district: 'מרכז' });

const lockedRep = API.getReportById('REP-LOCK-TEST-1');
assert.strictEqual(lockedRep.status, 'approved_paid');
assert.strictEqual(API.isReportAdminApproved(lockedRep), true);

assert.throws(
  () => API.supervisorApprove('REP-LOCK-TEST-1', { id: 'sup1', name: 'דוד לוי', district: 'מרכז' }, 'ניסיון שינוי', [
    { dayOfMonth: 5, overtimeHours: 2, description: 'שינוי אסור', supervisorEdited: true }
  ]),
  /ממונה/,
  'API.supervisorApprove must throw when report is already approved by admin'
);

assert.throws(
  () => API.supervisorReturnToTeacher('REP-LOCK-TEST-1', { id: 'sup1', name: 'דוד לוי', district: 'מרכז' }, 'החזרה אסורה'),
  /ממונה/,
  'API.supervisorReturnToTeacher must throw when report is already approved by admin'
);

const afterAttempt = API.getReportById('REP-LOCK-TEST-1');
assert.strictEqual(afterAttempt.status, 'approved_paid', 'Status must remain approved_paid');
assert.strictEqual(afterAttempt.daysData[0].overtimeHours, 4, 'Overtime hours must remain unchanged');
assert.strictEqual(afterAttempt.daysData[0].description, 'סיור שדה', 'Description must remain unchanged');

// ---------------------------------------------------------------------------
// 1B. Supervisor UI (supervisor.js): View-only mode on admin-approved report
// ---------------------------------------------------------------------------
const supJs = fs.readFileSync(path.join(__dirname, '../public/js/supervisor.js'), 'utf8');

function createMockEl(tag, id = '') {
  const listeners = {};
  return {
    id,
    tagName: tag.toUpperCase(),
    className: '',
    classList: {
      classes: new Set(),
      add(c) { this.classes.add(c); },
      contains(c) { return this.classes.has(c); }
    },
    children: [],
    dataset: {},
    innerHTML: '',
    value: '',
    textContent: '',
    title: '',
    disabled: false,
    readOnly: false,
    style: {},
    appendChild(child) { this.children.push(child); return child; },
    addEventListener(ev, fn) {
      listeners[ev] = listeners[ev] || [];
      listeners[ev].push(fn);
    },
    querySelectorAll() { return []; }
  };
}

const domEls = {
  'sup-modal-title': createMockEl('h2', 'sup-modal-title'),
  'sup-admin-locked-banner': createMockEl('div', 'sup-admin-locked-banner'),
  'sup-edit-policy-banner': createMockEl('div', 'sup-edit-policy-banner'),
  'sup-remarks-input': createMockEl('textarea', 'sup-remarks-input'),
  'sup-btn-return': createMockEl('button', 'sup-btn-return'),
  'sup-btn-approve': createMockEl('button', 'sup-btn-approve'),
  'sup-review-grid-tbody': createMockEl('tbody', 'sup-review-grid-tbody'),
  'sup-attachments-list': createMockEl('div', 'sup-attachments-list'),
  'sup-total-absence': createMockEl('span', 'sup-total-absence'),
  'sup-total-overtime': createMockEl('span', 'sup-total-overtime'),
  'sup-yearly-prep-summary': createMockEl('div', 'sup-yearly-prep-summary')
};

let toastMessages = [];
let supApproveCalled = false;
let supReturnCalled = false;

const supSandbox = {
  console,
  document: {
    readyState: 'loading',
    addEventListener() {},
    getElementById: (id) => domEls[id] || null,
    createElement: (tag) => createMockEl(tag)
  },
  window: { addEventListener() {} },
  openModal() {},
  closeModal() {},
  confirm: () => true,
  setTimeout: (fn) => fn(),
  showToast: (msg, type) => { toastMessages.push({ msg, type }); },
  Auth: { requireAuth: () => null },
  API: {
    getReportById: (id) => API.getReportById(id),
    isReportAdminApproved: (r) => API.isReportAdminApproved(r),
    getReportDistrict: () => 'מרכז',
    getAdminByDistrict: () => ({ name: 'ממונה מחוז' }),
    getMoEVacationInfo: () => ({ isHoliday: false, name: '' }),
    supervisorApprove: () => { supApproveCalled = true; },
    supervisorReturnToTeacher: () => { supReturnCalled = true; }
  },
  HEBREW_MONTHS_NAME: ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'],
  REPORT_STATUSES: {}
};

vm.createContext(supSandbox);
vm.runInContext(supJs, supSandbox);

supSandbox.openSupervisorReviewModal('REP-LOCK-TEST-1');
assert.strictEqual(domEls['sup-admin-locked-banner'].style.display, 'flex', 'Locked banner should be visible');
assert.strictEqual(domEls['sup-edit-policy-banner'].style.display, 'none', 'Edit policy banner should be hidden');
assert.strictEqual(domEls['sup-remarks-input'].disabled, true, 'Remarks input should be disabled');
assert.strictEqual(domEls['sup-remarks-input'].readOnly, true, 'Remarks input should be readOnly');
assert.strictEqual(domEls['sup-btn-approve'].disabled, true, 'Approve button should be disabled');
assert.strictEqual(domEls['sup-btn-approve'].style.display, 'none', 'Approve button should be hidden');
assert.strictEqual(domEls['sup-btn-return'].disabled, true, 'Return button should be disabled');
assert.strictEqual(domEls['sup-btn-return'].style.display, 'none', 'Return button should be hidden');

// Rendered grid row must have disabled readonly inputs
assert.strictEqual(domEls['sup-review-grid-tbody'].children.length, 1);
const rowHtml = domEls['sup-review-grid-tbody'].children[0].innerHTML;
assert(rowHtml.includes('disabled readonly'), 'Grid inputs must be disabled readonly when locked by admin');

// Attempting supervisor actions must be blocked
supSandbox.handleSupervisorApprove();
supSandbox.quickSupervisorApproveReport('REP-LOCK-TEST-1');
supSandbox.handleSupervisorReturn();
assert.strictEqual(supApproveCalled, false, 'supervisorApprove must not be called for admin-approved report');
assert.strictEqual(supReturnCalled, false, 'supervisorReturnToTeacher must not be called for admin-approved report');

// ---------------------------------------------------------------------------
// 1C. Backend SQLite routes (both server/ and functions/) block edits/approve/return
// ---------------------------------------------------------------------------
const { db: serverDb } = require('../server/db/database');
const { db: functionsDb } = require('../functions/db/database');
const serverSupRouter = require('../server/routes/supervisor');
const functionsSupRouter = require('../functions/routes/supervisor');

const testUserId = 'usr_test_admin_lock';
const testRepId = 'rep_test_admin_lock';
for (const targetDb of [serverDb, functionsDb]) {
  targetDb.prepare(`
    INSERT OR REPLACE INTO users (id, role, id_number, phone, full_name, email, district)
    VALUES (?, 'teacher', '888777666', '0507654321', 'מורה נעול', 'locked@example.com', 'מרכז')
  `).run(testUserId);
  targetDb.prepare(`
    INSERT OR REPLACE INTO reports (id, user_id, year, month, status)
    VALUES (?, ?, 2026, 8, 'approved_for_payment')
  `).run(testRepId, testUserId);
  targetDb.prepare(`
    UPDATE reports SET status = ? WHERE id = ?
  `).run('approved_for_payment', testRepId);
  targetDb.prepare(`
    INSERT OR REPLACE INTO report_days (
      id, report_id, day_number, day_of_week, date_str,
      regular_hours, absence_hours, overtime_hours, activity_description, supervisor_edited
    ) VALUES (?, ?, 12, 3, '2026-08-12', 6, 0, 5, 'פעילות מאושרת', 0)
  `).run('rd_test_admin_lock_12', testRepId);
}

function invokeRoute(router, routePath, method, body) {
  const layer = router.stack.find(l => l.route && l.route.path === routePath && l.route.methods[method]);
  assert(layer, `${method.toUpperCase()} ${routePath} should exist`);
  let statusCode = 200;
  let jsonBody = null;
  const res = {
    status(c) { statusCode = c; return this; },
    json(b) { jsonBody = b; return this; }
  };
  layer.route.stack[0].handle({ params: { id: testRepId }, body }, res);
  return { statusCode, jsonBody };
}

for (const [label, router] of [['server', serverSupRouter], ['functions', functionsSupRouter]]) {
  const editRes = invokeRoute(router, '/reports/:id/edit-hours', 'put', {
    supervisor_user_id: 'sup_1',
    supervisor_name: 'דוד לוי',
    edits: [{ day_number: 12, overtime_hours: 1, activity_description: 'שינוי אסור' }]
  });
  assert.strictEqual(editRes.statusCode, 403, `${label}: edit-hours must return 403 for admin-approved report`);

  const approveRes = invokeRoute(router, '/reports/:id/approve', 'post', {
    supervisor_user_id: 'sup_1',
    supervisor_name: 'דוד לוי',
    notes: 'ניסיון אישור'
  });
  assert.strictEqual(approveRes.statusCode, 403, `${label}: approve must return 403 for admin-approved report`);

  const returnRes = invokeRoute(router, '/reports/:id/return', 'post', {
    supervisor_user_id: 'sup_1',
    supervisor_name: 'דוד לוי',
    notes: 'ניסיון החזרה'
  });
  assert.strictEqual(returnRes.statusCode, 403, `${label}: return must return 403 for admin-approved report`);
}

const unchangedDay = serverDb.prepare('SELECT * FROM report_days WHERE report_id = ? AND day_number = 12').get(testRepId);
assert.strictEqual(unchangedDay.overtime_hours, 5);
assert.strictEqual(unchangedDay.activity_description, 'פעילות מאושרת');

// ---------------------------------------------------------------------------
// 2. Teacher fixing a report returned by supervisor goes directly to supervisor
// ---------------------------------------------------------------------------
const teacherUser = { id: '012345678', name: 'ישראל ישראלי', district: 'מרכז', schoolCode: '123456' };
const supUser = { id: 'sup1', name: 'דוד לוי', district: 'מרכז' };
const principalUser = { name: 'מנהל בי"ס' };

// Case 2A: Draft -> submit -> pending_principal -> principal approves -> pending_supervisor
//          -> supervisor returns -> returned (returnedByRole='supervisor')
//          -> teacher fixes & submits -> pending_supervisor (skips principal!)
const repFlow = {
  id: 'REP-RETURN-SUP-1',
  teacherId: '012345678',
  teacherName: 'ישראל ישראלי',
  district: 'מרכז',
  year: 2026,
  month: 8,
  status: 'draft',
  daysData: [{ dayOfMonth: 3, overtimeHours: 2, description: 'סיור' }]
};
API.saveReport(repFlow, { skipRemote: true });

const firstSubmit = API.submitReportToPrincipal('REP-RETURN-SUP-1', teacherUser, new Date(2026, 7, 20));
assert.strictEqual(firstSubmit.status, 'pending_principal', 'Initial draft submission must go to pending_principal');

const afterPrincipal = API.principalApprove('REP-RETURN-SUP-1', principalUser, 'מאושר');
assert.strictEqual(afterPrincipal.status, 'pending_supervisor');

const afterSupReturn = API.supervisorReturnToTeacher('REP-RETURN-SUP-1', supUser, 'נא להשלים פירוט פעילות');
assert.strictEqual(afterSupReturn.status, 'returned');
assert.strictEqual(afterSupReturn.returnedByRole, 'supervisor');
assert.strictEqual(API.isReturnedBySupervisor(afterSupReturn), true);

const resubmittedAfterSup = API.submitReportToPrincipal('REP-RETURN-SUP-1', teacherUser, new Date(2026, 7, 25));
assert.strictEqual(resubmittedAfterSup.status, 'pending_supervisor', 'Fixed report returned by supervisor must go directly to pending_supervisor');
assert.strictEqual(resubmittedAfterSup.returnedByRole, null, 'returnedByRole should be cleared after resubmission');
const lastAudit = resubmittedAfterSup.auditHistory[resubmittedAfterSup.auditHistory.length - 1];
assert(lastAudit.action.includes('ישירות לאישור המנחה'), `Audit log should mention direct supervisor submission, got: ${lastAudit.action}`);

// Case 2B: Report returned by PRINCIPAL still goes back to pending_principal
const repPrincipalReturn = {
  id: 'REP-RETURN-PRIN-1',
  teacherId: '012345678',
  teacherName: 'ישראל ישראלי',
  district: 'מרכז',
  year: 2026,
  month: 8,
  status: 'pending_principal',
  daysData: [{ dayOfMonth: 4, overtimeHours: 3, description: 'יום שדה' }]
};
API.saveReport(repPrincipalReturn, { skipRemote: true });

const afterPrinReject = API.principalReject('REP-RETURN-PRIN-1', principalUser, 'נא לתקן תאריך');
assert.strictEqual(afterPrinReject.status, 'returned');
assert.strictEqual(afterPrinReject.returnedByRole, 'principal');
assert.strictEqual(API.isReturnedBySupervisor(afterPrinReject), false);

const resubmittedAfterPrin = API.submitReportToPrincipal('REP-RETURN-PRIN-1', teacherUser, new Date(2026, 7, 25));
assert.strictEqual(resubmittedAfterPrin.status, 'pending_principal', 'Fixed report returned by principal must go back to pending_principal');

// Case 2C: Legacy report returned by supervisor (no returnedByRole field, detected via auditHistory)
const legacySupReturn = {
  id: 'REP-RETURN-LEGACY-1',
  teacherId: '012345678',
  teacherName: 'ישראל ישראלי',
  district: 'מרכז',
  year: 2026,
  month: 8,
  status: 'returned',
  supervisorRemarks: 'תקן שעות',
  auditHistory: [
    { date: '10/08/2026', user: 'דוד לוי (מנחה מחוזי)', action: 'החזרת הדוח לתיקון המורה: "תקן שעות"' }
  ],
  daysData: [{ dayOfMonth: 5, overtimeHours: 2, description: 'סיור' }]
};
API.saveReport(legacySupReturn, { skipRemote: true });
assert.strictEqual(API.isReturnedBySupervisor(legacySupReturn), true, 'Legacy supervisor-returned report must be detected via auditHistory');
const resubmittedLegacy = API.submitReportToPrincipal('REP-RETURN-LEGACY-1', teacherUser, new Date(2026, 7, 25));
assert.strictEqual(resubmittedLegacy.status, 'pending_supervisor', 'Legacy supervisor-returned report must go directly to pending_supervisor');

console.log('✅ All admin-lock & supervisor-return direct-resubmission tests passed!');
