/**
 * Verification test for allowing supervisors to edit activity description
 * in addition to overtime hours on teacher reports.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// 1. Verify HTML template has editable description header
const supHtml = fs.readFileSync(path.join(__dirname, '../public/supervisor.html'), 'utf8');
assert(
  supHtml.includes('פירוט הפעילות<br><small style="color:var(--primary); font-weight:bold;">(עריכה ✏️)</small>'),
  'supervisor.html should mark the activity description column as editable'
);

// 2. Verify supervisor.js helper functions & grid editing behavior in a lightweight DOM harness
const supJs = fs.readFileSync(path.join(__dirname, '../public/js/supervisor.js'), 'utf8');

function createMockElement(tag) {
  const listeners = {};
  return {
    tagName: tag.toUpperCase(),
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
    style: {},
    appendChild(child) { this.children.push(child); return child; },
    addEventListener(ev, fn) {
      listeners[ev] = listeners[ev] || [];
      listeners[ev].push(fn);
    },
    dispatchEvent(ev, eventObj) {
      (listeners[ev] || []).forEach(fn => fn(eventObj));
    },
    querySelectorAll() { return []; }
  };
}

const sandbox = {
  console,
  document: {
    readyState: 'loading',
    addEventListener() {},
    getElementById() { return null; },
    createElement: createMockElement
  },
  window: {
    addEventListener() {}
  },
  showToast() {},
  Auth: { requireAuth: () => null },
  API: {},
  HEBREW_MONTHS_NAME: ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'],
  REPORT_STATUSES: {}
};

vm.createContext(sandbox);
vm.runInContext(supJs, sandbox);

// Test escapeSupHtml with Hebrew quotes
assert.strictEqual(
  sandbox.escapeSupHtml('סיור של"ח כיתה ט\'3 <בדיקה>'),
  'סיור של&quot;ח כיתה ט&#39;3 &lt;בדיקה&gt;',
  'escapeSupHtml should safely escape quotes and HTML characters'
);

// Test legacy supervisorEdited (overtime only) detection
const legacyDay = { overtimeHours: 4, originalOvertime: 6, description: 'סיור', supervisorEdited: true };
assert.strictEqual(sandbox.isDayOvertimeEdited(legacyDay), true, 'Legacy edited day should be treated as overtime edited');
assert.strictEqual(sandbox.isDayDescriptionEdited(legacyDay), false, 'Legacy edited day should not be treated as description edited');

// Test description-only edit detection & edit note
const descOnlyDay = {
  dayOfMonth: 5,
  overtimeHours: 4,
  originalOvertime: 4,
  description: 'סיור שדה מעודכן של"ח',
  originalDescription: 'סיור',
  supervisorEditedOvertime: false,
  supervisorEditedDescription: true,
  supervisorEdited: true
};
assert.strictEqual(sandbox.isDayOvertimeEdited(descOnlyDay), false);
assert.strictEqual(sandbox.isDayDescriptionEdited(descOnlyDay), true);
const descNote = sandbox.buildSupervisorDayEditNote(descOnlyDay, 'דוד לוי');
assert(descNote.includes('תיאור הפעילות עודכן'), `Expected description edit note, got: ${descNote}`);
assert(!descNote.includes('שעות נוספות תוקנו'), `Should not mention overtime edit in note: ${descNote}`);

// Test both overtime and description edit note
const bothEditedDay = {
  dayOfMonth: 5,
  overtimeHours: 3,
  originalOvertime: 5,
  description: 'גיחה לימודית',
  originalDescription: 'גיחה',
  supervisorEditedOvertime: true,
  supervisorEditedDescription: true,
  supervisorEdited: true
};
const bothNote = sandbox.buildSupervisorDayEditNote(bothEditedDay, 'דוד לוי');
assert(bothNote.includes('שעות נוספות תוקנו מ-5 ל-3'), `Expected overtime edit in note: ${bothNote}`);
assert(bothNote.includes('תיאור הפעילות עודכן'), `Expected description edit in note: ${bothNote}`);

// 3. Verify API.supervisorApprove and generateReportPDFHtml in api.js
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
  CustomEvent: function(name, opts) { this.type = name; this.detail = opts && opts.detail; },
  Date,
  Math,
  JSON,
  Set,
  Map,
  Array,
  Object,
  String,
  Number,
  Boolean,
  RegExp,
  Error,
  encodeURIComponent,
  parseFloat,
  parseInt,
  isNaN
};
vm.createContext(apiSandbox);
vm.runInContext(apiJs, apiSandbox);

const sampleReport = {
  id: 'REP-TEST-DESC-1',
  teacherId: '012345678',
  teacherName: 'ישראל ישראלי',
  district: 'מרכז',
  year: 2026,
  month: 8,
  status: 'pending_supervisor',
  daysData: [descOnlyDay]
};
const API = apiSandbox.window.API || apiSandbox.API;
API.saveReport(sampleReport, { skipRemote: true });

const approved = API.supervisorApprove(
  'REP-TEST-DESC-1',
  { id: 'sup1', name: 'דוד לוי', district: 'מרכז' },
  'תיקון תיאור',
  [descOnlyDay]
);

assert.strictEqual(approved.status, 'supervisor_edited', 'Description-only edit should set status to supervisor_edited');
assert(
  approved.auditHistory[approved.auditHistory.length - 1].action.includes('עריכת תיאור פעילות ישירה'),
  'Audit log should reflect description-only edit'
);

const pdfHtml = apiSandbox.generateReportPDFHtml(approved);
assert(pdfHtml.includes('סיור שדה מעודכן של&quot;ח'), 'PDF should contain updated escaped description');
assert(pdfHtml.includes('(מקורי: סיור)'), 'PDF should show original description note');
assert(!pdfHtml.includes('(מקורי: 4)'), 'PDF should not show original overtime note when overtime was not edited');

// 4. Verify SQLite backend PUT /api/supervisor/reports/:id/edit-hours supports activity_description
const { db } = require('../server/db/database');
const supRouter = require('../server/routes/supervisor');

const testUserId = 'usr_test_sup_desc';
const testRepId = 'rep_test_sup_desc';
db.prepare(`
  INSERT OR REPLACE INTO users (id, role, id_number, phone, full_name, email, district)
  VALUES (?, 'teacher', '999888777', '0501234567', 'מורה בדיקה', 'test_sup_desc@example.com', 'מרכז')
`).run(testUserId);

db.prepare(`
  INSERT OR REPLACE INTO reports (id, user_id, year, month, status)
  VALUES (?, ?, 2026, 8, 'principal_approved')
`).run(testRepId, testUserId);

db.prepare(`
  INSERT OR REPLACE INTO report_days (
    id, report_id, day_number, day_of_week, date_str,
    regular_hours, absence_hours, overtime_hours, activity_description, supervisor_edited
  ) VALUES (?, ?, 10, 1, '2026-08-10', 6, 0, 3, 'תיאור מקורי', 0)
`).run('rd_test_sup_desc_10', testRepId);

// Find PUT /reports/:id/edit-hours handler
const editLayer = supRouter.stack.find(
  l => l.route && l.route.path === '/reports/:id/edit-hours' && l.route.methods.put
);
assert(editLayer, 'PUT /reports/:id/edit-hours route should exist');

let statusCode = 200;
let jsonBody = null;
const mockRes = {
  status(code) { statusCode = code; return this; },
  json(body) { jsonBody = body; return this; }
};

editLayer.route.stack[0].handle(
  {
    params: { id: testRepId },
    body: {
      supervisor_user_id: 'sup_1',
      supervisor_name: 'דוד לוי',
      edits: [
        { day_number: 10, activity_description: 'תיאור מתוקן ע"י מנחה' }
      ]
    }
  },
  mockRes
);

assert.strictEqual(statusCode, 200, 'edit-hours should return 200');
assert.strictEqual(jsonBody && jsonBody.success, true, 'edit-hours should succeed');

const updatedDay = db.prepare('SELECT * FROM report_days WHERE report_id = ? AND day_number = 10').get(testRepId);
assert.strictEqual(updatedDay.activity_description, 'תיאור מתוקן ע"י מנחה', 'activity_description should be updated');
assert.strictEqual(updatedDay.original_activity_description, 'תיאור מקורי', 'original_activity_description should be preserved');
assert.strictEqual(updatedDay.overtime_hours, 3, 'overtime_hours should remain unchanged when not edited');
assert.strictEqual(updatedDay.supervisor_edited, 1, 'supervisor_edited should be set to 1');

console.log('✅ All supervisor activity description editing tests passed!');
