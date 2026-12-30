/**
 * Shalah Monthly Activity Hours Reporting System (מערכת דיווח שעות של"ח)
 * Teacher Dashboard & Monthly Report Grid Controller
 */

const absenceReasonsList = (typeof ABSENCE_REASONS !== 'undefined' ? ABSENCE_REASONS : (window.ABSENCE_REASONS || ['מחלה', 'מילואים', 'השתלמות', 'חופשה', 'אישי', 'אחר']));
const overtimeReasonsList = ['יום שדה', 'יום שדה ארוך', 'גיחה', 'מסע', 'מש"צים', 'הכנה לסוכות', 'הכנה לחנוכה', 'הכנה לפסח', 'הכנה לקיץ', 'אחר'];
if (typeof window !== 'undefined') window.OVERTIME_REASONS = overtimeReasonsList;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

let currentTeacher = null;
let currentActiveReport = null;
let autoSaveInterval = null;
// Current reporting period calculation (Rule: on the 5th of each month, the report for that month opens)
const activeReportingPeriod = (function() {
  const now = new Date();
  const cYear = now.getFullYear();
  const cMonth = now.getMonth() + 1;
  const cDay = now.getDate();
  let y = cYear;
  let m = cMonth;
  if (cDay < 5) {
    m -= 1;
    if (m < 1) {
      m = 12;
      y -= 1;
    }
  }
  return { year: y, month: m };
})();

let selectedYear = activeReportingPeriod.year;
let selectedMonth = activeReportingPeriod.month;

document.addEventListener('DOMContentLoaded', () => {
  currentTeacher = Auth.requireAuth(['teacher']);
  if (!currentTeacher) return;

  Auth.renderHeader('teacher');
  Auth.renderFooter();

  populateTeacherHeader(currentTeacher);
  initMonthSelector();
  loadTeacherDashboardData();
  setupReportFormHandlers();
});

function populateTeacherHeader(teacher) {
  document.getElementById('teacher-display-name').textContent = teacher.name || 'ישראל ישראלי';
  document.getElementById('prof-disp-id').textContent = teacher.id || '';
  document.getElementById('prof-disp-school').textContent = `${teacher.schoolName || ''} (${teacher.schoolCode || ''})`;
  document.getElementById('prof-disp-district').textContent = `${teacher.district || ''} • ${teacher.municipality || ''}`;
  document.getElementById('prof-disp-supervisor').textContent = teacher.supervisorName || 'דוד לוי';
  document.getElementById('prof-disp-principal').textContent = teacher.principalName || 'רונית שחר';
  document.getElementById('prof-disp-scope').textContent = `${teacher.jobScope || 100}%`;
}

function initMonthSelector() {
  const select = document.getElementById('select-report-month');
  if (!select) return;
  select.innerHTML = '';

  const options = (typeof getAvailableReportingMonths === 'function')
    ? getAvailableReportingMonths()
    : ((window.API && API.getAvailableMonths) ? API.getAvailableMonths() : []);

  // If teacher already has existing reports in any earlier/other month, ensure it is available in the dropdown
  try {
    const existingReports = (currentTeacher && typeof API !== 'undefined' && API.getReports)
      ? API.getReports({ teacherId: currentTeacher.id })
      : [];
    existingReports.forEach(r => {
      const y = Number(r.year);
      const m = Number(r.month);
      if (!isNaN(y) && !isNaN(m) && !options.some(opt => opt.year === y && opt.month === m)) {
        const mName = (typeof HEBREW_MONTHS_NAME !== 'undefined' ? HEBREW_MONTHS_NAME[m - 1] : m);
        options.push({
          year: y,
          month: m,
          label: `${mName} ${y}`,
          isCurrent: false
        });
      }
    });
  } catch (err) {
    console.warn('Could not inspect existing reports for month selector:', err);
  }

  // Sort descending: latest month on top
  options.sort((a, b) => (b.year * 100 + b.month) - (a.year * 100 + a.month));

  options.forEach((opt, idx) => {
    const el = document.createElement('option');
    el.value = `${opt.year}-${opt.month}`;
    el.textContent = opt.label;
    if (idx === 0) {
      el.selected = true;
      selectedYear = opt.year;
      selectedMonth = opt.month;
    }
    select.appendChild(el);
  });

  select.addEventListener('change', () => {
    const [y, m] = select.value.split('-');
    selectedYear = parseInt(y, 10);
    selectedMonth = parseInt(m, 10);
    loadTeacherDashboardData();
  });
}

function loadTeacherDashboardData() {
  if (currentTeacher && currentTeacher.id && typeof API !== 'undefined' && API.getUserById) {
    const fresh = API.getUserById(currentTeacher.id);
    if (fresh) currentTeacher = { ...currentTeacher, ...fresh };
  }
  const reports = API.getReports({ teacherId: currentTeacher.id });
  if (typeof API !== 'undefined' && typeof API.applyTeacherScheduleToReport === 'function') {
    reports.forEach(r => {
      if (r && (r.status === 'draft' || r.status === 'returned')) {
        if (API.applyTeacherScheduleToReport(r, currentTeacher)) {
          API.saveReportLocally(r);
        }
      }
    });
  }
  renderHistoryTable(reports);
  renderActiveMonthStatus(reports);
  renderFeedbackBanner(reports);
  updateYearlyPrepSummaryBanner();
}

function renderActiveMonthStatus(reports) {
  const monthMatches = reports.filter(r => Number(r.year) === selectedYear && Number(r.month) === selectedMonth);
  const currentMonthReport = (typeof API !== 'undefined' && typeof API.pickPrimaryMonthlyReport === 'function')
    ? API.pickPrimaryMonthlyReport(monthMatches)
    : monthMatches[0];
  const pillContainer = document.getElementById('current-month-status-pill');
  const btnOpen = document.getElementById('btn-open-report-form');

  const activeReportsEl = document.getElementById('stat-active-reports');
  if (activeReportsEl) {
    activeReportsEl.textContent = reports.length;
  }

  if (currentMonthReport) {
    const st = (typeof API !== 'undefined' && typeof API.getReportStatusInfo === 'function')
      ? API.getReportStatusInfo(currentMonthReport)
      : (REPORT_STATUSES[currentMonthReport.status] || { label: currentMonthReport.status, badgeClass: 'badge-draft' });
    pillContainer.innerHTML = `<span class="badge ${st.badgeClass}"><span class="badge-dot"></span> סטטוס לחודש זה: ${st.label}</span>`;
    btnOpen.innerHTML = currentMonthReport.status === 'draft' || currentMonthReport.status === 'returned'
      ? '<span>✏️ המשך עריכת דוח שעות</span>'
      : '<span>👁️ צפייה בדוח שעות שהוגש</span>';

    // Delete draft button in month selector bar
    const btnDeleteMonthDraft = document.getElementById('btn-delete-selected-month-draft');
    if (btnDeleteMonthDraft) {
      if (currentMonthReport.status === 'draft') {
        btnDeleteMonthDraft.style.display = 'inline-flex';
        btnDeleteMonthDraft.onclick = () => promptDeleteDraft(currentMonthReport.id);
      } else {
        btnDeleteMonthDraft.style.display = 'none';
      }
    }

    // Principal backup link button in month selector bar
    const btnSharePrincipalLink = document.getElementById('btn-share-principal-link');
    if (btnSharePrincipalLink) {
      if (currentMonthReport.status === 'pending_principal') {
        btnSharePrincipalLink.style.display = 'inline-flex';
        btnSharePrincipalLink.onclick = () => openPrincipalEmailDispatchModal(currentMonthReport);
      } else {
        btnSharePrincipalLink.style.display = 'none';
      }
    }

    // Stats
    const otEl = document.getElementById('stat-overtime-hours');
    const abEl = document.getElementById('stat-absence-hours');
    if (otEl) otEl.textContent = currentMonthReport.totalOvertimeHours || 0;
    if (abEl) abEl.textContent = currentMonthReport.totalAbsenceHours || 0;
  } else {
    pillContainer.innerHTML = `<span class="badge badge-draft"><span class="badge-dot"></span> טרם נפתח דיווח לחודש זה</span>`;
    btnOpen.innerHTML = '<span>➕ פתיחת דוח שעות חדש</span>';

    const btnDeleteMonthDraft = document.getElementById('btn-delete-selected-month-draft');
    if (btnDeleteMonthDraft) {
      btnDeleteMonthDraft.style.display = 'none';
    }

    const btnSharePrincipalLink = document.getElementById('btn-share-principal-link');
    if (btnSharePrincipalLink) {
      btnSharePrincipalLink.style.display = 'none';
    }

    const otEl = document.getElementById('stat-overtime-hours');
    const abEl = document.getElementById('stat-absence-hours');
    if (otEl) otEl.textContent = '-';
    if (abEl) abEl.textContent = '-';
  }
}

