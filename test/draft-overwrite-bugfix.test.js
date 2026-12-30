/**
 * Regression test for Bug: Submitted / Principal-approved report reverting to 'draft'
 * Reproduces:
 * 1. principalApproveAsync / principalRejectAsync not updating report.updatedAt
 * 2. syncReportsWithFirestore letting a local 'draft' with newer updatedAt overwrite remote 'pending_supervisor'
 * 3. saveCurrentReportDraft (auto-save) overwriting an already-submitted/approved report or running after modal closes
 * 4. FirestoreDB.saveReport allowing a stale 'draft' payload to downgrade a submitted/approved report
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function createFrontendSandbox(extra = {}) {
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear()
  };

  const sandbox = {
    console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Set, Map, Promise,
    parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 123,
    clearInterval: () => {},
    localStorage,
    showToast: () => {},
    CustomEvent: function (name) { this.type = name; },
    document: {
      readyState: 'complete',
      addEventListener: () => {},
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => []
    },
    window: null,
    ...extra
  };
  sandbox.window = sandbox;
  sandbox.window.addEventListener = () => {};
  sandbox.window.dispatchEvent = () => {};

  const apiCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'api.js'), 'utf8');
  vm.createContext(sandbox);
  vm.runInContext(apiCode, sandbox);
  return sandbox;
}

async function test1_PrincipalApproveUpdatesUpdatedAt() {
  console.log('--- Test 1: principalApproveAsync must update updatedAt ---');
  let putPayload = null;
  const sandbox = createFrontendSandbox({
    fetch: async (url, opts) => {
      if (opts && opts.method === 'PUT') {
        putPayload = JSON.parse(opts.body);
        return { ok: true, json: async () => ({ success: true, report: putPayload }) };
      }
      return { ok: false };
    }
  });

  const oldTs = '2026-12-02T08:00:25.645Z';
  sandbox.API.saveReportLocally({
    id: 'REP-BUG-001',
    teacherId: '549732483',
    teacherName: 'יהושע כהן',
    year: 2026,
    month: 11,
    status: 'pending_principal',
    submittedAt: oldTs,
    updatedAt: oldTs,
    daysData: []
  });

  const updated = await sandbox.API.principalApproveAsync('REP-BUG-001', { name: 'מורל רביד', role: 'principal' }, 'מאושר');
  assert.strictEqual(updated.status, 'pending_supervisor');
  assert(new Date(updated.updatedAt).getTime() > new Date(oldTs).getTime(),
    `Expected updatedAt (${updated.updatedAt}) to be strictly newer than ${oldTs}`);
  assert(putPayload && new Date(putPayload.updatedAt).getTime() > new Date(oldTs).getTime(),
    'PUT payload must include refreshed updatedAt');
  console.log('✓ Test 1 passed');
}

async function test2_SyncNeverLetsLocalDraftOverwriteRemoteSubmittedOrApproved() {
  console.log('--- Test 2: syncReportsWithFirestore must NEVER let local draft overwrite remote pending_supervisor ---');
  const remoteReport = {
    id: 'REP-BUG-002',
    teacherId: '549732483',
    teacherName: 'יהושע כהן',
    year: 2026,
    month: 11,
    status: 'pending_supervisor',
    submittedAt: '2026-12-02T08:00:25.639Z',
    updatedAt: '2026-12-02T08:00:25.645Z',
    principalApprovedAt: '2026-12-02T08:00:46.962Z',
    daysData: []
  };

  const sandbox = createFrontendSandbox({
    fetch: async (url) => {
      if (url === '/api/reports') {
        return {
          ok: true,
          json: async () => ({ success: true, reports: [remoteReport], deletedReportIds: [] })
        };
      }
      return { ok: true, json: async () => ({ success: true }) };
    }
  });

  // Stale local draft with a NEWER updatedAt (e.g., from background auto-save or clock skew)
  sandbox.API.saveReportLocally({
    id: 'REP-BUG-002',
    teacherId: '549732483',
    teacherName: 'יהושע כהן',
    year: 2026,
    month: 11,
    status: 'draft',
    updatedAt: '2026-12-02T08:01:30.000Z',
    daysData: []
  });

  await sandbox.API.syncReportsWithFirestore();
  const merged = sandbox.API.getReportById('REP-BUG-002');
  assert.strictEqual(merged.status, 'pending_supervisor',
    `Expected remote status 'pending_supervisor' to win over local 'draft', got '${merged.status}'`);
  assert.strictEqual(merged.principalApprovedAt, remoteReport.principalApprovedAt);
  console.log('✓ Test 2 passed');
}

function test3_AutoSaveCannotOverwriteSubmittedReportOrRunWhenModalClosed() {
  console.log('--- Test 3: saveCurrentReportDraft must not overwrite submitted/approved report or run when modal is closed ---');
  let clearedCount = 0;
  const modalEl = {
    style: { display: 'none' },
    classList: { contains: () => false, remove: () => {} }
  };

  const sandbox = createFrontendSandbox({
    clearInterval: () => { clearedCount++; },
    Auth: {
      requireAuth: () => null,
      getCurrentUser: () => ({ id: '549732483', name: 'יהושע כהן', role: 'teacher' }),
      renderHeader: () => {},
      renderFooter: () => {}
    }
  });
  sandbox.document.getElementById = (id) => (id === 'monthly-report-modal' ? modalEl : null);

  // Stored report is already approved by principal (pending_supervisor)
  sandbox.API.saveReportLocally({
    id: 'REP-BUG-003',
    teacherId: '549732483',
    teacherName: 'יהושע כהן',
    year: 2026,
    month: 11,
    status: 'pending_supervisor',
    principalApprovedAt: '2026-12-02T08:00:46.962Z',
    daysData: []
  });

  const teacherCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'teacher.js'), 'utf8');
  vm.runInContext(teacherCode, sandbox);

  // Simulate stale in-memory draft left over in teacher.js
  vm.runInContext(`
    currentActiveReport = {
      id: 'REP-BUG-003',
      teacherId: '549732483',
      teacherName: 'יהושע כהן',
      year: 2026,
      month: 11,
      status: 'draft',
      daysData: []
    };
    saveCurrentReportDraft(false);
  `, sandbox);

  const afterAutoSave = sandbox.API.getReportById('REP-BUG-003');
  assert.strictEqual(afterAutoSave.status, 'pending_supervisor',
    `Auto-save must NOT downgrade report back to draft, got '${afterAutoSave.status}'`);
  assert(clearedCount > 0, 'Auto-save interval should be cleared when modal is closed or report is already submitted');
  console.log('✓ Test 3 passed');
}

function test4_ApiSaveReportBlocksDraftDowngradeLocally() {
  console.log('--- Test 4: API.saveReport must NOT allow a draft payload to downgrade a submitted/approved report ---');
  const sandbox = createFrontendSandbox();
  sandbox.API.saveReportLocally({
    id: 'REP-BUG-004',
    teacherId: '549732483',
    teacherName: 'יהושע כהן',
    year: 2026,
    month: 11,
    status: 'pending_supervisor',
    principalApprovedAt: '2026-12-02T08:00:46.962Z',
    daysData: []
  });

  const result = sandbox.API.saveReport({
    id: 'REP-BUG-004',
    teacherId: '549732483',
    teacherName: 'יהושע כהן',
    year: 2026,
    month: 11,
    status: 'draft',
    daysData: []
  }, { skipRemote: true });

  assert.strictEqual(result.status, 'pending_supervisor',
    `API.saveReport must preserve 'pending_supervisor' instead of downgrading to '${result.status}'`);
  assert.strictEqual(sandbox.API.getReportById('REP-BUG-004').status, 'pending_supervisor');
  console.log('✓ Test 4 passed');
}

(async () => {
  try {
    await test1_PrincipalApproveUpdatesUpdatedAt();
    await test2_SyncNeverLetsLocalDraftOverwriteRemoteSubmittedOrApproved();
    test3_AutoSaveCannotOverwriteSubmittedReportOrRunWhenModalClosed();
    test4_ApiSaveReportBlocksDraftDowngradeLocally();
    console.log('\n=== ALL DRAFT OVERWRITE BUGFIX TESTS PASSED ===');
  } catch (err) {
    console.error('TEST FAILED:', err);
    process.exit(1);
  }
})();
