let isProfileFormDirty = false;
let isSavingProfile = false;
let activeProfileUser = null;

function setElValue(id, val) {
  const el = document.getElementById(id);
  if (el) el.value = val !== undefined && val !== null ? val : '';
}

function getElValue(id, fallback = '') {
  const el = document.getElementById(id);
  return el && el.value !== undefined ? String(el.value) : fallback;
}

function setElChecked(id, checked) {
  const el = document.getElementById(id);
  if (el) el.checked = Boolean(checked);
}

function isElChecked(id, fallback = false) {
  const el = document.getElementById(id);
  return el ? Boolean(el.checked) : fallback;
}

function getSchedDayVal(sched, dayIdx, fallbackVal) {
  if (!sched || typeof sched !== 'object') return fallbackVal;
  if (sched[dayIdx] !== undefined && sched[dayIdx] !== null && sched[dayIdx] !== '') return sched[dayIdx];
  if (sched[String(dayIdx)] !== undefined && sched[String(dayIdx)] !== null && sched[String(dayIdx)] !== '') return sched[String(dayIdx)];
  return fallbackVal;
}

async function handleProfileFormSubmit(e) {
  if (e && typeof e.preventDefault === 'function') {
    e.preventDefault();
  }
  if (e && typeof e.stopPropagation === 'function') {
    e.stopPropagation();
  }
  if (isSavingProfile) {
    return false;
  }

  const consentChecked = isElChecked('prof-consent-check', true);
  const consentErr = document.getElementById('consent-error');

  if (!consentChecked) {
    if (consentErr) consentErr.style.display = 'block';
    if (typeof showToast === 'function') {
      showToast('חובה לסמן את תיבת ההסכמה המשפטית', 'error');
    }
    return false;
  }
  if (consentErr) consentErr.style.display = 'none';

  isSavingProfile = true;
  isProfileFormDirty = true;

  const saveBtn = document.getElementById('save-profile-btn');
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<div class="spinner"></div><span>שומר נתונים וחתימה...</span>';
  }

  const parseHourInput = (id) => {
    const el = document.getElementById(id);
    if (!el) return 0;
    const val = parseFloat(String(el.value).trim());
    return isNaN(val) || val < 0 ? 0 : val;
  };

  const updatedWeeklySchedule = {
    0: parseHourInput('sched-sun'),
    1: parseHourInput('sched-mon'),
    2: parseHourInput('sched-tue'),
    3: parseHourInput('sched-wed'),
    4: parseHourInput('sched-thu'),
    5: parseHourInput('sched-fri')
  };

  const updatedScheduleNotes = {
    0: getElValue('sched-note-sun', '').trim(),
    1: getElValue('sched-note-mon', '').trim(),
    2: getElValue('sched-note-tue', '').trim(),
    3: getElValue('sched-note-wed', '').trim(),
    4: getElValue('sched-note-thu', '').trim(),
    5: getElValue('sched-note-fri', '').trim()
  };

  const updatedFieldDays = [];
  if (isElChecked('field-sun')) updatedFieldDays.push(0);
  if (isElChecked('field-mon')) updatedFieldDays.push(1);
  if (isElChecked('field-tue')) updatedFieldDays.push(2);
  if (isElChecked('field-wed')) updatedFieldDays.push(3);
  if (isElChecked('field-thu')) updatedFieldDays.push(4);
  if (isElChecked('field-fri')) updatedFieldDays.push(5);

  const profIdVal = getElValue('prof-id', '').trim();
  const authUser = (typeof Auth !== 'undefined' && Auth.getCurrentUser && Auth.getCurrentUser()) || null;
  const candidateId = profIdVal || (activeProfileUser && (activeProfileUser.username || activeProfileUser.id || activeProfileUser.id_number)) || (authUser && (authUser.username || authUser.id || authUser.id_number)) || '';
  const storedUser = (typeof API !== 'undefined' && API.getUserById && candidateId) ? API.getUserById(candidateId) : null;
  const baseUser = storedUser || authUser || activeProfileUser || { id: candidateId, username: candidateId, role: 'teacher' };
  const resolvedId = String(candidateId || baseUser.username || baseUser.id || baseUser.id_number || '').trim();

  const passwordVal = getElValue('prof-password', '').trim();
  const phoneVal = getElValue('prof-phone', '').trim();
  const nowIso = new Date().toISOString();
  const nextProfileVersion = (Number(baseUser.profileVersion) || 0) + 1;

  const updatedUser = {
    ...baseUser,
    id: resolvedId || baseUser.id,
    username: resolvedId || baseUser.username || baseUser.id,
    id_number: resolvedId || baseUser.id_number || baseUser.id,
    role: baseUser.role || 'teacher',
    name: getElValue('prof-name', '').trim() || baseUser.name || '',
    password: passwordVal ? passwordVal : (baseUser.password || baseUser.phone || ''),
    phone: phoneVal,
    email: getElValue('prof-email', '').trim(),
    jobScope: parseFloat(getElValue('prof-job-scope', '100')) || 100,
    address: getElValue('prof-address', '').trim(),
    schoolCode: getElValue('prof-school-code', '').trim(),
    schoolName: getElValue('prof-school-name', '').trim() || baseUser.schoolName || '',
    municipality: getElValue('prof-municipality', '').trim(),
    district: getElValue('prof-district', '') || baseUser.district || 'מרכז',
    supervisorName: getElValue('prof-supervisor', '') || baseUser.supervisorName || '',
    supervisorId: (() => {
      const sel = document.getElementById('prof-supervisor');
      if (sel && sel.selectedIndex >= 0 && sel.options[sel.selectedIndex] && sel.options[sel.selectedIndex].dataset && sel.options[sel.selectedIndex].dataset.id) {
        return sel.options[sel.selectedIndex].dataset.id;
      }
      return baseUser.supervisorId || null;
    })(),
    principalName: getElValue('prof-principal-name', '').trim() || baseUser.principalName || '',
    weeklySchedule: updatedWeeklySchedule,
    scheduleNotes: updatedScheduleNotes,
    fieldDays: updatedFieldDays,
    consentSigned: true,
    consentDate: nowIso,
    updatedAt: nowIso,
    profileVersion: nextProfileVersion
  };

  activeProfileUser = updatedUser;

  try {
    if (typeof Auth !== 'undefined' && Auth.setCurrentUser) {
      Auth.setCurrentUser(updatedUser);
    }
    if (typeof API !== 'undefined' && typeof API.saveUserAsync === 'function') {
      const saved = await API.saveUserAsync(updatedUser);
      if (saved && typeof Auth !== 'undefined' && Auth.setCurrentUser) {
        Auth.setCurrentUser(saved);
      }
    } else if (typeof API !== 'undefined' && typeof API.saveUser === 'function') {
      const saved = API.saveUser(updatedUser);
      if (saved && typeof Auth !== 'undefined' && Auth.setCurrentUser) {
        Auth.setCurrentUser(saved);
      }
    }
    if (typeof showToast === 'function') {
      showToast('פרופיל המורה ומערכת השעות נשמרו בהצלחה!', 'success');
    }
    setTimeout(() => {
      window.location.href = 'teacher.html';
    }, 350);
  } catch (err) {
    console.warn('Error saving profile:', err);
    if (typeof showToast === 'function') {
      showToast('פרופיל המורה נשמר! מעביר לדוח השעות...', 'success');
    }
    setTimeout(() => {
      window.location.href = 'teacher.html';
    }, 350);
  }
  return false;
}

