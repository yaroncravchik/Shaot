/**
 * Shalah Monthly Activity Hours Reporting System (מערכת דיווח שעות של"ח)
 * Super Admin (Ronen) Master Dashboard & RSA Approval Controller
 */

let currentAdmin = null;
let allReportsList = [];
let adminFilteredReportsCache = [];
let currentRenderedReports = [];
let selectedAdminReportIds = new Set();
let activeAdminReviewReport = null;
const ADMIN_REPORTS_PAGE_SIZE = 30;
let adminReportsCurrentPage = 1;

function normalizeAdminDistrict(district) {
  if (typeof API !== 'undefined' && typeof API.normalizeDistrict === 'function') {
    return API.normalizeDistrict(district);
  }
  return String(district || '').trim().replace(/^מחוז\s+/, '');
}

function getAdminDistrict() {
  if (typeof Auth !== 'undefined' && typeof Auth.getCurrentUser === 'function') {
    const freshUser = Auth.getCurrentUser();
    if (freshUser) {
      currentAdmin = freshUser;
    }
  }
  if (currentAdmin && typeof API !== 'undefined' && typeof API.getUserById === 'function') {
    const liveUser = API.getUserById(currentAdmin.id || currentAdmin.username || currentAdmin.id_number);
    if (liveUser && liveUser.district) {
      currentAdmin = { ...currentAdmin, ...liveUser };
    }
  }
  return normalizeAdminDistrict((currentAdmin && currentAdmin.district) || 'מרכז') || 'מרכז';
}

function renderAdminDistrictUI() {
  const dist = getAdminDistrict();
  const adminName = (currentAdmin && (currentAdmin.name || currentAdmin.full_name)) || 'ממונה מחוזי';
  const shortName = String(adminName).split(/\s*[-–]\s*/)[0].trim() || adminName;

  document.title = `לוח בקרה ממונה מחוזי (${shortName}) – מחוז ${dist} – מערכת דיווח שעות של"ח`;

  const bcEl = document.getElementById('admin-breadcrumb-district');
  if (bcEl) bcEl.textContent = `מחוז ${dist}`;

  const titleEl = document.getElementById('admin-page-title');
  if (titleEl) titleEl.textContent = `לוח בקרה ממונה מחוזי – ${shortName} (מחוז ${dist})`;

  const exportBtnEl = document.getElementById('admin-export-btn-label');
  if (exportBtnEl) exportBtnEl.textContent = `ייצוא דוחות מחוז ${dist} לאקסל`;

  const statDescEl = document.getElementById('admin-stat-district-desc');
  if (statDescEl) statDescEl.textContent = `מחוז ${dist}`;

  const reportsTitleEl = document.getElementById('admin-reports-card-title');
  if (reportsTitleEl) reportsTitleEl.textContent = `מאגר דוחות שעות – מחוז ${dist}`;

  const rosterTitleEl = document.getElementById('admin-roster-card-title');
  if (rosterTitleEl) rosterTitleEl.textContent = `ניהול צוות ומורשים – מורים ומנחים (מחוז ${dist})`;

  const addTeacherDistEl = document.getElementById('add-teacher-district-label');
  if (addTeacherDistEl) addTeacherDistEl.textContent = `מחוז ${dist}`;

  const addSupSubtitleEl = document.getElementById('add-supervisor-district-subtitle');
  if (addSupSubtitleEl) addSupSubtitleEl.textContent = `הזנת פרטי המנחה והגדרת הרשאות גישה למחוז ${dist}`;

  const supDistInputEl = document.getElementById('supervisor-district');
  if (supDistInputEl) supDistInputEl.value = `מחוז ${dist}`;
}

document.addEventListener('DOMContentLoaded', () => {
  try {
    currentAdmin = Auth.requireAuth(['admin']);
    if (currentAdmin) {
      Auth.renderHeader('admin');
      Auth.renderFooter();
      renderAdminDistrictUI();
      loadMasterAdminData();
      loadRosterUsers();
      setupAdminFilters();
    }
  } catch (err) {
    console.error('Admin page init warning:', err);
  }

  setupModalButtons();
});

function setupModalButtons() {
  const teacherBtn = document.getElementById('btn-roster-add-teacher');
  if (teacherBtn) {
    teacherBtn.onclick = function(e) {
      if (e) e.preventDefault();
      openAddTeacherModal();
    };
  }

  const supervisorBtn = document.getElementById('btn-roster-add-supervisor');
  if (supervisorBtn) {
    supervisorBtn.onclick = function(e) {
      if (e) e.preventDefault();
      openAddSupervisorModal();
    };
  }
}

function isReportApprovableByAdmin(report) {
  if (!report) return false;
  const isApproved = report.status === 'approved_paid' || !!report.signatureId;
  const isDraft = String(report.status || '').toLowerCase() === 'draft';
  return !isApproved && !isDraft;
}

function pruneAdminReportSelection() {
  const approvableIds = new Set(
    (allReportsList || []).filter(isReportApprovableByAdmin).map(r => String(r.id))
  );
  Array.from(selectedAdminReportIds).forEach(id => {
    if (!approvableIds.has(String(id))) {
      selectedAdminReportIds.delete(id);
    }
  });
}

function getFilteredMasterReports() {
  const searchInput = document.getElementById('admin-search');
  const statusFilter = document.getElementById('admin-status-filter');
  const q = searchInput ? searchInput.value.trim().toLowerCase() : '';
  const st = statusFilter ? statusFilter.value : 'all';

  let filtered = allReportsList;

  if (st === 'pending_admin') {
    filtered = filtered.filter(r => isPendingAdminStatus(r.status));
  } else if (st !== 'all') {
    filtered = filtered.filter(r => r.status === st);
  }

  if (q) {
    filtered = filtered.filter(r =>
      (r.teacherName && r.teacherName.toLowerCase().includes(q)) ||
      (r.teacherId && String(r.teacherId).includes(q)) ||
      (r.schoolName && r.schoolName.toLowerCase().includes(q)) ||
      (r.supervisorName && r.supervisorName.toLowerCase().includes(q)) ||
      (r.id && String(r.id).toLowerCase().includes(q))
    );
  }

  return filtered;
}

function loadMasterAdminData() {
  const adminDist = getAdminDistrict();
  const rawReports = (API && typeof API.getReports === 'function') ? API.getReports() : [];
  allReportsList = rawReports.filter(r => {
    if (adminDist === 'ארצי') return true;
    const repDist = (API && typeof API.getReportDistrict === 'function')
      ? API.getReportDistrict(r)
      : normalizeAdminDistrict(r.district || 'מרכז');
    return repDist === adminDist;
  });
  pruneAdminReportSelection();
  renderMasterReportsTable(getFilteredMasterReports());
  updateMasterKpis(allReportsList);
}

function isPendingAdminStatus(status) {
  return status === 'pending_admin' || status === 'supervisor_edited' || status === 'supervisor_approved';
}

function updateMasterKpis(reports) {
  const totalCount = reports.length;
  const pendingAdminCount = reports.filter(r => isPendingAdminStatus(r.status)).length;
  const signedCount = reports.filter(r => r.status === 'approved_paid').length;
  
  let totalApprovedOvertimeHours = 0;
  reports.filter(r => r.status === 'approved_paid').forEach(r => {
    totalApprovedOvertimeHours += parseFloat(r.totalOvertimeHours || 0);
  });

  const elTotal = document.getElementById('admin-stat-total-reports');
  const elPending = document.getElementById('admin-stat-pending-admin');
  const elSigned = document.getElementById('admin-stat-signed');
  const elHours = document.getElementById('admin-stat-total-hours');

  if (elTotal) elTotal.textContent = totalCount;
  if (elPending) elPending.textContent = pendingAdminCount;
  if (elSigned) elSigned.textContent = signedCount;
  if (elHours) elHours.textContent = totalApprovedOvertimeHours;
}

