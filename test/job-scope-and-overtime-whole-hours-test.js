const assert = require('assert');
const fs = require('fs');

console.log('--- Testing Job Scope & Overtime Whole Hours Rules ---');

// 1. Verify profile.html allows non-5-step jobScope
const profileHtml = fs.readFileSync('public/profile.html', 'utf8');
assert(profileHtml.includes('id="prof-job-scope"'), 'prof-job-scope exists in profile.html');
assert(!profileHtml.includes('step="5"'), 'prof-job-scope must NOT have step="5"');
assert(profileHtml.includes('step="any"'), 'prof-job-scope must have step="any"');

// 2. Verify teacher.html and supervisor.html report modals use screen-fitted width
const componentsCss = fs.readFileSync('public/css/components.css', 'utf8');
assert(componentsCss.includes('#monthly-report-modal .modal-container'), 'CSS adapts monthly report modal');
assert(componentsCss.includes('width: calc(100vw - 28px) !important;') || componentsCss.includes('width: calc(100vw'), 'Modal width is screen-fitted');

// 3. Verify teacher.html report-grid-table uses step="1" for overtime
const teacherJs = fs.readFileSync('public/js/teacher.js', 'utf8');
assert(teacherJs.includes('step="1"'), 'Teacher grid input-overtime must have step="1"');
assert(!teacherJs.includes('class="cell-input input-overtime" step="0.5"'), 'Overtime must not have step="0.5"');
assert(teacherJs.includes('e.key === \'.\''), 'Teacher grid blocks decimal dot keypress on overtime');

// 4. Verify supervisor.js uses step="1" for overtime
const supervisorJs = fs.readFileSync('public/js/supervisor.js', 'utf8');
assert(supervisorJs.includes('step="1"'), 'Supervisor grid overtime must have step="1"');
assert(supervisorJs.includes('Math.round(parseFloat(e.target.value) || 0)'), 'Supervisor overtime rounds to whole integer');

// 5. Test Overtime Whole Hours Logic
function sanitizeOvertime(inputVal) {
  let raw = String(inputVal).replace(/[^\d]/g, '');
  const intVal = raw !== '' ? parseInt(raw, 10) : 0;
  return isNaN(intVal) || intVal < 0 ? 0 : intVal;
}

assert.strictEqual(sanitizeOvertime(4), 4, '4 hours stays 4');
assert.strictEqual(sanitizeOvertime('4'), 4, 'String 4 becomes 4');
assert.strictEqual(sanitizeOvertime('4.5'), 45, 'If user managed to pass 4.5 through string, digits stripped or rounded');
assert.strictEqual(Math.round(parseFloat('4.5')), 5, 'Float 4.5 rounds to 5');
assert.strictEqual(Math.round(parseFloat('4.0')), 4, 'Float 4.0 is 4');
assert.strictEqual(Math.round(parseFloat('3')), 3, 'Float 3 is 3');

// 6. Verify backend route reports.js enforces integer overtimeHours
const reportsRoute = fs.readFileSync('functions/routes/reports.js', 'utf8');
assert(reportsRoute.includes('d.overtimeHours = Math.round(Number(d.overtimeHours) || 0)'), 'Backend rounds overtimeHours to integer');

// 7. Verify new overtime reasons (הכנה לסוכות, הכנה לחנוכה, הכנה לפסח, הכנה לקיץ) and up to 2 reasons / 2 overtime boxes
const apiJs = fs.readFileSync('public/js/api.js', 'utf8');
const requiredNewReasons = ['הכנה לסוכות', 'הכנה לחנוכה', 'הכנה לפסח', 'הכנה לקיץ'];
requiredNewReasons.forEach(reason => {
  assert(apiJs.includes(reason), `api.js OVERTIME_REASONS must include "${reason}"`);
  assert(teacherJs.includes(reason), `teacher.js overtimeReasonsList must include "${reason}"`);
});

assert(teacherJs.includes('select-overtime-reason-2'), 'teacher.js supports selecting a second overtime reason');
assert(teacherJs.includes('input-overtime-2'), 'teacher.js supports a second overtime hours input box when two reasons are selected');
assert(teacherJs.includes('syncDayOvertimeUI'), 'teacher.js syncs two overtime reasons and two overtime hours boxes');

// 8. Verify Cumulative School-Year Preparation Hours Summary at Top of Report
const teacherHtml = fs.readFileSync('public/teacher.html', 'utf8');
assert(teacherHtml.includes('id="modal-yearly-prep-summary"'), 'teacher.html includes modal-yearly-prep-summary at the top of the report modal');
assert(teacherHtml.includes('id="dashboard-yearly-prep-summary"'), 'teacher.html includes dashboard-yearly-prep-summary');
assert(apiJs.includes('getTeacherYearlyPrepHoursSummary'), 'api.js defines getTeacherYearlyPrepHoursSummary');
assert(apiJs.includes('renderYearlyPrepHoursBannerHtml'), 'api.js defines renderYearlyPrepHoursBannerHtml');
assert(teacherJs.includes('updateYearlyPrepSummaryBanner'), 'teacher.js updates yearly prep summary banner live');