function renderFeedbackBanner(reports) {
  const feedbackContainer = document.getElementById('teacher-feedback-container');
  feedbackContainer.innerHTML = '';

  const returnedReport = reports.find(r => r.status === 'returned');
  const editedReport = reports.find(r => r.status === 'supervisor_edited');
  const pendingPrincipalReport = reports.find(r => r.status === 'pending_principal');

  if (pendingPrincipalReport) {
    const monthName = HEBREW_MONTHS_NAME[pendingPrincipalReport.month - 1] || pendingPrincipalReport.month;
    feedbackContainer.innerHTML += `
      <div class="banner-alert banner-info animate-fade-in mb-2">
        <div class="banner-alert-icon">🔗</div>
        <div class="banner-alert-content">
          <div class="banner-alert-title">דוח שעות חודש ${monthName} ${pendingPrincipalReport.year} ממתין לאישור מנהל/ת בית הספר:</div>
          <div>הדוח ננעל והוגש. לצורך אישור הדוח יש לשלוח למנהל/ת את הקישור הישיר לחתימה. <button type="button" class="btn btn-outline-primary btn-sm" style="margin-right:8px;" onclick="openPrincipalEmailDispatchModalById('${pendingPrincipalReport.id}')">🔗 הצג והעתק קישור למנהל/ת</button></div>
        </div>
      </div>
    `;
  }

  if (returnedReport) {
    const isFromSupervisor = typeof API !== 'undefined' && typeof API.isReturnedBySupervisor === 'function' && API.isReturnedBySupervisor(returnedReport);
    const remark = returnedReport.supervisorRemarks || returnedReport.principalRemarks || 'נא לבדוק את פירוט השעות ולתקן בהתאם.';
    feedbackContainer.innerHTML += `
      <div class="banner-alert banner-danger animate-fade-in">
        <div class="banner-alert-icon">⚠️</div>
        <div class="banner-alert-content">
          <div class="banner-alert-title">דוח חודש ${returnedReport.month}/${returnedReport.year} הוחזר לתיקונך${isFromSupervisor ? ' ע"י המנחה' : ''}:</div>
          <div><strong>הערות הבודק:</strong> "${remark}"</div>
          ${isFromSupervisor ? '<div style="margin-top:4px; font-size:0.875rem;">לאחר התיקון וההגשה, הדוח יעבור ישירות לאישור המנחה (ללא צורך באישור מנהל/ת מחדש).</div>' : ''}
          <button class="btn btn-danger btn-sm mt-1" onclick="openReportModal(${returnedReport.year}, ${returnedReport.month})">
            פתח דוח לתיקון מיידי ↩️
          </button>
        </div>
      </div>
    `;
  }

  if (editedReport) {
    feedbackContainer.innerHTML += `
      <div class="banner-alert banner-warning animate-fade-in">
        <div class="banner-alert-icon">ℹ️</div>
        <div class="banner-alert-content">
          <div class="banner-alert-title">שים לב: המנחה המחוזי ביצע שינויים ישירים בדוח חודש ${editedReport.month}/${editedReport.year}:</div>
          <div><strong>הערת מנחה:</strong> ${editedReport.supervisorRemarks || 'עודכנו שעות שדה בהתאם לתקן.'}</div>
          <div class="mt-1">
            <button class="btn btn-secondary btn-sm" onclick="openReportModal(${editedReport.year}, ${editedReport.month})">
              צפה בשינויים המסומנים באדום 🔍
            </button>
          </div>
        </div>
      </div>
    `;
  }
}

function renderHistoryTable(reports) {
  const tbody = document.getElementById('history-reports-tbody');
  tbody.innerHTML = '';

  if (reports.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted p-3">טרם הוגשו דוחות שעות</td></tr>`;
    return;
  }

  // Sort by year and month descending
  const sorted = [...reports].sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    return b.month - a.month;
  });

  sorted.forEach(r => {
    const tr = document.createElement('tr');
    const st = (typeof API !== 'undefined' && typeof API.getReportStatusInfo === 'function')
      ? API.getReportStatusInfo(r)
      : (REPORT_STATUSES[r.status] || { label: r.status, badgeClass: 'badge-draft' });

    let sigCell = '<span class="text-muted">—</span>';
    const sig = r.signatureId || r.digitalSignatureId;
    if (sig) {
      sigCell = `<a href="verify.html?sig=${encodeURIComponent(sig)}" target="_blank" class="signature-badge" title="לחץ לאימות תעודה דיגיטלית">
        <span>🛡️</span>
        <span>${sig}</span>
      </a>`;
    }

    let remarksCell = '<span class="text-muted">—</span>';
    if (r.supervisorRemarks) {
      remarksCell = `<span class="badge badge-warning" title="${escapeHtml(r.supervisorRemarks)}">הערת מנחה</span>`;
    } else if (r.principalRemarks) {
      remarksCell = `<span class="badge badge-warning" title="${escapeHtml(r.principalRemarks)}">הערת מנהל/ת</span>`;
    }

    const isSupervisorApproved = API.isReportSupervisorApproved(r);

    const isApproved = API.isReportSupervisorApproved(r);
    const canDelete = r.status === 'draft';
    const isPendingPrincipal = r.status === 'pending_principal';
    const actionButtons = `
      <div style="display:inline-flex; gap:6px; align-items:center; justify-content:center; flex-wrap:wrap;">
        <button class="btn btn-secondary btn-sm" onclick="openReportModal(${r.year}, ${r.month})">
          ${r.status === 'draft' || r.status === 'returned' ? '✏️ עריכה' : '👁️ צפייה'}
        </button>
        ${isPendingPrincipal ? `
          <button class="btn btn-outline-primary btn-sm" onclick="openPrincipalEmailDispatchModalById('${r.id}')" title="העתקת ושליחת קישור למנהל/ת לאישור הדוח">
            <span>🔗 קישור למנהל</span>
          </button>
        ` : ''}
        ${canDelete ? `
          <button class="btn btn-outline-danger btn-sm" onclick="promptDeleteDraft('${r.id}')" title="מחיקת טיוטת דוח לצמיתות">
            <span>🗑️ מחיקה</span>
          </button>
        ` : ''}
        ${isApproved ? `
          <button class="btn btn-outline-primary btn-sm" onclick="downloadReportPDF('${r.id}')" title="הורדת דוח מאושר בקובץ PDF">
            <span>📄 PDF</span>
          </button>
        ` : ''}
      </div>
    `;

    tr.innerHTML = `
      <td><strong>${HEBREW_MONTHS_NAME[r.month - 1] || r.month} ${r.year}</strong></td>
      <td><span class="badge ${st.badgeClass}"><span class="badge-dot"></span> ${st.label}</span></td>
      <td>${r.submittedAt ? r.submittedAt.slice(0, 10) : '<span class="text-muted">טיוטה</span>'}</td>
      <td><strong style="color:var(--primary); font-size:1.05rem;">${r.totalOvertimeHours || 0} שעות</strong></td>
      <td>${r.totalAbsenceHours || 0} שעות</td>
      <td>${sigCell}</td>
      <td>${remarksCell}</td>
      <td style="text-align: center;">
        ${actionButtons}
      </td>
    `;
    tbody.appendChild(tr);
  });
}

// ==========================================================================
// Monthly Report Grid & Modal Logic
// ==========================================================================
function setupReportFormHandlers() {
  document.getElementById('btn-open-report-form').addEventListener('click', () => {
    openReportModal(selectedYear, selectedMonth);
  });

  document.getElementById('btn-save-draft').addEventListener('click', () => {
    saveCurrentReportDraft(true);
  });

  document.getElementById('btn-submit-report').addEventListener('click', () => {
    submitCurrentReport();
  });

  // Setup file upload and drag-and-drop
  const fileInput = document.getElementById('file-upload-input');
  if (fileInput) {
    fileInput.addEventListener('change', (e) => {
      handleFileUpload(e.target.files);
      e.target.value = '';
    });
  }

  const dropzone = document.getElementById('file-dropzone');
  if (dropzone) {
    ['dragenter', 'dragover'].forEach(evtName => {
      dropzone.addEventListener(evtName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (currentActiveReport && (currentActiveReport.status === 'draft' || currentActiveReport.status === 'returned')) {
          dropzone.style.borderColor = 'var(--primary)';
          dropzone.style.background = '#eef6ff';
        }
      });
    });

    ['dragleave', 'drop'].forEach(evtName => {
      dropzone.addEventListener(evtName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.style.borderColor = '';
        dropzone.style.background = '';
      });
    });

    dropzone.addEventListener('drop', (e) => {
      if (!currentActiveReport || (currentActiveReport.status !== 'draft' && currentActiveReport.status !== 'returned')) {
        return;
      }
      const droppedFiles = e.dataTransfer ? e.dataTransfer.files : null;
      if (droppedFiles && droppedFiles.length > 0) {
        handleFileUpload(droppedFiles);
      }
    });
  }
}

