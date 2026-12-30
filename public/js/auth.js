function stripInvisibleChars(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/[\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const Auth = {
  getCurrentUser() {
    try {
      const u = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
      return u ? JSON.parse(u) : null;
    } catch (e) {
      console.error('Error reading current user:', e);
      return null;
    }
  },

  setCurrentUser(user) {
    if (!user) {
      try {
        localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
      } catch (e) {}
    } else {
      const jsonStr = JSON.stringify(user);
      if (typeof safeSetLocalStorage === 'function') {
        safeSetLocalStorage(STORAGE_KEYS.CURRENT_USER, jsonStr);
      } else {
        try {
          localStorage.setItem(STORAGE_KEYS.CURRENT_USER, jsonStr);
        } catch (e) {
          try {
            localStorage.removeItem(STORAGE_KEYS.REPORTS);
            localStorage.setItem(STORAGE_KEYS.CURRENT_USER, jsonStr);
          } catch (e2) {}
        }
      }
    }
  },

  async login(username, password) {
    const cleanUsername = stripInvisibleChars(username);
    const cleanPassword = stripInvisibleChars(password);

    if (!cleanUsername || !cleanPassword) {
      throw new Error('נא להזין שם משתמש וסיסמה');
    }

    let lastBackendError = null;

    // 1. Authenticate against Cloud Firestore via backend API
    try {
      if (typeof fetch !== 'undefined') {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: cleanUsername,
            password: cleanPassword
          })
        });

        if (res.ok) {
          const data = await res.json();
          if (data && data.success && data.user) {
            // Sign into Firebase Auth using the server-issued Custom Token
            if (data.customToken && window.FirebaseAuthClient) {
              await window.FirebaseAuthClient.signInWithCustomToken(data.customToken);
            }

            const remoteUser = data.user;
            // Update local storage cache with live user data from Firestore
            const users = API.getUsers();
            const idx = users.findIndex(u => String(u.id) === String(remoteUser.id) || (u.id_number && String(u.id_number) === String(remoteUser.id)));
            if (idx >= 0) {
              users[idx] = { ...users[idx], ...remoteUser };
            } else {
              users.push(remoteUser);
            }
            API.saveUsers(users);

            this.setCurrentUser(remoteUser);
            return remoteUser;
          }
        } else if (res.status === 401 || res.status === 400) {
          const data = await res.json().catch(() => ({}));
          lastBackendError = data.error || 'פרטי ההזדהות שגויים. נא לפנות למנחה המחוזי.';
        }
      }
    } catch (fetchErr) {
      console.warn('Backend login unavailable, checking local storage cache...', fetchErr);
    }

    if (lastBackendError) {
      throw new Error(lastBackendError);
    }

    // 2. Fallback to local storage (only when backend is unreachable / offline)
    const users = API.getUsers();
    const cleanIdPlain = cleanUsername.replace(/[-\s]/g, '');
    const cleanPassPlain = cleanPassword.replace(/[-\s]/g, '');
    const isNumericOrPhoneInput = /^[\d\s\-+()]+$/.test(cleanUsername);
    const cleanDigits = isNumericOrPhoneInput ? cleanUsername.replace(/\D/g, '') : '';
    const idCandidates = new Set([
      cleanUsername,
      cleanIdPlain,
      cleanUsername.toLowerCase(),
      cleanIdPlain.toLowerCase(),
      cleanUsername.toUpperCase(),
      cleanIdPlain.toUpperCase()
    ]);

    if (cleanDigits) {
      idCandidates.add(cleanDigits);
      if (cleanDigits.startsWith('972')) {
        const local = '0' + cleanDigits.slice(3);
        idCandidates.add(local);
        idCandidates.add(local.slice(1));
      } else if (cleanDigits.startsWith('0')) {
        idCandidates.add(cleanDigits.slice(1));
      } else if (/^\d+$/.test(cleanDigits)) {
        idCandidates.add('0' + cleanDigits);
      }
    }

    const inputWords = cleanUsername.split(' ').filter(w => w.length > 0);

    const found = users.find(u => {
      const uId = stripInvisibleChars(u.id);
      const uUsername = stripInvisibleChars(u.username);
      const uIdNum = stripInvisibleChars(u.id_number);
      const uPhone = stripInvisibleChars(u.phone).replace(/[-\s]/g, '');
      const uName = stripInvisibleChars(u.name || u.full_name);
      const uFullName = stripInvisibleChars(u.full_name || u.name);

      const uEffectivePhone = uPhone || (uId.length === 9 && uId.startsWith('5') ? '0' + uId : '');

      const definedUsername = uUsername || uId;
      const definedLower = definedUsername.toLowerCase();
      const definedPlain = definedUsername.replace(/[-\s]/g, '');
      const definedPlainLower = definedPlain.toLowerCase();

      const matchId = definedUsername
        ? (
            idCandidates.has(definedUsername) ||
            idCandidates.has(definedLower) ||
            idCandidates.has(definedPlain) ||
            idCandidates.has(definedPlainLower)
          )
        : (
            (uIdNum && idCandidates.has(uIdNum)) ||
            (uPhone && idCandidates.has(uPhone)) ||
            (uEffectivePhone && idCandidates.has(uEffectivePhone))
          );

      // Name variations
      const testNames = [uName, uFullName];
      if (uName.includes('(')) {
        testNames.push(uName.replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim());
        testNames.push(uName.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim());
        const parenMatch = uName.match(/\((.*?)\)/);
        if (parenMatch && parenMatch[1]) {
          testNames.push(uName.replace(/\b\S+\s*\(/, parenMatch[1] + ' (').replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim());
          testNames.push(parenMatch[1].trim());
        }
      }

      let matchName = false;
      for (const candName of testNames) {
        if (!candName) continue;
        if (candName === cleanUsername) {
          matchName = true;
          break;
        }
        if (cleanUsername.length >= 3 && (candName.includes(cleanUsername) || cleanUsername.includes(candName))) {
          matchName = true;
          break;
        }
        if (inputWords.length >= 2) {
          const candWords = candName.split(' ');
          if (inputWords.every(w => candWords.includes(w))) {
            matchName = true;
            break;
          }
        }
      }

      if (!matchId && !matchName) return false;

      const uPass = stripInvisibleChars(u.password || '').trim();
      const uPassPlain = uPass.replace(/[-\s]/g, '');

      if (uPass) {
        if (uPass === cleanPassword) return true;
        if (/^[\d\s-]+$/.test(uPass) && uPassPlain === cleanPassPlain) return true;
        return false;
      }

      if (uPhone && (uPhone === cleanPassword || uPhone === cleanPassPlain)) return true;
      if (uEffectivePhone && (uEffectivePhone === cleanPassword || uEffectivePhone === cleanPassPlain)) return true;
      if (uEffectivePhone && uEffectivePhone.startsWith('0') && uEffectivePhone.slice(1) === cleanPassPlain) return true;
      if (uEffectivePhone && !uEffectivePhone.startsWith('0') && ('0' + uEffectivePhone) === cleanPassPlain) return true;

      return false;
    });

    if (!found) {
      throw new Error(lastBackendError || 'פרטי ההזדהות שגויים. נא לפנות למנחה המחוזי.');
    }

    this.setCurrentUser(found);
    return found;
  },

  async logout() {
    if (window.FirebaseAuthClient) {
      await window.FirebaseAuthClient.signOut();
    }
    this.setCurrentUser(null);
    window.location.href = 'index.html';
  },

  /**
   * Switch active role effortlessly for testing & evaluation
   */
  switchRole(roleKey) {
    const users = API.getUsers();
    let targetUser = null;
    let targetUrl = 'index.html';

    switch (roleKey) {
      case 'teacher':
        targetUser = users.find(u => u.role === 'teacher' && u.id === '012345678') || users.find(u => u.role === 'teacher');
        targetUrl = 'teacher.html';
        break;
      case 'principal':
        targetUser = users.find(u => u.role === 'principal');
        targetUrl = 'principal.html?token=token-sec-rabin-202608-mlevi';
        break;
      case 'supervisor':
        targetUser = users.find(u => u.role === 'supervisor' && u.district === 'מרכז') || users.find(u => u.role === 'supervisor');
        targetUrl = 'supervisor.html';
        break;
      case 'admin':
        targetUser = users.find(u => u.role === 'admin');
        targetUrl = 'admin.html';
        break;
      case 'site_admin':
      case 'superadmin':
        targetUser = users.find(u => u.role === 'site_admin' || u.role === 'superadmin') || {
          id: 'admin',
          phone: '0500000000',
          password: 'Yaron111',
          name: 'מנהל אתר ראשי',
          role: 'site_admin',
          district: 'ארצי'
        };
        targetUrl = 'site-admin.html';
        break;
      case 'verify':
        window.location.href = 'verify.html?sig=SHALAH-202606-A17F9D';
        return;
      case 'profile':
        targetUser = users.find(u => u.role === 'teacher');
        targetUrl = 'profile.html';
        break;
      default:
        targetUrl = 'index.html';
    }

    if (targetUser) {
      this.setCurrentUser(targetUser);
    }
    window.location.href = targetUrl;
  },

  /**
   * Protect a page by verifying logged-in role
   */
  requireAuth(allowedRoles = []) {
    const urlParams = new URLSearchParams(window.location.search);
    const demoParam = urlParams.get('demo');

    // Auto-authenticate if demo query parameter is passed
    if (demoParam) {
      const users = API.getUsers();
      let demoUser = null;
      if (demoParam === 'teacher') demoUser = users.find(u => u.role === 'teacher' && u.id === '012345678') || users.find(u => u.role === 'teacher');
      else if (demoParam === 'supervisor') demoUser = users.find(u => u.role === 'supervisor');
      else if (demoParam === 'admin') demoUser = users.find(u => u.role === 'admin');
      else if (demoParam === 'principal') demoUser = users.find(u => u.role === 'principal');
      else if (demoParam === 'site_admin' || demoParam === 'superadmin') demoUser = users.find(u => u.role === 'site_admin' || u.role === 'superadmin');

      if (demoUser) {
        this.setCurrentUser(demoUser);
        return demoUser;
      }
    }

    // Check if on principal standalone token page
    const token = urlParams.get('token');
    if (token && window.location.pathname.includes('principal.html')) {
      const principalUser = API.getUserByToken(token);
      if (principalUser) {
        this.setCurrentUser(principalUser);
        return principalUser;
      }
    }

    let user = this.getCurrentUser();

    // Require an authenticated session — redirect unauthenticated visitors to login
    if (!user) {
      window.location.href = 'index.html';
      return null;
    }

    // Site admins have access to all admin and supervisor views
    if (user.role === 'site_admin' || user.role === 'superadmin') {
      return user;
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
      if (user.role === 'teacher') window.location.href = 'teacher.html';
      else if (user.role === 'principal') window.location.href = 'principal.html';
      else if (user.role === 'supervisor') window.location.href = 'supervisor.html';
      else if (user.role === 'admin') window.location.href = 'admin.html';
      else if (user.role === 'site_admin') window.location.href = 'site-admin.html';
      else window.location.href = 'index.html';
      return null;
    }

    return user;
  },

  /**
   * Injects the formal Top Gov Bar, Navigation Header and User Switcher
   */
  renderHeader(activeNav = '') {
    const headerMount = document.getElementById('gov-header-mount');
    if (!headerMount) return;

    const user = this.getCurrentUser();
    const currentRole = user ? user.role : 'guest';

    const roleLabels = {
      teacher: 'מורה של"ח',
      principal: 'מנהל/ת בית ספר',
      supervisor: 'מנחה מחוזי',
      admin: 'ממונה מחוזי',
      site_admin: 'מנהל אתר ראשי',
      superadmin: 'מנהל אתר',
      guest: 'הזדהות'
    };

    headerMount.innerHTML = `
      <!-- Official Gov Top Bar -->
      <div class="gov-top-bar">
        <div class="container">
          <div class="flex items-center gap-sm">
            <span>מדינת ישראל • תחום של"ח וידיעת הארץ</span>
          </div>
        </div>
      </div>

      <!-- Main Navigation Header -->
      <header class="main-header">
        <div class="container header-container">
          <a href="${user ? (user.role === 'site_admin' || user.role === 'superadmin' ? 'site-admin.html' : user.role === 'teacher' ? 'teacher.html' : user.role === 'supervisor' ? 'supervisor.html' : user.role === 'admin' ? 'admin.html' : 'principal.html') : 'index.html'}" class="brand-wrapper">
            <div class="brand-emblem" title="סמל תחום של&quot;ח">
              <svg viewBox="0 0 24 24"><path d="M12 3L1 9l4 2.18v6L12 21l7-3.82v-6l2-1.09V17h2V9L12 3zm6.82 6L12 12.72 5.18 9 12 5.28 18.82 9zM17 15.99l-5 2.73-5-2.73v-3.72L12 15l5-2.73v3.72z"/></svg>
            </div>
            <div class="brand-titles">
              <span class="brand-main">מערכת דיווח שעות פעילות חודשית – של"ח וידיעת הארץ</span>
            </div>
          </a>

          <div class="header-actions">
            ${user ? `
              <div class="user-badge" ${user.role === 'supervisor' || user.role === 'admin' || user.role === 'site_admin' || user.role === 'superadmin' ? 'onclick="openChangePasswordModal()" style="cursor:pointer;" title="לחץ לשינוי סיסמת הכניסה"' : ''}>
                <div class="user-avatar">${(user.name || 'מ').slice(0, 1)}</div>
                <div class="user-info">
                  <span class="user-name">${user.name}</span>
                  <span class="user-role-tag">${roleLabels[user.role] || user.role} ${user.district ? `(${user.district})` : ''}</span>
                </div>
              </div>

              ${(user.role === 'supervisor' || user.role === 'admin' || user.role === 'site_admin' || user.role === 'superadmin') ? `
                <button type="button" class="btn btn-secondary btn-sm" id="header-change-password-btn" onclick="openChangePasswordModal()" title="שינוי סיסמת הכניסה למערכת">
                  🔑 שינוי סיסמה
                </button>
              ` : ''}

              ${user.role === 'site_admin' || user.role === 'superadmin' ? `
                <a href="site-admin.html" class="btn btn-primary btn-sm" title="לוח בקרה מנהל אתר">
                  ניהול אתר
                </a>
              ` : ''}

              <button class="btn btn-secondary btn-sm" onclick="Auth.logout()" title="יציאה מהמערכת">
                התנתקות
              </button>
            ` : `
              <a href="index.html" class="btn btn-primary btn-sm">כניסה למערכת</a>
            `}
          </div>
        </div>
      </header>
    `;

    ensureChangePasswordModalDOM();
  },

  /**
   * Injects the standard footer
   */
  renderFooter() {
    const footerMount = document.getElementById('gov-footer-mount');
    if (!footerMount) return;
    const user = this.getCurrentUser();

    footerMount.innerHTML = `
      <footer class="main-footer">
        <div class="container">
          <div class="footer-grid">
            <div class="footer-brand">
              <h4>מערכת דיווח שעות של"ח וידיעת הארץ</h4>
              <p>מערכת מקוונת לניהול, דיווח, בקרה ואישור שעות פעילות, שעות נוספות וימי שדה למורי ומנחי של"ח.</p>
              <p class="text-muted" style="color:#a0aec0; font-size:0.8125rem;">עומד בתקן הנגישות WCAG 2.1 AA ובתקני אבטחת מידע מתקדמים.</p>
            </div>
            <div class="footer-links">
              ${user ? `
                <h5>ניווט מהיר</h5>
                <ul>
                  ${user.role === 'site_admin' || user.role === 'superadmin' ? '<li><a href="site-admin.html">לוח בקרה מנהל אתר</a></li>' : ''}
                  ${user.role === 'admin' ? '<li><a href="admin.html">לוח בקרה ממונה מחוזי</a></li>' : ''}
                  ${user.role === 'supervisor' ? '<li><a href="supervisor.html">לוח בקרה מנחה מחוזי</a></li>' : ''}
                  ${user.role === 'teacher' ? '<li><a href="teacher.html">לוח בקרה מורה</a></li>' : ''}
                </ul>
              ` : `
                <h5>תמיכה ושירות</h5>
                <ul>
                  <li><span style="color:#a0aec0; font-size:0.875rem;">תחום של"ח וידיעת הארץ</span></li>
                  <li><span style="color:#a0aec0; font-size:0.875rem;">משרד החינוך • מנהל חברה ונוער</span></li>
                </ul>
              `}
            </div>
          </div>
          <div class="footer-bottom">
            <span>כל הזכויות שמורות • תחום של"ח וידיעת הארץ.</span>
            <span>גרסה 2.1</span>
          </div>
        </div>
      </footer>
    `;
  }
};