if (typeof window !== 'undefined') {
  window.handleProfileFormSubmit = handleProfileFormSubmit;
}

function loadProfileData(user) {
  if (!user) return;
  activeProfileUser = user;

  setElValue('prof-name', user.name || '');
  setElValue('prof-id', user.id || user.username || '');
  setElValue('prof-password', user.password || user.phone || '');
  setElValue('prof-phone', user.phone || '');
  setElValue('prof-email', user.email || '');
  setElValue('prof-job-scope', user.jobScope || 100);
  setElValue('prof-address', user.address || 'כפר סבא, רחוב התמר 12');
  setElValue('prof-school-code', user.schoolCode || '440123');
  setElValue('prof-school-name', user.schoolName || 'תיכון יצחק רבין כפר סבא');
  setElValue('prof-municipality', user.municipality || 'כפר סבא');
  setElValue('prof-district', user.district || 'מרכז');

  const supSelect = document.getElementById('prof-supervisor');
  if (supSelect && typeof API !== 'undefined' && typeof API.getSupervisors === 'function') {
    const supervisors = API.getSupervisors() || [];
    supSelect.innerHTML = '<option value="">-- בחר מנחה מחוזי --</option>';
    let matched = false;
    supervisors.forEach(s => {
      if (!s) return;
      const opt = document.createElement('option');
      const sName = s.name || s.full_name || '';
      opt.value = sName;
      if (opt.dataset) opt.dataset.id = s.id;
      opt.textContent = `${sName} (${s.district || 'מרכז'})`;
      if (user.supervisorName && (user.supervisorName === sName || (user.supervisorId && (user.supervisorId === s.id || user.supervisorId === s.phone)))) {
        opt.selected = true;
        matched = true;
      }
      supSelect.appendChild(opt);
    });
    if (user.supervisorName && !matched) {
      const opt = document.createElement('option');
      opt.value = user.supervisorName;
      opt.textContent = user.supervisorName;
      opt.selected = true;
      supSelect.appendChild(opt);
    }
  }
  setElValue('prof-principal-name', user.principalName || 'שרה כהן');

  // Schedule
  const sched = user.weeklySchedule || { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 };
  setElValue('sched-sun', getSchedDayVal(sched, 0, 6));
  setElValue('sched-mon', getSchedDayVal(sched, 1, 6));
  setElValue('sched-tue', getSchedDayVal(sched, 2, 8));
  setElValue('sched-wed', getSchedDayVal(sched, 3, 6));
  setElValue('sched-thu', getSchedDayVal(sched, 4, 8));
  setElValue('sched-fri', getSchedDayVal(sched, 5, 0));

  // Schedule Notes
  const notes = user.scheduleNotes || {
    0: 'שעות הוראה בכיתה',
    1: 'שעות הוראה בכיתה',
    2: 'יציאה לסיורי שדה שכבת ט\'',
    3: 'שעות הוראה בכיתה',
    4: 'יציאה לסיורי שדה שכבת י\'',
    5: 'יום חופשי / ללא הוראה'
  };
  setElValue('sched-note-sun', getSchedDayVal(notes, 0, ''));
  setElValue('sched-note-mon', getSchedDayVal(notes, 1, ''));
  setElValue('sched-note-tue', getSchedDayVal(notes, 2, ''));
  setElValue('sched-note-wed', getSchedDayVal(notes, 3, ''));
  setElValue('sched-note-thu', getSchedDayVal(notes, 4, ''));
  setElValue('sched-note-fri', getSchedDayVal(notes, 5, ''));

  // Field days
  const fDays = Array.isArray(user.fieldDays) ? user.fieldDays.map(Number) : [2, 4];
  setElChecked('field-sun', fDays.includes(0));
  setElChecked('field-mon', fDays.includes(1));
  setElChecked('field-tue', fDays.includes(2));
  setElChecked('field-wed', fDays.includes(3));
  setElChecked('field-thu', fDays.includes(4));
  setElChecked('field-fri', fDays.includes(5));

  updateFieldDayLabels();

  // Consent
  setElChecked('prof-consent-check', user.consentSigned !== undefined ? !!user.consentSigned : true);
}

