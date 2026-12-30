const express = require('express');
const router = express.Router();
const { db } = require('../db/database');
const { FirestoreDB } = require('../db/firestore-db');
const {
  createFirebaseCustomToken,
  verifyFirebaseToken,
  requireRole,
  requireSelfOrRole,
  SUPER_ADMIN_ROLES
} = require('../middleware/authMiddleware');

function stripInvisibleChars(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/[\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * POST /api/auth/login
 * Login by Israeli ID Number / Username and Phone Number / Password
 * Queries Cloud Firestore first for live real-time credentials
 */
router.post('/login', async (req, res) => {
  try {
    const loginId = stripInvisibleChars(String(req.body.id_number || req.body.username || req.body.id || ''));
    const loginSecret = stripInvisibleChars(String(req.body.phone || req.body.password || ''));

    if (!loginId || !loginSecret) {
      return res.status(400).json({
        success: false,
        error: 'נא להזין שם משתמש וסיסמה.'
      });
    }

    // 1. Check Cloud Firestore
    let user = null;
    let firestoreChecked = false;
    try {
      user = await FirestoreDB.getUserByCredentials(loginId, loginSecret);
      firestoreChecked = true;
    } catch (fsErr) {
      console.warn('Firestore login check warning:', fsErr.message);
    }

    // 2. Fallback to local DB only if Firestore was unreachable
    if (!user && !firestoreChecked) {
      try {
        const cleanSecret = loginSecret.replace(/[- ]/g, '');
        const cleanIdPlain = loginId.replace(/[- ]/g, '');
        const candIds = [loginId, cleanIdPlain];
        if (cleanIdPlain.startsWith('0')) candIds.push(cleanIdPlain.slice(1));
        else if (/^\d+$/.test(cleanIdPlain)) candIds.push('0' + cleanIdPlain);

        let localUser = null;
        if (typeof db.prepare === 'function') {
          for (const cand of candIds) {
            try {
              localUser = db.prepare(`
                SELECT * FROM users
                WHERE (id_number = ? OR full_name = ? OR name = ? OR id = ?)
              `).get(cand, cand, cand, cand);
            } catch (qErr) {
              localUser = db.prepare(`
                SELECT * FROM users
                WHERE (id_number = ? OR full_name = ? OR id = ?)
              `).get(cand, cand, cand);
            }
            if (localUser) break;
          }
        }

        if (localUser) {
          const uPass = stripInvisibleChars(String(localUser.password || '')).trim();
          const uPassPlain = uPass.replace(/[-\s]/g, '');
          const uPhonePlain = stripInvisibleChars(String(localUser.phone || '')).replace(/[-\s]/g, '');
          let matches = false;
          if (uPass) {
            matches = (uPass === loginSecret) || (/^[\d\s-]+$/.test(uPass) && uPassPlain === cleanSecret);
          } else if (uPhonePlain) {
            matches = (uPhonePlain === cleanSecret || (uPhonePlain.startsWith('0') && uPhonePlain.slice(1) === cleanSecret));
          }

          if (matches) {
            user = {
              id: localUser.id_number || localUser.id,
              role: localUser.role,
              id_number: localUser.id_number || localUser.id,
              phone: localUser.phone,
              password: localUser.password || localUser.phone,
              name: localUser.full_name || localUser.name,
              full_name: localUser.full_name || localUser.name,
              email: localUser.email,
              schoolCode: localUser.school_code,
              schoolName: localUser.school_name,
              district: localUser.district || 'מרכז',
              municipality: localUser.municipality || '',
              jobScope: localUser.job_percentage || 100,
              consentSigned: Boolean(localUser.consent_signed),
              principalId: localUser.principal_id,
              principalName: localUser.principal_name,
              principalEmail: localUser.principal_email,
              supervisorId: localUser.supervisor_id
            };
          }
        }
      } catch (dbErr) {
        // ignore
      }
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'פרטי ההזדהות (שם משתמש וסיסמה) אינם תואמים את רשימת המורשים במערכת של"ח.'
      });
    }

    // Normalize user response fields for web app while preserving all profile fields
    const normalizedUser = {
      ...user,
      id: user.id || user.id_number,
      id_number: user.username || user.id || user.id_number,
      username: user.username || user.id || user.id_number,
      name: user.name || user.full_name || '',
      full_name: user.full_name || user.name || '',
      role: user.role,
      password: user.password || user.phone || '',
      phone: user.phone || '',
      email: user.email || '',
      schoolName: user.schoolName || user.school_name || '',
      schoolCode: user.schoolCode || user.school_code || '',
      district: user.district || 'מרכז',
      municipality: user.municipality || '',
      jobScope: user.jobScope || user.job_percentage || 100,
      supervisorName: user.supervisorName || '',
      supervisorId: user.supervisorId || user.supervisor_id || '',
      principalName: user.principalName || user.principal_name || '',
      principalEmail: user.principalEmail || user.principal_email || '',
      consentSigned: user.consentSigned !== undefined ? Boolean(user.consentSigned) : true,
      consentDate: user.consentDate || user.consent_timestamp || null,
      weeklySchedule: user.weeklySchedule || { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 },
      fieldDays: user.fieldDays || [2, 4]
    };

    let customToken = null;
    try {
      customToken = await createFirebaseCustomToken(normalizedUser);
    } catch (tokenErr) {
      console.error('Failed to generate Firebase Custom Token:', tokenErr.message);
    }

    return res.json({
      success: true,
      user: normalizedUser,
      customToken
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({
      success: false,
      error: 'שגיאת שרת פנימית בעת תהליך ההתחברות.'
    });
  }
});

/**
 * POST / PUT /api/auth/change-password
 * Allow supervisors, admins, and other users to change their login password
 */
async function handleChangePassword(req, res) {
  try {
    const body = req.body || {};
    const rawUserId = stripInvisibleChars(String(body.userId || body.id || body.username || body.id_number || ''));
    const newPassword = stripInvisibleChars(String(body.newPassword !== undefined ? body.newPassword : (body.password || '')));
    const currentPassword = body.currentPassword !== undefined && body.currentPassword !== null
      ? stripInvisibleChars(String(body.currentPassword))
      : null;

    if (!rawUserId) {
      return res.status(400).json({
        success: false,
        error: 'חובה לציין מזהה משתמש.'
      });
    }

    if (!newPassword) {
      return res.status(400).json({
        success: false,
        error: 'נא להזין סיסמה חדשה לכניסה.'
      });
    }

    let existingUser = null;
    try {
      existingUser = await FirestoreDB.getUserById(rawUserId);
      if (!existingUser) {
        const allUsers = await FirestoreDB.getAllUsers();
        const metaName = stripInvisibleChars(String((body.userMeta && (body.userMeta.name || body.userMeta.full_name)) || ''));
        const metaShortName = metaName ? metaName.split(/\s*[-–]\s*/)[0].trim() : '';
        const metaRole = body.userMeta && body.userMeta.role ? String(body.userMeta.role).trim() : '';
        existingUser = (allUsers || []).find(u => {
          const uid = stripInvisibleChars(String(u.id || ''));
          const uname = stripInvisibleChars(String(u.username || ''));
          const idnum = stripInvisibleChars(String(u.id_number || ''));
          if (uid === rawUserId || uname === rawUserId || idnum === rawUserId) return true;
          if (rawUserId === '099999999' && (uid === 'רונן' || uname === 'רונן')) return true;
          if (metaShortName && metaRole && u.role === metaRole) {
            const uName = stripInvisibleChars(String(u.name || u.full_name || ''));
            if (uName === metaName || uName === metaShortName || uid === metaShortName || uname === metaShortName) {
              return true;
            }
          }
          return false;
        }) || null;
      }
    } catch (fsErr) {
      console.warn('Firestore lookup in change-password warning:', fsErr.message);
    }

    let localUser = null;
    try {
      if (typeof db.prepare === 'function') {
        localUser = db.prepare('SELECT * FROM users WHERE id = ? OR id_number = ?').get(rawUserId, rawUserId);
      }
    } catch (dbErr) {
      // ignore
    }

    const callerUid = String((req.authUser && req.authUser.uid) || '').trim();
    const callerRole = String((req.authUser && req.authUser.role) || '').trim();
    const isElevated = SUPER_ADMIN_ROLES.has(callerRole) || callerRole === 'admin' || callerRole === 'supervisor';

    if (!isElevated && callerUid !== rawUserId) {
      return res.status(403).json({
        success: false,
        error: 'אין לך הרשאה לשנות סיסמה של משתמש אחר.'
      });
    }

    if (!isElevated && !currentPassword) {
      return res.status(400).json({
        success: false,
        error: 'חובה להזין את הסיסמה הנוכחית כדי לשנות סיסמה.'
      });
    }

    if (currentPassword) {
      const targetObj = existingUser || localUser;
      if (targetObj) {
        const storedPass = stripInvisibleChars(String(targetObj.password || targetObj.phone || ''));
        if (
          storedPass &&
          storedPass !== currentPassword &&
          storedPass.replace(/[-\s]/g, '') !== currentPassword.replace(/[-\s]/g, '')
        ) {
          return res.status(400).json({
            success: false,
            error: 'הסיסמה הנוכחית שהוזנה אינה תואמת.'
          });
        }
      }
    }

    const resolvedId = (existingUser && (existingUser.id || existingUser.username)) || (localUser && (localUser.id_number || localUser.id)) || rawUserId;
    const nowIso = new Date().toISOString();
    const nextVersion = (Number(existingUser && existingUser.profileVersion) || 0) + 1;

    try {
      if (typeof db.prepare === 'function') {
        db.prepare('UPDATE users SET password = ? WHERE id = ? OR id_number = ?').run(newPassword, resolvedId, rawUserId);
      }
    } catch (dbUpdateErr) {
      console.warn('SQLite password update warning:', dbUpdateErr.message);
    }

    let savedUser = null;
    try {
      const userToSave = {
        ...(localUser ? {
          name: localUser.full_name || localUser.name,
          full_name: localUser.full_name || localUser.name,
          role: localUser.role,
          phone: localUser.phone,
          email: localUser.email,
          district: localUser.district
        } : {}),
        ...(existingUser || {}),
        ...(body.userMeta || {}),
        id: resolvedId,
        username: (existingUser && existingUser.username) || (body.userMeta && body.userMeta.username) || resolvedId,
        id_number: (existingUser && existingUser.id_number) || resolvedId,
        password: newPassword,
        passwordChanged: true,
        updatedAt: nowIso,
        profileVersion: nextVersion
      };
      savedUser = await FirestoreDB.saveUser(userToSave);
    } catch (fsSaveErr) {
      console.warn('Firestore password save warning:', fsSaveErr.message);
    }

    const responseUser = savedUser || {
      ...(existingUser || localUser || body.userMeta || {}),
      id: resolvedId,
      username: resolvedId,
      password: newPassword,
      passwordChanged: true,
      updatedAt: nowIso,
      profileVersion: nextVersion
    };

    return res.json({
      success: true,
      message: 'סיסמת הכניסה עודכנה בהצלחה.',
      user: responseUser
    });
  } catch (err) {
    console.error('Change password error:', err);
    return res.status(500).json({
      success: false,
      error: 'שגיאת שרת פנימית בעת עדכון הסיסמה.'
    });
  }
}

router.post('/change-password', verifyFirebaseToken, handleChangePassword);
router.put('/change-password', verifyFirebaseToken, handleChangePassword);

/**
 * GET /api/auth/me/:userId
 * Fetch user details by ID from Cloud Firestore
 */
router.get('/me/:userId', verifyFirebaseToken, requireSelfOrRole('userId', 'supervisor', 'admin'), async (req, res) => {
  try {
    const { userId } = req.params;
    let user = await FirestoreDB.getUserById(userId);

    if (!user) {
      user = db.prepare('SELECT * FROM users WHERE id = ? OR id_number = ?').get(userId, userId);
    }

    if (!user) {
      return res.status(404).json({ success: false, error: 'משתמש לא נמצא.' });
    }

    return res.json({
      success: true,
      user: {
        ...user,
        consentSigned: Boolean(user.consentSigned !== undefined ? user.consentSigned : user.consent_signed)
      }
    });
  } catch (err) {
    console.error('Get me error:', err);
    return res.status(500).json({ success: false, error: 'שגיאת שרת פנימית.' });
  }
});

/**
 * GET /api/auth/demo-users
 * Returns list of authorized users from Cloud Firestore (Admin only)
 */
router.get('/demo-users', verifyFirebaseToken, requireRole('admin', 'site_admin', 'superadmin'), async (req, res) => {
  try {
    const firestoreUsers = await FirestoreDB.getAllUsers();
    if (firestoreUsers && firestoreUsers.length > 0) {
      return res.json({
        success: true,
        users: firestoreUsers
      });
    }

    const users = db.prepare(`
      SELECT id, role, id_number, phone, full_name, email, school_name, district, job_percentage, consent_signed
      FROM users
    `).all();

    return res.json({
      success: true,
      users: users.map(u => ({ ...u, consent_signed: Boolean(u.consent_signed) }))
    });
  } catch (err) {
    console.error('Get demo users error:', err);
    return res.status(500).json({ success: false, error: 'שגיאת שרת פנימית.' });
  }
});

module.exports = router;