function setupAdminFilters() {
  const searchInput = document.getElementById('admin-search');
  const statusFilter = document.getElementById('admin-status-filter');
  if (!searchInput || !statusFilter) return;

  function applyMasterFilters() {
    adminReportsCurrentPage = 1;
    renderMasterReportsTable(getFilteredMasterReports());
  }

  searchInput.addEventListener('input', applyMasterFilters);
  statusFilter.addEventListener('change', applyMasterFilters);
}

function buildPaginationPageNumbers(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  if (start > 2) pages.push('...');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push('...');
  pages.push(totalPages);
  return pages;
}

function renderAdminReportsPagination(totalItems, totalPages, currentPage) {
  const container = document.getElementById('admin-reports-pagination');
  if (!container) return;

  if (totalItems <= ADMIN_REPORTS_PAGE_SIZE || totalPages <= 1) {
    container.style.display = 'none';
    container.innerHTML = '';
    return;
  }

  const startNum = (currentPage - 1) * ADMIN_REPORTS_PAGE_SIZE + 1;
  const endNum = Math.min(currentPage * ADMIN_REPORTS_PAGE_SIZE, totalItems);
  const pageNumbers = buildPaginationPageNumbers(currentPage, totalPages);

  const buttonsHtml = pageNumbers.map(p => {
    if (p === '...') {
      return '<span class="pagination-ellipsis">...</span>';
    }
    const isActive = p === currentPage;
    return `<button type="button" class="pagination-btn${isActive ? ' active' : ''}" ${isActive ? 'disabled aria-current="page"' : `onclick="goToAdminReportsPage(${p})"`}>${p}</button>`;
  }).join('');

  container.style.display = 'flex';
  container.innerHTML = `
    <div class="pagination-info">
      מציג <strong>${startNum}–${endNum}</strong> מתוך <strong>${totalItems}</strong> דוחות (עמוד ${currentPage} מתוך ${totalPages})
    </div>
    <div class="pagination-controls">
      <button type="button" class="pagination-btn" ${currentPage <= 1 ? 'disabled' : `onclick="goToAdminReportsPage(${currentPage - 1})"`}>הקודם</button>
      ${buttonsHtml}
      <button type="button" class="pagination-btn" ${currentPage >= totalPages ? 'disabled' : `onclick="goToAdminReportsPage(${currentPage + 1})"`}>הבא</button>
    </div>
  `;
}

function goToAdminReportsPage(page) {
  const totalPages = Math.max(1, Math.ceil(adminFilteredReportsCache.length / ADMIN_REPORTS_PAGE_SIZE));
  adminReportsCurrentPage = Math.min(Math.max(1, parseInt(page, 10) || 1), totalPages);
  renderMasterReportsTable(adminFilteredReportsCache);
}

function updateBulkApproveUI() {
  const selectedCount = selectedAdminReportIds.size;
  const bulkBtn = document.getElementById('btn-bulk-approve-reports');
  const countBadge = document.getElementById('admin-selected-count-badge');
  const clearBtn = document.getElementById('btn-clear-selected-reports');
  const selectAllCb = document.getElementById('admin-select-all-reports');

  if (bulkBtn) {
    bulkBtn.disabled = selectedCount === 0;
    bulkBtn.title = selectedCount > 0
      ? `אישור סופי לתשלום שכר עבור ${selectedCount} דוחות מסומנים`
      : 'סמן דוחות בטבלה כדי לאשר את כולם בלחיצה אחת';
  }
  if (countBadge) {
    countBadge.textContent = selectedCount;
    countBadge.style.display = selectedCount > 0 ? 'inline-block' : 'none';
  }
  if (clearBtn) {
    clearBtn.style.display = selectedCount > 0 ? 'inline-flex' : 'none';
  }

  if (selectAllCb) {
    const visibleApprovable = (currentRenderedReports || []).filter(isReportApprovableByAdmin);
    if (visibleApprovable.length === 0) {
      selectAllCb.checked = false;
      selectAllCb.indeterminate = false;
      selectAllCb.disabled = true;
    } else {
      selectAllCb.disabled = false;
      const selectedVisibleCount = visibleApprovable.filter(r => selectedAdminReportIds.has(String(r.id))).length;
      selectAllCb.checked = selectedVisibleCount === visibleApprovable.length;
      selectAllCb.indeterminate = selectedVisibleCount > 0 && selectedVisibleCount < visibleApprovable.length;
    }
  }
}

function toggleAdminReportSelection(reportId, isChecked) {
  const idStr = String(reportId || '').trim();
  if (!idStr) return;

  if (isChecked) {
    const report = allReportsList.find(r => String(r.id) === idStr);
    if (report && isReportApprovableByAdmin(report)) {
      selectedAdminReportIds.add(idStr);
    }
  } else {
    selectedAdminReportIds.delete(idStr);
  }

  const tbody = document.getElementById('admin-reports-tbody');
  if (tbody) {
    const cb = tbody.querySelector(`.admin-report-checkbox[data-report-id="${CSS.escape ? CSS.escape(idStr) : idStr.replace(/"/g, '\\"')}"]`);
    if (cb) {
      const tr = cb.closest('tr');
      if (tr) tr.classList.toggle('row-selected', selectedAdminReportIds.has(idStr));
    }
  }

  updateBulkApproveUI();
}

function toggleSelectAllAdminReports(isChecked) {
  const visibleApprovable = (currentRenderedReports || []).filter(isReportApprovableByAdmin);
  visibleApprovable.forEach(r => {
    const idStr = String(r.id);
    if (isChecked) {
      selectedAdminReportIds.add(idStr);
    } else {
      selectedAdminReportIds.delete(idStr);
    }
  });

  const tbody = document.getElementById('admin-reports-tbody');
  if (tbody) {
    tbody.querySelectorAll('.admin-report-checkbox:not(:disabled)').forEach(cb => {
      const idStr = cb.getAttribute('data-report-id');
      const checked = selectedAdminReportIds.has(idStr);
      cb.checked = checked;
      const tr = cb.closest('tr');
      if (tr) tr.classList.toggle('row-selected', checked);
    });
  }

  updateBulkApproveUI();
}

function clearAdminReportSelection() {
  selectedAdminReportIds.clear();
  const tbody = document.getElementById('admin-reports-tbody');
  if (tbody) {
    tbody.querySelectorAll('.admin-report-checkbox:not(:disabled)').forEach(cb => {
      cb.checked = false;
      const tr = cb.closest('tr');
      if (tr) tr.classList.remove('row-selected');
    });
  }
  updateBulkApproveUI();
}

