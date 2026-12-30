/**
 * Shalah Monthly Activity Hours Reporting System (מערכת דיווח שעות של"ח)
 * Supervisor Dashboard & Direct Hours Inline Editing Controller
 */

let currentSupervisor = null;
let activeReviewReport = null;
let districtReports = [];
let supFilteredReportsCache = [];
let assignedTeachers = [];
const SUP_REPORTS_PAGE_SIZE = 30;
let supReportsCurrentPage = 1;

function escapeSupHtml(str) {
  if (str === undefined || str === null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isDayOvertimeEdited(day) {
  if (!day) return false;
  if (day.supervisorEditedOvertime !== undefined) {
    return Boolean(day.supervisorEditedOvertime);
  }
  return Boolean(day.supervisorEdited) && !day.supervisorEditedDescription;
}

function isDayDescriptionEdited(day) {
  if (!day) return false;
  return Boolean(day.supervisorEditedDescription);
}

function isSupervisorReportLockedByAdmin(report) {
  if (!report) return false;
  if (typeof API !== 'undefined' && typeof API.isReportAdminApproved === 'function') {
    return API.isReportAdminApproved(report);
  }
  const st = String(report.status || '').toLowerCase();
  return st === 'approved_paid' || st === 'approved_for_payment';
}

function buildSupervisorDayEditNote(day, supervisorName) {
  const supLabel = supervisorName || 'המנחה';
  const otEdited = isDayOvertimeEdited(day);
  const descEdited = isDayDescriptionEdited(day);
  const parts = [];
  if (otEdited) {
    const origOt = day.originalOvertime !== undefined ? day.originalOvertime : 0;
    const newOt = Math.round(parseFloat(day.overtimeHours || 0));
    parts.push(`שעות נוספות תוקנו מ-${origOt} ל-${newOt}`);
  }
  if (descEdited) {
    parts.push('תיאור הפעילות עודכן');
  }
  if (parts.length === 0) return '';
  return `${parts.join(' ו-')} ע"י המנחה ${supLabel}`;
}

function initSupervisorPage() {
  currentSupervisor = Auth.requireAuth(['supervisor']);
  if (!currentSupervisor) return;

  Auth.renderHeader('supervisor');
  Auth.renderFooter();

  const districtCrumb = document.getElementById('sup-district-crumb');
  if (districtCrumb) districtCrumb.textContent = `מחוז ${currentSupervisor.district || 'מרכז'}`;
  const pageTitle = document.getElementById('sup-page-title');
  if (pageTitle) pageTitle.textContent = `לוח בקרה מנחה מחוזי – ${currentSupervisor.name || currentSupervisor.full_name || ''} (מחוז ${currentSupervisor.district || 'מרכז'})`;

  loadSupervisorData();
  setupFilterListeners();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initSupervisorPage);
} else {
  initSupervisorPage();
}

function loadSupervisorData() {
  assignedTeachers = (typeof API.getTeachersBySupervisor === 'function')
    ? API.getTeachersBySupervisor(currentSupervisor)
    : [];
  renderTeachersList(assignedTeachers);

  // Filter reports strictly for teachers assigned to this supervisor
  const assignedTeacherIds = new Set(assignedTeachers.map(t => String(t.id).trim()));
  const assignedTeacherNames = new Set(assignedTeachers.map(t => String(t.name).trim()));
  const supId = String(currentSupervisor.id || currentSupervisor.id_number || '').trim();
  const supName = String(currentSupervisor.name || currentSupervisor.full_name || '').trim();

  const allReports = (typeof API.getReports === 'function') ? API.getReports() : [];
  districtReports = allReports.filter(r => {
    const tId = String(r.teacherId || '').trim();
    const tName = String(r.teacherName || '').trim();
    const rSupId = String(r.supervisorId || '').trim();
    const rSupName = String(r.supervisorName || '').trim();

    return assignedTeacherIds.has(tId) ||
           (tName && assignedTeacherNames.has(tName)) ||
           (supId && rSupId === supId) ||
           (supName && rSupName === supName) ||
           (supName && rSupName && (rSupName.includes(supName) || supName.includes(rSupName)));
  });

  renderReportsList(getFilteredSupervisorReports());
  updateSupervisorStats(districtReports, assignedTeachers);
}

function getFilteredSupervisorReports() {
  const searchInput = document.getElementById('sup-search');
  const statusFilter = document.getElementById('sup-status-filter');
  const q = searchInput ? searchInput.value.trim().toLowerCase() : '';
  const st = statusFilter ? statusFilter.value : 'all';

  let filtered = districtReports;

  if (st !== 'all') {
    filtered = filtered.filter(r => r.status === st);
  }

  if (q) {
    filtered = filtered.filter(r =>
      (r.teacherName && r.teacherName.toLowerCase().includes(q)) ||
      (r.teacherId && r.teacherId.includes(q)) ||
      (r.schoolName && r.schoolName.toLowerCase().includes(q)) ||
      (r.municipality && r.municipality.toLowerCase().includes(q))
    );
  }

  return filtered;
}

function updateSupervisorStats(reports, teachers = []) {
  const totalTeachers = (teachers && teachers.length > 0) ? teachers.length : (new Set(reports.map(r => r.teacherId)).size || 3);
  const pendingCount = reports.filter(r => r.status === 'pending_supervisor' || r.status === 'pending_principal').length;
  const editedCount = reports.filter(r => r.status === 'supervisor_edited').length;
  const approvedCount = reports.filter(r => r.status === 'approved_paid').length;

  const countBadge = document.getElementById('sup-teachers-count-badge');
  if (countBadge) {
    countBadge.textContent = `${totalTeachers} מורים`;
  }

  const statEl = document.getElementById('sup-stat-teachers');
  if (statEl) {
    statEl.textContent = totalTeachers;
  }

  const pendingEl = document.getElementById('sup-stat-pending');
  if (pendingEl) pendingEl.textContent = pendingCount;

  const editedEl = document.getElementById('sup-stat-edited');
  if (editedEl) editedEl.textContent = editedCount;

  const approvedEl = document.getElementById('sup-stat-approved');
  if (approvedEl) approvedEl.textContent = approvedCount;
}

function setupFilterListeners() {
  // 1. Filter for reports table
  const searchInput = document.getElementById('sup-search');
  const statusFilter = document.getElementById('sup-status-filter');

  function applyReportsFilters() {
    supReportsCurrentPage = 1;
    renderReportsList(getFilteredSupervisorReports());
  }

  if (searchInput) searchInput.addEventListener('input', applyReportsFilters);
  if (statusFilter) statusFilter.addEventListener('change', applyReportsFilters);

  // 2. Filter for assigned teachers table
  const teacherSearchInput = document.getElementById('sup-teachers-search');
  if (teacherSearchInput) {
    teacherSearchInput.addEventListener('input', () => {
      const q = teacherSearchInput.value.trim().toLowerCase();
      if (!q) {
        renderTeachersList(assignedTeachers);
        return;
      }

      const filtered = assignedTeachers.filter(t => {
        const name = (t.name || '').toLowerCase();
        const id = String(t.id || '').toLowerCase();
        const password = String(t.password || '').toLowerCase();
        const phone = String(t.phone || '').toLowerCase();
        const school = (t.schoolName || '').toLowerCase();
        const schoolCode = String(t.schoolCode || '').toLowerCase();
        const mun = (t.municipality || '').toLowerCase();
        const princ = (t.principalName || '').toLowerCase();
        return name.includes(q) || id.includes(q) || password.includes(q) || phone.includes(q) || school.includes(q) || schoolCode.includes(q) || mun.includes(q) || princ.includes(q);
      });

      renderTeachersList(filtered);
    });
  }
}

function renderTeachersList(teachers) {
  const tbody = document.getElementById('sup-teachers-tbody');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (!teachers || teachers.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted p-4">לא נמצאו מורי של"ח משויכים התואמים את החיפוש</td></tr>`;
    return;
  }

  const dayNamesShort = ['א\'', 'ב\'', 'ג\'', 'ד\'', 'ה\'', 'ו\''];

  teachers.forEach((t, index) => {
    const tr = document.createElement('tr');

    // Field days formatting
    let fieldDaysHtml = '<span class="text-muted">—</span>';
    if (Array.isArray(t.fieldDays) && t.fieldDays.length > 0) {
      const fieldDayNames = t.fieldDays.map(d => `יום ${dayNamesShort[d] || d}`).join(', ');
      fieldDaysHtml = `<span class="badge" style="background:#d1fae5; color:#065f46; font-weight:600; padding:3px 8px;">🌿 ${fieldDayNames}</span>`;
    }

    const jobScopeVal = t.jobScope !== undefined ? t.jobScope : (t.job_percentage !== undefined ? t.job_percentage : 100);

    tr.innerHTML = `
      <td style="text-align:center; font-weight:600; color:var(--text-muted); width:40px;">${index + 1}</td>
      <td>
        <div>
          <a href="javascript:void(0)" class="clickable-teacher-name" onclick="openTeacherProfileModal('${t.id}')" title="לחץ לצפייה בפרופיל המורה ובמערכת השעות">
            <strong>${t.name || 'מורה'}</strong>
            <span class="teacher-info-icon">👤</span>
          </a>
          ${t.email ? `<div class="text-muted" style="font-size:0.75rem;">${t.email}</div>` : ''}
        </div>
      </td>
      <td>
        <code style="background:#e8f4fd; color:#0c3058; padding:3px 8px; border-radius:4px; font-weight:700; font-size:0.875rem;">${t.id || '—'}</code>
      </td>
      <td>
        <code style="background:#fef3c7; color:#92400e; padding:3px 8px; border-radius:4px; font-weight:700; font-size:0.875rem; border:1px solid #fde68a;">${t.password || t.phone || '—'}</code>
      </td>
      <td>
        <a href="tel:${t.phone}" style="font-family:monospace; direction:ltr; unicode-bidi:embed; font-weight:600; color:#0c3058;">${t.phone || '—'}</a>
      </td>
      <td>
        <div>
          <strong>${t.schoolName || '—'}</strong>
          ${t.schoolCode ? `<span class="text-muted" style="font-size:0.75rem;"> (${t.schoolCode})</span>` : ''}
          ${t.principalName ? `<div class="text-muted" style="font-size:0.75rem;">מנהל/ת: ${t.principalName}</div>` : ''}
        </div>
      </td>
      <td>
        <span>${t.municipality || '—'}<span class="text-muted" style="font-size:0.8125rem;"> (${t.district || 'מרכז'})</span></span>
      </td>
      <td style="text-align:center;">
        <span class="badge badge-success" style="font-size:0.8125rem;">${jobScopeVal}%</span>
      </td>
      <td>
        ${fieldDaysHtml}
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function buildSupervisorPaginationPageNumbers(currentPage, totalPages) {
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

function renderSupervisorReportsPagination(totalItems, totalPages, currentPage) {
  const container = document.getElementById('sup-reports-pagination');
  if (!container) return;

  if (totalItems <= SUP_REPORTS_PAGE_SIZE || totalPages <= 1) {
    container.style.display = 'none';
    container.innerHTML = '';
    return;
  }

  const startNum = (currentPage - 1) * SUP_REPORTS_PAGE_SIZE + 1;
  const endNum = Math.min(currentPage * SUP_REPORTS_PAGE_SIZE, totalItems);
  const pageNumbers = buildSupervisorPaginationPageNumbers(currentPage, totalPages);

  const buttonsHtml = pageNumbers.map(p => {
    if (p === '...') {
      return '<span class="pagination-ellipsis">...</span>';
    }
    const isActive = p === currentPage;
    return `<button type="button" class="pagination-btn${isActive ? ' active' : ''}" ${isActive ? 'disabled aria-current="page"' : `onclick="goToSupervisorReportsPage(${p})"`}>${p}</button>`;
  }).join('');

  container.style.display = 'flex';
  container.innerHTML = `
    <div class="pagination-info">
      מציג <strong>${startNum}–${endNum}</strong> מתוך <strong>${totalItems}</strong> דוחות (עמוד ${currentPage} מתוך ${totalPages})
    </div>
    <div class="pagination-controls">
      <button type="button" class="pagination-btn" ${currentPage <= 1 ? 'disabled' : `onclick="goToSupervisorReportsPage(${currentPage - 1})"`}>הקודם</button>
      ${buttonsHtml}
      <button type="button" class="pagination-btn" ${currentPage >= totalPages ? 'disabled' : `onclick="goToSupervisorReportsPage(${currentPage + 1})"`}>הבא</button>
    </div>
  `;
}

function goToSupervisorReportsPage(page) {
  const totalPages = Math.max(1, Math.ceil(supFilteredReportsCache.length / SUP_REPORTS_PAGE_SIZE));
  supReportsCurrentPage = Math.min(Math.max(1, parseInt(page, 10) || 1), totalPages);
  renderReportsList(supFilteredReportsCache);
}

function renderReportsList(reports) {
  const tbody = document.getElementById('sup-reports-tbody');
  if (!tbody) return;
  supFilteredReportsCache = Array.isArray(reports) ? reports : [];
  const totalItems = supFilteredReportsCache.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / SUP_REPORTS_PAGE_SIZE));
  supReportsCurrentPage = Math.min(Math.max(1, supReportsCurrentPage), totalPages);
  const startIdx = (supReportsCurrentPage - 1) * SUP_REPORTS_PAGE_SIZE;
  const pageReports = supFilteredReportsCache.slice(startIdx, startIdx + SUP_REPORTS_PAGE_SIZE);
  tbody.innerHTML = '';

  if (pageReports.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted p-3">לא נמצאו דוחות התואמים את הסינון</td></tr>`;
    renderSupervisorReportsPagination(0, 1, 1);
    return;
  }

  pageReports.forEach(r => {
    const st = (typeof API !== 'undefined' && typeof API.getReportStatusInfo === 'function')
      ? API.getReportStatusInfo(r)
      : (REPORT_STATUSES[r.status] || { label: r.status, badgeClass: 'badge-draft' });
    const tr = document.createElement('tr');

    let editsSummary = '<span class="text-muted">-</span>';
    if (r.status === 'supervisor_edited') {
      const rDays = Array.isArray(r.daysData) ? r.daysData : [];
      const hasOtEdit = rDays.some(d => isDayOvertimeEdited(d));
      const hasDescEdit = rDays.some(d => isDayDescriptionEdited(d));
      let editLabel = '✏️ שעות עודכנו ע"י מנחה';
      if (hasOtEdit && hasDescEdit) {
        editLabel = '✏️ שעות ותיאור עודכנו ע"י מנחה';
      } else if (hasDescEdit && !hasOtEdit) {
        editLabel = '✏️ תיאור פעילות עודכן ע"י מנחה';
      }
      editsSummary = `<span style="color:#721c24; font-weight:700;">${editLabel}</span>`;
    } else if (r.supervisorRemarks) {
      editsSummary = `<span title="${escapeSupHtml(r.supervisorRemarks)}">${escapeSupHtml(r.supervisorRemarks.slice(0, 25))}...</span>`;
    }

    const isDraft = String(r.status || '').toLowerCase() === 'draft';
    const isLockedByAdmin = isSupervisorReportLockedByAdmin(r);
    const isPendingAction = !isLockedByAdmin && (r.status === 'pending_supervisor' || r.status === 'pending_principal' || r.status === 'returned');
    const isAlreadySupervisorApproved = (r.status === 'pending_admin' || r.status === 'supervisor_edited' || isLockedByAdmin);
    const safeReportId = String(r.id || '').replace(/'/g, "\\'");

    const quickApproveBtnHtml = isLockedByAdmin
      ? `<button type="button" class="btn btn-sm btn-approved" disabled title="הדוח אושר ע&quot;י הממונה ונעול לשינויים – לצפייה בלבד" style="padding:4px 8px; font-size:0.75rem; cursor:not-allowed;">
          <span>🔒 אושר ע"י ממונה</span>
        </button>`
      : isAlreadySupervisorApproved
        ? `<button type="button" class="btn btn-sm btn-approved" disabled title="הדוח כבר אושר ע&quot;י מנחה" style="padding:4px 8px; font-size:0.75rem;">
            <span>✓ אושר</span>
          </button>`
        : isDraft
          ? `<button type="button" class="btn btn-sm btn-secondary" disabled title="לא ניתן לאשר דוח שנמצא במצב טיוטה" style="padding:4px 8px; font-size:0.75rem; opacity:0.55; cursor:not-allowed;">
              <span>✓ אשר דוח</span>
            </button>`
          : `<button type="button" class="btn btn-sm btn-success" onclick="quickSupervisorApproveReport('${safeReportId}')" title="אישור הדוח והעברה לממונה (גם אם טרם אושר ע&quot;י מנהל/ת)" style="padding:4px 8px; font-size:0.75rem;">
              <span>✓ אשר דוח</span>
            </button>`;

    tr.innerHTML = `
      <td>
        <a href="javascript:void(0)" class="clickable-teacher-name" onclick="openTeacherProfileModal('${r.teacherId || r.teacherName}')" title="לחץ לצפייה בפרופיל המורה ובמערכת השעות">
          <strong>${r.teacherName || 'מורה'}</strong>
          <span class="teacher-info-icon">👤</span>
        </a>
      </td>
      <td>${r.teacherId || ''}</td>
      <td>${r.schoolName || ''}</td>
      <td>${r.municipality || ''}</td>
      <td>${HEBREW_MONTHS_NAME[r.month - 1] || r.month} ${r.year}</td>
      <td><span class="badge ${st.badgeClass}"><span class="badge-dot"></span> ${st.label}</span></td>
      <td><strong style="color:var(--primary); font-size:1.05rem;">${r.totalOvertimeHours || 0} שעות</strong></td>
      <td>${editsSummary}</td>
      <td style="text-align:center; white-space:nowrap;">
        <div class="flex items-center justify-center gap-xs" style="gap:6px; flex-wrap:nowrap;">
          ${quickApproveBtnHtml}
          <button class="btn btn-primary btn-sm" onclick="openSupervisorReviewModal('${safeReportId}')">
            ${isPendingAction ? '🔍 בדוק וערוך דוח' : '👁️ צפה בדוח'}
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });

  renderSupervisorReportsPagination(totalItems, totalPages, supReportsCurrentPage);
}

function openSupervisorReviewModal(reportId) {
  let report = API.getReportById(reportId);
  if (!report && Array.isArray(districtReports)) {
    report = districtReports.find(r => r.id === reportId);
  }
  if (!report) {
    if (typeof API.fetchReportById === 'function') {
      API.fetchReportById(reportId).then(r => {
        if (r) {
          openSupervisorReviewModal(reportId);
        } else {
          showToast('לא ניתן למצוא את הדוח המבוקש', 'warning');
        }
      }).catch(err => {
        console.error('Fetch report error:', err);
      });
    }
    return;
  }

  activeReviewReport = JSON.parse(JSON.stringify(report));

  const titleEl = document.getElementById('sup-modal-title');
  if (titleEl) {
    const monthName = (typeof HEBREW_MONTHS_NAME !== 'undefined' && HEBREW_MONTHS_NAME[activeReviewReport.month - 1])
      ? HEBREW_MONTHS_NAME[activeReviewReport.month - 1]
      : (activeReviewReport.month || '');
    titleEl.innerHTML = `בדיקת דוח שעות – <a href="javascript:void(0)" class="clickable-teacher-name" onclick="openTeacherProfileModal('${activeReviewReport.teacherId || activeReviewReport.teacherName}')" title="לחץ לצפייה בפרופיל המורה ובמערכת השעות" style="color:var(--primary);">${activeReviewReport.teacherName} <span class="teacher-info-icon">👤</span></a> (${monthName} ${activeReviewReport.year})`;
  }
  const isLockedByAdmin = isSupervisorReportLockedByAdmin(activeReviewReport);

  const lockedBanner = document.getElementById('sup-admin-locked-banner');
  if (lockedBanner) {
    lockedBanner.style.display = isLockedByAdmin ? 'flex' : 'none';
  }
  const policyBanner = document.getElementById('sup-edit-policy-banner');
  if (policyBanner) {
    policyBanner.style.display = isLockedByAdmin ? 'none' : '';
  }

  const remarksEl = document.getElementById('sup-remarks-input');
  if (remarksEl) {
    remarksEl.value = activeReviewReport.supervisorRemarks || '';
    remarksEl.disabled = isLockedByAdmin;
    remarksEl.readOnly = isLockedByAdmin;
  }

  const btnSaveEdits = document.getElementById('sup-btn-save-edits');
  if (btnSaveEdits) {
    btnSaveEdits.disabled = isLockedByAdmin;
    btnSaveEdits.style.display = isLockedByAdmin ? 'none' : '';
  }

  const btnReturn = document.getElementById('sup-btn-return');
  if (btnReturn) {
    btnReturn.disabled = isLockedByAdmin;
    btnReturn.style.display = isLockedByAdmin ? 'none' : '';
  }

  const btnApprove = document.getElementById('sup-btn-approve');
  if (btnApprove) {
    const isDraft = String(activeReviewReport.status || '').toLowerCase() === 'draft';
    if (isLockedByAdmin) {
      btnApprove.disabled = true;
      btnApprove.className = 'btn btn-secondary btn-lg';
      btnApprove.title = 'הדוח אושר ע"י הממונה ונעול לשינויים – לצפייה בלבד';
      btnApprove.style.opacity = '0.6';
      btnApprove.style.cursor = 'not-allowed';
      btnApprove.style.display = 'none';
      btnApprove.innerHTML = '<span>🔒 אושר ע"י ממונה (צפייה בלבד)</span>';
    } else if (isDraft) {
      btnApprove.disabled = true;
      btnApprove.className = 'btn btn-secondary btn-lg';
      btnApprove.title = 'לא ניתן לאשר דוח שנמצא במצב טיוטה';
      btnApprove.style.opacity = '0.6';
      btnApprove.style.cursor = 'not-allowed';
      btnApprove.style.display = '';
      btnApprove.innerHTML = '<span>🚫 לא ניתן לאשר (טיוטה)</span>';
    } else {
      const targetDist = (typeof API !== 'undefined' && typeof API.getReportDistrict === 'function')
        ? API.getReportDistrict(activeReviewReport)
        : ((currentSupervisor && currentSupervisor.district) || 'מרכז');
      const distAdmin = (typeof API !== 'undefined' && typeof API.getAdminByDistrict === 'function')
        ? API.getAdminByDistrict(targetDist)
        : null;
      const adminShort = distAdmin ? String(distAdmin.name || distAdmin.full_name || '').split(/\s*[-–]\s*/)[0].trim() : '';
      btnApprove.disabled = false;
      btnApprove.className = 'btn btn-success btn-lg';
      btnApprove.title = '';
      btnApprove.style.opacity = '';
      btnApprove.style.cursor = '';
      btnApprove.style.display = '';
      btnApprove.innerHTML = `<span>✅ אישור והעברה לממונה מחוז ${targetDist}${adminShort ? ' (' + adminShort + ')' : ''}</span>`;
    }
  }

  renderSupervisorGrid(activeReviewReport);
  renderSupervisorAttachments(activeReviewReport);
  calculateSupervisorTotals();

  openModal('supervisor-review-modal');
}

function renderSupervisorGrid(report) {
  const tbody = document.getElementById('sup-review-grid-tbody');
  if (!tbody) return;
  tbody.innerHTML = '';

  const days = Array.isArray(report.daysData) ? report.daysData : [];
  if (days.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted p-3">לא נמצאו נתוני ימים בדוח זה</td></tr>';
    return;
  }

  const isLockedByAdmin = isSupervisorReportLockedByAdmin(report);
  const lockedInputAttrs = isLockedByAdmin ? 'disabled readonly' : '';
  const lockedInputStyle = isLockedByAdmin ? 'background:#f8fafc; cursor:default;' : '';

  days.forEach((day, index) => {
    const tr = document.createElement('tr');
    const dayNum = day.dayOfMonth || day.day_number || 1;
    const vac = (typeof API !== 'undefined' && API.getMoEVacationInfo)
      ? API.getMoEVacationInfo(report.year, report.month, dayNum)
      : { isHoliday: day.isHoliday, name: day.holidayName };
    const isHoliday = vac ? (vac.isHoliday || day.isHoliday) : day.isHoliday;
    const holidayName = vac ? (vac.name || day.holidayName) : day.holidayName;

    if (isHoliday) tr.classList.add('row-holiday');
    if (day.isFieldDay) tr.classList.add('row-field-day');

    let dayTags = '';
    if (isHoliday) {
      dayTags += `<span class="holiday-tag" title="${holidayName}"> ${holidayName || 'חג/חופשה'}</span>`;
    }
    if (day.isFieldDay) {
      dayTags += `<span class="field-day-tag"> יום שדה</span>`;
    }

    const isOvertimeEdited = isDayOvertimeEdited(day);
    const isDescEdited = isDayDescriptionEdited(day);
    const fixed = parseFloat(day.fixedHours || 0);
    const overtime = parseFloat(day.overtimeHours || 0);
    const reason = (day.overtimeReason || '').trim();
    const total = fixed + overtime;
    const highReasons = ['גיחה', 'מסע', 'יום שדה ארוך'];
    const isHighThreshold = highReasons.includes(reason) ||
      highReasons.includes((day.overtimeReason1 || '').trim()) ||
      highReasons.includes((day.overtimeReason2 || '').trim()) ||
      highReasons.some(hr => reason.includes(hr));
    const isExceeded = isHighThreshold ? (total > 14) : (total > 10);
    const hasTwoOt = Boolean(day.overtimeReason1 && day.overtimeReason2);

    let cellClass = isOvertimeEdited ? 'cell-input supervisor-edited-cell' : 'cell-input';
    if (isExceeded) {
      cellClass += ' cell-overtime-exceeded';
    }
    const descCellClass = isDescEdited ? 'cell-input supervisor-edited-cell' : 'cell-input';

    tr.innerHTML = `
      <td style="text-align:center; font-weight:700;">${day.dayOfMonth}</td>
      <td>
        <div style="font-weight:600;">${day.dayName}</div>
        <div>${dayTags}</div>
      </td>
      <td style="text-align:center;" class="cell-readonly">${day.fixedHours || 0}</td>
      <td style="text-align:center;">${day.absenceHours || 0}</td>
      <td>${day.absenceReason || '-'}</td>
      <!-- Direct Overtime Editing Cell -->
      <td>
        <div class="supervisor-edited-wrapper">
          ${isOvertimeEdited ? `<span class="edit-diff-indicator">תוקן ע"י מנחה</span>` : ''}
          <input 
            type="number" 
            class="${cellClass}" 
            min="0" 
            max="16" 
            step="1" 
            value="${day.overtimeHours !== undefined && day.overtimeHours !== null ? Math.round(day.overtimeHours) : 0}" 
            data-day-idx="${index}"
            ${lockedInputAttrs}
            ${lockedInputStyle ? `style="${lockedInputStyle}"` : ''}
          >
          ${hasTwoOt && !isOvertimeEdited ? `<span class="text-muted" style="display:block; font-size:0.7rem; margin-top:2px;">(${day.overtimeHours1 || 0} + ${day.overtimeHours2 || 0} ש')</span>` : ''}
          ${isOvertimeEdited && day.originalOvertime !== undefined ? `<span class="original-value-hint">מקורי: ${day.originalOvertime} שעות</span>` : ''}
          <div class="overtime-threshold-warning" style="display: ${isExceeded ? 'block' : 'none'};">
            ⚠️ סך השעות היומי עובר את הסף המותר
          </div>
        </div>
      </td>
      <td>${day.overtimeReason || '-'}</td>
      <td>${day.gradeClass || '-'}</td>
      <!-- Direct Activity Description Editing Cell -->
      <td>
        <div class="supervisor-edited-wrapper">
          ${isDescEdited ? `<span class="edit-diff-indicator">תוקן ע"י מנחה</span>` : ''}
          <input 
            type="text" 
            class="${descCellClass}" 
            value="${escapeSupHtml(day.description || '')}" 
            placeholder="פירוט הפעילות..." 
            data-day-idx="${index}" 
            data-field="description"
            ${lockedInputAttrs}
            style="text-align: right; ${lockedInputStyle}"
          >
          ${isDescEdited && day.originalDescription !== undefined ? `<span class="original-value-hint">מקורי: ${escapeSupHtml(day.originalDescription || '(ריק)')}</span>` : ''}
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });

  if (isLockedByAdmin) {
    return;
  }

  const persistActiveEdits = () => {
    if (!activeReviewReport || !activeReviewReport.id) return;
    if (isSupervisorReportLockedByAdmin(activeReviewReport)) return;
    if (typeof API !== 'undefined' && typeof API.saveSupervisorEdits === 'function') {
      const remarksEl = document.getElementById('sup-remarks-input');
      const remarks = remarksEl ? remarksEl.value.trim() : activeReviewReport.supervisorRemarks;
      try {
        API.saveSupervisorEdits(activeReviewReport.id, currentSupervisor, activeReviewReport.daysData, remarks);
        loadSupervisorData();
      } catch (err) {
        console.warn('Supervisor auto-save warning:', err);
      }
    }
  };

  // Attach direct edit listener to overtime input cells
  tbody.querySelectorAll('input[type="number"]').forEach(input => {
    const syncOvertimeChange = (dayObj, rawVal) => {
      let newVal = Math.round(parseFloat(rawVal) || 0);
      if (newVal < 0) newVal = 0;

      if (dayObj.originalOvertime === undefined) {
        dayObj.originalOvertime = Math.round(dayObj.overtimeHours || 0);
      }

      dayObj.overtimeHours = newVal;
      dayObj.overtimeHours1 = newVal;
      dayObj.overtimeHours2 = 0;
      dayObj.supervisorEditedOvertime = (newVal !== dayObj.originalOvertime);
      dayObj.supervisorEdited = Boolean(dayObj.supervisorEditedOvertime || isDayDescriptionEdited(dayObj));
      dayObj.editNote = buildSupervisorDayEditNote(dayObj, currentSupervisor && (currentSupervisor.name || currentSupervisor.full_name));
      return newVal;
    };

    // Prevent typing decimal point or comma
    input.addEventListener('keydown', (e) => {
      if (e.key === '.' || e.key === ',') {
        e.preventDefault();
      }
    });

    input.addEventListener('input', (e) => {
      const idx = parseInt(e.target.dataset.dayIdx, 10);
      const dayObj = activeReviewReport && activeReviewReport.daysData && activeReviewReport.daysData[idx];
      if (!dayObj) return;
      syncOvertimeChange(dayObj, e.target.value);
      calculateSupervisorTotals();
    });

    input.addEventListener('change', (e) => {
      const idx = parseInt(e.target.dataset.dayIdx, 10);
      const dayObj = activeReviewReport && activeReviewReport.daysData && activeReviewReport.daysData[idx];
      if (!dayObj) return;
      const roundedVal = Math.round(parseFloat(e.target.value) || 0);
      const newVal = syncOvertimeChange(dayObj, roundedVal);
      e.target.value = newVal;

      renderSupervisorGrid(activeReviewReport);
      calculateSupervisorTotals();
      persistActiveEdits();
      showToast(`שעות יום ${dayObj.dayOfMonth} עודכנו ונשמרו (${newVal} שעות)`, 'info');
    });
  });

  // Attach direct edit listener to activity description input cells
  tbody.querySelectorAll('input[data-field="description"]').forEach(input => {
    const syncDescriptionChange = (dayObj, rawVal) => {
      if (dayObj.originalDescription === undefined) {
        dayObj.originalDescription = String(dayObj.description || '');
      }
      const newDesc = String(rawVal || '');
      dayObj.description = newDesc;
      dayObj.supervisorEditedDescription = (newDesc.trim() !== String(dayObj.originalDescription || '').trim());
      dayObj.supervisorEdited = Boolean(isDayOvertimeEdited(dayObj) || dayObj.supervisorEditedDescription);
      dayObj.editNote = buildSupervisorDayEditNote(dayObj, currentSupervisor && (currentSupervisor.name || currentSupervisor.full_name));
    };

    input.addEventListener('input', (e) => {
      const idx = parseInt(e.target.dataset.dayIdx, 10);
      const dayObj = activeReviewReport && activeReviewReport.daysData && activeReviewReport.daysData[idx];
      if (!dayObj) return;
      syncDescriptionChange(dayObj, e.target.value);
    });

    input.addEventListener('change', (e) => {
      const idx = parseInt(e.target.dataset.dayIdx, 10);
      const dayObj = activeReviewReport && activeReviewReport.daysData && activeReviewReport.daysData[idx];
      if (!dayObj) return;
      syncDescriptionChange(dayObj, e.target.value);
      renderSupervisorGrid(activeReviewReport);
      persistActiveEdits();
      showToast(`תיאור הפעילות ליום ${dayObj.dayOfMonth} עודכן ונשמר`, 'info');
    });
  });
}

function calculateSupervisorTotals() {
  let totalAbsence = 0;
  let totalOvertime = 0;

  if (activeReviewReport && activeReviewReport.daysData) {
    activeReviewReport.daysData.forEach(d => {
      totalAbsence += parseFloat(d.absenceHours || 0);
      totalOvertime += Math.round(parseFloat(d.overtimeHours || 0));
    });
  }

  const abEl = document.getElementById('sup-total-absence');
  const otEl = document.getElementById('sup-total-overtime');
  if (abEl) abEl.textContent = totalAbsence;
  if (otEl) otEl.textContent = totalOvertime;

  const prepBannerEl = document.getElementById('sup-yearly-prep-summary');
  if (prepBannerEl && activeReviewReport && typeof API !== 'undefined' && typeof API.getTeacherYearlyPrepHoursSummary === 'function') {
    const prepSummary = API.getTeacherYearlyPrepHoursSummary(
      activeReviewReport.teacherId,
      activeReviewReport.year,
      activeReviewReport.month,
      activeReviewReport
    );
    prepBannerEl.innerHTML = API.renderYearlyPrepHoursBannerHtml(prepSummary);
  }
}

function renderSupervisorAttachments(report) {
  window.activeReviewReport = report;
  const container = document.getElementById('sup-attachments-list');
  if (!container) return;
  container.innerHTML = '';
  const attachments = report.attachments || [];

  if (attachments.length === 0) {
    container.innerHTML = `<span class="text-muted">אין נספחים מצורפים בדוח זה</span>`;
    return;
  }

  attachments.forEach((att, idx) => {
    const item = document.createElement('div');
    item.className = 'attachment-item';

    const infoDiv = document.createElement('div');
    infoDiv.className = 'attachment-info';
    infoDiv.innerHTML = `
      <span class="attachment-icon">📎</span>
      <div>
        <div class="attachment-name">${att.name || att.original_filename || 'נספח'}</div>
        <div class="attachment-size">${att.size || ''}${att.uploadDate || att.uploaded_at ? ` • הועלה ב-${att.uploadDate || att.uploaded_at}` : ''}</div>
      </div>
    `;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-secondary btn-sm';
    btn.textContent = '👁️ צפה במסמך';
    btn.onclick = () => {
      openReportAttachment(report.id, idx);
    };

    item.appendChild(infoDiv);
    item.appendChild(btn);
    container.appendChild(item);
  });
}

function handleSupervisorSaveEdits() {
  if (!activeReviewReport) return;

  if (isSupervisorReportLockedByAdmin(activeReviewReport)) {
    showToast('הדוח כבר אושר ע"י הממונה ונעול לשינויים. ניתן לצפות בו בלבד.', 'warning');
    return;
  }

  const remarks = document.getElementById('sup-remarks-input') ? document.getElementById('sup-remarks-input').value.trim() : '';
  try {
    API.saveSupervisorEdits(activeReviewReport.id, currentSupervisor, activeReviewReport.daysData, remarks);
    showToast('השינויים בדוח נשמרו בהצלחה', 'success');
    loadSupervisorData();
  } catch (err) {
    showToast(err.message || 'שגיאה בשמירת השינויים בדוח', 'error');
  }
}

function handleSupervisorApprove() {
  if (!activeReviewReport) return;

  if (isSupervisorReportLockedByAdmin(activeReviewReport)) {
    showToast('הדוח כבר אושר ע"י הממונה ונעול לשינויים. ניתן לצפות בו בלבד.', 'warning');
    return;
  }

  if (String(activeReviewReport.status || '').toLowerCase() === 'draft') {
    showToast('לא ניתן לאשר דוח שנמצא במצב טיוטה. הדוח חייב להישלח על ידי המורה תחילה.', 'warning');
    return;
  }

  const remarks = document.getElementById('sup-remarks-input') ? document.getElementById('sup-remarks-input').value.trim() : '';
  const btnApprove = document.getElementById('sup-btn-approve');
  if (btnApprove) {
    btnApprove.disabled = true;
    btnApprove.innerHTML = '<div class="spinner"></div><span>מאשר ומעביר לממונה...</span>';
  }

  const targetDist = (typeof API !== 'undefined' && typeof API.getReportDistrict === 'function')
    ? API.getReportDistrict(activeReviewReport)
    : ((currentSupervisor && currentSupervisor.district) || 'מרכז');
  const distAdmin = (typeof API !== 'undefined' && typeof API.getAdminByDistrict === 'function')
    ? API.getAdminByDistrict(targetDist)
    : null;
  const adminShort = distAdmin ? String(distAdmin.name || distAdmin.full_name || '').split(/\s*[-–]\s*/)[0].trim() : '';

  setTimeout(() => {
    try {
      API.supervisorApprove(activeReviewReport.id, currentSupervisor, remarks, activeReviewReport.daysData);
      closeModal('supervisor-review-modal');
      showToast(`הדוח נבדק ואושר בהצלחה והועבר לבדיקת ממונה מחוז ${targetDist}${adminShort ? ' (' + adminShort + ')' : ''}`, 'success');
      loadSupervisorData();
    } catch (err) {
      showToast(err.message || 'לא ניתן לאשר את הדוח', 'error');
    } finally {
      if (btnApprove) {
        btnApprove.disabled = false;
        btnApprove.innerHTML = `<span>✅ אישור והעברה לממונה מחוז ${targetDist}${adminShort ? ' (' + adminShort + ')' : ''}</span>`;
      }
    }
  }, 500);
}

function quickSupervisorApproveReport(reportId) {
  let report = API.getReportById(reportId);
  if (!report && Array.isArray(districtReports)) {
    report = districtReports.find(r => r.id === reportId);
  }
  if (!report) {
    showToast('לא ניתן למצוא את הדוח המבוקש', 'warning');
    return;
  }

  if (isSupervisorReportLockedByAdmin(report)) {
    showToast('הדוח כבר אושר ע"י הממונה ונעול לשינויים. ניתן לצפות בו בלבד.', 'warning');
    return;
  }

  if (String(report.status || '').toLowerCase() === 'draft') {
    showToast('לא ניתן לאשר דוח שנמצא במצב טיוטה. הדוח חייב להישלח על ידי המורה תחילה.', 'warning');
    return;
  }

  const targetDist = (typeof API !== 'undefined' && typeof API.getReportDistrict === 'function')
    ? API.getReportDistrict(report)
    : ((currentSupervisor && currentSupervisor.district) || 'מרכז');
  const distAdmin = (typeof API !== 'undefined' && typeof API.getAdminByDistrict === 'function')
    ? API.getAdminByDistrict(targetDist)
    : null;
  const adminShort = distAdmin ? String(distAdmin.name || distAdmin.full_name || '').split(/\s*[-–]\s*/)[0].trim() : '';

  try {
    API.supervisorApprove(report.id, currentSupervisor, report.supervisorRemarks || '', report.daysData);
    showToast(`הדוח של ${report.teacherName || 'המורה'} אושר בהצלחה והועבר לבדיקת ממונה מחוז ${targetDist}${adminShort ? ' (' + adminShort + ')' : ''}`, 'success');
    loadSupervisorData();
  } catch (err) {
    showToast(err.message || 'לא ניתן לאשר את הדוח', 'error');
  }
}

function handleSupervisorReturn() {
  if (!activeReviewReport) return;

  if (isSupervisorReportLockedByAdmin(activeReviewReport)) {
    showToast('לא ניתן להחזיר לתיקון דוח שכבר אושר ע"י הממונה. ניתן לצפות בו בלבד.', 'warning');
    return;
  }

  const remarks = document.getElementById('sup-remarks-input').value.trim();
  if (!remarks) {
    showToast('חובה להזין הערות והנחיות לתיקון עבור המורה', 'warning');
    return;
  }

  if (confirm(`האם אתה בטוח שברצונך להחזיר את הדוח לתיקון המורה (${activeReviewReport.teacherName})?`)) {
    API.supervisorReturnToTeacher(activeReviewReport.id, currentSupervisor, remarks);
    closeModal('supervisor-review-modal');
    showToast('הדוח הוחזר לתיקון המורה בצירוף ההנחיות', 'info');
    loadSupervisorData();
  }
}

function exportDistrictReports() {
  exportReportsToExcel(districtReports, `shalah_district_${currentSupervisor.district || 'central'}_reports.csv`);
}

window.addEventListener('shalah:users-synced', () => {
  if (typeof Auth !== 'undefined' && typeof Auth.getCurrentUser === 'function') {
    const fresh = Auth.getCurrentUser();
    if (fresh) currentSupervisor = fresh;
  }
  if (typeof Auth !== 'undefined' && typeof Auth.renderHeader === 'function') {
    Auth.renderHeader('supervisor');
  }
  loadSupervisorData();
});

window.addEventListener('shalah:reports-synced', () => {
  loadSupervisorData();
});

// Global window bindings for inline HTML event handlers
if (typeof window !== 'undefined') {
  window.openSupervisorReviewModal = openSupervisorReviewModal;
  window.handleSupervisorSaveEdits = handleSupervisorSaveEdits;
  window.handleSupervisorApprove = handleSupervisorApprove;
  window.quickSupervisorApproveReport = quickSupervisorApproveReport;
  window.handleSupervisorReturn = handleSupervisorReturn;
  window.exportDistrictReports = exportDistrictReports;
  window.loadSupervisorData = loadSupervisorData;
  window.goToSupervisorReportsPage = goToSupervisorReportsPage;
}
