/**
 * Regression test: Deleted reports must NOT reappear after syncReportsWithFirestore()
 * or be resurrected by stale browsers calling saveReportsBatch() / PUT /api/reports/:id.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

function loadFrontendApiWithFetch(fetchImpl) {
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
    fetch: fetchImpl,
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
  // Prevent auto-startup sync from running before our test seeds localStorage
  const patchedCode = apiCode.replace(
    'if (typeof window !== \'undefined\' && typeof fetch !== \'undefined\') {',
    'if (false && typeof window !== \'undefined\' && typeof fetch !== \'undefined\') {'
  );
  vm.createContext(sandbox);
  vm.runInContext(patchedCode, sandbox);
  return { API: sandbox.API, localStorage };
}

async function testFrontendSyncDoesNotResurrectDeletedReport() {
  console.log('--- 1. Testing Frontend syncReportsWithFirestore() ---');
  const batchUploads = [];

  const mockFetch = async (url, opts = {}) => {
    if (url === '/api/reports' && (!opts.method || opts.method === 'GET')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          reports: [
            {
              id: 'REP-2026-10-KEEP',
              teacherId: '584677277',
              teacherName: 'אביחי גוטליב',
              year: 2026,
              month: 10,
              status: 'approved_paid',
              updatedAt: '2026-11-20T15:00:00.000Z'
            }
          ],
          deletedReportIds: ['REP-2026-11-DELETED']
        })
      };
    }
    if (url === '/api/reports/batch' && opts.method === 'POST') {
      const body = JSON.parse(opts.body);
      batchUploads.push(...(body.reports || []));
      return { ok: true, status: 200, json: async () => ({ success: true, reports: body.reports || [] }) };
    }
    return { ok: true, status: 200, json: async () => ({ success: true }) };
  };

  const { API, localStorage } = loadFrontendApiWithFetch(mockFetch);

  // Seed localStorage with:
  // 1) A previously synced report that still exists remotely
  // 2) A previously synced report that was deleted remotely by Site Admin
  // 3) A genuinely new local pending-sync report created offline
  localStorage.setItem('shalah_reports_v3', JSON.stringify([
    {
      id: 'REP-2026-10-KEEP',
      teacherId: '584677277',
      teacherName: 'אביחי גוטליב',
      year: 2026,
      month: 10,
      status: 'approved_paid',
      updatedAt: '2026-11-20T15:00:00.000Z'
    },
    {
      id: 'REP-2026-11-DELETED',
      teacherId: '584677277',
      teacherName: 'אביחי גוטליב',
      year: 2026,
      month: 11,
      status: 'approved_paid',
      updatedAt: '2026-11-20T15:15:50.701Z'
    },
    {
      id: 'REP-2026-12-LOCALNEW',
      teacherId: '584677277',
      teacherName: 'אביחי גוטליב',
      year: 2026,
      month: 12,
      status: 'draft',
      _localPendingSync: true,
      updatedAt: '2026-11-30T10:00:00.000Z'
    }
  ]));

  const synced = await API.syncReportsWithFirestore();

  // Deleted report MUST NOT be re-uploaded in batch!
  assert.strictEqual(
    batchUploads.some(r => r.id === 'REP-2026-11-DELETED'),
    false,
    'Deleted report REP-2026-11-DELETED must NOT be re-uploaded to Firestore!'
  );

  // Deleted report MUST be removed from localStorage!
  assert.strictEqual(
    synced.some(r => r.id === 'REP-2026-11-DELETED'),
    false,
    'Deleted report REP-2026-11-DELETED must be removed from local reports after sync!'
  );

  // Kept report MUST remain
  assert.strictEqual(
    synced.some(r => r.id === 'REP-2026-10-KEEP'),
    true,
    'Existing remote report REP-2026-10-KEEP must remain!'
  );

  // Genuinely new pending local report MUST be uploaded and kept
  assert.strictEqual(
    batchUploads.some(r => r.id === 'REP-2026-12-LOCALNEW'),
    true,
    'New local pending report REP-2026-12-LOCALNEW should be uploaded!'
  );
  assert.strictEqual(
    synced.some(r => r.id === 'REP-2026-12-LOCALNEW'),
    true,
    'New local pending report REP-2026-12-LOCALNEW should remain in local reports!'
  );

  console.log('✓ Frontend sync test passed');
}

async function testFirestoreTombstoneBlocksResurrection() {
  console.log('--- 2. Testing Firestore Tombstone Protection ---');
  const { FirestoreDB, db } = require('../functions/db/firestore-db');
  const tempId = `REP-TEST-TOMBSTONE-${crypto.randomUUID().slice(0, 8)}`;

  try {
    // 1. Create report
    await FirestoreDB.saveReport({
      id: tempId,
      teacherId: '584677277',
      teacherName: 'בדיקת מחיקה',
      year: 2099,
      month: 11,
      status: 'approved_paid'
    });
    const beforeDel = await FirestoreDB.getReportById(tempId);
    assert(beforeDel, 'Report should exist before deletion');

    // 2. Delete report (should create tombstone)
    await FirestoreDB.deleteReport(tempId);
    const afterDel = await FirestoreDB.getReportById(tempId);
    assert.strictEqual(afterDel, null, 'Report should be deleted');

    // 3. Simulate a stale browser trying to resurrect via saveReportsBatch
    await FirestoreDB.saveReportsBatch([{
      id: tempId,
      teacherId: '584677277',
      teacherName: 'בדיקת מחיקה',
      year: 2099,
      month: 11,
      status: 'approved_paid'
    }]);
    const afterBatch = await FirestoreDB.getReportById(tempId);
    assert.strictEqual(afterBatch, null, 'Deleted report MUST NOT be resurrected by saveReportsBatch!');

    // 4. Simulate a stale browser trying to resurrect via saveReport
    const afterSingle = await FirestoreDB.saveReport({
      id: tempId,
      teacherId: '584677277',
      teacherName: 'בדיקת מחיקה',
      year: 2099,
      month: 11,
      status: 'approved_paid'
    });
    assert.strictEqual(afterSingle, null, 'saveReport must refuse to resurrect a deleted report!');
    const checkDb = await FirestoreDB.getReportById(tempId);
    assert.strictEqual(checkDb, null, 'Deleted report MUST NOT be resurrected by saveReport!');

    console.log('✓ Firestore tombstone test passed');
  } finally {
    await db.collection('reports').doc(tempId).delete().catch(() => {});
    await db.collection('deleted_reports').doc(tempId).delete().catch(() => {});
  }
}

(async () => {
  await testFrontendSyncDoesNotResurrectDeletedReport();
  await testFirestoreTombstoneBlocksResurrection();
  console.log('\n=== ALL DELETED REPORT SYNC BUGFIX TESTS PASSED ===');
})().catch(err => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