function checkReportSubmissionEligibility(year, month, checkDate = new Date()) {
  const y = parseInt(year, 10);
  const m = parseInt(month, 10);
  const currentYear = checkDate.getFullYear();
  const currentMonth = checkDate.getMonth() + 1;
  const currentDay = checkDate.getDate();

  let latestYear = currentYear;
  let latestMonth = currentMonth;
  if (currentDay < 5) {
    latestMonth -= 1;
    if (latestMonth < 1) {
      latestMonth = 12;
      latestYear -= 1;
    }
  }

  if (y > latestYear || (y === latestYear && m > latestMonth)) {
    const mName = (typeof HEBREW_MONTHS_NAME !== 'undefined' ? HEBREW_MONTHS_NAME[m - 1] : m);
    return {
      allowed: false,
      reason: `חודש ${mName} ${y} טרם נפתח למילוי. הדיווח לכל חודש נפתח ב-5 לאותו חודש.`
    };
  }

  return { allowed: true };
}

function openReportModal(year, month) {
  selectedYear = year;
  selectedMonth = month;

  if (currentTeacher && currentTeacher.id && typeof API !== 'undefined' && API.getUserById) {
    const freshTeacher = API.getUserById(currentTeacher.id);
    if (freshTeacher) {
      currentTeacher = { ...currentTeacher, ...freshTeacher };
    }
  }

  const matchingReports = API.getReports({ teacherId: currentTeacher.id, year, month });
  const existingReport = (typeof API.pickPrimaryMonthlyReport === 'function')
    ? API.pickPrimaryMonthlyReport(matchingReports)
    : matchingReports[0];

  if (existingReport) {
    currentActiveReport = JSON.parse(JSON.stringify(existingReport));
    currentActiveReport.attachments = Array.isArray(currentActiveReport.attachments) ? currentActiveReport.attachments : [];
    if (
      (currentActiveReport.status === 'draft' || currentActiveReport.status === 'returned') &&
      typeof API.applyTeacherScheduleToReport === 'function'
    ) {
      if (API.applyTeacherScheduleToReport(currentActiveReport, currentTeacher)) {
        API.saveReport(currentActiveReport);
      }
    }
  } else {
    // Generate new draft
    const generatedDays = generateSampleDaysData(
      year,
      month,
      currentTeacher.weeklySchedule || { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 },
      currentTeacher.fieldDays || [2, 4],
      [],
      currentTeacher.scheduleNotes || {}
    );

    currentActiveReport = {
      id: `REP-${year}-${String(month).padStart(2, '0')}-${Date.now().toString().slice(-4)}`,
      teacherId: currentTeacher.id,
      teacherName: currentTeacher.name,
      schoolName: currentTeacher.schoolName,
      schoolCode: currentTeacher.schoolCode,
      district: currentTeacher.district,
      municipality: currentTeacher.municipality,
      supervisorName: currentTeacher.supervisorName,
      principalName: currentTeacher.principalName,
      principalEmail: currentTeacher.principalEmail || currentTeacher.principal_email || '',
      principalToken: currentTeacher.principalToken || (currentTeacher.schoolCode ? 'PRINCIPAL_TOKEN_' + currentTeacher.schoolCode : 'PRINCIPAL_TOKEN_SCHOOL'),
      year: year,
      month: month,
      status: 'draft',
      daysData: generatedDays,
      attachments: []
    };
  }
  if (typeof window !== 'undefined') window.currentActiveReport = currentActiveReport;

  document.getElementById('report-modal-title').textContent = `דוח שעות פעילות של"ח – ${HEBREW_MONTHS_NAME[month - 1]} ${year}`;

  const isReadOnly = currentActiveReport.status !== 'draft' && currentActiveReport.status !== 'returned';

  // Modal remarks banner
  const remarksBanner = document.getElementById('modal-remarks-banner');
  if (currentActiveReport.supervisorRemarks || currentActiveReport.principalRemarks) {
    remarksBanner.style.display = 'block';
    remarksBanner.className = 'report-remarks-card';
    remarksBanner.innerHTML = `
      <div style="font-weight:700; color:#856404; margin-bottom:4px;">הערות מגורם מאשר:</div>
      <div>${currentActiveReport.supervisorRemarks || currentActiveReport.principalRemarks}</div>
    `;
  } else {
    remarksBanner.style.display = 'none';
  }

  // Buttons state
  const btnSaveDraft = document.getElementById('btn-save-draft');
  const btnSubmit = document.getElementById('btn-submit-report');
  const btnModalPdf = document.getElementById('btn-download-modal-pdf');
  const submissionNoteEl = document.getElementById('submission-eligibility-note');

  const eligibility = checkReportSubmissionEligibility(year, month);

  const isDirectToSupervisor = typeof API !== 'undefined' && typeof API.isReturnedBySupervisor === 'function' && API.isReturnedBySupervisor(currentActiveReport);

  if (isReadOnly) {
    btnSaveDraft.style.display = 'none';
    btnSubmit.style.display = 'none';
    if (submissionNoteEl) submissionNoteEl.style.display = 'none';
  } else {
    btnSaveDraft.style.display = 'inline-flex';
    btnSubmit.style.display = 'inline-flex';
    btnSubmit.innerHTML = isDirectToSupervisor
      ? '<span>🚀 הגשת דוח מתוקן לאישור מנחה</span>'
      : '<span>🚀 הגשת דוח לאישור מנהל/ת</span>';

    if (submissionNoteEl) {
      if (!eligibility.allowed) {
        submissionNoteEl.style.display = 'block';
        submissionNoteEl.innerHTML = `ℹ️ <strong>שימו לב:</strong> ${eligibility.reason}`;
        btnSubmit.title = eligibility.reason;
      } else if (isDirectToSupervisor) {
        submissionNoteEl.style.display = 'block';
        submissionNoteEl.innerHTML = 'ℹ️ <strong>שימו לב:</strong> דוח זה הוחזר לתיקון מהמנחה – לאחר ההגשה הדוח יעבור ישירות לאישור המנחה ולא יידרש אישור מנהל/ת מחדש.';
        btnSubmit.removeAttribute('title');
      } else {
        submissionNoteEl.style.display = 'none';
        btnSubmit.removeAttribute('title');
      }
    }
  }

  // Show PDF download button in modal if report is approved by supervisor
  if (btnModalPdf) {
    const isApproved = API.isReportSupervisorApproved(currentActiveReport);
    if (isApproved && currentActiveReport.id) {
      btnModalPdf.style.display = 'inline-flex';
      btnModalPdf.onclick = () => downloadReportPDF(currentActiveReport.id);
    } else {
      btnModalPdf.style.display = 'none';
    }
  }

  // Show delete draft button only when report is in draft status
  const btnDeleteModalDraft = document.getElementById('btn-delete-modal-draft');
  if (btnDeleteModalDraft) {
    if (currentActiveReport && currentActiveReport.status === 'draft') {
      btnDeleteModalDraft.style.display = 'inline-flex';
    } else {
      btnDeleteModalDraft.style.display = 'none';
    }
  }

  // Show principal backup link button in modal if report is pending principal approval
  const btnModalShareLink = document.getElementById('btn-modal-share-principal-link');
  if (btnModalShareLink) {
    if (currentActiveReport && currentActiveReport.status === 'pending_principal') {
      btnModalShareLink.style.display = 'inline-flex';
      btnModalShareLink.onclick = () => openPrincipalEmailDispatchModal(currentActiveReport);
    } else {
      btnModalShareLink.style.display = 'none';
    }
  }

  renderReportGrid(currentActiveReport, isReadOnly);
  renderAttachmentsList(currentActiveReport, isReadOnly);
  calculateGridTotals();

  // Start 30s auto-save timer
  clearInterval(autoSaveInterval);
  if (!isReadOnly) {
    autoSaveInterval = setInterval(() => {
      saveCurrentReportDraft(false);
    }, 30000);
  }

  openModal('monthly-report-modal');
}