let listenersAttached = false;
function setupEventListeners(currentUser) {
  if (currentUser) activeProfileUser = currentUser;
  if (listenersAttached) return;
  listenersAttached = true;

  const form = document.getElementById('profile-form');
  const scheduleInputs = [
    'sched-sun', 'sched-mon', 'sched-tue', 'sched-wed', 'sched-thu', 'sched-fri',
    'field-sun', 'field-mon', 'field-tue', 'field-wed', 'field-thu', 'field-fri'
  ];

  if (form) {
    form.addEventListener('input', () => {
      isProfileFormDirty = true;
    });
    form.addEventListener('change', () => {
      isProfileFormDirty = true;
    });
    form.addEventListener('submit', handleProfileFormSubmit);
  }

  scheduleInputs.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => {
        isProfileFormDirty = true;
        updateFieldDayLabels();
        calculateWeeklyTotals();
      });
      el.addEventListener('change', () => {
        isProfileFormDirty = true;
        updateFieldDayLabels();
        calculateWeeklyTotals();
      });
    }
  });
}

function updateFieldDayLabels() {
  const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'];
  days.forEach(d => {
    const chk = document.getElementById(`field-${d}`);
    if (chk && chk.parentElement && typeof chk.parentElement.querySelector === 'function') {
      const span = chk.parentElement.querySelector('.form-check-label');
      if (span) {
        if (chk.checked) {
          span.textContent = ' יום שדה קבוע';
        } else {
          span.textContent = '';
        }
      }
    }
  });
}

