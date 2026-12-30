/**
 * Verification test: Supervisors (מנחים) and District Managers/Admins (ממונים)
 * must NOT be able to approve reports that are in 'draft' status.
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
  return sandbox.API;
}

function testFrontendApi() {
  console.log('--- 1. Testing Frontend API (public/js/api.js) ---');
  const API = loadFrontendApi();

  const draftId = 'REP-TEST-DRAFT-001';
  const submittedId = 'REP-TEST-SUB-001';

  const draftReport = {
    id: draftId,
    teacherId: '1001',
    teacherName: 'מורה בדיקה',
    district: 'מרכז',
    year: 2026,
    month: 11,
    status: 'draft',
    daysData: [],
    auditHistory: []
  };

  const submittedReport = {
    id: submittedId,
    teacherId: '1001',
    teacherName: 'מורה בדיקה',
    district: 'מרכז',
    year: 2026,
    month: 10,
    status: 'pending_supervisor',
    daysData: [],
    auditHistory: []
  };

  API.saveReport(draftReport);
  API.saveReport(submittedReport);

  const supervisorUser = { id: 'sup_1', name: 'מנחה בדיקה', role: 'supervisor', district: 'מרכז' };
  const adminUser = { id: 'adm_1', name: 'ממונה בדיקה', role: 'admin', district: 'מרכז' };

  // Supervisor MUST NOT approve draft
  assert.throws(
    () => API.supervisorApprove(draftId, supervisorUser, 'ניסיון אישור טיוטה', []),
    /טיוטה/,
    'Expected API.supervisorApprove to throw on draft report'
  );
  assert.strictEqual(API.getReportById(draftId).status, 'draft', 'Draft report status must remain draft after supervisor attempt');

  // Admin MUST NOT approve draft
  assert.throws(
    () => API.adminFinalApprove(draftId, adminUser),
    /טיוטה/,
    'Expected API.adminFinalApprove to throw on draft report'
  );
  assert.strictEqual(API.getReportById(draftId).status, 'draft', 'Draft report status must remain draft after admin attempt');

  // Submitted report CAN be approved by supervisor and then by admin
  const afterSup = API.supervisorApprove(submittedId, supervisorUser, 'אושר תקין', []);
  assert.strictEqual(afterSup.status, 'pending_admin', 'Submitted report should transition to pending_admin');

  const afterAdmin = API.adminFinalApprove(submittedId, adminUser);
  assert.strictEqual(afterAdmin.status, 'approved_paid', 'Supervisor-approved report should transition to approved_paid');

  console.log('✓ Frontend API tests passed');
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

function testBackendRoutes(label, dbPath, supRoutePath, adminRoutePath) {
  console.log(`--- 2. Testing Backend Routes (${label}) ---`);
  const { db } = require(dbPath);
  const supervisorRouter = require(supRoutePath);
  const adminRouter = require(adminRoutePath);

  let teacher = db.prepare("SELECT id FROM users WHERE role = 'teacher' LIMIT 1").get();
  let createdTempTeacherId = null;
  const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
  if (!teacher) {
    createdTempTeacherId = `usr_teacher_draft_test_${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO users (id, role, id_number, phone, full_name, email, district, created_at)
      VALUES (?, 'teacher', ?, '0500000000', 'מורה בדיקה', 'draft.test@example.com', 'מרכז', ?)
    `).run(createdTempTeacherId, createdTempTeacherId, now);
    teacher = { id: createdTempTeacherId };
  }

  const tempReportId = `rep_draft_test_${crypto.randomUUID().slice(0, 8)}`;

  db.prepare(`
    INSERT INTO reports (id, user_id, year, month, status, created_at, updated_at)
    VALUES (?, ?, 2099, 1, 'draft', ?, ?)
  `).run(tempReportId, teacher.id, now, now);

  try {
    // Supervisor approve draft -> 400
    const supRes = invokeRouterHandler(supervisorRouter, 'post', '/reports/:id/approve', {
      params: { id: tempReportId },
      body: { supervisor_user_id: 'sup_test', supervisor_name: 'מנחה בדיקה', notes: '' }
    });
    assert.strictEqual(supRes.statusCode, 400, `${label}: Supervisor approve draft should return 400`);
    assert.strictEqual(supRes.body.success, false);
    assert.match(supRes.body.error, /טיוטה/);

    // Admin approve-payment draft -> 400
    const admRes = invokeRouterHandler(adminRouter, 'post', '/reports/:id/approve-payment', {
      params: { id: tempReportId },
      body: { admin_user_id: 'adm_test', admin_name: 'ממונה בדיקה', admin_notes: '' }
    });
    assert.strictEqual(admRes.statusCode, 400, `${label}: Admin approve-payment draft should return 400`);
    assert.strictEqual(admRes.body.success, false);
    assert.match(admRes.body.error, /טיוטה/);

    // Verify status in DB is still 'draft'
    const row = db.prepare('SELECT status FROM reports WHERE id = ?').get(tempReportId);
    assert.strictEqual(row.status, 'draft', `${label}: DB report status must remain draft`);

    console.log(`✓ Backend (${label}) tests passed`);
  } finally {
    db.prepare('DELETE FROM audit_logs WHERE report_id = ?').run(tempReportId);
    db.prepare('DELETE FROM reports WHERE id = ?').run(tempReportId);
    if (createdTempTeacherId) {
      db.prepare('DELETE FROM users WHERE id = ?').run(createdTempTeacherId);
    }
  }
}

try {
  testFrontendApi();
  testBackendRoutes(
    'server',
    '../server/db/database',
    '../server/routes/supervisor',
    '../server/routes/admin'
  );
  testBackendRoutes(
    'functions',
    '../functions/db/database',
    '../functions/routes/supervisor',
    '../functions/routes/admin'
  );
  console.log('\n=== ALL DRAFT APPROVAL BLOCK TESTS PASSED ===');
} catch (err) {
  console.error('TEST FAILED:', err);
  process.exit(1);
}