function extractDayOvertimeFields(day) {
  if (!day) {
    return { reason1: '', reason2: '', hours1: 0, hours2: 0, hasTwoReasons: false, totalOvertime: 0 };
  }
  let reason1 = day.overtimeReason1 !== undefined ? String(day.overtimeReason1 || '').trim() : '';
  let reason2 = day.overtimeReason2 !== undefined ? String(day.overtimeReason2 || '').trim() : '';

  if (day.overtimeReason1 === undefined && day.overtimeReason) {
    const rawReason = String(day.overtimeReason).trim();
    if (rawReason.includes(' + ')) {
      const parts = rawReason.split(/\s*\+\s*/);
      reason1 = (parts[0] || '').trim();
      reason2 = (parts[1] || '').trim();
    } else {
      reason1 = rawReason;
      reason2 = '';
    }
  }

  const hasTwoReasons = Boolean(reason1 && reason2);
  let hours1 = 0;
  let hours2 = 0;

  const isSupOtEdited = day.supervisorEditedOvertime !== undefined
    ? Boolean(day.supervisorEditedOvertime)
    : (Boolean(day.supervisorEdited) && !day.supervisorEditedDescription);

  if (isSupOtEdited && day.overtimeHours !== undefined && day.overtimeHours !== null && day.overtimeHours !== '') {
    hours1 = Math.round(Number(day.overtimeHours) || 0);
    hours2 = 0;
  } else if (day.overtimeHours1 !== undefined && day.overtimeHours1 !== null && day.overtimeHours1 !== '') {
    hours1 = Math.round(Number(day.overtimeHours1) || 0);
  } else if (day.overtimeHours !== undefined && day.overtimeHours !== null && day.overtimeHours !== '') {
    hours1 = Math.round(Number(day.overtimeHours) || 0);
  }

  if (!isSupOtEdited && hasTwoReasons && day.overtimeHours2 !== undefined && day.overtimeHours2 !== null && day.overtimeHours2 !== '') {
    hours2 = Math.round(Number(day.overtimeHours2) || 0);
  }

  const totalOvertime = hasTwoReasons ? (hours1 + hours2) : hours1;
  return { reason1, reason2, hours1, hours2, hasTwoReasons, totalOvertime };
}

function hasHighThresholdOvertimeReason(day) {
  if (!day) return false;
  const highReasons = ['גיחה', 'מסע', 'יום שדה ארוך'];
  const r = String(day.overtimeReason || '').trim();
  const r1 = String(day.overtimeReason1 || '').trim();
  const r2 = String(day.overtimeReason2 || '').trim();
  if (highReasons.includes(r) || highReasons.includes(r1) || highReasons.includes(r2)) {
    return true;
  }
  return highReasons.some(hr => r.includes(hr));
}

function isDailyHoursExceeded(day) {
  if (!day) return false;
  const fixed = parseFloat(day.fixedHours || 0);
  const overtime = parseFloat(day.overtimeHours || 0);
  const total = fixed + overtime;

  // סייג לכלל זה: אם נבחר בסיבת שעות נוספות "גיחה" או "מסע" או "יום שדה ארוך", סף השעות הוא 14 (התראה מעל 14)
  if (hasHighThresholdOvertimeReason(day)) {
    return total > 14;
  }

  // עבור יתר הסיבות, סף השעות הוא 10
  return total > 10;
}

function updateDayThresholdWarning(idx) {
  const rep = currentActiveReport || (typeof window !== 'undefined' ? window.currentActiveReport : null);
  if (!rep || !rep.daysData || !rep.daysData[idx]) return;
  const day = rep.daysData[idx];
  const isExceeded = isDailyHoursExceeded(day);

  const row = document.querySelector(`#report-grid-tbody tr[data-day-idx="${idx}"]`);
  if (!row) return;

  const inputOt = row.querySelector('.input-overtime');
  const inputOt2 = row.querySelector('.input-overtime-2');
  const container = row.querySelector('.overtime-inputs-container') || (inputOt ? inputOt.parentElement : null);
  const existingNotice = row.querySelector('.hours-exceeded-badge');

  if (isExceeded) {
    if (inputOt) inputOt.classList.add('cell-overtime-exceeded');
    if (inputOt2) inputOt2.classList.add('cell-overtime-exceeded');
    const thresholdLimit = hasHighThresholdOvertimeReason(day) ? '14' : '10';
    if (!existingNotice) {
      if (container) {
        const badge = document.createElement('div');
        badge.className = 'hours-exceeded-badge';
        badge.innerHTML = `⚠️ חריגה מעל ${thresholdLimit} ש'`;
        container.appendChild(badge);
      }
    } else {
      existingNotice.innerHTML = `⚠️ חריגה מעל ${thresholdLimit} ש'`;
    }
  } else {
    if (inputOt) inputOt.classList.remove('cell-overtime-exceeded');
    if (inputOt2) inputOt2.classList.remove('cell-overtime-exceeded');
    if (existingNotice) existingNotice.remove();
  }
}

function syncDayOvertimeUI(dayIdx) {
  const rep = currentActiveReport || (typeof window !== 'undefined' ? window.currentActiveReport : null);
  if (!rep || !rep.daysData || !rep.daysData[dayIdx]) return;
  const day = rep.daysData[dayIdx];
  const row = document.querySelector(`#report-grid-tbody tr[data-day-idx="${dayIdx}"]`);
  if (!row) return;

  const sel1 = row.querySelector('.select-overtime-reason');
  const sel2 = row.querySelector('.select-overtime-reason-2');
  const reason2Wrapper = row.querySelector('.overtime-reason-2-wrapper');
  const btnAddReason2 = row.querySelector('.btn-add-second-reason');
  const inp1 = row.querySelector('.input-overtime');
  const inp2 = row.querySelector('.input-overtime-2');
  const box2Wrapper = row.querySelector('.overtime-box-2-wrapper');

  let r1 = sel1 ? sel1.value.trim() : String(day.overtimeReason1 || '').trim();
  let r2 = sel2 ? sel2.value.trim() : String(day.overtimeReason2 || '').trim();

  // If reason 1 was cleared while reason 2 has a value, promote reason 2 to reason 1
  if (!r1 && r2) {
    r1 = r2;
    r2 = '';
    if (sel1) sel1.value = r1;
    if (sel2) sel2.value = '';
    if (inp1 && inp2) {
      inp1.value = inp2.value;
      inp2.value = '';
    }
  }

  const hasTwoReasons = Boolean(r1 && r2);
  const showSecondReasonSelect = Boolean(r1 || r2 || (reason2Wrapper && reason2Wrapper.dataset.forceOpen === 'true'));

  if (reason2Wrapper) {
    reason2Wrapper.style.display = showSecondReasonSelect ? 'block' : 'none';
  }
  if (btnAddReason2) {
    btnAddReason2.style.display = showSecondReasonSelect ? 'none' : 'inline-flex';
  }

  // Show 2nd overtime hours box ONLY when 2 reasons are selected
  if (box2Wrapper) {
    box2Wrapper.style.display = hasTwoReasons ? 'block' : 'none';
  }

  if (!hasTwoReasons && inp2) {
    inp2.value = '';
    day.overtimeHours2 = 0;
  }

  const h1 = (inp1 && inp1.value !== '') ? Math.round(parseFloat(inp1.value) || 0) : 0;
  const h2 = (hasTwoReasons && inp2 && inp2.value !== '') ? Math.round(parseFloat(inp2.value) || 0) : 0;

  day.overtimeReason1 = r1;
  day.overtimeReason2 = hasTwoReasons ? r2 : '';
  day.overtimeReason = hasTwoReasons ? `${r1} + ${r2}` : r1;
  day.overtimeHours1 = h1;
  day.overtimeHours2 = h2;
  day.overtimeHours = hasTwoReasons ? (h1 + h2) : h1;

  if (inp1) {
    inp1.placeholder = hasTwoReasons ? 'שעות (1)' : '0';
    inp1.title = hasTwoReasons ? `שעות נוספות עבור: ${r1}` : 'שעות נוספות';
  }
  if (inp2) {
    inp2.placeholder = 'שעות (2)';
    inp2.title = hasTwoReasons ? `שעות נוספות עבור: ${r2}` : 'שעות נוספות (סיבה 2)';
  }

  updateDayThresholdWarning(dayIdx);
  calculateGridTotals();
}