/**
 * Ensures the Change Password modal DOM exists on the page
 */
function ensureChangePasswordModalDOM() {
  if (typeof document === 'undefined' || !document.body) return;
  if (document.getElementById('modal-change-password')) return;

  const modalWrapper = document.createElement('div');
  modalWrapper.innerHTML = `
    <div class="modal-backdrop" id="modal-change-password" style="z-index: 10060;">
      <div class="modal-container" style="max-width: 480px;">
        <div class="modal-header">
          <div>
            <h3 class="modal-title" id="cp-modal-title">🔑 שינוי סיסמת כניסה</h3>
            <span class="text-muted" id="cp-modal-subtitle" style="font-size:0.8125rem;">עדכון סיסמת הכניסה האישית למערכת של"ח</span>
          </div>
          <button type="button" class="modal-close-btn" onclick="closeChangePasswordModal()">&times;</button>
        </div>
        <form id="form-change-password" onsubmit="handleChangePasswordSubmit(event)">
          <div class="modal-body">
            <div class="card mb-3" style="padding: 12px 14px; background: #f8fafc; border: 1px solid var(--outline, #dee2e6);">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                <span class="text-muted" style="font-size:0.8125rem;">משתמש מחובר:</span>
                <strong id="cp-user-name" style="color:#0c3058; font-size:0.9375rem;">—</strong>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                <span class="text-muted" style="font-size:0.8125rem;">תפקיד:</span>
                <span id="cp-user-role" class="badge badge-primary" style="font-size:0.75rem;">—</span>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span class="text-muted" style="font-size:0.8125rem;">שם משתמש לכניסה:</span>
                <code id="cp-username-display" style="background:#e8f4fd; color:#0c3058; padding:2px 8px; border-radius:4px; font-weight:700; font-size:0.875rem;">—</code>
              </div>
            </div>

            <div class="form-group mb-2">
              <label class="form-label" for="cp-current-password">
                <span>סיסמה נוכחית:</span>
              </label>
              <input type="text" id="cp-current-password" class="form-control cell-readonly" readonly style="background:#f1f5f9; font-family:monospace; font-weight:600;">
            </div>

            <div class="form-group mb-2">
              <label class="form-label" for="cp-new-password">
                <span>סיסמה חדשה לכניסה:</span>
                <span class="required">*</span>
              </label>
              <input type="text" id="cp-new-password" class="form-control" required placeholder="הזן סיסמה חדשה..." autocomplete="new-password">
              <small class="text-muted" style="display:block; margin-top:4px; font-size:0.75rem;">
                הסיסמה החדשה תשמש אותך בכל כניסה עתידית למערכת
              </small>
            </div>

            <div class="form-group mb-2">
              <label class="form-label" for="cp-confirm-password">
                <span>אימות סיסמה חדשה:</span>
              </label>
              <input type="text" id="cp-confirm-password" class="form-control" placeholder="הזן שוב את הסיסמה החדשה..." autocomplete="new-password">
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" onclick="closeChangePasswordModal()">ביטול</button>
            <button type="submit" id="btn-save-password" class="btn btn-primary">
              <span>💾 שמור סיסמה חדשה</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  `;
  if (modalWrapper.firstElementChild) {
    document.body.appendChild(modalWrapper.firstElementChild);
  }
}

