const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

console.log('--- Testing Weekly Schedule Sync & Report Fixed Hours Bugfix ---');

const apiJs = fs.readFileSync('public/js/api.js', 'utf8');
const profileJs = fs.readFileSync('public/js/profile.js', 'utf8');
const profileHtml = fs.readFileSync('public/profile.html', 'utf8');
const teacherJs = fs.readFileSync('public/js/teacher.js', 'utf8');

// 1. Verify API.applyTeacherScheduleToReport exists and API.saveUser cascades weeklySchedule & fieldDays to active reports
const fetchCalls = [];
const sandbox = {
  window: {},
  localStorage: {
    _data: {},
    getItem(k) { return this._data[k] || null; },
    setItem(k, v) { this._data[k] = String(v); },
    removeItem(k) { delete this._data[k]; }
  },
  fetch: async (url, opts) => {
    fetchCalls.push({ url, opts });
    return {
      ok: true,
      json: async () => ({ success: true })
    };
  },
  CustomEvent: function(name) { this.type = name; },
  console
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(apiJs, sandbox);

// Seed teacher Avraham Rosenfeld with default schedule first
const teacherId = '526444123';
const initialTeacher = {
  id: teacherId,
  username: teacherId,
  id_number: teacherId,
  name: 'אברהם רוזנפלד',
  role: 'teacher',
  schoolName: 'אמי"ת כפר בתיה',
  schoolCode: '440111',
  district: 'מרכז',
  municipality: 'רעננה',
  supervisorName: 'דודו זינגר',
  supervisorId: 'דודו',
  principalName: 'מנהל/ת מוסד',
  weeklySchedule: { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 },
  fieldDays: [2, 4],
  scheduleNotes: {
    0: 'שעות הוראה בכיתה',
    1: 'שעות הוראה בכיתה',
    2: "יציאה לסיורי שדה שכבת ט'",
    3: 'שעות הוראה בכיתה',
    4: "יציאה לסיורי שדה שכבת י'",
    5: 'יום חופשי / ללא הוראה'
  }
};
sandbox.API.saveUser(initialTeacher);

// Create a draft report for Oct 2026 generated with the initial default schedule
const defaultDays = sandbox.generateSampleDaysData(
  2026,
  10,
  initialTeacher.weeklySchedule,
  initialTeacher.fieldDays,
  [
    { day: 15, overtime: 4, overtimeReason: 'יום שדה', desc: 'סיור מיוחד בנחל אלכסנדר' },
    { day: 29, absence: 6, absenceReason: 'מחלה' }
  ],
  initialTeacher.scheduleNotes
);

const draftReport = sandbox.API.saveReport({
  id: 'REP-2026-10-3084',
  teacherId: teacherId,
  teacherName: initialTeacher.name,
  year: 2026,
  month: 10,
  status: 'draft',
  daysData: defaultDays
});

assert.strictEqual(draftReport.totalFixedHours, 144, 'Initial default Oct 2026 fixed hours should be 144');

// Now teacher updates his schedule in Settings (profile):
// Sunday: 4, Monday: 6, Tuesday: 0 (free day!), Wednesday: 8 (field day), Thursday: 6 (field day), Friday: 2
const updatedTeacher = {
  ...initialTeacher,
  weeklySchedule: { 0: 4, 1: 6, 2: 0, 3: 8, 4: 6, 5: 2 },
  fieldDays: [3, 4],
  scheduleNotes: {
    0: 'כיתות ח׳',
    1: 'כיתות ט׳',
    2: 'יום חופשי',
    3: 'יום שדה שכבת ט׳',
    4: 'יום שדה שכבת י׳',
    5: 'מש"צים'
  },
  consentSigned: true,
  consentDate: '2026-11-11T09:00:00.000Z'
};

sandbox.API.saveUser(updatedTeacher);

// Check that the existing draft report in localStorage was cascaded with the new weeklySchedule & fieldDays!
const reportAfterProfileSave = sandbox.API.getReportById('REP-2026-10-3084');
assert(reportAfterProfileSave, 'Draft report still exists');

// Verify specific days of week in Oct 2026:
// Oct 1, 2026 is Thursday (dayOfWeek = 4) -> should now have fixedHours = 6 (was 8), isFieldDay = true
const thursdayDay = reportAfterProfileSave.daysData.find(d => d.dayOfWeek === 4);
assert.strictEqual(thursdayDay.fixedHours, 6, 'Thursday fixedHours should update from default 8 to custom 6');
assert.strictEqual(thursdayDay.isFieldDay, true, 'Thursday isFieldDay should be true');

// Oct 6, 2026 is Tuesday (dayOfWeek = 2) -> should now have fixedHours = 0 (was 8!), isFieldDay = false
const tuesdayDay = reportAfterProfileSave.daysData.find(d => d.dayOfWeek === 2);
assert.strictEqual(tuesdayDay.fixedHours, 0, 'Tuesday fixedHours should update from default 8 to custom 0');
assert.strictEqual(tuesdayDay.isFieldDay, false, 'Tuesday isFieldDay should update from true to false');
assert.strictEqual(tuesdayDay.description, 'יום חופשי', 'Default schedule note on Tuesday should update to new schedule note');

// Oct 7, 2026 is Wednesday (dayOfWeek = 3) -> should now have fixedHours = 8 (was 6), isFieldDay = true
const wednesdayDay = reportAfterProfileSave.daysData.find(d => d.dayOfWeek === 3);
assert.strictEqual(wednesdayDay.fixedHours, 8, 'Wednesday fixedHours should update from default 6 to custom 8');
assert.strictEqual(wednesdayDay.isFieldDay, true, 'Wednesday isFieldDay should update from false to true');

// Custom description on Oct 15 and absence on Oct 29 must be preserved!
const oct15 = reportAfterProfileSave.daysData.find(d => d.dayOfMonth === 15);
assert.strictEqual(oct15.description, 'סיור מיוחד בנחל אלכסנדר', 'Custom day description must be preserved');
assert.strictEqual(oct15.overtimeHours, 4, 'Existing overtimeHours must be preserved');

const oct29 = reportAfterProfileSave.daysData.find(d => d.dayOfMonth === 29);
assert.strictEqual(oct29.absenceHours, 6, 'Existing absenceHours must be preserved');

// Expected totalFixedHours for Oct 2026 with {0:4, 1:6, 2:0, 3:8, 4:6, 5:2}:
// Oct 2026 has: 4 Sundays (4*4=16), 4 Mondays (4*6=24), 4 Tuesdays (4*0=0), 4 Wednesdays (4*8=32), 5 Thursdays (5*6=30), 5 Fridays (5*2=10)
// Total = 16 + 24 + 0 + 32 + 30 + 10 = 112
assert.strictEqual(reportAfterProfileSave.totalFixedHours, 112, 'Report totalFixedHours must be recalculated to 112');
assert.strictEqual(reportAfterProfileSave.totalPayableHours, 112 - 6 + 4, 'Report totalPayableHours must be recalculated to 110');

// 2. Verify syncUsersWithFirestore does NOT overwrite a newer local profile save with stale Firestore data
sandbox.fetch = async (url) => {
  if (url === '/api/users') {
    return {
      ok: true,
      json: async () => ({
        success: true,
        users: [
          {
            ...initialTeacher,
            consentDate: '2026-11-01T00:00:00.000Z' // Stale remote timestamp
          }
        ]
      })
    };
  }
  return { ok: true, json: async () => ({ success: true }) };
};

(async () => {
  await sandbox.API.syncUsersWithFirestore();
  const userAfterSync = sandbox.API.getUserById(teacherId);
  assert.strictEqual(userAfterSync.weeklySchedule[0], 4, 'syncUsersWithFirestore must not overwrite newer local weeklySchedule with stale remote user');
  assert.strictEqual(userAfterSync.weeklySchedule[2], 0, 'syncUsersWithFirestore must preserve 0 hours on Tuesday');

  // 3. Verify static code checks in profile.js, profile.html, and teacher.js
  assert(profileHtml.includes('id="sched-sun"') && !profileHtml.includes('id="sched-sun" class="form-control cell-input" min="0" max="12" step="0.5"'), 'profile.html schedule inputs should allow flexible step and not block save');
  assert(profileHtml.includes('action="javascript:void(0);"') && profileHtml.includes('handleProfileFormSubmit'), 'profile.html must prevent native GET submission to profile.html? and invoke handleProfileFormSubmit');
  assert(profileJs.includes('isProfileFormDirty'), 'profile.js should track isProfileFormDirty so background sync does not wipe user input');
  assert(profileJs.includes('window.handleProfileFormSubmit = handleProfileFormSubmit'), 'profile.js must expose window.handleProfileFormSubmit');
  assert(teacherJs.includes('applyTeacherScheduleToReport'), 'teacher.js should call applyTeacherScheduleToReport on draft/returned reports when opening modal');

  // 4. End-to-End DOM simulation of Avraham Rosenfeld editing profile.html and clicking Save
  const authJs = fs.readFileSync('public/js/auth.js', 'utf8');
  const domElements = {};
  const createMockElement = (id, initialVal = '', initialChecked = false) => ({
    id,
    value: initialVal,
    checked: initialChecked,
    disabled: false,
    innerHTML: '',
    textContent: '',
    className: '',
    style: {},
    dataset: {},
    options: [],
    selectedIndex: -1,
    parentElement: {
      querySelector: () => ({ textContent: '' })
    },
    appendChild(opt) {
      this.options.push(opt);
      if (opt.selected) this.selectedIndex = this.options.length - 1;
    },
    addEventListener(ev, fn) {
      this['_on_' + ev] = fn;
    }
  });

  [
    'gov-header-mount', 'gov-footer-mount', 'profile-form', 'save-profile-btn',
    'prof-name', 'prof-id', 'prof-password', 'prof-phone', 'prof-email',
    'prof-job-scope', 'prof-address', 'prof-school-code', 'prof-school-name',
    'prof-municipality', 'prof-district', 'prof-supervisor', 'prof-principal-name',
    'sched-sun', 'sched-mon', 'sched-tue', 'sched-wed', 'sched-thu', 'sched-fri',
    'sched-note-sun', 'sched-note-mon', 'sched-note-tue', 'sched-note-wed', 'sched-note-thu', 'sched-note-fri',
    'field-sun', 'field-mon', 'field-tue', 'field-wed', 'field-thu', 'field-fri',
    'field-days-summary', 'prof-consent-check', 'consent-error'
  ].forEach(id => {
    domElements[id] = createMockElement(id, '', id === 'prof-consent-check');
  });

  sandbox.URLSearchParams = URLSearchParams;
  sandbox.document = {
    readyState: 'complete',
    getElementById(id) { return domElements[id] || null; },
    querySelector() { return { appendChild() {} }; },
    createElement(tag) { return { tag, dataset: {}, value: '', textContent: '', selected: false, style: {}, remove() {} }; },
    addEventListener() {}
  };
  sandbox.window = sandbox;
  sandbox.location = { href: 'profile.html', pathname: '/profile.html', search: '', origin: 'https://shalah-hours-2026.web.app' };
  sandbox.addEventListener = () => {};
  sandbox.dispatchEvent = () => {};
  sandbox.setTimeout = (fn) => { fn(); };

  let putUserPayload = null;
  sandbox.fetch = async (url, opts) => {
    if (url === `/api/users/${teacherId}` && opts && opts.method === 'PUT') {
      putUserPayload = JSON.parse(opts.body);
      return {
        ok: true,
        json: async () => ({ success: true, user: putUserPayload })
      };
    }
    return { ok: true, json: async () => ({ success: true }) };
  };

  vm.runInContext(authJs, sandbox);
  sandbox.Auth.setCurrentUser(initialTeacher);
  vm.runInContext(profileJs, sandbox);

  // Verify loadProfileData populated Avraham Rosenfeld's ID and name
  assert.strictEqual(domElements['prof-id'].value, '526444123', 'Profile form should load Avraham Rosenfeld ID');
  assert.strictEqual(domElements['prof-name'].value, 'אברהם רוזנפלד', 'Profile form should load Avraham Rosenfeld name');

  // Now simulate Avraham Rosenfeld typing new settings into the form
  domElements['sched-sun'].value = '5';
  domElements['sched-mon'].value = '5';
  domElements['sched-tue'].value = '7';
  domElements['sched-wed'].value = '5';
  domElements['sched-thu'].value = '0';
  domElements['sched-fri'].value = '0';
  domElements['field-sun'].checked = false;
  domElements['field-mon'].checked = true;
  domElements['field-tue'].checked = true;
  domElements['field-wed'].checked = false;
  domElements['field-thu'].checked = false;
  domElements['field-fri'].checked = false;

  // Simulate clicking the Save button / submitting the form
  let defaultPrevented = false;
  await sandbox.window.handleProfileFormSubmit({
    preventDefault() { defaultPrevented = true; },
    stopPropagation() {}
  });

  assert.strictEqual(defaultPrevented, true, 'handleProfileFormSubmit must call e.preventDefault()');
  assert(putUserPayload, 'handleProfileFormSubmit must send PUT /api/users/526444123 to Firestore');
  assert.deepStrictEqual(
    JSON.parse(JSON.stringify(putUserPayload.weeklySchedule)),
    { 0: 5, 1: 5, 2: 7, 3: 5, 4: 0, 5: 0 },
    'PUT /api/users/526444123 payload must contain the exact new weeklySchedule'
  );
  assert.deepStrictEqual(
    JSON.parse(JSON.stringify(putUserPayload.fieldDays)),
    [1, 2],
    'PUT /api/users/526444123 payload must contain the exact new fieldDays'
  );
  assert.strictEqual(sandbox.location.href, 'teacher.html', 'Profile save must redirect to teacher.html');

  // Reload profile data from saved user to verify it does NOT reset back to previous settings
  isSavingProfile = false;
  const reloadedUser = sandbox.API.getUserById(teacherId);
  sandbox.loadProfileData(reloadedUser);
  assert.strictEqual(Number(domElements['sched-sun'].value), 5, 'Reloaded Sunday schedule must stay 5');
  assert.strictEqual(Number(domElements['sched-thu'].value), 0, 'Reloaded Thursday schedule must stay 0');
  assert.strictEqual(domElements['field-mon'].checked, true, 'Reloaded Monday field day must stay checked');
  assert.strictEqual(domElements['field-thu'].checked, false, 'Reloaded Thursday field day must stay unchecked');

  console.log('✅ All weekly schedule sync & profile submit tests passed!');
})().catch(err => {
  console.error('❌ Test failed:', err.message);
  process.exit(1);
});