function renderMasterReportsTable(reports) {
  const tbody = document.getElementById('admin-reports-tbody');
  if (!tbody) return;
  adminFilteredReportsCache = Array.isArray(reports) ? reports : [];
  const totalItems = adminFilteredReportsCache.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / ADMIN_REPORTS_PAGE_SIZE));
  adminReportsCurrentPage = Math.min(Math.max(1, adminReportsCurrentPage), totalPages);
  const startIdx = (adminReportsCurrentPage - 1) * ADMIN_REPORTS_PAGE_SIZE;
  currentRenderedReports = adminFilteredReportsCache.slice(startIdx, startIdx + ADMIN_REPORTS_PAGE_SIZE);
  tbody.innerHTML = '';

  if (currentRenderedReports.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted p-3">לא נמצאו דוחות התואמים את תנאי החיפוש והסינון</td></tr>`;
    renderAdminReportsPagination(0, 1, 1);
    updateBulkApproveUI();
    return;
  }

  const fallbackDist = getAdminDistrict();

  currentRenderedReports.forEach(r => {
    const effectiveReportForStatus = isPendingAdminStatus(r.status) ? { ...r, status: 'pending_admin' } : r;
    const st = (typeof API !== 'undefined' && typeof API.getReportStatusInfo === 'function')
      ? API.getReportStatusInfo(effectiveReportForStatus)
      : (REPORT_STATUSES[effectiveReportForStatus.status] || { label: r.status, badgeClass: 'badge-draft' });
    const repDist = (typeof API !== 'undefined' && typeof API.getReportDistrict === 'function')
      ? API.getReportDistrict(r)
      : (r.district || fallbackDist);
    const tr = document.createElement('tr');

    const isApproved = r.status === 'approved_paid' || !!r.signatureId;
    const isDraft = String(r.status || '').toLowerCase() === 'draft';
    const canApprove = !isApproved && !isDraft;
    const idStr = String(r.id || '');
    const safeReportId = idStr.replace(/'/g, "\\'");
    const isSelected = canApprove && selectedAdminReportIds.has(idStr);
    if (isSelected) {
      tr.classList.add('row-selected');
    }

    const checkboxHtml = canApprove
      ? `<input type="checkbox" class="admin-report-checkbox" data-report-id="${idStr}" ${isSelected ? 'checked' : ''} onchange="toggleAdminReportSelection('${safeReportId}', this.checked)" aria-label="בחר דוח ${idStr}">`
      : `<input type="checkbox" class="admin-report-checkbox" disabled title="${isApproved ? 'הדוח כבר אושר ונחתם לתשלום' : 'לא ניתן לאשר דוח שנמצא במצב טיוטה'}" aria-label="לא ניתן לבחור דוח זה">`;

    const approveBtnHtml = isApproved
      ? `<button type="button" class="btn btn-sm btn-approved" disabled title="הדוח כבר אושר ונחתם לתשלום" style="padding:3px 8px; font-size:0.75rem;">
          <span>✓ אושר</span>
        </button>`
      : isDraft
        ? `<button type="button" class="btn btn-sm btn-secondary" disabled title="לא ניתן לאשר דוח שנמצא במצב טיוטה" style="padding:3px 8px; font-size:0.75rem; opacity:0.55; cursor:not-allowed;">
            <span>✓ אישור</span>
          </button>`
        : `<button type="button" class="btn btn-sm btn-success" onclick="quickAdminApproveReport('${safeReportId}')" title="אישור סופי של הדוח לתשלום שכר" style="padding:3px 8px; font-size:0.75rem;">
            <span>✓ אישור</span>
          </button>`;

    const viewBtnHtml = `<button type="button" class="btn btn-sm btn-outline-primary" onclick="openAdminReviewModal('${safeReportId}')" title="צפייה בפרטי הדוח המלאים" style="padding:3px 8px; font-size:0.75rem;">
      <span>👁️ צפייה</span>
    </button>`;

    tr.innerHTML = `
      <td style="text-align:center;">${checkboxHtml}</td>
      <td><span style="font-family:monospace; font-size:0.75rem;">${r.id}</span></td>
      <td>
        <a href="javascript:void(0)" class="clickable-teacher-name" onclick="openTeacherProfileModal('${r.teacherId || r.teacherName}')" title="לחץ לצפייה בפרופיל המורה ובמערכת השעות" style="font-size:0.8125rem;">
          <strong>${r.teacherName || ''}</strong>
          <span class="teacher-info-icon">👤</span>
        </a>
      </td>
      <td><span class="badge" style="background:#eef2f7; color:#0c3058; font-size:0.75rem; padding:2px 6px;">${repDist}</span></td>
      <td class="cell-truncate" title="${r.schoolName || ''}">${r.schoolName || ''}</td>
      <td class="cell-truncate" title="${r.supervisorName || 'אברהם מנחה'}">${r.supervisorName || 'אברהם מנחה'}</td>
      <td style="white-space:nowrap; font-size:0.78125rem;">${formatMonthYear(r.year, r.month)}</td>
      <td><span class="badge ${st.badgeClass}" style="font-size:0.75rem; padding:2px 6px;">${st.label}</span></td>
      <td style="white-space:nowrap;"><strong style="color:var(--primary); font-size:0.875rem;">${r.totalOvertimeHours || 0} ש'</strong></td>
      <td style="text-align:center; white-space:nowrap;">
        <div class="flex items-center justify-center gap-xs" style="gap:4px; flex-wrap:nowrap;">
          ${approveBtnHtml}
          ${viewBtnHtml}
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });

  renderAdminReportsPagination(totalItems, totalPages, adminReportsCurrentPage);
  updateBulkApproveUI();
}

/**
 * ==========================================================================
 * ROSTER & USER MANAGEMENT (הוספת מורים ומנחים)
 * ==========================================================================
 */
function loadRosterUsers() {
  const tbody = document.getElementById('admin-users-tbody');
  if (!tbody) return;

  const adminDist = getAdminDistrict();
  const users = (API && typeof API.getAdminUsers === 'function') ? API.getAdminUsers(adminDist) : [];
  tbody.innerHTML = '';

  if (!users || users.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted p-3">אין משתמשים רשומים במחוז ${adminDist}</td></tr>`;
    return;
  }

  users.forEach(u => {
    const isTeacher = u.role === 'teacher';
    const userDist = (API && typeof API.getUserDistrict === 'function')
      ? API.getUserDistrict(u)
      : (normalizeAdminDistrict(u.district || adminDist) || adminDist);
    const roleBadge = isTeacher
      ? '<span class="badge" style="background:#e3f2fd; color:#0d47a1; font-weight:600; font-size:0.75rem; padding:2px 6px;">מורה של"ח</span>'
      : '<span class="badge" style="background:#ede7f6; color:#4a148c; font-weight:600; font-size:0.75rem; padding:2px 6px;">מנחה מחוזי</span>';

    const nameCellHtml = isTeacher
      ? `<a href="javascript:void(0)" class="clickable-teacher-name" onclick="openTeacherProfileModal('${u.id}')" title="לחץ לצפייה בפרופיל המורה ובמערכת השעות" style="font-size:0.8125rem;">
          <strong>${u.name || u.full_name || ''}</strong>
          <span class="teacher-info-icon">👤</span>
        </a>`
      : `<strong style="font-size:0.8125rem;">${u.name || u.full_name || ''}</strong>`;

    const safeKey = String(u.id || u.username || '').replace(/'/g, "\\'");
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${nameCellHtml}</td>
      <td>${roleBadge}</td>
      <td><span style="font-family:monospace; font-size:0.75rem;">${u.id || u.id_number || ''}</span></td>
      <td class="cell-truncate" title="${isTeacher ? (u.supervisorName || 'אברהם מנחה') : '—'}">${isTeacher ? (u.supervisorName || 'אברהם מנחה') : '<span class="text-muted">—</span>'}</td>
      <td class="cell-truncate" title="${u.schoolName || u.school_name || (isTeacher ? 'תיכון מחוזי ' + userDist : 'פיקוח מחוז ' + userDist)}">${u.schoolName || u.school_name || (isTeacher ? 'תיכון מחוזי ' + userDist : 'פיקוח מחוז ' + userDist)}</td>
      <td><span class="badge" style="background:#f1f3f5; color:#0c3058; font-size:0.75rem; padding:2px 6px;">${userDist}</span></td>
      <td><span class="badge badge-success" style="font-size:0.75rem; padding:2px 6px;">פעיל</span></td>
      <td style="text-align:center; white-space:nowrap;">
        <div class="flex items-center justify-center gap-xs">
          <button type="button" class="btn btn-sm btn-outline-primary" onclick="openEditUserModal('${safeKey}')" style="padding:3px 8px; font-size:0.75rem;">
            ✏️ עריכה
          </button>
          <button type="button" class="btn btn-sm btn-outline-danger" onclick="promptDeleteUser('${safeKey}')" style="padding:3px 8px; font-size:0.75rem;">
            🗑️ הסר
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function promptDeleteUser(userId) {
  const users = (API && typeof API.getUsers === 'function') ? API.getUsers() : [];
  const cleanTarget = (typeof stripInvisibleChars === 'function') ? stripInvisibleChars(String(userId)) : String(userId).trim();
  const user = users.find(u =>
    String(u.id) === String(userId) ||
    ((typeof stripInvisibleChars === 'function' ? stripInvisibleChars(String(u.id || '')) : String(u.id || '').trim()) === cleanTarget) ||
    (u.username && String(u.username) === cleanTarget) ||
    (u.id_number && String(u.id_number) === cleanTarget)
  );
  if (!user) {
    showToast('משתמש לא נמצא', 'error');
    return;
  }

  const displayName = user.name || user.full_name || user.id;
  if (!confirm(`האם אתה בטוח שברצונך למחוק את המשתמש "${displayName}" (${user.username || user.id}) מהמערכת?`)) {
    return;
  }

  try {
    await API.deleteUser(user.id || userId, currentAdmin);
    closeModal('admin-edit-user-modal');
    showToast(`המשתמש ${displayName} הוסר בהצלחה מהמערכת!`, 'success', 'משתמש הוסר');
    loadSupervisorsList();
    loadRosterUsers();
    loadMasterAdminData();
  } catch (err) {
    showToast(err.message || 'שגיאה במחיקת המשתמש', 'error');
  }
}

function promptDeleteUserFromAdminEdit() {
  const userId = document.getElementById('edit-user-id')?.value;
  if (userId) promptDeleteUser(userId);
}

function openEditUserModal(userId) {
  const users = (API && typeof API.getUsers === 'function') ? API.getUsers() : [];
  const cleanTarget = (typeof stripInvisibleChars === 'function') ? stripInvisibleChars(String(userId)) : String(userId).trim();
  const user = users.find(u =>
    String(u.id) === String(userId) ||
    ((typeof stripInvisibleChars === 'function' ? stripInvisibleChars(String(u.id || '')) : String(u.id || '').trim()) === cleanTarget) ||
    (u.username && String(u.username) === cleanTarget) ||
    (u.id_number && String(u.id_number) === cleanTarget)
  );
  if (!user) {
    showToast('משתמש לא נמצא', 'error');
    return;
  }

  const fullName = (user.name || user.full_name || '').trim();
  const parts = fullName ? fullName.split(/\s+/) : [];
  const firstName = parts[0] || user.username || user.id || '';
  const lastName = parts.slice(1).join(' ') || '';

  const idEl = document.getElementById('edit-user-id');
  const roleEl = document.getElementById('edit-user-role');
  const fnEl = document.getElementById('edit-user-first-name');
  const lnEl = document.getElementById('edit-user-last-name');
  const unEl = document.getElementById('edit-user-username');
  const pwEl = document.getElementById('edit-user-password');
  const phEl = document.getElementById('edit-user-phone');
  const emEl = document.getElementById('edit-user-email');
  const distEl = document.getElementById('edit-user-district');

  const rawDist = String(user.district || getAdminDistrict()).trim().replace(/^מחוז\s+/, '');
  const validDistricts = ['מרכז', 'צפון', 'דרום', 'ירושלים', 'תל אביב', 'חיפה', 'התיישבותי', 'חרדי', 'ארצי'];

  if (idEl) idEl.value = user.id;
  if (roleEl) roleEl.value = user.role;
  if (fnEl) fnEl.value = firstName;
  if (lnEl) lnEl.value = lastName;
  if (unEl) unEl.value = user.username || user.id;
  if (pwEl) pwEl.value = user.password || user.phone || '';
  if (phEl) phEl.value = user.phone || '';
  if (emEl) emEl.value = user.email || '';
  if (distEl) distEl.value = validDistricts.includes(rawDist) ? rawDist : getAdminDistrict();

  const teacherFields = document.getElementById('edit-teacher-fields');
  const titleEl = document.getElementById('admin-edit-user-title');

  if (user.role === 'teacher') {
    if (teacherFields) teacherFields.style.display = 'block';
    if (titleEl) titleEl.textContent = `עריכת פרטי מורה – ${fullName || user.id}`;

    // Populate supervisor dropdown
    const supSelect = document.getElementById('edit-teacher-supervisor');
    if (supSelect) {
      const adminDist = getAdminDistrict();
      const supervisors = (API && typeof API.getSupervisors === 'function') ? API.getSupervisors(adminDist) : [];
      supSelect.innerHTML = '<option value="">-- בחר מנחה מחוזי מתוך הרשימה --</option>';
      let selectedFound = false;
      supervisors.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = `${s.name || s.full_name} (${s.district || adminDist})`;
        if (
          (user.supervisorId && String(s.id) === String(user.supervisorId)) ||
          (user.supervisorName && (s.name === user.supervisorName || String(s.name || '').includes(user.supervisorName)))
        ) {
          opt.selected = true;
          selectedFound = true;
        }
        supSelect.appendChild(opt);
      });
      if (!selectedFound && supervisors.length > 0) {
        supSelect.selectedIndex = 1;
      }
    }

    const schoolNameEl = document.getElementById('edit-teacher-school-name');
    const schoolCodeEl = document.getElementById('edit-teacher-school-code');
    if (schoolNameEl) schoolNameEl.value = user.schoolName || user.school_name || '';
    if (schoolCodeEl) schoolCodeEl.value = user.schoolCode || user.school_code || '';
  } else {
    if (teacherFields) teacherFields.style.display = 'none';
    if (titleEl) titleEl.textContent = `עריכת פרטי משתמש – ${fullName || user.id}`;
  }

  openModal('admin-edit-user-modal');
}

async function handleEditUserSubmit(e) {
  e.preventDefault();

  const userId = document.getElementById('edit-user-id').value;
  const role = document.getElementById('edit-user-role').value;
  const firstName = document.getElementById('edit-user-first-name').value.trim();
  const lastName = document.getElementById('edit-user-last-name').value.trim();
  const username = document.getElementById('edit-user-username').value.trim();
  const password = document.getElementById('edit-user-password').value.trim();
  const phoneEl = document.getElementById('edit-user-phone');
  const phone = phoneEl ? phoneEl.value.trim() : '';
  const email = document.getElementById('edit-user-email').value.trim();
  const distEl = document.getElementById('edit-user-district');
  const district = distEl && distEl.value ? distEl.value : getAdminDistrict();

  if (!firstName || !username || !password) {
    showToast('נא למלא שם, שם משתמש וסיסמה', 'warning');
    return;
  }

  const updateData = {
    firstName,
    lastName,
    username,
    password,
    phone,
    email,
    district
  };

  if (role === 'teacher') {
    const supervisorId = document.getElementById('edit-teacher-supervisor').value;
    const schoolName = document.getElementById('edit-teacher-school-name').value.trim();
    const schoolCode = document.getElementById('edit-teacher-school-code').value.trim();

    if (supervisorId) {
      updateData.supervisorId = supervisorId;
    }
    updateData.schoolName = schoolName;
    updateData.schoolCode = schoolCode;
  }

  const btn = document.getElementById('btn-update-user');
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner"></div><span>מעדכן פרטים...</span>';

  try {
    const updatedUser = await API.updateUser(userId, updateData, currentAdmin);
    closeModal('admin-edit-user-modal');
    showToast(`פרטי ${role === 'teacher' ? 'המורה' : 'המשתמש'} ${updatedUser.name} עודכנו בהצלחה!`, 'success', 'עודכן בהצלחה');
    loadSupervisorsList();
    loadRosterUsers();
    loadMasterAdminData();
  } catch (err) {
    showToast(err.message || 'שגיאה בעדכון פרטי המשתמש', 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<span>שמור שינויים</span>';
  }
}

function loadSupervisorsList() {
  const select = document.getElementById('teacher-supervisor-select');
  if (!select) return;

  const adminDist = getAdminDistrict();
  const supervisors = (API && typeof API.getSupervisors === 'function') ? API.getSupervisors(adminDist) : [];
  select.innerHTML = '<option value="">-- בחר מנחה מחוזי מתוך הרשימה --</option>';

  if (supervisors && supervisors.length > 0) {
    supervisors.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = `${s.name || s.full_name} (${s.district || adminDist})`;
      select.appendChild(opt);
    });
    // Default select first supervisor
    select.selectedIndex = 1;
  } else {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = `אין מנחים רשומים במחוז ${adminDist} – יש להוסיף מנחה תחילה`;
    select.appendChild(opt);
  }
}

function openAddTeacherModal() {
  try {
    const form = document.getElementById('form-add-teacher');
    if (form) form.reset();
    loadSupervisorsList();
    openModal('admin-add-teacher-modal');
  } catch (err) {
    console.error('Error opening add teacher modal:', err);
    openModal('admin-add-teacher-modal');
  }
}

function openAddSupervisorModal() {
  try {
    const form = document.getElementById('form-add-supervisor');
    if (form) form.reset();
    const supDistInputEl = document.getElementById('supervisor-district');
    if (supDistInputEl) supDistInputEl.value = `מחוז ${getAdminDistrict()}`;
    openModal('admin-add-supervisor-modal');
  } catch (err) {
    console.error('Error opening add supervisor modal:', err);
    openModal('admin-add-supervisor-modal');
  }
}

function handleAddTeacherSubmit(e) {
  e.preventDefault();

  const firstName = document.getElementById('teacher-first-name').value.trim();
  const lastName = document.getElementById('teacher-last-name').value.trim();
  const supervisorId = document.getElementById('teacher-supervisor-select').value;
  const username = document.getElementById('teacher-username').value.trim();
  const password = document.getElementById('teacher-password').value.trim();
  const schoolName = document.getElementById('teacher-school-name').value.trim();
  const schoolCode = document.getElementById('teacher-school-code').value.trim();

  if (!firstName || !lastName || !supervisorId || !username || !password) {
    showToast('נא למלא את כל שדות החובה המסומנים בכוכבית', 'warning');
    return;
  }

  const btn = document.getElementById('btn-save-teacher');
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner"></div><span>שומר מורה...</span>';

  const adminDist = getAdminDistrict();

  setTimeout(() => {
    try {
      const newTeacher = API.adminCreateTeacher({
        firstName,
        lastName,
        supervisorId,
        username,
        password,
        schoolName,
        schoolCode,
        district: adminDist
      });

      closeModal('admin-add-teacher-modal');
      showToast(`המורה ${newTeacher.name} נוסף בהצלחה למחוז ${adminDist} ושויך למנחה!`, 'success', 'מורה נוסף בהצלחה');
      loadRosterUsers();
      loadMasterAdminData();
    } catch (err) {
      showToast(err.message || 'שגיאה בהוספת מורה', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<span>שמור והוסף מורה</span>';
    }
  }, 400);
}

function handleAddSupervisorSubmit(e) {
  e.preventDefault();

  const firstName = document.getElementById('supervisor-first-name').value.trim();
  const lastName = document.getElementById('supervisor-last-name').value.trim();
  const username = document.getElementById('supervisor-username').value.trim();
  const password = document.getElementById('supervisor-password').value.trim();

  if (!firstName || !lastName || !username || !password) {
    showToast('נא למלא את כל שדות החובה המסומנים בכוכבית', 'warning');
    return;
  }

  const btn = document.getElementById('btn-save-supervisor');
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner"></div><span>שומר מנחה...</span>';

  const adminDist = getAdminDistrict();

  setTimeout(() => {
    try {
      const newSup = API.adminCreateSupervisor({
        firstName,
        lastName,
        username,
        password,
        district: adminDist
      });

      closeModal('admin-add-supervisor-modal');
      showToast(`המנחה ${newSup.name} נוסף בהצלחה למחוז ${adminDist}!`, 'success', 'מנחה נוסף בהצלחה');
      loadSupervisorsList();
      loadRosterUsers();
    } catch (err) {
      showToast(err.message || 'שגיאה בהוספת מנחה', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<span>שמור והוסף מנחה</span>';
    }
  }, 400);
}

/**
 * ==========================================================================
 * REPORT INSPECTION & APPROVAL
 * ==========================================================================
 */
function openAdminReviewModal(reportId) {
  const report = API.getReportById(reportId);
  if (!report) return;

  activeAdminReviewReport = report;
  const repDist = (typeof API !== 'undefined' && typeof API.getReportDistrict === 'function')
    ? API.getReportDistrict(report)
    : (report.district || getAdminDistrict());

  document.getElementById('admin-modal-title').textContent = `בדיקת ממונה מחוזי ואישור סופי לתשלום – דוח ${formatMonthYear(report.year, report.month)}`;
  const teacherEl = document.getElementById('admin-m-teacher');
  if (teacherEl) {
    teacherEl.innerHTML = `<a href="javascript:void(0)" class="clickable-teacher-name" onclick="openTeacherProfileModal('${report.teacherId || report.teacherName}')" title="לחץ לצפייה בפרופיל המורה ובמערכת השעות" style="color:var(--primary); font-size:1.05rem;"><strong>${report.teacherName || ''}</strong> (${report.teacherId || ''}) <span class="teacher-info-icon">👤</span></a>`;
  }
  document.getElementById('admin-m-school').textContent = `${report.schoolName || ''} (${report.schoolCode || ''})`;
  document.getElementById('admin-m-district').textContent = `מחוז ${repDist} • מנחה: ${report.supervisorName || 'אברהם מנחה'}`;

  document.getElementById('admin-m-payable').textContent = report.totalOvertimeHours || 0;
  document.getElementById('admin-m-hours-breakdown').textContent = `נוספות: ${report.totalOvertimeHours || 0} | היעדרות: ${report.totalAbsenceHours || 0}`;

  const badgesMount = document.getElementById('admin-m-approval-badges');
  badgesMount.innerHTML = `
    <div class="flex items-center gap-xs">
      <span class="badge ${report.principalApprovedAt ? 'badge-success' : 'badge-warning'}">
        ${report.principalApprovedAt ? `מנהלת אישרה ב-${formatDateTime(report.principalApprovedAt)}` : 'טרם אושר ע"י מנהלת'}
      </span>
    </div>
    <div class="flex items-center gap-xs">
      <span class="badge ${report.supervisorApprovedAt ? 'badge-success' : 'badge-warning'}">
        ${report.supervisorApprovedAt ? `מנחה אישר ב-${formatDateTime(report.supervisorApprovedAt)}` : 'טרם אושר ע"י מנחה'}
      </span>
    </div>
  `;

  const prepBannerEl = document.getElementById('admin-yearly-prep-summary');
  if (prepBannerEl && typeof API !== 'undefined' && typeof API.getTeacherYearlyPrepHoursSummary === 'function') {
    const prepSummary = API.getTeacherYearlyPrepHoursSummary(report.teacherId, report.year, report.month, report);
    prepBannerEl.innerHTML = API.renderYearlyPrepHoursBannerHtml(prepSummary);
  }

  renderAdminDaysTable(report.daysData || [], report);

  const timelineMount = document.getElementById('admin-m-audit-timeline');
  timelineMount.innerHTML = '';
  (report.auditHistory || []).forEach(item => {
    const div = document.createElement('div');
    div.className = 'timeline-item';
    div.innerHTML = `
      <div class="timeline-date">${item.date || ''} • <strong>${item.user || ''}</strong></div>
      <div class="timeline-action">${item.action || ''}</div>
    `;
    timelineMount.appendChild(div);
  });

  window.activeAdminReviewReport = report;
  const attachmentsMount = document.getElementById('admin-m-attachments-list');
  attachmentsMount.innerHTML = '';
  if (!report.attachments || report.attachments.length === 0) {
    attachmentsMount.innerHTML = '<span class="text-muted" style="font-size:0.8125rem;">לא צורפו נספחים לדוח זה</span>';
  } else {
    const safeReportId = String(report.id || '').replace(/'/g, "\\'");
    report.attachments.forEach((att, idx) => {
      const a = document.createElement('div');
      a.className = 'flex items-center gap-xs';
      a.style.fontSize = '0.8125rem';
      a.innerHTML = `
        <svg style="width:14px; height:14px; fill:var(--primary);" viewBox="0 0 24 24"><path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/></svg>
        <a href="javascript:void(0)" onclick="openReportAttachment('${safeReportId}', ${idx}); return false;">${att.name || att.original_filename || 'נספח'}</a>
        <span class="text-muted">(${att.size || ''})</span>
      `;
      attachmentsMount.appendChild(a);
    });
  }

  const btnApprove = document.getElementById('admin-btn-approve-payment');
  if (btnApprove) {
    const isApproved = report.status === 'approved_paid' || !!report.signatureId;
    const isDraft = String(report.status || '').toLowerCase() === 'draft';
    if (isApproved) {
      btnApprove.disabled = true;
      btnApprove.className = 'btn btn-lg btn-approved';
      btnApprove.innerHTML = '<span>✓ אושר ונחתם לתשלום</span>';
      btnApprove.title = 'הדוח כבר אושר ונחתם לתשלום';
      btnApprove.style.opacity = '1';
      btnApprove.style.cursor = '';
    } else if (isDraft) {
      btnApprove.disabled = true;
      btnApprove.className = 'btn btn-lg btn-secondary';
      btnApprove.innerHTML = '<span>🚫 לא ניתן לאשר (טיוטה)</span>';
      btnApprove.title = 'לא ניתן לאשר דוח שנמצא במצב טיוטה';
      btnApprove.style.opacity = '0.6';
      btnApprove.style.cursor = 'not-allowed';
    } else {
      btnApprove.disabled = false;
      btnApprove.className = 'btn btn-lg btn-success';
      btnApprove.innerHTML = '<span>✓ אישור סופי לתשלום שכר</span>';
      btnApprove.title = '';
      btnApprove.style.opacity = '1';
      btnApprove.style.cursor = '';
    }
  }

  openModal('admin-review-modal');
}

function renderAdminDaysTable(days, reportParam = null) {
  const tbody = document.getElementById('admin-m-days-tbody');
  if (!tbody) return;
  tbody.innerHTML = '';

  const rep = reportParam || activeAdminReviewReport || {};

  days.forEach(day => {
    const tr = document.createElement('tr');
    const dayNum = day.dayOfMonth || day.day_number || 1;
    const vac = (typeof API !== 'undefined' && API.getMoEVacationInfo)
      ? API.getMoEVacationInfo(rep.year, rep.month, dayNum)
      : { isHoliday: day.isHoliday, name: day.holidayName };
    const isHoliday = vac.isHoliday || day.isHoliday;
    const holidayName = vac.name || day.holidayName;
    const isFieldDay = day.isFieldDay || day.is_field_day;

    if (isHoliday) tr.classList.add('row-holiday');
    if (isFieldDay) tr.classList.add('row-field-day');

    let dayTags = '';
    if (isHoliday) dayTags += `<span class="holiday-tag" style="margin-right:4px;" title="${holidayName}">${holidayName || 'חג/חופשה'}</span>`;
    if (isFieldDay) dayTags += '<span class="field-day-tag" style="margin-right:4px;">יום שדה</span>';

    const escapeAdminVal = (str) => String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

    const isOvertimeEdited = day.supervisorEditedOvertime !== undefined
      ? Boolean(day.supervisorEditedOvertime)
      : (Boolean(day.supervisorEdited) && !day.supervisorEditedDescription);
    const isDescEdited = Boolean(day.supervisorEditedDescription);

    const hasTwoOt = Boolean(day.overtimeReason1 && day.overtimeReason2);
    let overtimeCellHtml = day.overtimeHours
      ? (hasTwoOt ? `<strong>${day.overtimeHours}</strong> <small class="text-muted">(${day.overtimeHours1 || 0}+${day.overtimeHours2 || 0})</small>` : `<strong>${day.overtimeHours}</strong>`)
      : '-';
    if (isOvertimeEdited) {
      overtimeCellHtml = `
        <span class="supervisor-edited-cell" style="padding:2px 6px; border-radius:4px;" title="${escapeAdminVal(day.editNote || '')}">
          ${day.overtimeHours} (תוקן)
        </span>
      `;
    }

    let descCellHtml = escapeAdminVal(day.description || '-');
    if (isDescEdited) {
      const origDescText = `מקורי: ${day.originalDescription ? day.originalDescription : '(ריק)'}`;
      descCellHtml = `
        <div class="supervisor-edited-cell" style="padding:2px 6px; border-radius:4px;" title="${escapeAdminVal(day.editNote || origDescText)}">
          ${escapeAdminVal(day.description || '-')}
          <span class="original-value-hint">${escapeAdminVal(origDescText)}</span>
        </div>
      `;
    }

    tr.innerHTML = `
      <td style="text-align:center; font-weight:700;">${day.dayOfMonth}</td>
      <td>
        <div style="font-weight:600;">${day.dayName}</div>
        <div>${dayTags}</div>
      </td>
      <td style="text-align:center;" class="cell-readonly">${day.fixedHours || 0}</td>
      <td style="text-align:center;">${day.absenceHours ? `<strong>${day.absenceHours}</strong>` : '-'}</td>
      <td>${day.absenceReason || '-'}</td>
      <td style="text-align:center;">${overtimeCellHtml}</td>
      <td>${day.overtimeReason || '-'}</td>
      <td>${day.gradeClass || '-'}</td>
      <td>${descCellHtml}</td>
      <td>${day.supervisorEdited ? '<span class="badge badge-warning">עודכן ע"י מנחה</span>' : '<span class="text-muted">—</span>'}</td>
    `;
    tbody.appendChild(tr);
  });
}

function handleAdminFinalApprove() {
  if (!activeAdminReviewReport) return;

  if (String(activeAdminReviewReport.status || '').toLowerCase() === 'draft') {
    showToast('לא ניתן לאשר דוח שנמצא במצב טיוטה. הדוח חייב להישלח על ידי המורה תחילה.', 'warning');
    return;
  }

  const btnApprove = document.getElementById('admin-btn-approve-payment');
  if (btnApprove) {
    btnApprove.disabled = true;
    btnApprove.innerHTML = '<div class="spinner"></div><span>מאשר לתשלום...</span>';
  }

  setTimeout(() => {
    try {
      const adminDist = getAdminDistrict();
      const adminUser = currentAdmin || (typeof Auth !== 'undefined' && typeof Auth.getCurrentUser === 'function' ? Auth.getCurrentUser() : null) || { name: `ממונה מחוז ${adminDist}`, role: 'admin', district: adminDist };
      const approvedReport = API.adminFinalApprove(activeAdminReviewReport.id, adminUser);
      closeModal('admin-review-modal');
      showToast(`הדוח אושר סופית לתשלום שכר! הונפקה חתימה מאובטחת: ${approvedReport.signatureId}`, 'success', 'אושר לתשלום');

      loadMasterAdminData();
    } catch (err) {
      showToast(err.message || 'שגיאה באישור הדוח', 'error');
    } finally {
      if (btnApprove) {
        btnApprove.disabled = false;
        btnApprove.innerHTML = '<span>✓ אישור סופי לתשלום שכר</span>';
      }
    }
  }, 600);
}

function openAdminReturnModal() {
  document.getElementById('admin-return-remarks').value = '';
  openModal('admin-return-modal');
}

function handleAdminReturnConfirm() {
  const target = document.getElementById('admin-return-target').value;
  const remarks = document.getElementById('admin-return-remarks').value.trim();

  if (!remarks) {
    showToast('חובה להזין את פירוט הסיבה והנחיות להחזרה', 'warning');
    return;
  }

  API.adminReturnForEdits(activeAdminReviewReport.id, currentAdmin, target, remarks);
  closeModal('admin-return-modal');
  closeModal('admin-review-modal');
  showToast(`הדוח הוחזר בהצלחה ל${target === 'supervisor' ? 'מנחה' : 'מורה'} לביצוע תיקונים`, 'info');
  loadMasterAdminData();
}

function getAdminLastExcelExportStorageKey() {
  const adminId = (currentAdmin && (currentAdmin.id || currentAdmin.username)) || getAdminDistrict() || 'default';
  return `shalah_admin_last_excel_export_${adminId}`;
}

function getAdminLastExcelExportAt() {
  if (currentAdmin && currentAdmin.lastExcelExportAt) {
    return currentAdmin.lastExcelExportAt;
  }
  if (currentAdmin && typeof API !== 'undefined' && typeof API.getUserById === 'function') {
    const liveUser = API.getUserById(currentAdmin.id || currentAdmin.username);
    if (liveUser && liveUser.lastExcelExportAt) {
      return liveUser.lastExcelExportAt;
    }
  }
  try {
    return localStorage.getItem(getAdminLastExcelExportStorageKey()) || null;
  } catch (e) {
    return null;
  }
}

async function setAdminLastExcelExportAt(isoTimestamp) {
  try {
    localStorage.setItem(getAdminLastExcelExportStorageKey(), isoTimestamp);
  } catch (e) {}

  if (currentAdmin) {
    currentAdmin.lastExcelExportAt = isoTimestamp;
    if (typeof Auth !== 'undefined' && typeof Auth.setCurrentUser === 'function') {
      Auth.setCurrentUser(currentAdmin);
    }
    if (typeof API !== 'undefined' && typeof API.getUsers === 'function' && typeof API.saveUsers === 'function') {
      const users = API.getUsers();
      const targetId = String(currentAdmin.id || currentAdmin.username || '').trim();
      const idx = users.findIndex(u => u && (String(u.id || '').trim() === targetId || String(u.username || '').trim() === targetId));
      if (idx >= 0) {
        users[idx].lastExcelExportAt = isoTimestamp;
        API.saveUsers(users);
      }
      if (typeof fetch !== 'undefined' && targetId) {
        try {
          await fetch('/api/users/' + encodeURIComponent(targetId), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...(idx >= 0 ? users[idx] : currentAdmin), lastExcelExportAt: isoTimestamp })
          });
        } catch (err) {
          console.warn('Firestore lastExcelExportAt update warning:', err);
        }
      }
    }
  }
}

function getReportAdminApprovalTimestamp(report) {
  if (!report) return 0;
  const rawDate = report.adminApprovedAt || report.updatedAt || report.supervisorApprovedAt || report.submittedAt;
  if (!rawDate) return 0;
  const t = new Date(rawDate).getTime();
  return isNaN(t) ? 0 : t;
}

function getFilteredAdminExportReports(mode) {
  const approvedReports = (allReportsList || []).filter(r => r && (r.status === 'approved_paid' || !!r.signatureId || !!r.adminApprovedAt));
  const nowMs = Date.now();

  if (mode === 'since_last_export') {
    const lastExportIso = getAdminLastExcelExportAt();
    if (!lastExportIso) {
      return approvedReports;
    }
    const lastExportMs = new Date(lastExportIso).getTime();
    if (isNaN(lastExportMs) || lastExportMs <= 0) {
      return approvedReports;
    }
    return approvedReports.filter(r => getReportAdminApprovalTimestamp(r) > lastExportMs);
  }

  // Default: last_30_days
  const thirtyDaysAgoMs = nowMs - (30 * 24 * 60 * 60 * 1000);
  return approvedReports.filter(r => {
    const ts = getReportAdminApprovalTimestamp(r);
    return ts >= thirtyDaysAgoMs;
  });
}

function updateAdminExportPreview() {
  const modeRadio = document.querySelector('input[name="admin-export-mode"]:checked');
  const mode = modeRadio ? modeRadio.value : 'last_30_days';

  const last30Reports = getFilteredAdminExportReports('last_30_days');
  const sinceLastReports = getFilteredAdminExportReports('since_last_export');
  const lastExportIso = getAdminLastExcelExportAt();

  const last30DescEl = document.getElementById('export-mode-last-30-desc');
  if (last30DescEl) {
    last30DescEl.textContent = `נמצאו ${last30Reports.length} דוחות שאושרו על ידי הממונה ב-30 הימים האחרונים`;
  }

  const sinceLastDescEl = document.getElementById('export-mode-since-last-desc');
  if (sinceLastDescEl) {
    if (lastExportIso) {
      sinceLastDescEl.textContent = `הפקה אחרונה: ${formatDateTime(lastExportIso)} • נמצאו ${sinceLastReports.length} דוחות שאושרו מאז`;
    } else {
      sinceLastDescEl.textContent = `טרם הופק דוח אקסל בעבר • ייכללו כל ${sinceLastReports.length} הדוחות שאושרו על ידי הממונה`;
    }
  }

  const selectedReports = mode === 'since_last_export' ? sinceLastReports : last30Reports;
  let totalOvertimeDaysCount = 0;
  let totalOvertimeHoursSum = 0;
  selectedReports.forEach(r => {
    const days = Array.isArray(r.daysData) ? r.daysData : (Array.isArray(r.days) ? r.days : []);
    days.forEach(d => {
      const h = Number(d && (d.overtimeHours !== undefined ? d.overtimeHours : d.overtime_hours) || 0);
      if (h > 0) {
        totalOvertimeDaysCount++;
        totalOvertimeHoursSum += h;
      }
    });
  });

  const summaryBoxEl = document.getElementById('admin-export-summary-box');
  if (summaryBoxEl) {
    if (selectedReports.length === 0) {
      summaryBoxEl.innerHTML = `<span style="color:#856404;">⚠️ לא נמצאו דוחות שאושרו על ידי הממונה בטווח שנבחר.</span>`;
    } else {
      summaryBoxEl.innerHTML = `
        <div><strong>סיכום נתונים לייצוא:</strong></div>
        <div style="margin-top:4px;">
          • <strong>${selectedReports.length}</strong> דוחות מורים מאושרים<br>
          • <strong>${totalOvertimeDaysCount}</strong> ימי דיווח שעות נוספות (סה"כ <strong>${totalOvertimeHoursSum}</strong> שעות נוספות)
        </div>
      `;
    }
  }

  const confirmBtn = document.getElementById('btn-confirm-admin-export');
  if (confirmBtn) {
    confirmBtn.disabled = selectedReports.length === 0;
  }
}

function exportMasterReports() {
  const adminDist = getAdminDistrict();
  const subtitleEl = document.getElementById('admin-export-modal-subtitle');
  if (subtitleEl) {
    subtitleEl.textContent = `מחוז ${adminDist} – בחר את טווח הדוחות שאושרו על ידי הממונה לייצוא`;
  }
  updateAdminExportPreview();
  openModal('admin-export-excel-modal');
}

async function confirmAdminExcelExport() {
  const modeRadio = document.querySelector('input[name="admin-export-mode"]:checked');
  const mode = modeRadio ? modeRadio.value : 'last_30_days';
  const adminDist = getAdminDistrict();
  const reportsToExport = getFilteredAdminExportReports(mode);

  if (!reportsToExport || reportsToExport.length === 0) {
    showToast('אין דוחות מאושרים בטווח שנבחר לייצוא', 'warning');
    return;
  }

  const modeSlug = mode === 'since_last_export' ? 'since_last_export' : 'last_30_days';
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `shalah_approved_overtime_${adminDist}_${modeSlug}_${dateStr}.csv`;

  const exported = (typeof exportAdminOvertimeReportsToExcel === 'function')
    ? exportAdminOvertimeReportsToExcel(reportsToExport, filename)
    : API.exportAdminOvertimeReportsToExcel(reportsToExport, filename);

  if (exported) {
    await setAdminLastExcelExportAt(new Date().toISOString());
    closeModal('admin-export-excel-modal');
  }
}

function quickAdminApproveReport(reportId) {
  const report = API.getReportById(reportId);
  if (!report) return;

  if (report.status === 'approved_paid' || report.signatureId) {
    showToast('הדוח כבר אושר ונחתם לתשלום', 'info');
    return;
  }

  if (String(report.status || '').toLowerCase() === 'draft') {
    showToast('לא ניתן לאשר דוח שנמצא במצב טיוטה. הדוח חייב להישלח על ידי המורה תחילה.', 'warning');
    return;
  }

  const monthStr = formatMonthYear(report.year, report.month);
  if (confirm(`האם לאשר סופית לתשלום שכר את דוח השעות של המורה ${report.teacherName || 'מורה'} (${monthStr})?`)) {
    try {
      const adminDist = getAdminDistrict();
      const adminUser = currentAdmin || (typeof Auth !== 'undefined' && typeof Auth.getCurrentUser === 'function' ? Auth.getCurrentUser() : null) || { name: `ממונה מחוז ${adminDist}`, role: 'admin', district: adminDist };
      const approvedReport = API.adminFinalApprove(reportId, adminUser);
      showToast(`הדוח של ${report.teacherName || 'המורה'} לחודש ${monthStr} אושר סופית לתשלום! מזהה חתימה: ${approvedReport.signatureId}`, 'success', 'דוח אושר לתשלום');
      loadMasterAdminData();
    } catch (err) {
      showToast(err.message || 'שגיאה באישור הדוח', 'error');
    }
  }
}

function bulkAdminApproveReports() {
  pruneAdminReportSelection();
  const targetIds = Array.from(selectedAdminReportIds);

  if (targetIds.length === 0) {
    showToast('יש לסמן לפחות דוח אחד לאישור', 'warning');
    return;
  }

  const targetReports = targetIds
    .map(id => allReportsList.find(r => String(r.id) === String(id)) || (API && typeof API.getReportById === 'function' ? API.getReportById(id) : null))
    .filter(isReportApprovableByAdmin);

  if (targetReports.length === 0) {
    clearAdminReportSelection();
    showToast('אין דוחות תקינים לאישור מבין הדוחות שסומנו', 'warning');
    return;
  }

  const confirmMsg = targetReports.length === 1
    ? `האם לאשר סופית לתשלום שכר את דוח השעות של המורה ${targetReports[0].teacherName || 'מורה'} (${formatMonthYear(targetReports[0].year, targetReports[0].month)})?`
    : `האם לאשר סופית לתשלום שכר את ${targetReports.length} הדוחות המסומנים?`;

  if (!confirm(confirmMsg)) {
    return;
  }

  const adminDist = getAdminDistrict();
  const adminUser = currentAdmin || (typeof Auth !== 'undefined' && typeof Auth.getCurrentUser === 'function' ? Auth.getCurrentUser() : null) || { name: `ממונה מחוז ${adminDist}`, role: 'admin', district: adminDist };
  const validIds = targetReports.map(r => r.id);

  try {
    let result;
    if (API && typeof API.adminBulkFinalApprove === 'function') {
      result = API.adminBulkFinalApprove(validIds, adminUser);
    } else {
      const approved = [];
      const errors = [];
      validIds.forEach(id => {
        try {
          approved.push(API.adminFinalApprove(id, adminUser));
        } catch (err) {
          errors.push({ id, reason: err.message });
        }
      });
      result = { approved, skipped: [], errors };
    }

    const approvedCount = result.approved ? result.approved.length : 0;
    const failedCount = (result.errors ? result.errors.length : 0) + (result.skipped ? result.skipped.length : 0);

    validIds.forEach(id => selectedAdminReportIds.delete(String(id)));
    loadMasterAdminData();

    if (approvedCount > 0 && failedCount === 0) {
      const msg = approvedCount === 1
        ? `הדוח של ${result.approved[0].teacherName || 'המורה'} אושר סופית לתשלום! מזהה חתימה: ${result.approved[0].signatureId}`
        : `אושרו בהצלחה ${approvedCount} דוחות לתשלום שכר ונחתמו דיגיטלית!`;
      showToast(msg, 'success', 'אישור מרוכז הושלם');
    } else if (approvedCount > 0) {
      showToast(`אושרו ${approvedCount} דוחות לתשלום (${failedCount} דוחות דולגו או לא אושרו)`, 'warning', 'אישור מרוכז חלקי');
    } else {
      const firstErr = (result.errors && result.errors[0] && result.errors[0].reason) || (result.skipped && result.skipped[0] && result.skipped[0].reason) || 'לא ניתן היה לאשר את הדוחות המסומנים';
      showToast(firstErr, 'error');
    }
  } catch (err) {
    showToast(err.message || 'שגיאה באישור המרוכז של הדוחות', 'error');
  }
}

// Global window bindings for inline HTML event handlers
window.openAddTeacherModal = openAddTeacherModal;
window.openAddSupervisorModal = openAddSupervisorModal;
window.handleAddTeacherSubmit = handleAddTeacherSubmit;
window.handleAddSupervisorSubmit = handleAddSupervisorSubmit;
window.openEditUserModal = openEditUserModal;
window.handleEditUserSubmit = handleEditUserSubmit;
window.promptDeleteUser = promptDeleteUser;
window.promptDeleteUserFromAdminEdit = promptDeleteUserFromAdminEdit;
window.openAdminReviewModal = openAdminReviewModal;
window.handleAdminFinalApprove = handleAdminFinalApprove;
window.quickAdminApproveReport = quickAdminApproveReport;
window.bulkAdminApproveReports = bulkAdminApproveReports;
window.toggleAdminReportSelection = toggleAdminReportSelection;
window.toggleSelectAllAdminReports = toggleSelectAllAdminReports;
window.clearAdminReportSelection = clearAdminReportSelection;
window.goToAdminReportsPage = goToAdminReportsPage;
window.openAdminReturnModal = openAdminReturnModal;
window.handleAdminReturnConfirm = handleAdminReturnConfirm;
window.exportMasterReports = exportMasterReports;
window.updateAdminExportPreview = updateAdminExportPreview;
window.confirmAdminExcelExport = confirmAdminExcelExport;
window.loadSupervisorsList = loadSupervisorsList;
window.loadRosterUsers = loadRosterUsers;
window.loadMasterAdminData = loadMasterAdminData;

window.addEventListener('shalah:users-synced', () => {
  if (typeof Auth !== 'undefined' && typeof Auth.renderHeader === 'function') Auth.renderHeader('admin');
  if (typeof renderAdminDistrictUI === 'function') renderAdminDistrictUI();
  if (typeof loadSupervisorsList === 'function') loadSupervisorsList();
  if (typeof loadRosterUsers === 'function') loadRosterUsers();
  if (typeof loadMasterAdminData === 'function') loadMasterAdminData();
});

window.addEventListener('shalah:reports-synced', () => {
  if (typeof loadMasterAdminData === 'function') loadMasterAdminData();
});
