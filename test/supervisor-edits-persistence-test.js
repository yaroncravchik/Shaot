/**
 * Regression test verifying that supervisor edits (overtime hours & activity descriptions)
 * are properly persisted and NOT overwritten by stale teacher overtimeHours1 / overtimeHours2 values.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const apiJs = fs.readFileSync(path.join(__dirname, '../public/js/api.js'), 'utf8');
const localStore = {};
const putCalls = [];

const apiSandbox = {
  console,
  window: { addEventListener() {}, dispatchEvent() {} },
  document: { addEventListener() {} },
  localStorage: {
    getItem: (k) => (k in localStore ? localStore[k] : null),
    setItem: (k, v) => { localStore[k] = String(v); },
    removeItem: (k) => { delete localStore[k]; }
  },
  fetch: (url, opts) => {
    putCalls.push({ url, method: opts && opts.method, body: opts && opts.body ? JSON.parse(opts.body) : null });
    return Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ success: true, report: opts && opts.body ? JSON.parse(opts.body) : null })
    });
  },
  CustomEvent: function (name, opts) { this.type = name; this.detail = opts && opts.detail; },
  Date, Math, JSON, Set, Map, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
  encodeURIComponent, parseFloat, parseInt, isNaN
};
vm.createContext(apiSandbox);
vm.runInContext(apiJs, apiSandbox);
const API = apiSandbox.window.API || apiSandbox.API;

const supUser = { id: 'sup1', name: 'דוד לוי', district: 'מרכז' };

// 1. Real teacher report with single overtime reason (overtimeHours1 set)
API.saveReport({
  id: 'REP-SUP-PERSIST-1',
  teacherId: '111222333',
  teacherName: 'ישראל ישראלי',
  district: 'מרכז',
  year: 2026,
  month: 8,
  status: 'pending_supervisor',
  daysData: [
    {
      dayOfMonth: 5,
      fixedHours: 6,
      absenceHours: 0,
      overtimeHours: 6,
      overtimeHours1: 6,
      overtimeHours2: 0,
      overtimeReason: 'יום שדה',
      overtimeReason1: 'יום שדה',
      overtimeReason2: '',
      description: 'סיור מקורי'
    },
    {
      dayOfMonth: 12,
      fixedHours: 6,
      absenceHours: 0,
      overtimeHours: 8,
      overtimeHours1: 5,
      overtimeHours2: 3,
      overtimeReason: 'יום שדה + ישיבת צוות',
      overtimeReason1: 'יום שדה',
      overtimeReason2: 'ישיבת צוות',
      description: 'פעילות כפולה'
    }
  ]
}, { skipRemote: true });

// 2. Supervisor edits BOTH days (single-reason day 5: 6 -> 3 + description; two-reason day 12: 8 -> 4)
const rep = API.getReportById('REP-SUP-PERSIST-1');
const editedDays = JSON.parse(JSON.stringify(rep.daysData));

// Simulate supervisor edit without even updating overtimeHours1 (defense-in-depth in API.saveReport)
editedDays[0].originalOvertime = 6;
editedDays[0].overtimeHours = 3;
editedDays[0].supervisorEditedOvertime = true;
editedDays[0].originalDescription = 'סיור מקורי';
editedDays[0].description = 'סיור מעודכן ע"י מנחה';
editedDays[0].supervisorEditedDescription = true;
editedDays[0].supervisorEdited = true;

editedDays[1].originalOvertime = 8;
editedDays[1].overtimeHours = 4;
editedDays[1].supervisorEditedOvertime = true;
editedDays[1].supervisorEdited = true;

// 2A. Save edits directly (without approving yet)
const savedEdits = API.saveSupervisorEdits('REP-SUP-PERSIST-1', supUser, editedDays, 'הערת ביניים');
assert.strictEqual(savedEdits.status, 'pending_supervisor', 'saveSupervisorEdits must preserve pending_supervisor status');
assert.strictEqual(savedEdits.daysData[0].overtimeHours, 3, 'Day 5 overtimeHours must stay 3 after saveSupervisorEdits');
assert.strictEqual(savedEdits.daysData[0].overtimeHours1, 3, 'Day 5 overtimeHours1 must sync to 3');
assert.strictEqual(savedEdits.daysData[0].description, 'סיור מעודכן ע"י מנחה', 'Day 5 description must persist');
assert.strictEqual(savedEdits.daysData[1].overtimeHours, 4, 'Day 12 (two-reason) overtimeHours must stay 4');
assert.strictEqual(savedEdits.totalOvertimeHours, 7, 'totalOvertimeHours must be 3 + 4 = 7');
assert.strictEqual(savedEdits.supervisorRemarks, 'הערת ביניים');

// Re-read from localStorage to verify persistence
const reloadedAfterEdit = API.getReportById('REP-SUP-PERSIST-1');
assert.strictEqual(reloadedAfterEdit.daysData[0].overtimeHours, 3);
assert.strictEqual(reloadedAfterEdit.daysData[0].description, 'סיור מעודכן ע"י מנחה');
assert.strictEqual(reloadedAfterEdit.daysData[1].overtimeHours, 4);
assert.strictEqual(reloadedAfterEdit.totalOvertimeHours, 7);

// 2B. Approve after edits
const approved = API.supervisorApprove('REP-SUP-PERSIST-1', supUser, 'אושר לאחר תיקון', reloadedAfterEdit.daysData);
assert.strictEqual(approved.status, 'supervisor_edited');
assert.strictEqual(approved.daysData[0].overtimeHours, 3, 'Day 5 overtimeHours must stay 3 after supervisorApprove');
assert.strictEqual(approved.daysData[0].overtimeHours1, 3);
assert.strictEqual(approved.daysData[0].description, 'סיור מעודכן ע"י מנחה');
assert.strictEqual(approved.daysData[1].overtimeHours, 4, 'Day 12 overtimeHours must stay 4 after supervisorApprove');
assert.strictEqual(approved.totalOvertimeHours, 7, 'totalOvertimeHours must remain 7 after supervisorApprove');

// 3. Admin-approved report must reject saveSupervisorEdits
API.adminFinalApprove('REP-SUP-PERSIST-1', { id: 'adm1', name: 'ממונה', district: 'מרכז' });
assert.throws(
  () => API.saveSupervisorEdits('REP-SUP-PERSIST-1', supUser, editedDays, 'אסור'),
  /ממונה/,
  'saveSupervisorEdits must throw for admin-approved reports'
);

// 4. Verify teacher.js extractDayOvertimeFields respects supervisor-edited overtimeHours
const teacherJs = fs.readFileSync(path.join(__dirname, '../public/js/teacher.js'), 'utf8');
const teacherSandbox = {
  console,
  document: { readyState: 'loading', addEventListener() {}, getElementById() { return null; } },
  window: { addEventListener() {} },
  Auth: { requireAuth: () => null },
  API: {},
  HEBREW_MONTHS_NAME: [],
  REPORT_STATUSES: {}
};
vm.createContext(teacherSandbox);
vm.runInContext(teacherJs, teacherSandbox);

const extracted = teacherSandbox.extractDayOvertimeFields({
  overtimeHours: 3,
  overtimeHours1: 6, // stale teacher value
  overtimeHours2: 0,
  overtimeReason1: 'יום שדה',
  supervisorEditedOvertime: true,
  supervisorEdited: true
});
assert.strictEqual(extracted.totalOvertime, 3, 'teacher.js extractDayOvertimeFields must prefer supervisor-edited overtimeHours');
assert.strictEqual(extracted.hours1, 3);

// 5. Verify PUT payload sent to Firestore contains edited values (after promise microtasks flush)
setTimeout(() => {
  const lastPut = putCalls[putCalls.length - 1];
  assert(lastPut && lastPut.method === 'PUT', 'Should have sent PUT request to Firestore API');
  assert.strictEqual(lastPut.body.daysData[0].overtimeHours, 3, 'Firestore PUT payload must have edited overtimeHours=3');
  assert.strictEqual(lastPut.body.daysData[0].description, 'סיור מעודכן ע"י מנחה', 'Firestore PUT payload must have edited description');
  assert.strictEqual(lastPut.body.daysData[1].overtimeHours, 4, 'Firestore PUT payload must have edited two-reason overtimeHours=4');
  assert.strictEqual(lastPut.body.totalOvertimeHours, 7, 'Firestore PUT payload must have totalOvertimeHours=7');
  console.log('✅ All supervisor edit persistence regression tests passed!');
}, 50);