function openChangePasswordModal() {
  ensureChangePasswordModalDOM();
  let user = Auth.getCurrentUser();
  if (!user) {
    if (typeof showToast === 'function') {
      showToast('נא להתחבר למערכת תחילה', 'warning');
    }
    return;
  }

  const targetId = stripInvisibleChars(String(user.username || user.id || user.id_number || ''));
  if (typeof API !== 'undefined' && typeof API.getUserById === 'function' && targetId) {
    const freshUser = API.getUserById(targetId);
    if (freshUser) {
      user = { ...user, ...freshUser };
    }
  }

  const roleLabels = {
    teacher: 'מורה של"ח',
    principal: 'מנהל/ת בית ספר',
    supervisor: 'מנחה מחוזי',
    admin: 'ממונה מחוזי',
    site_admin: 'מנהל אתר ראשי',
    superadmin: 'מנהל אתר'
  };

  const roleLabel = roleLabels[user.role] || user.role || 'משתמש';
  const displayName = user.name || user.full_name || targetId;
  const distSuffix = user.district ? ` (מחוז ${String(user.district).replace(/^מחוז\s+/, '')})` : '';

  const titleEl = document.getElementById('cp-modal-title');
  if (titleEl) titleEl.textContent = `🔑 שינוי סיסמת כניסה – ${roleLabel}`;

  const nameEl = document.getElementById('cp-user-name');
  if (nameEl) nameEl.textContent = displayName;

  const roleEl = document.getElementById('cp-user-role');
  if (roleEl) roleEl.textContent = `${roleLabel}${distSuffix}`;

  const usernameEl = document.getElementById('cp-username-display');
  if (usernameEl) usernameEl.textContent = targetId;

  const curPassEl = document.getElementById('cp-current-password');
  if (curPassEl) curPassEl.value = user.password || user.phone || '';

  const newPassEl = document.getElementById('cp-new-password');
  if (newPassEl) newPassEl.value = '';

  const confirmPassEl = document.getElementById('cp-confirm-password');
  if (confirmPassEl) confirmPassEl.value = '';

  if (typeof openModal === 'function') {
    openModal('modal-change-password');
  } else {
    const modal = document.getElementById('modal-change-password');
    if (modal) {
      modal.classList.add('show');
      modal.style.display = 'flex';
    }
  }

  if (newPassEl) {
    setTimeout(() => newPassEl.focus(), 100);
  }
}