function renderReportGrid(report, isReadOnly) {
  const tbody = document.getElementById('report-grid-tbody');
  tbody.innerHTML = '';

  report.daysData.forEach((day, idx) => {
    const tr = document.createElement('tr');
    tr.setAttribute('data-day-idx', idx);
    const dayNum = day.dayOfMonth || day.day_number || 1;
    const vac = (typeof API !== 'undefined' && API.getMoEVacationInfo)
      ? API.getMoEVacationInfo(report.year, report.month, dayNum)
      : { isHoliday: day.isHoliday, name: day.holidayName };
    const isHoliday = vac.isHoliday || day.isHoliday;
    const holidayName = vac.name || day.holidayName;

    if (isHoliday) tr.classList.add('row-holiday');
    if (day.isFieldDay) tr.classList.add('row-field-day');

    let dayTags = '';
    if (isHoliday) {
      dayTags += `<span class="holiday-tag" title="${escapeHtml(holidayName || '')}">🌿 ${escapeHtml(holidayName || 'חג/חופשה')}</span>`;
    }
    if (day.isFieldDay) {
      dayTags += `<span class="field-day-tag">🌾 יום שדה</span>`;
    }

    const otFields = extractDayOvertimeFields(day);
    day.overtimeReason1 = otFields.reason1;
    day.overtimeReason2 = otFields.reason2;
    day.overtimeReason = otFields.hasTwoReasons ? `${otFields.reason1} + ${otFields.reason2}` : otFields.reason1;
    day.overtimeHours1 = otFields.hours1;
    day.overtimeHours2 = otFields.hours2;
    day.overtimeHours = otFields.totalOvertime;

    const isExceeded = isDailyHoursExceeded(day);
    const thresholdLimit = hasHighThresholdOvertimeReason(day) ? '14' : '10';
    const showSecondReasonSelect = Boolean(otFields.reason1 || otFields.reason2);

    tr.innerHTML = `
      <td style="text-align:center; font-weight:700;">${day.dayOfMonth}</td>
      <td>
        <div style="font-weight:600;">${day.dayName}</div>
        <div>${dayTags}</div>
      </td>
      <td style="text-align:center;">
        <input 
          type="text" 
          class="cell-input cell-readonly" 
          value="${day.fixedHours || 0}" 
          readonly 
          title="שעות קבועות ממערכת השעות השבועית"
        >
      </td>
      <td>
        <input 
          type="number" 
          step="0.5" 
          min="0" 
          max="24"
          class="cell-input input-absence" 
          data-day-idx="${idx}"
          value="${day.absenceHours || ''}" 
          placeholder="0"
          ${isReadOnly ? 'disabled' : ''}
        >
      </td>
      <td>
        <select 
          class="cell-input select-absence-reason" 
          data-day-idx="${idx}"
          ${isReadOnly ? 'disabled' : ''}
        >
          <option value="">-- בחר סיבה --</option>
          ${absenceReasonsList.map(r => `<option value="${escapeHtml(r)}" ${day.absenceReason === r ? 'selected' : ''}>${escapeHtml(r)}</option>`).join('')}
        </select>
      </td>
      <td>
        <div class="overtime-inputs-container" style="display:flex; flex-direction:column; gap:4px; position:relative;">
          <div class="overtime-box-1-wrapper" style="position:relative;">
            <input 
              type="number" 
              step="1" 
              min="0" 
              max="24" 
              class="cell-input input-overtime ${isExceeded ? 'cell-overtime-exceeded' : ''}" 
              data-day-idx="${idx}" 
              value="${otFields.hours1 > 0 ? otFields.hours1 : ''}" 
              placeholder="${otFields.hasTwoReasons ? 'שעות (1)' : '0'}" 
              title="${escapeHtml(otFields.hasTwoReasons ? `שעות נוספות עבור: ${otFields.reason1}` : 'שעות נוספות')}"
              ${isReadOnly ? 'disabled' : ''}
            >
          </div>
          <div class="overtime-box-2-wrapper" data-day-idx="${idx}" style="display:${otFields.hasTwoReasons ? 'block' : 'none'}; position:relative;">
            <input 
              type="number" 
              step="1" 
              min="0" 
              max="24" 
              class="cell-input input-overtime-2 ${isExceeded ? 'cell-overtime-exceeded' : ''}" 
              data-day-idx="${idx}" 
              value="${otFields.hours2 > 0 ? otFields.hours2 : ''}" 
              placeholder="שעות (2)" 
              title="${escapeHtml(otFields.hasTwoReasons ? `שעות נוספות עבור: ${otFields.reason2}` : 'שעות נוספות (סיבה 2)')}"
              ${isReadOnly ? 'disabled' : ''}
            >
          </div>
          ${isExceeded ? `<div class="hours-exceeded-badge">⚠️ חריגה מעל ${thresholdLimit} ש'</div>` : ''}
        </div>
      </td>
      <td>
        <div class="overtime-reasons-container" style="display:flex; flex-direction:column; gap:4px;">
          <select 
              class="cell-input select-overtime-reason" 
              data-day-idx="${idx}"
              ${isReadOnly ? 'disabled' : ''}
          >
            <option value="">-- בחר סיבה --</option>
            ${overtimeReasonsList.map(r => `<option value="${escapeHtml(r)}" ${otFields.reason1 === r ? 'selected' : ''}>${escapeHtml(r)}</option>`).join('')}
          </select>
          ${!isReadOnly ? `
            <button type="button" class="btn-add-second-reason" data-day-idx="${idx}" style="display:${showSecondReasonSelect ? 'none' : 'inline-flex'}; align-items:center; justify-content:center; gap:2px; font-size:0.7rem; color:var(--primary); background:transparent; border:1px dashed var(--outline); border-radius:4px; padding:1px 4px; cursor:pointer;" title="בחירת סיבה שנייה לשעות נוספות (עד 2 סיבות)">
              + סיבה שנייה
            </button>
          ` : ''}
          <div class="overtime-reason-2-wrapper" data-day-idx="${idx}" style="display:${showSecondReasonSelect ? 'block' : 'none'};">
            <select 
                class="cell-input select-overtime-reason-2" 
                data-day-idx="${idx}"
                ${isReadOnly ? 'disabled' : ''}
            >
              <option value="">-- סיבה שנייה (אופציונלי) --</option>
              ${overtimeReasonsList.map(r => `<option value="${escapeHtml(r)}" ${otFields.reason2 === r ? 'selected' : ''}>${escapeHtml(r)}</option>`).join('')}
            </select>
          </div>
        </div>
      </td>
      <td>
        <input 
          type="text" 
          class="cell-input input-grade-class" 
          data-day-idx="${idx}"
          value="${escapeHtml(day.gradeClass || '')}" 
          placeholder="לדוגמה: י'2"
          ${isReadOnly ? 'disabled' : ''}
        >
      </td>
      <td>
        <input 
          type="text" 
          class="cell-input input-description" 
          data-day-idx="${idx}"
          value="${escapeHtml(day.description || '')}" 
          placeholder="פירוט הפעילות..."
          ${isReadOnly ? 'disabled' : ''}
        >
      </td>
    `;
    tbody.appendChild(tr);
  });

  // Attach live calculation events
  if (!isReadOnly) {
    const addReasonBtns = tbody.querySelectorAll('.btn-add-second-reason');
    addReasonBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const dayIdx = parseInt(e.currentTarget.getAttribute('data-day-idx'), 10);
        if (isNaN(dayIdx)) return;
        const row = tbody.querySelector(`tr[data-day-idx="${dayIdx}"]`);
        const reason2Wrapper = row ? row.querySelector('.overtime-reason-2-wrapper') : null;
        if (reason2Wrapper) {
          reason2Wrapper.dataset.forceOpen = 'true';
        }
        syncDayOvertimeUI(dayIdx);
      });
    });

    const inputs = tbody.querySelectorAll('input, select');
    inputs.forEach(input => {
      const handleLiveChange = (e) => {
        const el = e.target;
        const dayIdx = parseInt(el.getAttribute('data-day-idx'), 10);
        if (isNaN(dayIdx)) return;

        if (el.classList.contains('input-absence')) {
          currentActiveReport.daysData[dayIdx].absenceHours = parseFloat(el.value) || 0;
          calculateGridTotals();
        } else if (el.classList.contains('select-absence-reason')) {
          currentActiveReport.daysData[dayIdx].absenceReason = el.value;
          calculateGridTotals();
        } else if (el.classList.contains('input-overtime') || el.classList.contains('input-overtime-2')) {
          // Rule: Only whole hours allowed, no half hours
          let raw = el.value.replace(/[^\d]/g, '');
          if (raw !== el.value) {
            el.value = raw;
          }
          syncDayOvertimeUI(dayIdx);
        } else if (el.classList.contains('select-overtime-reason') || el.classList.contains('select-overtime-reason-2')) {
          syncDayOvertimeUI(dayIdx);
        } else if (el.classList.contains('input-grade-class')) {
          currentActiveReport.daysData[dayIdx].gradeClass = el.value;
        } else if (el.classList.contains('input-description')) {
          currentActiveReport.daysData[dayIdx].description = el.value;
        }
      };

      input.addEventListener('input', handleLiveChange);
      if (input.classList.contains('input-overtime') || input.classList.contains('input-overtime-2')) {
        // Prevent typing decimal point or comma
        input.addEventListener('keydown', (e) => {
          if (e.key === '.' || e.key === ',') {
            e.preventDefault();
          }
        });
        input.addEventListener('change', (e) => {
          const dayIdx = parseInt(e.target.getAttribute('data-day-idx'), 10);
          if (isNaN(dayIdx)) return;
          let val = Math.round(parseFloat(e.target.value) || 0);
          if (val < 0) val = 0;
          e.target.value = val > 0 ? val : (e.target.value === '0' ? '0' : '');
          syncDayOvertimeUI(dayIdx);
        });
      }
      if (input.tagName === 'SELECT') {
        input.addEventListener('change', handleLiveChange);
      }
    });
  }
}

function updateYearlyPrepSummaryBanner() {
  if (typeof API === 'undefined' || typeof API.getTeacherYearlyPrepHoursSummary !== 'function') return;

  const rep = currentActiveReport || (typeof window !== 'undefined' ? window.currentActiveReport : null);
  const teacherId = (rep && rep.teacherId) || (currentTeacher && currentTeacher.id) || '';
  const refYear = (rep && rep.year) || selectedYear || new Date().getFullYear();
  const refMonth = (rep && rep.month) || selectedMonth || (new Date().getMonth() + 1);

  const summary = API.getTeacherYearlyPrepHoursSummary(teacherId, refYear, refMonth, rep);
  const bannerHtml = API.renderYearlyPrepHoursBannerHtml(summary);

  const modalBannerEl = document.getElementById('modal-yearly-prep-summary');
  if (modalBannerEl) {
    modalBannerEl.innerHTML = bannerHtml;
  }

  const dashBannerEl = document.getElementById('dashboard-yearly-prep-summary');
  if (dashBannerEl) {
    const dashSummary = API.getTeacherYearlyPrepHoursSummary(
      (currentTeacher && currentTeacher.id) || teacherId,
      selectedYear || refYear,
      selectedMonth || refMonth,
      rep
    );
    dashBannerEl.innerHTML = API.renderYearlyPrepHoursBannerHtml(dashSummary);
  }
}

function calculateGridTotals() {
  let totalAbsence = 0;
  let totalOvertime = 0;

  const rep = currentActiveReport || (typeof window !== 'undefined' ? window.currentActiveReport : null);
  if (rep && rep.daysData) {
    rep.daysData.forEach(d => {
      totalAbsence += parseFloat(d.absenceHours || 0);
      totalOvertime += Math.round(parseFloat(d.overtimeHours || 0));
    });
  }

  const abEl = document.getElementById('grid-total-absence');
  const otEl = document.getElementById('grid-total-overtime');
  if (abEl) abEl.textContent = totalAbsence.toFixed(1).replace('.0', '');
  if (otEl) otEl.textContent = String(Math.round(totalOvertime));

  updateYearlyPrepSummaryBanner();
}

let isUploadingAttachments = false;

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('שגיאה בקריאת הקובץ'));
    reader.readAsDataURL(file);
  });
}

async function handleFileUpload(files) {
  if (!files || files.length === 0 || !currentActiveReport) return;

  if (!currentActiveReport.id) {
    currentActiveReport.id = `REP-${currentActiveReport.year}-${String(currentActiveReport.month).padStart(2, '0')}-${Date.now().toString().slice(-4)}`;
  }

  isUploadingAttachments = true;
  const submitBtn = document.getElementById('btn-submit-report');
  if (submitBtn) submitBtn.disabled = true;

  let addedCount = 0;

  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.size > 10 * 1024 * 1024) {
        showToast(`הקובץ ${file.name} חורג ממגבלת 10MB`, 'error');
        continue;
      }

      const sizeStr = file.size > 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`;

      const uploadDateStr = new Date().toISOString().slice(0, 10);
      const dataUrl = await readFileAsDataUrl(file);

      const savedAtt = await API.uploadAttachment(currentActiveReport.id, {
        name: file.name,
        size: sizeStr,
        sizeBytes: file.size,
        type: file.type || 'application/pdf',
        uploadDate: uploadDateStr,
        dataUrl
      });

      currentActiveReport.attachments = currentActiveReport.attachments || [];
      currentActiveReport.attachments.push(savedAtt);
      addedCount++;
    }

    if (addedCount > 0) {
      if (typeof window !== 'undefined') window.currentActiveReport = currentActiveReport;
      renderAttachmentsList(currentActiveReport, false);
      saveCurrentReportDraft(false);
      showToast('הקבצים הועלו ונשמרו בדוח בהצלחה!', 'success');
    }
  } catch (err) {
    console.error('File upload error:', err);
    showToast('שגיאה בצירוף הקובץ לדוח', 'error');
  } finally {
    isUploadingAttachments = false;
    if (submitBtn && (currentActiveReport.status === 'draft' || currentActiveReport.status === 'returned')) {
      submitBtn.disabled = false;
    }
  }
}

