/**
 * Verification test: Admin (ממונה) bulk report selection and one-click approval.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

function loadFrontendApi() {
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear()
  };

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Set,
    Map,
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout: () => 0,
    clearTimeout: () => {},
    localStorage,
    CustomEvent: function (name) { this.type = name; },
    document: {
      addEventListener: () => {},
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => []
    },
    window: null
  };
  sandbox.window = sandbox;
  sandbox.window.addEventListener = () => {};
  sandbox.window.dispatchEvent = () => {};

  const apiCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'api.js'), 'utf8');
  vm.createContext(sandbox);
  vm.runInContext(apiCode, sandbox);
  return sandbox;
}

function testFrontendApiBulkApprove() {
  console.log('--- 1. Testing Frontend API.adminBulkFinalApprove ---');
  const { API } = loadFrontendApi();

  const adminUser = { id: '099999999', name: 'רונן - ממונה מחוז מרכז', role: 'admin', district: 'מרכז' };

  const repPending1 = {
    id: 'REP-BULK-001',
    teacherId: '1001',
    teacherName: 'מורה א',
    district: 'מרכז',
    year: 2026,
    month: 10,
    status: 'pending_admin',
    daysData: [],
    auditHistory: []
  };
  const repPending2 = {
    id: 'REP-BULK-002',
    teacherId: '1002',
    teacherName: 'מורה ב',
    district: 'מרכז',
    year: 2026,
    month: 10,
    status: 'supervisor_edited',
    daysData: [],
    auditHistory: []
  };
  const repDraft = {
    id: 'REP-BULK-DRAFT',
    teacherId: '1003',
    teacherName: 'מורה טיוטה',
    district: 'מרכז',
    year: 2026,
    month: 10,
    status: 'draft',
    daysData: [],
    auditHistory: []
  };
  const repAlreadyApproved = {
    id: 'REP-BULK-APPROVED',
    teacherId: '1004',
    teacherName: 'מורה מאושר',
    district: 'מרכז',
    year: 2026,
    month: 10,
    status: 'approved_paid',
    signatureId: 'SIG-2026-10-123456',
    daysData: [],
    auditHistory: []
  };

  API.saveReport(repPending1);
  API.saveReport(repPending2);
  API.saveReport(repDraft);
  API.saveReport(repAlreadyApproved);

  // Call with duplicates + draft + already approved + missing
  const result = API.adminBulkFinalApprove(
    ['REP-BULK-001', 'REP-BULK-002', 'REP-BULK-001', 'REP-BULK-DRAFT', 'REP-BULK-APPROVED', 'REP-NONEXISTENT'],
    adminUser
  );

  assert.strictEqual(result.approved.length, 2, 'Should approve exactly 2 eligible reports');
  assert.strictEqual(result.skipped.length, 3, 'Should skip draft, already-approved, and missing reports');
  assert.strictEqual(result.errors.length, 0, 'Should have 0 errors');

  const updated1 = API.getReportById('REP-BULK-001');
  const updated2 = API.getReportById('REP-BULK-002');
  const stillDraft = API.getReportById('REP-BULK-DRAFT');

  assert.strictEqual(updated1.status, 'approved_paid');
  assert(updated1.signatureId && updated1.signatureId.startsWith('SIG-2026-10-'));
  assert.strictEqual(updated2.status, 'approved_paid');
  assert(updated2.signatureId && updated2.signatureId.startsWith('SIG-2026-10-'));
  assert.strictEqual(stillDraft.status, 'draft', 'Draft report must remain draft');

  console.log('✓ Frontend API.adminBulkFinalApprove tests passed');
}

function testAdminPageBulkSelectionAndApproval() {
  console.log('--- 2. Testing public/js/admin.js selection & bulk approval ---');
  const sandbox = loadFrontendApi();
  const { API } = sandbox;

  // Prepare clean mock DOM elements used by admin.js
  const elements = {};
  function makeEl(id) {
    const el = {
      id,
      value: id === 'admin-status-filter' ? 'all' : '',
      textContent: '',
      innerHTML: '',
      disabled: false,
      checked: false,
      indeterminate: false,
      title: '',
      style: {},
      children: [],
      classList: {
        _set: new Set(),
        add(c) { this._set.add(c); },
        remove(c) { this._set.delete(c); },
        toggle(c, force) {
          if (force === undefined) {
            if (this._set.has(c)) this._set.delete(c); else this._set.add(c);
          } else if (force) {
            this._set.add(c);
          } else {
            this._set.delete(c);
          }
        },
        contains(c) { return this._set.has(c); }
      },
      appendChild(child) { this.children.push(child); return child; },
      addEventListener() {},
      querySelector() { return null; },
      querySelectorAll() { return []; }
    };
    elements[id] = el;
    return el;
  }

  makeEl('admin-reports-tbody');
  makeEl('btn-bulk-approve-reports');
  makeEl('admin-selected-count-badge');
  makeEl('btn-clear-selected-reports');
  makeEl('admin-select-all-reports');
  makeEl('admin-search');
  makeEl('admin-status-filter');
  makeEl('admin-stat-total-reports');
  makeEl('admin-stat-pending-admin');
  makeEl('admin-stat-signed');
  makeEl('admin-stat-total-hours');

  sandbox.document = {
    title: '',
    addEventListener: () => {},
    getElementById: (id) => elements[id] || null,
    createElement: (tag) => ({
      tagName: tag.toUpperCase(),
      innerHTML: '',
      classList: {
        _set: new Set(),
        add(c) { this._set.add(c); },
        remove(c) { this._set.delete(c); },
        toggle(c, f) { if (f) this._set.add(c); else this._set.delete(c); },
        contains(c) { return this._set.has(c); }
      }
    }),
    querySelector: () => null,
    querySelectorAll: () => []
  };

  const toasts = [];
  sandbox.showToast = (msg, type, title) => toasts.push({ msg, type, title });
  sandbox.confirm = () => true;
  sandbox.CSS = { escape: (s) => s };
  sandbox.Auth = {
    requireAuth: () => ({ id: '099999999', name: 'רונן - ממונה מחוז מרכז', role: 'admin', district: 'מרכז' }),
    getCurrentUser: () => ({ id: '099999999', name: 'רונן - ממונה מחוז מרכז', role: 'admin', district: 'מרכז' }),
    renderHeader: () => {},
    renderFooter: () => {}
  };

  // Seed reports in API
  API.saveReport({
    id: 'REP-UI-1',
    teacherId: '012345678',
    teacherName: 'ישראל ישראלי',
    district: 'מרכז',
    year: 2026,
    month: 9,
    status: 'pending_admin',
    totalOvertimeHours: 10,
    daysData: []
  });
  API.saveReport({
    id: 'REP-UI-2',
    teacherId: '023456789',
    teacherName: 'שרה כהן',
    district: 'מרכז',
    year: 2026,
    month: 9,
    status: 'pending_admin',
    totalOvertimeHours: 8,
    daysData: []
  });
  API.saveReport({
    id: 'REP-UI-DRAFT',
    teacherId: '034567890',
    teacherName: 'אבי מזרחי',
    district: 'מרכז',
    year: 2026,
    month: 9,
    status: 'draft',
    totalOvertimeHours: 4,
    daysData: []
  });

  const adminCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'admin.js'), 'utf8');
  vm.runInContext(adminCode, sandbox);

  // Load admin data
  sandbox.loadMasterAdminData();
  assert.strictEqual(elements['btn-bulk-approve-reports'].disabled, true, 'Bulk approve button should be disabled initially');

  // Select 2 reports
  sandbox.toggleAdminReportSelection('REP-UI-1', true);
  assert.strictEqual(elements['btn-bulk-approve-reports'].disabled, false, 'Bulk approve button should be enabled after selecting 1 report');
  assert.strictEqual(elements['admin-selected-count-badge'].textContent, 1);

  sandbox.toggleAdminReportSelection('REP-UI-2', true);
  assert.strictEqual(elements['admin-selected-count-badge'].textContent, 2);

  // Attempting to select draft should be ignored
  sandbox.toggleAdminReportSelection('REP-UI-DRAFT', true);
  assert.strictEqual(elements['admin-selected-count-badge'].textContent, 2, 'Draft report must not be added to selection');

  // Bulk approve
  sandbox.bulkAdminApproveReports();

  assert.strictEqual(API.getReportById('REP-UI-1').status, 'approved_paid', 'REP-UI-1 should be approved');
  assert.strictEqual(API.getReportById('REP-UI-2').status, 'approved_paid', 'REP-UI-2 should be approved');
  assert.strictEqual(API.getReportById('REP-UI-DRAFT').status, 'draft', 'REP-UI-DRAFT must remain draft');
  assert.strictEqual(elements['btn-bulk-approve-reports'].disabled, true, 'Bulk approve button should reset to disabled after approval');
  assert(toasts.some(t => t.type === 'success' && t.msg.includes('2')), 'Should show success toast mentioning 2 reports');

  // Test select-all and clear-selection on remaining approvable reports
  sandbox.toggleSelectAllAdminReports(true);
  const selectedAfterAll = elements['admin-selected-count-badge'].textContent;
  assert(selectedAfterAll > 0, 'Select-all should select remaining approvable seed reports');
  sandbox.clearAdminReportSelection();
  assert.strictEqual(elements['admin-selected-count-badge'].textContent, 0, 'Clear selection should reset count to 0');
  assert.strictEqual(elements['btn-bulk-approve-reports'].disabled, true);

  console.log('✓ public/js/admin.js selection & bulk approval tests passed');
}

function invokeRouterHandler(router, method, routePath, req) {
  const layer = router.stack.find(
    (l) => l.route && l.route.path === routePath && l.route.methods[method]
  );
  assert(layer, `Route ${method.toUpperCase()} ${routePath} not found`);

  let statusCode = 200;
  let body = null;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    }
  };

  layer.route.stack[0].handle(req, res);
  return { statusCode, body };
}

function testBackendBulkRoute(label, dbPath, adminRoutePath) {
  console.log(`--- 3. Testing Backend Bulk Approve Route (${label}) ---`);
  const { db } = require(dbPath);
  const adminRouter = require(adminRoutePath);

  let teacher = db.prepare("SELECT id FROM users WHERE role = 'teacher' LIMIT 1").get();
  let createdTempTeacherId = null;
  const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
  if (!teacher) {
    createdTempTeacherId = `usr_teacher_bulk_test_${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO users (id, role, id_number, phone, full_name, email, district, created_at)
      VALUES (?, 'teacher', ?, '0500000000', 'מורה בדיקה', 'bulk.test@example.com', 'מרכז', ?)
    `).run(createdTempTeacherId, createdTempTeacherId, now);
    teacher = { id: createdTempTeacherId };
  }

  const repId1 = `rep_bulk_ok1_${crypto.randomUUID().slice(0, 8)}`;
  const repId2 = `rep_bulk_ok2_${crypto.randomUUID().slice(0, 8)}`;
  const repIdDraft = `rep_bulk_draft_${crypto.randomUUID().slice(0, 8)}`;

  db.prepare(`
    INSERT INTO reports (id, user_id, year, month, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(repId1, teacher.id, 2098, 1, 'supervisor_approved', now, now);
  db.prepare(`
    INSERT INTO reports (id, user_id, year, month, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(repId2, teacher.id, 2098, 2, 'supervisor_approved', now, now);
  db.prepare(`
    INSERT INTO reports (id, user_id, year, month, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(repIdDraft, teacher.id, 2098, 3, 'draft', now, now);

  try {
    // Empty list -> 400
    const emptyRes = invokeRouterHandler(adminRouter, 'post', '/reports/bulk-approve-payment', {
      body: { report_ids: [] }
    });
    assert.strictEqual(emptyRes.statusCode, 400, `${label}: Empty report_ids should return 400`);

    // Mixed valid + draft -> approves 2, skips 1
    const bulkRes = invokeRouterHandler(adminRouter, 'post', '/reports/bulk-approve-payment', {
      body: {
        report_ids: [repId1, repId2, repIdDraft],
        admin_user_id: 'adm_test',
        admin_name: 'ממונה בדיקה'
      }
    });
    assert.strictEqual(bulkRes.statusCode, 200, `${label}: Bulk approve should return 200`);
    assert.strictEqual(bulkRes.body.success, true);
    assert.strictEqual(bulkRes.body.approvedCount, 2);
    assert.strictEqual(bulkRes.body.skippedCount, 1);

    assert.strictEqual(db.prepare('SELECT status FROM reports WHERE id = ?').get(repId1).status, 'approved_for_payment');
    assert.strictEqual(db.prepare('SELECT status FROM reports WHERE id = ?').get(repId2).status, 'approved_for_payment');
    assert.strictEqual(db.prepare('SELECT status FROM reports WHERE id = ?').get(repIdDraft).status, 'draft');

    console.log(`✓ Backend (${label}) bulk approve tests passed`);
  } finally {
    [repId1, repId2, repIdDraft].forEach(id => {
      db.prepare('DELETE FROM audit_logs WHERE report_id = ?').run(id);
      db.prepare('DELETE FROM reports WHERE id = ?').run(id);
    });
    if (createdTempTeacherId) {
      db.prepare('DELETE FROM users WHERE id = ?').run(createdTempTeacherId);
    }
  }
}

function testAdminExcelExportColumns() {
  console.log('--- 4. Testing Admin Excel Export Columns & Supervisor Column ---');
  const sandbox = loadFrontendApi();
  let capturedCsv = '';
  sandbox.Blob = function (parts) { capturedCsv = parts.join(''); };
  sandbox.URL = { createObjectURL: () => 'blob:mock' };
  sandbox.showToast = () => {};
  sandbox.document.createElement = () => ({ setAttribute: () => {}, click: () => {} });
  sandbox.document.body = { appendChild: () => {}, removeChild: () => {} };

  const rep = sandbox.API.getReports()[0];
  const exported = sandbox.exportAdminOvertimeReportsToExcel([rep], 'test.csv');
  assert.strictEqual(exported, true, 'Export should return true');

  const lines = capturedCsv.replace(/^\uFEFF/, '').split('\n');
  const headers = lines[0].split(',');
  assert.strictEqual(headers[0], 'שם המורה');
  assert.strictEqual(headers[1], 'תאריך דיווח שעות נוספות');
  assert.strictEqual(headers[2], 'שעות נוספות שדווחו ביום זה', 'Overtime hours column must be immediately left of date column in RTL');
  assert.strictEqual(headers[3], 'יום בשבוע');
  assert.strictEqual(headers[8], 'מנחה', 'Supervisor column must exist');
  assert(lines[1].includes('"דוד לוי"'), 'Row must include the assigned supervisor name');
  console.log('✓ Admin Excel export columns & supervisor tests passed');
}

try {
  testFrontendApiBulkApprove();
  testAdminPageBulkSelectionAndApproval();
  testBackendBulkRoute('server', '../server/db/database', '../server/routes/admin');
  testBackendBulkRoute('functions', '../functions/db/database', '../functions/routes/admin');
  testAdminExcelExportColumns();
  console.log('\n=== ALL ADMIN BULK APPROVE TESTS PASSED ===');
} catch (err) {
  console.error('TEST FAILED:', err);
  process.exit(1);
}