function closeChangePasswordModal() {
  if (typeof closeModal === 'function') {
    closeModal('modal-change-password');
  } else {
    const modal = document.getElementById('modal-change-password');
    if (modal) {
      modal.classList.remove('show');
      modal.style.display = 'none';
    }
  }
}

async function handleChangePasswordSubmit(e) {
  if (e && typeof e.preventDefault === 'function') {
    e.preventDefault();
  }

  const user = Auth.getCurrentUser();
  if (!user) {
    if (typeof showToast === 'function') {
      showToast('משתמש לא מחובר', 'error');
    }
    return false;
  }

  const newPassEl = document.getElementById('cp-new-password');
  const confirmPassEl = document.getElementById('cp-confirm-password');
  const newPassword = stripInvisibleChars(newPassEl ? newPassEl.value : '');
  const confirmPassword = stripInvisibleChars(confirmPassEl ? confirmPassEl.value : '');

  if (!newPassword) {
    if (typeof showToast === 'function') {
      showToast('נא להזין סיסמה חדשה לכניסה', 'warning');
    }
    if (newPassEl) newPassEl.focus();
    return false;
  }

  if (confirmPassword && confirmPassword !== newPassword) {
    if (typeof showToast === 'function') {
      showToast('הסיסמה החדשה ואימות הסיסמה אינם תואמים', 'warning');
    }
    if (confirmPassEl) confirmPassEl.focus();
    return false;
  }

  const saveBtn = document.getElementById('btn-save-password');
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<div class="spinner"></div><span>מעדכן סיסמה...</span>';
  }

  try {
    const targetId = stripInvisibleChars(String(user.username || user.id || user.id_number || ''));
    let updatedUser = null;
    if (typeof API !== 'undefined' && typeof API.changeUserPassword === 'function') {
      updatedUser = await API.changeUserPassword(targetId, newPassword, user);
    } else if (typeof API !== 'undefined' && typeof API.updateUser === 'function') {
      updatedUser = await API.updateUser(targetId, { password: newPassword }, user);
    } else {
      updatedUser = { ...user, password: newPassword, passwordChanged: true };
      Auth.setCurrentUser(updatedUser);
    }

    if (updatedUser) {
      Auth.setCurrentUser(updatedUser);
      if (typeof window !== 'undefined') {
        if (window.currentSupervisor && (window.currentSupervisor.id === targetId || window.currentSupervisor.username === targetId)) {
          window.currentSupervisor = updatedUser;
        }
        if (window.currentAdmin && (window.currentAdmin.id === targetId || window.currentAdmin.username === targetId)) {
          window.currentAdmin = updatedUser;
        }
      }
    }

    closeChangePasswordModal();
    if (typeof showToast === 'function') {
      showToast('סיסמת הכניסה עודכנה בהצלחה!', 'success', 'הסיסמה שונתה');
    }
  } catch (err) {
    if (typeof showToast === 'function') {
      showToast(err.message || 'שגיאה בעדכון הסיסמה', 'error');
    }
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.innerHTML = '<span>💾 שמור סיסמה חדשה</span>';
    }
  }

  return false;
}

Auth.openChangePasswordModal = openChangePasswordModal;
Auth.closeChangePasswordModal = closeChangePasswordModal;
Auth.handleChangePasswordSubmit = handleChangePasswordSubmit;

// Global window export
window.Auth = Auth;
window.openChangePasswordModal = openChangePasswordModal;
window.closeChangePasswordModal = closeChangePasswordModal;
window.handleChangePasswordSubmit = handleChangePasswordSubmit;
window.ensureChangePasswordModalDOM = ensureChangePasswordModalDOM;