function renderAttachmentsList(report, isReadOnly) {
  const container = document.getElementById('report-attachments-list');
  if (!container) return;
  container.innerHTML = '';

  const attachments = (report && Array.isArray(report.attachments)) ? report.attachments : [];
  if (attachments.length === 0) {
    container.innerHTML = `<span class="text-muted" style="font-size:0.8125rem;">לא צורפו נספחים לדוח זה</span>`;
    return;
  }

  const reportIdStr = String((report && report.id) || '').replace(/'/g, "\\'");

  attachments.forEach((att, idx) => {
    const item = document.createElement('div');
    item.className = 'attachment-item';
    const fileName = att.name || att.original_filename || 'נספח';
    const fileSize = att.size || '';
    const uploadDate = att.uploadDate || (att.uploaded_at ? String(att.uploaded_at).slice(0, 10) : '');

    item.innerHTML = `
      <div class="attachment-info" style="cursor:pointer;" onclick="openReportAttachment('${reportIdStr}', ${idx})" title="לחץ לפתיחת הקובץ">
        <span class="attachment-icon">📁</span>
        <div>
          <div class="attachment-name" style="color:var(--primary); text-decoration:underline;">${fileName}</div>
          <div class="attachment-size">${fileSize}${uploadDate ? ` • הועלה ב-${uploadDate}` : ''}</div>
        </div>
      </div>
      <div style="display:flex; gap:6px; align-items:center;">
        <button type="button" class="btn btn-secondary btn-sm" onclick="openReportAttachment('${reportIdStr}', ${idx})">
          👁️ צפה בקובץ
        </button>
        ${!isReadOnly ? `
          <button type="button" class="btn btn-outline-danger btn-sm" onclick="removeAttachment(${idx})">
            הסר
          </button>
        ` : `
          <span class="badge badge-approved">צורף</span>
        `}
      </div>
    `;
    container.appendChild(item);
  });
}

function removeAttachment(index) {
  if (currentActiveReport && Array.isArray(currentActiveReport.attachments)) {
    currentActiveReport.attachments.splice(index, 1);
    if (typeof window !== 'undefined') window.currentActiveReport = currentActiveReport;
    renderAttachmentsList(currentActiveReport, false);
    saveCurrentReportDraft(false);
  }
}

function closeTeacherReportModal() {
  clearInterval(autoSaveInterval);
  autoSaveInterval = null;
  if (typeof closeModal === 'function') {
    closeModal('monthly-report-modal');
  }
}
if (typeof window !== 'undefined') {
  window.closeTeacherReportModal = closeTeacherReportModal;
}

function saveCurrentReportDraft(showFeedback = true) {
  if (!currentActiveReport) return;

  // If this is a background auto-save tick and the report modal is no longer open, stop the timer
  if (!showFeedback && typeof document !== 'undefined') {
    const modalEl = document.getElementById('monthly-report-modal');
    const isModalOpen = modalEl && (modalEl.classList.contains('show') || modalEl.style.display === 'flex');
    if (!isModalOpen) {
      clearInterval(autoSaveInterval);
      autoSaveInterval = null;
      return;
    }
  }

  // Never allow draft saving / auto-save to overwrite a report that was already submitted or approved
  const editableStatuses = ['draft', 'returned'];
  const currentStatus = String(currentActiveReport.status || 'draft').toLowerCase();
  const latestStored = currentActiveReport.id && typeof API !== 'undefined' && typeof API.getReportById === 'function'
    ? API.getReportById(currentActiveReport.id)
    : null;
  const storedStatus = latestStored ? String(latestStored.status || '').toLowerCase() : '';

  if (!editableStatuses.includes(currentStatus) || (storedStatus && !editableStatuses.includes(storedStatus))) {
    clearInterval(autoSaveInterval);
    autoSaveInterval = null;
    if (showFeedback) {
      showToast('הדוח כבר הוגש או אושר ואינו ניתן לשמירה כטיוטה', 'info');
      loadTeacherDashboardData();
    }
    return;
  }

  // Enforce integer whole hours for overtime
  if (currentActiveReport.daysData) {
    currentActiveReport.daysData.forEach(d => {
      const hasTwo = Boolean((d.overtimeReason1 || '').trim() && (d.overtimeReason2 || '').trim());
      if (hasTwo) {
        d.overtimeHours1 = Math.round(Number(d.overtimeHours1) || 0);
        d.overtimeHours2 = Math.round(Number(d.overtimeHours2) || 0);
        d.overtimeHours = d.overtimeHours1 + d.overtimeHours2;
        d.overtimeReason = `${d.overtimeReason1.trim()} + ${d.overtimeReason2.trim()}`;
      } else {
        d.overtimeHours = d.overtimeHours !== undefined && d.overtimeHours !== null && d.overtimeHours !== ''
          ? Math.round(Number(d.overtimeHours) || 0)
          : 0;
        d.overtimeHours1 = d.overtimeHours;
        d.overtimeHours2 = 0;
      }
    });
  }

  const saved = API.saveReport(currentActiveReport);
  currentActiveReport.id = saved.id;
  if (typeof window !== 'undefined') window.currentActiveReport = currentActiveReport;

  const autoSaveText = document.getElementById('auto-save-text');
  if (autoSaveText) {
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}:${String(now.getSeconds()).padStart(2,'0')}`;
    autoSaveText.textContent = `נשמר אוטומטית ב-${timeStr}`;
  }

  if (showFeedback) {
    showToast('טיוטת הדוח נשמרה בהצלחה!', 'info');
    loadTeacherDashboardData();
  }
}

function submitCurrentReport() {
  if (isUploadingAttachments) {
    showToast('נא להמתין לסיום העלאת הקבצים המצורפים לפני הגשת הדוח', 'info');
    return;
  }

  if (currentActiveReport && currentActiveReport.year && currentActiveReport.month) {
    const elig = checkReportSubmissionEligibility(currentActiveReport.year, currentActiveReport.month);
    if (!elig.allowed) {
      showToast(elig.reason, 'error');
      return;
    }
  }

  // Enforce integer whole hours for overtime
  if (currentActiveReport && currentActiveReport.daysData) {
    currentActiveReport.daysData.forEach(d => {
      const hasTwo = Boolean((d.overtimeReason1 || '').trim() && (d.overtimeReason2 || '').trim());
      if (hasTwo) {
        d.overtimeHours1 = Math.round(Number(d.overtimeHours1) || 0);
        d.overtimeHours2 = Math.round(Number(d.overtimeHours2) || 0);
        d.overtimeHours = d.overtimeHours1 + d.overtimeHours2;
        d.overtimeReason = `${d.overtimeReason1.trim()} + ${d.overtimeReason2.trim()}`;
      } else {
        d.overtimeHours = d.overtimeHours !== undefined && d.overtimeHours !== null && d.overtimeHours !== ''
          ? Math.round(Number(d.overtimeHours) || 0)
          : 0;
        d.overtimeHours1 = d.overtimeHours;
        d.overtimeHours2 = 0;
      }
    });
  }

  const declaration = document.getElementById('report-submit-declaration');
  if (declaration && !declaration.checked) {
    showToast('חובה לאשר את הצהרת הנכונות לפני הגשת הדוח', 'warning');
    return;
  }

  // PRD Business Rule 5.2: Flexible Field Day rule warning
  if (currentActiveReport && currentActiveReport.daysData) {
    const missingFieldDayReports = currentActiveReport.daysData.filter(d => d.isFieldDay && (!d.overtimeHours || d.overtimeHours === 0) && !d.description);
    if (missingFieldDayReports.length > 0) {
      const confirmSubmit = confirm(`לתשומת לבך: סומנו ${missingFieldDayReports.length} ימי שדה קבועים ללא דיווח שעות נוספות או פירוט פעילות. האם להגיש את הדוח בכל זאת?`);
      if (!confirmSubmit) return;
    }
  }

  const isDirectToSupervisor = typeof API !== 'undefined' && typeof API.isReturnedBySupervisor === 'function' && API.isReturnedBySupervisor(currentActiveReport);

  const submitBtn = document.getElementById('btn-submit-report');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = isDirectToSupervisor
      ? '<div class="spinner"></div><span>מגיש דוח מתוקן ישירות לאישור המנחה...</span>'
      : '<div class="spinner"></div><span>מגיש דוח ומפיק קישור לאישור מנהל/ת...</span>';
  }

  // Save report locally first (skipRemote: true to avoid concurrent PUT race), then submit
  setTimeout(async () => {
    try {
      const freshTeacher = (currentTeacher && currentTeacher.id && API.getUserById(currentTeacher.id)) || currentTeacher;
      if (freshTeacher) {
        currentTeacher = { ...currentTeacher, ...freshTeacher };
      }

      const saved = API.saveReport(currentActiveReport, { skipRemote: true });
      const submittedReport = API.submitReportToPrincipal(saved.id, currentTeacher) || saved;
      const wentDirectlyToSupervisor = isDirectToSupervisor || submittedReport.status === 'pending_supervisor';

      clearInterval(autoSaveInterval);
      closeModal('monthly-report-modal');
      loadTeacherDashboardData();

      if (wentDirectlyToSupervisor) {
        showToast('הדוח המתוקן הוגש בהצלחה והועבר ישירות לאישור המנחה (ללא צורך באישור מנהל/ת מחדש)', 'success');
      } else {
        showToast('הדוח ננעל והוגש בהצלחה! הופק קישור לשליחה למנהל/ת לצורך אישור הדוח', 'success');

        // Open principal review link modal so the teacher can copy/send the link to the principal
        openPrincipalEmailDispatchModal(API.getReportById(submittedReport.id) || submittedReport);
      }
    } catch (err) {
      showToast(err.message || 'שגיאה בעת הגשת הדוח', 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = isDirectToSupervisor
          ? '<span>🚀 הגשת דוח מתוקן לאישור מנחה</span>'
          : '<span>🚀 הגשת דוח לאישור מנהל/ת</span>';
      }
    }
  }, 600);
}

function downloadReportPDF(reportId) {
  const report = API.getReportById(reportId);
  if (!report) {
    showToast('דוח לא נמצא במערכת', 'error');
    return;
  }
  API.exportReportToPDF(report);
}

// ==========================================================================
// Principal Review Link Generation & Sharing
// ==========================================================================
let currentDispatchReport = null;
let currentDispatchUrl = '';

function openPrincipalEmailDispatchModal(report) {
  if (!report) return;
  currentDispatchReport = report;

  const teacher = (typeof currentTeacher !== 'undefined' && currentTeacher) ? currentTeacher : (typeof Auth !== 'undefined' ? Auth.getCurrentUser() : null);
  const reviewUrl = API.getPrincipalReviewUrl(report, teacher);
  currentDispatchUrl = reviewUrl;

  const urlInput = document.getElementById('dispatch-review-url-input');
  if (urlInput) {
    urlInput.value = reviewUrl;
  }

  const principalName = (teacher && teacher.principalName) || report.principalName || 'מנהל/ת בית הספר';

  const noticeEl = document.getElementById('dispatch-modal-email-notice');
  if (noticeEl) {
    noticeEl.innerHTML = `הופק קישור ישיר לאישור וחתימה עבור <strong>${principalName}</strong>. אנא העתק את הקישור ושלח אותו למנהל/ת לצורך אישור הדוח.`;
  }

  const infoEl = document.getElementById('dispatch-modal-report-info');
  if (infoEl) {
    const monthName = HEBREW_MONTHS_NAME[(report.month || 1) - 1] || report.month;
    infoEl.textContent = `דוח חודש ${monthName} ${report.year || ''}`;
  }

  // Reset copy button state
  const copyBtnText = document.getElementById('btn-copy-dispatch-text');
  if (copyBtnText) {
    copyBtnText.textContent = '📋 העתק קישור';
  }
  const copyBtn = document.getElementById('btn-copy-dispatch-url');
  if (copyBtn) {
    copyBtn.className = 'btn btn-primary';
  }

  openModal('modal-principal-email-dispatch');
}

function openPrincipalEmailDispatchModalById(reportId) {
  let rep = API.getReportById(reportId);
  if (!rep && currentActiveReport && currentActiveReport.id === reportId) {
    rep = currentActiveReport;
  }
  if (!rep) {
    showToast('דוח לא נמצא במערכת', 'error');
    return;
  }
  openPrincipalEmailDispatchModal(rep);
}

async function copyDispatchReviewUrl(urlToCopy) {
  const text = urlToCopy || currentDispatchUrl || (document.getElementById('dispatch-review-url-input') ? document.getElementById('dispatch-review-url-input').value : '');
  if (!text) {
    showToast('לא נמצא קישור להעתקה', 'warning');
    return;
  }

  let copied = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch (err) {
    console.warn('Clipboard writeText failed, trying execCommand fallback:', err);
  }

  if (!copied) {
    try {
      const urlInput = document.getElementById('dispatch-review-url-input');
      if (urlInput) {
        urlInput.select();
        urlInput.setSelectionRange(0, 99999);
        copied = document.execCommand('copy');
      }
    } catch (e) {
      console.warn('execCommand copy fallback failed:', e);
    }
  }

  if (copied) {
    const copyBtnText = document.getElementById('btn-copy-dispatch-text');
    if (copyBtnText) {
      copyBtnText.textContent = '✅ הקישור הועתק!';
    }
    const copyBtn = document.getElementById('btn-copy-dispatch-url');
    if (copyBtn) {
      copyBtn.className = 'btn btn-success';
      setTimeout(() => {
        if (copyBtnText) copyBtnText.textContent = '📋 העתק קישור';
        if (copyBtn) copyBtn.className = 'btn btn-primary';
      }, 3000);
    }
    showToast('קישור חתימת המנהל/ת הועתק ללוח בהצלחה!', 'success');
  } else {
    const urlInput = document.getElementById('dispatch-review-url-input');
    if (urlInput) {
      urlInput.select();
    }
    showToast('הקישור סומן - לחץ Ctrl+C להעתקה', 'info');
  }
}

function sendDispatchWhatsApp() {
  if (!currentDispatchUrl) return;
  const report = currentDispatchReport;
  const teacher = (typeof currentTeacher !== 'undefined' && currentTeacher) ? currentTeacher : (typeof Auth !== 'undefined' ? Auth.getCurrentUser() : null);
  const teacherName = (teacher && teacher.name) || (report && report.teacherName) || 'מורה של"ח';
  const monthName = report ? (HEBREW_MONTHS_NAME[(report.month || 1) - 1] || report.month) : '';
  const year = report ? (report.year || '') : '';
  const principalName = (teacher && teacher.principalName) || (report && report.principalName) || 'מנהל/ת בית הספר';

  const message = `שלום ${principalName},
מוגש לאישורך דוח שעות פעילות חודשי בשל"ח עבור חודש ${monthName} ${year} מאת ${teacherName}.
קישור ישיר לצפייה, הערות ואישור בחתימה דיגיטלית:
${currentDispatchUrl}`;

  const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
  window.open(waUrl, '_blank');
}

function openDispatchMailClient() {
  if (!currentDispatchUrl) return;
  const report = currentDispatchReport;
  const teacher = (typeof currentTeacher !== 'undefined' && currentTeacher) ? currentTeacher : (typeof Auth !== 'undefined' ? Auth.getCurrentUser() : null);
  const teacherName = (teacher && teacher.name) || (report && report.teacherName) || 'מורה של"ח';
  const monthName = report ? (HEBREW_MONTHS_NAME[(report.month || 1) - 1] || report.month) : '';
  const year = report ? (report.year || '') : '';
  const principalEmail = (teacher && (teacher.principalEmail || teacher.principal_email)) || (report && (report.principalEmail || report.principal_email)) || '';

  const subject = `אישור דוח שעות פעילות של"ח – ${teacherName} – חודש ${monthName} ${year}`;
  const body = `שלום,

מוגש לאישורך דוח שעות פעילות חודשי בשל"ח עבור חודש ${monthName} ${year} מאת המורה ${teacherName}.

לכניסה ישירה לדוח, הוספת הערות וחתימה על הדוח:
${currentDispatchUrl}

בברכה,
${teacherName}`;

  const mailtoUrl = `mailto:${encodeURIComponent(principalEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  window.location.href = mailtoUrl;
}

// ==========================================================================
// Draft Deletion Logic (Only allowed in 'draft' status)
// ==========================================================================
let pendingDeleteDraftId = null;

function promptDeleteDraft(reportId) {
  const report = API.getReportById(reportId);
  if (!report) {
    showToast('דוח לא נמצא במערכת', 'error');
    return;
  }
  if (report.status !== 'draft') {
    showToast('ניתן למחוק דוח אך ורק כאשר הוא במצב טיוטה', 'warning');
    return;
  }

  pendingDeleteDraftId = reportId;
  const monthName = HEBREW_MONTHS_NAME[report.month - 1] || report.month;
  const confirmTextEl = document.getElementById('delete-draft-confirm-text');
  if (confirmTextEl) {
    confirmTextEl.innerHTML = `האם את/ה בטוח/ה שברצונך למחוק את טיוטת הדוח עבור <strong>${monthName} ${report.year}</strong>?`;
  }

  openModal('modal-delete-draft');
}

function promptDeleteCurrentDraft() {
  if (currentActiveReport && currentActiveReport.id) {
    promptDeleteDraft(currentActiveReport.id);
  } else {
    clearInterval(autoSaveInterval);
    closeModal('monthly-report-modal');
    currentActiveReport = null;
    showToast('הטיוטה בוטלה', 'info');
    loadTeacherDashboardData();
  }
}

function executeDeleteDraft() {
  if (!pendingDeleteDraftId) return;

  const btnConfirm = document.getElementById('btn-confirm-delete-draft');
  if (btnConfirm) {
    btnConfirm.disabled = true;
    btnConfirm.innerHTML = '<div class="spinner"></div><span>מוחק טיוטה...</span>';
  }

  setTimeout(() => {
    try {
      const rep = API.getReportById(pendingDeleteDraftId);
      if (rep && rep.status !== 'draft') {
        throw new Error('ניתן למחוק דוח אך ורק כאשר הוא במצב טיוטה.');
      }

      API.deleteReport(pendingDeleteDraftId, currentTeacher);

      clearInterval(autoSaveInterval);
      closeModal('modal-delete-draft');
      closeModal('monthly-report-modal');
      currentActiveReport = null;

      showToast('טיוטת הדוח נמחקה בהצלחה לצמיתות!', 'success', 'טיוטה נמחקה');
      loadTeacherDashboardData();
    } catch (err) {
      showToast(err.message || 'שגיאה במחיקת טיוטת הדוח', 'error');
    } finally {
      if (btnConfirm) {
        btnConfirm.disabled = false;
        btnConfirm.innerHTML = '<span>🗑️ מחק טיוטה לצמיתות</span>';
      }
      pendingDeleteDraftId = null;
    }
  }, 350);
}

// Modal Escape key listener
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    ['modal-delete-draft', 'monthly-report-modal', 'modal-principal-email-dispatch'].forEach(closeModal);
  }
});

// Global window bindings
if (typeof window !== 'undefined') {
  window.checkReportSubmissionEligibility = checkReportSubmissionEligibility;
  window.initMonthSelector = initMonthSelector;
  window.isDailyHoursExceeded = isDailyHoursExceeded;
  window.updateDayThresholdWarning = updateDayThresholdWarning;
  window.syncDayOvertimeUI = syncDayOvertimeUI;
  window.extractDayOvertimeFields = extractDayOvertimeFields;
  window.renderReportGrid = renderReportGrid;
  window.calculateGridTotals = calculateGridTotals;
  window.updateYearlyPrepSummaryBanner = updateYearlyPrepSummaryBanner;
  window.openReportModal = openReportModal;
  window.saveCurrentReportDraft = saveCurrentReportDraft;
  window.submitCurrentReport = submitCurrentReport;
  window.handleFileUpload = handleFileUpload;
  window.removeAttachment = removeAttachment;
  window.downloadReportPDF = downloadReportPDF;
  window.openPrincipalEmailDispatchModal = openPrincipalEmailDispatchModal;
  window.openPrincipalEmailDispatchModalById = openPrincipalEmailDispatchModalById;
  window.copyDispatchReviewUrl = copyDispatchReviewUrl;
  window.openDispatchMailClient = openDispatchMailClient;
  window.sendDispatchWhatsApp = sendDispatchWhatsApp;
  window.promptDeleteDraft = promptDeleteDraft;
  window.promptDeleteCurrentDraft = promptDeleteCurrentDraft;
  window.executeDeleteDraft = executeDeleteDraft;
  window.ABSENCE_REASONS = window.ABSENCE_REASONS || absenceReasonsList;
  window.OVERTIME_REASONS = window.OVERTIME_REASONS || overtimeReasonsList;
}

window.addEventListener('shalah:reports-synced', () => {
  if (typeof loadTeacherDashboardData === 'function') loadTeacherDashboardData();
});

window.addEventListener('shalah:users-synced', () => {
  if (currentTeacher && currentTeacher.id && typeof API !== 'undefined' && API.getUserById) {
    const synced = API.getUserById(currentTeacher.id);
    if (synced) {
      currentTeacher = { ...currentTeacher, ...synced };
      if (typeof populateTeacherHeader === 'function') populateTeacherHeader(currentTeacher);
      if (typeof loadTeacherDashboardData === 'function') loadTeacherDashboardData();
      if (
        currentActiveReport &&
        (currentActiveReport.status === 'draft' || currentActiveReport.status === 'returned') &&
        typeof API.applyTeacherScheduleToReport === 'function'
      ) {
        if (API.applyTeacherScheduleToReport(currentActiveReport, currentTeacher)) {
          API.saveReport(currentActiveReport);
          const modalEl = document.getElementById('monthly-report-modal');
          if (modalEl && (modalEl.classList.contains('show') || modalEl.style.display === 'flex')) {
            renderReportGrid(currentActiveReport.daysData, false);
            calculateGridTotals();
          }
        }
      }
    }
  }
});