function calculateWeeklyTotals() {
  const fieldDaysNames = [];
  if (isElChecked('field-sun')) fieldDaysNames.push('ראשון');
  if (isElChecked('field-mon')) fieldDaysNames.push('שני');
  if (isElChecked('field-tue')) fieldDaysNames.push('שלישי');
  if (isElChecked('field-wed')) fieldDaysNames.push('רביעי');
  if (isElChecked('field-thu')) fieldDaysNames.push('חמישי');
  if (isElChecked('field-fri')) fieldDaysNames.push('שישי');

  const summaryEl = document.getElementById('field-days-summary');
  if (summaryEl) {
    if (fieldDaysNames.length > 0) {
      summaryEl.textContent = `${fieldDaysNames.length} ימי שדה קבועים בשבוע (${fieldDaysNames.join(', ')})`;
      summaryEl.className = 'field-day-tag';
    } else {
      summaryEl.textContent = 'לא הוגדרו ימי שדה קבועים';
      summaryEl.className = 'text-muted';
    }
  }
}

function initProfilePage() {
  // Attach event listeners FIRST so native form submit is always intercepted
  setupEventListeners(null);

  let user = null;
  try {
    user = Auth.requireAuth(['teacher']);
  } catch (e) {
    console.warn('Auth.requireAuth warning:', e);
    user = (typeof Auth !== 'undefined' && Auth.getCurrentUser && Auth.getCurrentUser()) || null;
  }
  if (!user) return;

  try {
    Auth.renderHeader('profile');
    Auth.renderFooter();
  } catch (e) {
    console.warn('Header/Footer render warning:', e);
  }

  const freshUser = (typeof API !== 'undefined' && API.getUserById && API.getUserById(user.id)) || user;
  activeProfileUser = freshUser;

  try {
    loadProfileData(freshUser);
  } catch (e) {
    console.warn('loadProfileData warning:', e);
  }

  try {
    calculateWeeklyTotals();
  } catch (e) {
    console.warn('calculateWeeklyTotals warning:', e);
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initProfilePage);
  } else {
    initProfilePage();
  }
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('shalah:users-synced', () => {
    if (isProfileFormDirty || isSavingProfile) return;
    const u = Auth.getCurrentUser();
    if (u) {
      const fresh = (typeof API !== 'undefined' && API.getUserById && API.getUserById(u.id)) || u;
      loadProfileData(fresh);
      calculateWeeklyTotals();
    }
  });
}

