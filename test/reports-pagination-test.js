/**
 * Verification test: 30-per-page pagination on Admin (ממונה) and Supervisor (מנחה) pages.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function createMockElement(id, defaultVal = '') {
  return {
    id,
    value: defaultVal,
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
      toggle(c, f) { if (f) this._set.add(c); else this._set.delete(c); },
      contains(c) { return this._set.has(c); }
    },
    appendChild(child) { this.children.push(child); return child; },
    addEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };
}

function createSandbox(elements) {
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
    localStorage,
    CSS: { escape: (s) => s },
    showToast: () => {},
    confirm: () => true,
    CustomEvent: function (name) { this.type = name; },
    document: {
      readyState: 'complete',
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

function testAdminPagination() {
  console.log('--- 1. Testing Admin (ממונה) 30-per-page pagination ---');
  const elements = {
    'admin-reports-tbody': createMockElement('admin-reports-tbody'),
    'admin-reports-pagination': createMockElement('admin-reports-pagination'),
    'btn-bulk-approve-reports': createMockElement('btn-bulk-approve-reports'),
    'admin-selected-count-badge': createMockElement('admin-selected-count-badge'),
    'btn-clear-selected-reports': createMockElement('btn-clear-selected-reports'),
    'admin-select-all-reports': createMockElement('admin-select-all-reports'),
    'admin-search': createMockElement('admin-search', ''),
    'admin-status-filter': createMockElement('admin-status-filter', 'all'),
    'admin-stat-total-reports': createMockElement('admin-stat-total-reports'),
    'admin-stat-pending-admin': createMockElement('admin-stat-pending-admin'),
    'admin-stat-signed': createMockElement('admin-stat-signed'),
    'admin-stat-total-hours': createMockElement('admin-stat-total-hours')
  };

  const sandbox = createSandbox(elements);
  sandbox.Auth = {
    requireAuth: () => ({ id: '099999999', name: 'רונן - ממונה מחוז מרכז', role: 'admin', district: 'מרכז' }),
    getCurrentUser: () => ({ id: '099999999', name: 'רונן - ממונה מחוז מרכז', role: 'admin', district: 'מרכז' }),
    renderHeader: () => {},
    renderFooter: () => {}
  };

  // Create 65 reports in localStorage
  const manyReports = [];
  for (let i = 1; i <= 65; i++) {
    manyReports.push({
      id: `REP-PAG-${String(i).padStart(3, '0')}`,
      teacherId: '012345678',
      teacherName: `מורה ${i}`,
      district: 'מרכז',
      schoolName: 'תיכון רבין',
      supervisorName: 'דוד לוי',
      year: 2026,
      month: 9,
      status: 'pending_admin',
      totalOvertimeHours: 5,
      daysData: []
    });
  }
  sandbox.localStorage.setItem('shalah_reports_v3', JSON.stringify(manyReports));

  const adminCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'admin.js'), 'utf8');
  vm.runInContext(adminCode, sandbox);

  // Override tbody.innerHTML setter to reset children array
  Object.defineProperty(elements['admin-reports-tbody'], 'innerHTML', {
    get() { return this._html || ''; },
    set(v) { this._html = v; if (v === '') this.children = []; }
  });

  sandbox.loadMasterAdminData();
  assert.strictEqual(elements['admin-reports-tbody'].children.length, 30, 'Admin page 1 should render 30 rows');
  assert.strictEqual(elements['admin-reports-pagination'].style.display, 'flex', 'Pagination should be visible for 65 reports');
  assert(elements['admin-reports-pagination'].innerHTML.includes('1–30'), 'Page 1 info should show 1–30');
  assert(elements['admin-reports-pagination'].innerHTML.includes('עמוד 1 מתוך 3'), 'Should show page 1 of 3');

  // Select a report on page 1, navigate to page 2, select another report
  sandbox.toggleAdminReportSelection('REP-PAG-001', true);
  sandbox.goToAdminReportsPage(2);
  assert.strictEqual(elements['admin-reports-tbody'].children.length, 30, 'Admin page 2 should render 30 rows');
  assert(elements['admin-reports-pagination'].innerHTML.includes('31–60'), 'Page 2 info should show 31–60');
  sandbox.toggleAdminReportSelection('REP-PAG-031', true);
  assert.strictEqual(elements['admin-selected-count-badge'].textContent, 2, 'Selection should persist across pages');

  // Navigate to page 3
  sandbox.goToAdminReportsPage(3);
  assert.strictEqual(elements['admin-reports-tbody'].children.length, 5, 'Admin page 3 should render remaining 5 rows');
  assert(elements['admin-reports-pagination'].innerHTML.includes('61–65'), 'Page 3 info should show 61–65');

  // Verify <= 30 reports hides pagination
  sandbox.localStorage.setItem('shalah_reports_v3', JSON.stringify(manyReports.slice(0, 20)));
  sandbox.loadMasterAdminData();
  assert.strictEqual(elements['admin-reports-tbody'].children.length, 20, 'Should render all 20 rows');
  assert.strictEqual(elements['admin-reports-pagination'].style.display, 'none', 'Pagination should be hidden for <= 30 reports');

  console.log('✓ Admin pagination tests passed');
}

function testSupervisorPagination() {
  console.log('--- 2. Testing Supervisor (מנחה) 30-per-page pagination ---');
  const elements = {
    'sup-reports-tbody': createMockElement('sup-reports-tbody'),
    'sup-reports-pagination': createMockElement('sup-reports-pagination'),
    'sup-teachers-tbody': createMockElement('sup-teachers-tbody'),
    'sup-search': createMockElement('sup-search', ''),
    'sup-status-filter': createMockElement('sup-status-filter', 'all'),
    'sup-district-crumb': createMockElement('sup-district-crumb'),
    'sup-page-title': createMockElement('sup-page-title'),
    'sup-teachers-count-badge': createMockElement('sup-teachers-count-badge'),
    'sup-stat-teachers': createMockElement('sup-stat-teachers'),
    'sup-stat-pending': createMockElement('sup-stat-pending'),
    'sup-stat-edited': createMockElement('sup-stat-edited'),
    'sup-stat-approved': createMockElement('sup-stat-approved')
  };

  Object.defineProperty(elements['sup-reports-tbody'], 'innerHTML', {
    get() { return this._html || ''; },
    set(v) { this._html = v; if (v === '') this.children = []; }
  });

  const sandbox = createSandbox(elements);
  sandbox.Auth = {
    requireAuth: () => ({ id: '011111111', name: 'דוד לוי', role: 'supervisor', district: 'מרכז' }),
    getCurrentUser: () => ({ id: '011111111', name: 'דוד לוי', role: 'supervisor', district: 'מרכז' }),
    renderHeader: () => {},
    renderFooter: () => {}
  };

  // Seed 65 reports assigned to supervisor דוד לוי
  const manyReports = [];
  for (let i = 1; i <= 65; i++) {
    manyReports.push({
      id: `REP-SUP-${String(i).padStart(3, '0')}`,
      teacherId: '012345678',
      teacherName: `מורה ${i}`,
      district: 'מרכז',
      schoolName: 'תיכון רבין',
      municipality: 'כפר סבא',
      supervisorId: '011111111',
      supervisorName: 'דוד לוי',
      year: 2026,
      month: 9,
      status: 'pending_supervisor',
      totalOvertimeHours: 6,
      daysData: []
    });
  }
  sandbox.localStorage.setItem('shalah_reports_v3', JSON.stringify(manyReports));

  const supCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'supervisor.js'), 'utf8');
  vm.runInContext(supCode, sandbox);

  assert.strictEqual(elements['sup-reports-tbody'].children.length, 30, 'Supervisor page 1 should render 30 rows');
  assert.strictEqual(elements['sup-reports-pagination'].style.display, 'flex', 'Pagination should be visible for 65 reports');
  assert(elements['sup-reports-pagination'].innerHTML.includes('1–30'), 'Page 1 info should show 1–30');
  assert(elements['sup-reports-pagination'].innerHTML.includes('עמוד 1 מתוך 3'), 'Should show page 1 of 3');

  sandbox.goToSupervisorReportsPage(2);
  assert.strictEqual(elements['sup-reports-tbody'].children.length, 30, 'Supervisor page 2 should render 30 rows');
  assert(elements['sup-reports-pagination'].innerHTML.includes('31–60'), 'Page 2 info should show 31–60');

  sandbox.goToSupervisorReportsPage(3);
  assert.strictEqual(elements['sup-reports-tbody'].children.length, 5, 'Supervisor page 3 should render remaining 5 rows');
  assert(elements['sup-reports-pagination'].innerHTML.includes('61–65'), 'Page 3 info should show 61–65');

  // Verify <= 30 reports hides pagination
  sandbox.localStorage.setItem('shalah_reports_v3', JSON.stringify(manyReports.slice(0, 12)));
  sandbox.loadSupervisorData();
  assert.strictEqual(elements['sup-reports-tbody'].children.length, 12, 'Should render all 12 rows');
  assert.strictEqual(elements['sup-reports-pagination'].style.display, 'none', 'Pagination should be hidden for <= 30 reports');

  console.log('✓ Supervisor pagination tests passed');
}

try {
  testAdminPagination();
  testSupervisorPagination();
  console.log('\n=== ALL PAGINATION TESTS PASSED ===');
} catch (err) {
  console.error('TEST FAILED:', err);
  process.exit(1);
}