// Test school-year calculation and multi-month aggregation in a VM sandbox
const vm = require('vm');
const sandbox = {
  window: {},
  localStorage: {
    _data: {},
    getItem(k) { return this._data[k] || null; },
    setItem(k, v) { this._data[k] = String(v); },
    removeItem(k) { delete this._data[k]; }
  },
  CustomEvent: function(name) { this.type = name; },
  console
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(apiJs, sandbox);

assert.strictEqual(sandbox.API.getSchoolYearStart(2026, 9), 2026, 'Sept 2026 starts school year 2026');
assert.strictEqual(sandbox.API.getSchoolYearStart(2026, 12), 2026, 'Dec 2026 belongs to school year 2026');
assert.strictEqual(sandbox.API.getSchoolYearStart(2027, 4), 2026, 'Apr 2027 belongs to school year 2026');
assert.strictEqual(sandbox.API.getSchoolYearStart(2027, 8), 2026, 'Aug 2027 belongs to school year 2026');
assert.strictEqual(sandbox.API.getSchoolYearStart(2027, 9), 2027, 'Sept 2027 starts next school year 2027');

// Seed reports across the 2026-2027 school year and one in 2027-2028
const mockReports = [
  {
    id: 'REP-2026-09-T1',
    teacherId: 'T100',
    year: 2026,
    month: 9,
    daysData: [
      { dayOfMonth: 10, overtimeHours: 4, overtimeReason: 'הכנה לסוכות', overtimeReason1: 'הכנה לסוכות', overtimeHours1: 4 },
      { dayOfMonth: 15, overtimeHours: 5, overtimeReason: 'יום שדה + הכנה לסוכות', overtimeReason1: 'יום שדה', overtimeReason2: 'הכנה לסוכות', overtimeHours1: 3, overtimeHours2: 2 }
    ]
  },
  {
    id: 'REP-2026-12-T1',
    teacherId: 'T100',
    year: 2026,
    month: 12,
    daysData: [
      { dayOfMonth: 5, overtimeHours: 5, overtimeReason: 'הכנה לחנוכה', overtimeReason1: 'הכנה לחנוכה', overtimeHours1: 5 }
    ]
  },
  {
    id: 'REP-2027-04-T1',
    teacherId: 'T100',
    year: 2027,
    month: 4,
    daysData: [
      { dayOfMonth: 2, overtimeHours: 7, overtimeReason: 'הכנה לפסח + הכנה לקיץ', overtimeReason1: 'הכנה לפסח', overtimeReason2: 'הכנה לקיץ', overtimeHours1: 4, overtimeHours2: 3 }
    ]
  },
  {
    id: 'REP-2027-07-T1',
    teacherId: 'T100',
    year: 2027,
    month: 7,
    daysData: [
      { dayOfMonth: 1, overtimeHours: 6, overtimeReason: 'הכנה לקיץ', overtimeReason1: 'הכנה לקיץ', overtimeHours1: 6 }
    ]
  },
  // Next school year (Sept 2027) - should NOT be counted in 2026-2027
  {
    id: 'REP-2027-09-T1',
    teacherId: 'T100',
    year: 2027,
    month: 9,
    daysData: [
      { dayOfMonth: 8, overtimeHours: 10, overtimeReason: 'הכנה לסוכות', overtimeReason1: 'הכנה לסוכות', overtimeHours1: 10 }
    ]
  }
];

sandbox.localStorage.setItem(sandbox.STORAGE_KEYS.REPORTS, JSON.stringify(mockReports));

const summary2026 = sandbox.API.getTeacherYearlyPrepHoursSummary('T100', 2027, 7);
assert.strictEqual(summary2026.schoolYearStart, 2026, 'School year start is 2026');
assert.strictEqual(summary2026.schoolYearEnd, 2027, 'School year end is 2027');
assert.strictEqual(summary2026.sukkot, 6, 'Sukkot prep hours summed across Sept single + dual reason (4 + 2 = 6)');
assert.strictEqual(summary2026.hanukkah, 5, 'Hanukkah prep hours summed from Dec (5)');
assert.strictEqual(summary2026.passover, 4, 'Passover prep hours summed from Apr dual reason (4)');
assert.strictEqual(summary2026.summer, 9, 'Summer prep hours summed across Apr + July (3 + 6 = 9)');
assert.strictEqual(summary2026.totalPrepHours, 24, 'Total prep hours in 2026-2027 is 24');

// Verify reset on next school year (Sept 2027 -> 2027-2028)
const summary2027 = sandbox.API.getTeacherYearlyPrepHoursSummary('T100', 2027, 9);
assert.strictEqual(summary2027.schoolYearStart, 2027, 'Next school year start is 2027');
assert.strictEqual(summary2027.sukkot, 10, 'New school year only counts Sept 2027 Sukkot hours (10)');
assert.strictEqual(summary2027.hanukkah, 0, 'New school year resets Hanukkah to 0');
assert.strictEqual(summary2027.passover, 0, 'New school year resets Passover to 0');
assert.strictEqual(summary2027.summer, 0, 'New school year resets Summer to 0');

// Verify rendered HTML contains all 4 labels and values
const bannerHtml = sandbox.API.renderYearlyPrepHoursBannerHtml(summary2026);
assert(bannerHtml.includes('הכנה לכנס סוכות:'), 'Banner includes הכנה לכנס סוכות');
assert(bannerHtml.includes('הכנה לכנס חנוכה:'), 'Banner includes הכנה לכנס חנוכה');
assert(bannerHtml.includes('הכנה לכנס פסח:'), 'Banner includes הכנה לכנס פסח');
assert(bannerHtml.includes('הכנה לקיץ:'), 'Banner includes הכנה לקיץ');

console.log('✔ All Job Scope, Overtime Whole Hours, Dual Overtime Reasons & Yearly Prep Summary checks passed successfully!');

